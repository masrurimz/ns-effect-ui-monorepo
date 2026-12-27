import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

import { Schema } from "effect";

import { instrumentSource, root } from "./mutants/instrument.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    jobs: { default: "1", type: "string" },
    lines: { type: "string" },
    only: { type: "string" },
  },
});

const [source, ...tests] = positionals;

if (source === undefined || tests.length === 0) {
  console.error(
    "Usage: bun run mutants <source> <test file or folder>... [--jobs 1] [--lines 10-40] [--only 3,7]"
  );
  process.exit(2);
}

const ReachSchema = Schema.fromJsonString(
  Schema.Struct({ file: Schema.String, reached: Schema.Array(Schema.Number) })
);

const runTests = async (
  files: readonly string[],
  env: Readonly<Record<string, string>>,
  limitMs = 600_000
) => {
  const run = Bun.spawn(
    [
      "bun",
      "--bun",
      "vitest",
      "run",
      "--root",
      root,
      "--config",
      path.join(import.meta.dir, "mutants/vitest.config.ts"),
      "--maxWorkers=2",
      "--bail=1",
      ...files,
    ],
    {
      cwd: root,
      env: { ...process.env, ...env, MUTANTS_SOURCE: source },
      killSignal: "SIGKILL",
      stderr: "pipe",
      stdout: "pipe",
      timeout: limitMs,
    }
  );

  const [out, err] = await Promise.all([
    new Response(run.stdout).text(),
    new Response(run.stderr).text(),
    run.exited,
  ]);

  return { code: run.exitCode, text: Bun.stripANSI(`${out}\n${err}`) };
};

const reachDir = mkdtempSync(path.join(tmpdir(), "mutants-"));

const startedAt = performance.now();

const baseline = await runTests(tests, { MUTANTS_REACH: reachDir });

if (baseline.code !== 0) {
  console.error(baseline.text);
  console.error("The tests fail before any mutant is active.");
  process.exit(1);
}

const baselineMs = performance.now() - startedAt;

const limitMs = Math.max(30_000, Math.ceil(5 * baselineMs));

const reaches = readdirSync(reachDir).map((name) =>
  Schema.decodeSync(ReachSchema)(
    readFileSync(path.join(reachDir, name), "utf-8")
  )
);

rmSync(reachDir, { recursive: true });

const only = values.only?.split(",").map(Number);

const [firstLine = 0, lastLine = Infinity] =
  values.lines?.split("-").map(Number) ?? [];

const queue = instrumentSource(source).mutants.filter(
  (mutant) =>
    mutant.line >= firstLine &&
    mutant.line <= lastLine &&
    (only === undefined || only.includes(mutant.number))
);

const total = queue.length;

const counts = { killed: 0, survived: 0, timeout: 0, unreached: 0 };

const judge = async (mutant: number) => {
  const files = reaches.flatMap(({ file, reached }) =>
    reached.includes(mutant) ? [path.relative(root, file)] : []
  );

  if (files.length === 0) {
    return { by: "", verdict: "unreached" } as const;
  }

  const run = await runTests(
    files,
    { MUTANTS_ACTIVE: String(mutant) },
    limitMs
  );

  if (run.code === 0) {
    return { by: "", verdict: "survived" } as const;
  }

  const failure = /^\s*FAIL\s+(?<name>.+)$/mu.exec(run.text)?.groups?.["name"];

  return failure === undefined
    ? ({ by: run.text.slice(-300), verdict: "timeout" } as const)
    : ({ by: failure, verdict: "killed" } as const);
};

const oneLine = (text: string) => text.replaceAll(/\s+/gu, " ").slice(0, 100);

const work = async (): Promise<void> => {
  const mutant = queue.shift();

  if (mutant === undefined) {
    return;
  }

  const { by, verdict } = await judge(mutant.number);
  counts[verdict] += 1;

  console.log(
    [
      verdict,
      `${source}:${mutant.line}`,
      `M${mutant.number}`,
      `${oneLine(mutant.original)} -> ${oneLine(mutant.replacement) || "(removed)"}`,
      oneLine(by),
    ].join("\t")
  );

  await work();
};

console.log(
  `${total} mutants, tests pass unmutated in ${Math.round(baselineMs / 1000)} s`
);

await Promise.all(Array.from({ length: Number(values.jobs) }, work));

console.log(
  Object.entries(counts)
    .map(([verdict, count]) => `${count} ${verdict}`)
    .join(", ")
);
