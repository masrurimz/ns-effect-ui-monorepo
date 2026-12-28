import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Schema } from "effect";

export interface VendoredSource {
  readonly dir: string;
  readonly packageName: string;
  readonly repo: string;
  readonly branch: string;
  readonly commit: string;
}

export type Drift =
  | { readonly kind: "in-sync" }
  | { readonly kind: "moved"; readonly tip: string }
  | { readonly kind: "branch-gone" }
  | { readonly kind: "published"; readonly version: string };

export interface WatchedPackage {
  readonly packageName: string;
  readonly reviewed: string;
  readonly changes: string;
  readonly notes: string;
}

export const watched: readonly WatchedPackage[] = [
  {
    changes:
      "https://github.com/Effect-TS/effect/commits/main/packages/ui/native",
    notes: "docs/research/ui-native.md",
    packageName: "@effect/ui-native",
    reviewed: "4.2",
  },
  {
    changes:
      "https://github.com/Genie-sa/dahaleez-oxlint-config/blob/main/CHANGELOG.md",
    notes: "AGENTS.md",
    packageName: "dahaleez-oxlint-config",
    reviewed: "0.11",
  },
  {
    changes: "https://github.com/feature-sliced/steiger/releases",
    notes: "AGENTS.md",
    packageName: "@feature-sliced/steiger-plugin",
    reviewed: "0.10",
  },
  {
    changes: "https://github.com/Effect-TS/tsgo/issues/1090",
    notes: "AGENTS.md",
    packageName: "@effect/tsgo",
    reviewed: "0.80",
  },
];

const kitLockPath = "packages/shared-app/components.lock.json";

const KitLockSchema = Schema.fromJsonString(
  Schema.Record(Schema.String, Schema.String)
);

type KitLock = typeof KitLockSchema.Type;

export const kitChanges = (locked: KitLock, live: KitLock): readonly string[] =>
  [...new Set([...Object.keys(locked), ...Object.keys(live)])]
    .filter((name) => locked[name] !== live[name])
    .toSorted();

export const describeKit = (changed: readonly string[]): string =>
  changed.length === 0
    ? "effectcn: the kit matches the registry version we reviewed"
    : `effectcn: ${changed.join(", ")} changed upstream. In packages/shared-app run "bunx shadcn add @effectcn/<name> --diff", merge what helps, then run "bun scripts/vendored-drift.ts --lock-kit"`;

const minorOf = (version: string): string =>
  version.split(".").slice(0, 2).join(".");

export const needsReview = (
  entry: WatchedPackage,
  published: string | undefined
): boolean => published === undefined || minorOf(published) !== entry.reviewed;

export const describeWatched = (
  entry: WatchedPackage,
  published: string | undefined
): string => {
  if (published === undefined) {
    return `${entry.packageName}: no longer on npm. Check ${entry.changes}, then update ${entry.notes}`;
  }

  return needsReview(entry, published)
    ? `${entry.packageName}: ${published} is out and ${entry.notes} covers ${entry.reviewed}. Review ${entry.changes}, then update the notes and "reviewed" in scripts/vendored-drift.ts`
    : `${entry.packageName}: ${published} is covered by the ${entry.reviewed} review. Changes: ${entry.changes}`;
};

const field = (text: string, label: string): string | undefined =>
  new RegExp(`^- ${label}: (?<value>\\S+)\\s*$`, "mu").exec(text)?.groups
    ?.value;

export const parseVendored = (dir: string, text: string): VendoredSource => {
  const packageName = /^# Vendored: (?<name>\S+)\s*$/mu.exec(text)?.groups
    ?.name;

  const repo = field(text, "Source repo");
  const branch = field(text, "Branch");
  const commit = field(text, "Commit");

  if (
    packageName === undefined ||
    repo === undefined ||
    branch === undefined ||
    commit === undefined ||
    !/^[0-9a-f]{40}$/u.test(commit)
  ) {
    throw new Error(
      `${dir}/VENDORED.md: expected "# Vendored: <package>", "- Source repo: <url>", "- Branch: <name>" and "- Commit: <40-character sha>" lines`
    );
  }

  return { branch, commit, dir, packageName, repo };
};

export const readVendored = (root: string): readonly VendoredSource[] =>
  readdirSync(path.join(root, "packages"))
    .filter((name) =>
      existsSync(path.join(root, "packages", name, "VENDORED.md"))
    )
    .toSorted()
    .map((name) =>
      parseVendored(
        `packages/${name}`,
        readFileSync(path.join(root, "packages", name, "VENDORED.md"), "utf-8")
      )
    );

