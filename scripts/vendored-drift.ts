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

if (import.meta.main) {
  const root = fileURLToPath(new URL("..", import.meta.url));

  const results = await Promise.all(
    readVendored(root).map(async (source) => {
      const published = await publishedVersion(source.packageName);

      return { drift: classify(source, remoteTip(source), published), source };
    })
  );

  for (const { drift, source } of results) {
    console.log(describe(source, drift));
  }

  process.exitCode = results.every(({ drift }) => drift.kind === "in-sync")
    ? 0
    : 1;
}
