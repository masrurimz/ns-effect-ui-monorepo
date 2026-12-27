import { mkdtempSync } from "node:fs";
import { cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { $ } from "bun";

const pkg = fileURLToPath(new URL("../", import.meta.url));

const here = path.join(pkg, "models");

const tlaTs = path.join(pkg, "node_modules/tla/dist/cli.js");

const accessSource = path.join(pkg, "../access/src");

interface Model {
  readonly constants: Readonly<Record<string, number | string>>;
  readonly rules: readonly string[];
  readonly variants: Readonly<Record<string, string>>;
}

const models = {
  AgentWrite: {
    constants: {
      ConsumeChecksPending: "TRUE",
      LockDelegation: "TRUE",
      Writers: '{"w1", "w2"}',
    },
    rules: ["TypeOK", "ApprovalAtMostOnce", "NoWriteAfterRevoke"],
    variants: {
      ConsumeChecksPending: "ApprovalAtMostOnce",
      LockDelegation: "NoWriteAfterRevoke",
    },
  },
  Reorg: {
    constants: { DueGuardWorks: "TRUE", EffectiveAt: 2 },
    rules: [
      "TypeOK",
      "AppliedImpliesDue",
      "AppliedAtMostOnce",
      "NewParentImpliesApplied",
    ],
    variants: { DueGuardWorks: "AppliedImpliesDue" },
  },
} satisfies Readonly<Record<string, Model>>;

interface Guard {
  readonly code: string;
  readonly rule: string;
}

interface Harness {
  readonly entry: string;
  readonly file: string;
  readonly guards: Readonly<Record<string, Guard>>;
}

const harnesses = {
  Delegation: {
    entry: "delegation.tla.ts",
    file: "grants.ts",
    guards: {
      ExpiryWorks: {
        code: "DateTime.isGreaterThanOrEqualTo(now, delegation.expiresAt)",
        rule: "noUseAfterExpiry",
      },
      RevokeWorks: {
        code: "DateTime.isGreaterThanOrEqualTo(now, delegation.revokedAt)",
        rule: "noUseAfterRevocation",
      },
    },
  },
} satisfies Readonly<Record<string, Harness>>;

const config = (
  model: Model,
  off: string | undefined,
  rules: readonly string[]
): string => {
  const lines = [
    "SPECIFICATION Spec",
    "CONSTANTS",
    ...Object.entries(model.constants).map(([name, value]) => {
      let actual: number | string = value;

      if (off === name) {
        actual = "FALSE";
      }

      return `  ${name} = ${actual}`;
    }),
    ...rules.map((rule) => `INVARIANT ${rule}`),
    "CHECK_DEADLOCK FALSE",
  ];

  return `${lines.join("\n")}\n`;
};

const check = async (file: string, flags: readonly string[]) => {
  const out = await $`bun --bun ${tlaTs} ${file} -workers 1 ${flags}`
    .nothrow()
    .quiet();

  const text = `${out.stdout.toString()}${out.stderr.toString()}`;

  const skipped = /tla-ts calls no .*|tla-ts checks \d+ of .*/u.exec(text);

  const violated = /Invariant (?<rule>\w+) is violated/u.exec(text)?.groups?.[
    "rule"
  ];

  const distinct = /(?<count>\d+) distinct states found/u.exec(text)?.groups?.[
    "count"
  ];

  let status = `error: ${text}`;

  if (skipped !== null) {
    status = `skipped an export: ${skipped[0]}`;
  } else if (violated !== undefined) {
    status = `breaks ${violated}`;
  } else if (out.exitCode === 0 && text.includes("No error has been found")) {
    status = "ok";
  }

  return { distinct, status };
};

const failures: string[] = [];

const say = (ok: boolean, text: string): void => {
  if (!ok) {
    failures.push(text);
  }

  console.log(`${ok ? "PASS" : "FAIL"} ${text}`);
};

const only = process.argv.slice(2);

const names = [...Object.keys(models), ...Object.keys(harnesses)];

const unknown = only.filter((name) => !names.includes(name));

if (unknown.length > 0) {
  console.error(
    `Unknown model ${unknown.join(", ")}. Models: ${names.join(", ")}`
  );
  process.exit(2);
}

const wanted = (name: string): boolean =>
  only.length === 0 || only.includes(name);

const selected = Object.entries(models).filter(([name]) => wanted(name));

// oxlint-disable eslint/no-await-in-loop -- models run one at a time so PASS lines keep model order on a shared host
for (const [name, model] of selected) {
  const dir = mkdtempSync(path.join(tmpdir(), "formal-"));

  try {
    const spec = path.join(dir, `${name}.tla`);

    await cp(path.join(here, `${name}.tla`), spec);

    const checkModel = async (
      off: string | undefined,
      rules: readonly string[]
    ) => {
      const cfg = path.join(dir, `${off ?? "real"}.cfg`);

      await Bun.write(cfg, config(model, off, rules));

      return await check(spec, ["-config", cfg]);
    };

    const real = await checkModel(undefined, model.rules);

    say(
      real.status === "ok",
      `${name} real: ${real.status}, ${real.distinct} states`
    );

    for (const [guard, rule] of Object.entries(model.variants)) {
      const res = await checkModel(guard, [rule]);

      say(
        res.status === `breaks ${rule}`,
        `${name} without ${guard}: ${res.status} (must break ${rule})`
      );
    }
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

for (const [name, harness] of Object.entries(harnesses)) {
  if (!wanted(name)) {
    continue;
  }

  const file = path.join(here, harness.entry);

  const real = await check(file, ["-strictThrows"]);

  say(
    real.status === "ok",
    `${name} real: ${real.status}, ${real.distinct} states`
  );

  const source = await Bun.file(file).text();

  const guarded = await Bun.file(path.join(accessSource, harness.file)).text();

  for (const [guard, { code, rule }] of Object.entries(harness.guards)) {
    const parts = guarded.split(code);

    if (parts.length !== 2) {
      say(
        false,
        `${name} without ${guard}: ${harness.file} holds \`${code}\` ${parts.length - 1} times, not once`
      );
      continue;
    }

    const dir = mkdtempSync(path.join(pkg, ".mutant-"));

    try {
      await cp(accessSource, path.join(dir, "src"), { recursive: true });

      await Bun.write(path.join(dir, "src", harness.file), parts.join("false"));

      const mutant = path.join(dir, harness.entry);

      await Bun.write(mutant, source.replaceAll("../../access/src/", "./src/"));

      const res = await check(mutant, ["-strictThrows"]);

      say(
        res.status === `breaks ${rule}`,
        `${name} without ${guard}: ${res.status} (must break ${rule})`
      );
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  }
}
// oxlint-enable eslint/no-await-in-loop

process.exit(failures.length > 0 ? 1 : 0);