export const classify = (
  source: VendoredSource,
  tip: string | undefined,
  published: string | undefined
): Drift => {
  if (published !== undefined) {
    return { kind: "published", version: published };
  }

  if (tip === undefined) {
    return { kind: "branch-gone" };
  }

  return tip === source.commit ? { kind: "in-sync" } : { kind: "moved", tip };
};

export const describe = (source: VendoredSource, drift: Drift): string => {
  if (drift.kind === "moved") {
    return `${source.dir}: ${source.branch} moved to ${drift.tip.slice(0, 7)}. Review ${source.repo}/compare/${source.commit}...${drift.tip}, then merge it against the local patches in ${source.dir}/VENDORED.md`;
  }

  if (drift.kind === "published") {
    return `${source.dir}: ${source.packageName} ${drift.version} is published. Replace ${source.dir} with it, as ${source.dir}/VENDORED.md says`;
  }

  if (drift.kind === "branch-gone") {
    return `${source.dir}: ${source.branch} no longer exists in ${source.repo}. Check whether its upstream PR merged, then repin or remove ${source.dir}`;
  }

  return `${source.dir}: in sync with ${source.branch} at ${source.commit.slice(0, 7)}`;
};

const remoteTip = (source: VendoredSource): string | undefined => {
  const result = Bun.spawnSync([
    "git",
    "ls-remote",
    source.repo,
    `refs/heads/${source.branch}`,
  ]);

  if (result.exitCode !== 0) {
    throw new Error(
      `git ls-remote ${source.repo} failed: ${result.stderr.toString()}`
    );
  }

  const line = result.stdout.toString().trim();

  return line === "" ? undefined : line.split("\t")[0];
};

const RegistrySchema = Schema.Struct({
  "dist-tags": Schema.Struct({ latest: Schema.String }),
});

const publishedVersion = async (
  packageName: string
): Promise<string | undefined> => {
  const response = await fetch(
    `https://registry.npmjs.org/${packageName.replace("/", "%2f")}`
  );

  if (response.status === 404) {
    return undefined;
  }

  if (!response.ok) {
    throw new Error(
      `npm registry answered ${response.status} for ${packageName}`
    );
  }

  const registry = Schema.decodeUnknownSync(RegistrySchema)(
    await response.json()
  );

  return registry["dist-tags"].latest;
};

const registryUrl = "https://www.effectcn.com/r";

const fetchText = async (url: string): Promise<string> => {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }

  return await response.text();
};

const RegistryIndexSchema = Schema.fromJsonString(
  Schema.Struct({ items: Schema.Array(Schema.Struct({ name: Schema.String })) })
);

const liveKit = async (): Promise<KitLock> => {
  const { items } = Schema.decodeSync(RegistryIndexSchema)(
    await fetchText(`${registryUrl}/registry.json`)
  );

  const entries = await Promise.all(
    items.map(async ({ name }) => {
      const text = await fetchText(`${registryUrl}/${name}.json`);

      return [
        name,
        new Bun.CryptoHasher("sha256").update(text).digest("hex").slice(0, 12),
      ] as const;
    })
  );

  return Object.fromEntries(
    entries.toSorted(([left], [right]) => left.localeCompare(right))
  );
};

if (import.meta.main) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const kit = await liveKit();

  if (process.argv.includes("--lock-kit")) {
    await Bun.write(
      path.join(root, kitLockPath),
      `${JSON.stringify(kit, null, 2)}\n`
    );
  }

  const kitDrift = kitChanges(
    Schema.decodeSync(KitLockSchema)(
      readFileSync(path.join(root, kitLockPath), "utf-8")
    ),
    kit
  );

  console.log(describeKit(kitDrift));

  const results = await Promise.all(
    readVendored(root).map(async (source) => {
      const published = await publishedVersion(source.packageName);

      return { drift: classify(source, remoteTip(source), published), source };
    })
  );

  for (const { drift, source } of results) {
    console.log(describe(source, drift));
  }

  const watchedResults = await Promise.all(
    watched.map(async (entry) => ({
      entry,
      published: await publishedVersion(entry.packageName),
    }))
  );

  for (const { entry, published } of watchedResults) {
    console.log(describeWatched(entry, published));
  }

  const settled =
    kitDrift.length === 0 &&
    results.every(({ drift }) => drift.kind === "in-sync") &&
    watchedResults.every(
      ({ entry, published }) => !needsReview(entry, published)
    );

  process.exitCode = settled ? 0 : 1;
}
