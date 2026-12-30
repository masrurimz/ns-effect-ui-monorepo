import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, it } from "@effect/vitest";
import { Glob } from "bun";
import { Schema } from "effect";

const root = fileURLToPath(new URL("../", import.meta.url));

const DependencyMap = Schema.optional(
  Schema.Record(Schema.String, Schema.String)
);

const ManifestSchema = Schema.Struct({
  dependencies: DependencyMap,
  devDependencies: DependencyMap,
  name: Schema.String,
  optionalDependencies: DependencyMap,
  peerDependencies: DependencyMap,
});

const decodeManifest = Schema.decodeUnknownSync(
  Schema.fromJsonString(ManifestSchema)
);

const workspaces = ["apps", "packages"].flatMap((section) =>
  [...new Glob("*/package.json").scanSync(`${root}${section}`)].map(
    (manifestPath) => ({
      manifest: decodeManifest(
        readFileSync(`${root}${section}/${manifestPath}`, "utf-8")
      ),
      section,
    })
  )
);

const workspaceNames = new Set(workspaces.map(({ manifest }) => manifest.name));

const appNames = new Set(
  workspaces.flatMap(({ manifest, section }) =>
    section === "apps" ? [manifest.name] : []
  )
);

const internalDependencies = Object.fromEntries(
  workspaces.map(({ manifest }) => [
    manifest.name,
    [
      ...Object.keys(manifest.dependencies ?? {}),
      ...Object.keys(manifest.devDependencies ?? {}),
      ...Object.keys(manifest.peerDependencies ?? {}),
      ...Object.keys(manifest.optionalDependencies ?? {}),
    ]
      .filter((dependency) => workspaceNames.has(dependency))
      .toSorted(),
  ])
);

it("keeps the access package free of workspace dependencies", () => {
  expect(internalDependencies["@ns-effect-ui/access"]).toEqual([]);
});

it("lets domain depend only on access", () => {
  expect(internalDependencies["@ns-effect-ui/domain"]).toEqual([
    "@ns-effect-ui/access",
  ]);
});

it("lets contracts and db depend only on domain", () => {
  expect(internalDependencies["@ns-effect-ui/contracts"]).toEqual([
    "@ns-effect-ui/domain",
  ]);
  expect(internalDependencies["@ns-effect-ui/db"]).toEqual([
    "@ns-effect-ui/domain",
  ]);
});

it("lets shared-app depend only on domain, access and contracts from @ns-effect-ui", () => {
  const sharedDependencies = internalDependencies["@ns-effect-ui/shared"] ?? [];

  const allowed = new Set([
    "@ns-effect-ui/access",
    "@ns-effect-ui/contracts",
    "@ns-effect-ui/domain",
  ]);

  const disallowed = sharedDependencies.filter(
    (dependency) =>
      dependency.startsWith("@ns-effect-ui/") && !allowed.has(dependency)
  );

  expect(sharedDependencies).toContain("@ns-effect-ui/domain");
  expect(disallowed).toEqual([]);
});

it("never lets a package depend on an app", () => {
  const violations = workspaces
    .filter(({ section }) => section === "packages")
    .flatMap(({ manifest }) =>
      (internalDependencies[manifest.name] ?? []).filter((dependency) =>
        appNames.has(dependency)
      )
    );

  expect(violations).toEqual([]);
});
