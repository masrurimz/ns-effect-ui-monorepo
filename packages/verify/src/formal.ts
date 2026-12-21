import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { $ } from "bun";
import { Exit, Schema } from "effect";

const pkg = fileURLToPath(new URL("../", import.meta.url));

const here = path.join(pkg, "models");

const binary = path.join(pkg, "node_modules/.bin/everystate");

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
  Delegation: {
    constants: { ExpiresAt: 2, ExpiryWorks: "TRUE", RevokeWorks: "TRUE" },
    rules: ["TypeOK", "NoUseAfterExpiry", "NoUseAfterRevocation"],
    variants: {
      ExpiryWorks: "NoUseAfterExpiry",
      RevokeWorks: "NoUseAfterRevocation",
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

const ResultSchema = Schema.Struct({
  distinct: Schema.optional(Schema.Number),
  message: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  status: Schema.String,
});

type Result = typeof ResultSchema.Type;

const decodeResult = Schema.decodeUnknownExit(
  Schema.fromJsonString(ResultSchema)
);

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

const run = async (args: readonly string[]): Promise<Result> => {
  const out = await $`${binary} ${args}`.nothrow().quiet();

  const text = out.stdout.toString();

  const decoded = decodeResult(text);

  if (Exit.isSuccess(decoded)) {
    return decoded.value;
  }

  return { message: `${text}${out.stderr.toString()}`, status: "spawn-error" };
};

const failures: string[] = [];

const say = (ok: boolean, text: string): void => {
  if (!ok) {
    failures.push(text);
  }

  console.log(`${ok ? "PASS" : "FAIL"} ${text}`);
};

const only = process.argv.slice(2);

const unknown = only.filter((name) => !Object.hasOwn(models, name));

if (unknown.length > 0) {
  console.error(
    `Unknown model ${unknown.join(", ")}. Models: ${Object.keys(models).join(", ")}`
  );
  process.exit(2);
}

const selected = Object.entries(models).filter(
  ([name]) => only.length === 0 || only.includes(name)
);

// oxlint-disable eslint/no-await-in-loop -- models run one at a time so PASS lines keep model order on a shared host
for (const [name, model] of selected) {
  const tla = path.join(here, `${name}.tla`);

  const dir = mkdtempSync(path.join(tmpdir(), "everystate-"));

  const realCfg = path.join(dir, `${name}.cfg`);

  await Bun.write(realCfg, config(model, undefined, model.rules));

  const real = await run([tla, "-config", realCfg, "-workers", "2", "-json"]);

  say(
    real.status === "ok",
    `${name} real: ${real.status}${real.name === undefined ? "" : ` ${real.name}`}, ${real.distinct} states`
  );

  for (const [guard, rule] of Object.entries(model.variants)) {
    const variantCfg = path.join(dir, `${name}.${guard}.cfg`);

    await Bun.write(variantCfg, config(model, guard, [rule]));

    const res = await run([
      tla,
      "-config",
      variantCfg,
      "-workers",
      "2",
      "-json",
    ]);

    say(
      res.status === "invariant" && res.name === rule,
      `${name} without ${guard}: ${res.status === "invariant" ? `breaks ${res.name}` : res.status} (must break ${rule})`
    );
  }

  for (const kind of ["good", "bad"]) {
    const trace = path.join(here, "traces", `${name}.${kind}.jsonl`);

    const res = await run([
      "conform",
      "-trace",
      trace,
      "-config",
      realCfg,
      "-json",
      tla,
    ]);

    const want = kind === "good" ? "conforms" : "mismatch";

    say(
      res.status === want,
      `${name} conform ${kind}: ${res.status} (want ${want})`
    );
  }
}
// oxlint-enable eslint/no-await-in-loop

process.exit(failures.length > 0 ? 1 : 0);
