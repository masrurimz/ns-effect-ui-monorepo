import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { $ } from "bun";

import { coverage } from "./coverage.ts";
import type { Check, Entry } from "./coverage.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const src = path.join(root, "packages/verify/src");

const args = process.argv.slice(2);

const runIndex = args.indexOf("--run");

const run = runIndex === -1 ? "local" : (args[runIndex + 1] ?? "local");

const ids = args.filter(
  (arg, index) =>
    !arg.startsWith("--") && (runIndex === -1 || index !== runIndex + 1)
);

interface Row {
  readonly evidence: string;
  readonly name: string;
  readonly ok: boolean;
  readonly rule: string;
}

const exec = async (
  command: string,
  commandArgs: readonly string[],
  env: Readonly<Record<string, string>> = {}
) => {
  const result = await $`${command} ${commandArgs}`
    .cwd(root)
    .env({ ...process.env, ...env })
    .nothrow()
    .quiet();

  const output = `${result.stdout.toString()}${result.stderr.toString()}`;

  process.stdout.write(output);

  return { ok: result.exitCode === 0, output };
};

const lastMatch = (output: string, pattern: RegExp): string =>
  output
    .split("\n")
    .findLast((line) => pattern.test(line))
    ?.trim() ?? "no summary line";

const passCount = (output: string): number =>
  output.split("\n").filter((line) => line.startsWith("PASS ")).length;

const git = async (gitArgs: readonly string[]): Promise<string[]> => {
  const result = await $`git ${gitArgs}`.cwd(root).nothrow().quiet();

  return result.stdout
    .toString()
    .split("\n")
    .filter((line) => line !== "");
};

const changedFiles = async (): Promise<string[]> => {
  const [base = "HEAD"] = await git(["merge-base", "HEAD", "origin/main"]);

  return [
    ...new Set([
      ...(await git(["diff", "--name-only", base])),
      ...(await git(["ls-files", "--others", "--exclude-standard"])),
    ]),
  ];
};

const touches = (entry: Entry, files: readonly string[]): boolean =>
  files.some((file) =>
    entry.covers.some((glob) => path.matchesGlob(file, glob))
  );

const withNeeds = (wanted: ReadonlySet<string>): Entry[] => {
  const all = new Set(wanted);

  for (const entry of coverage.toReversed()) {
    if (all.has(entry.id) && entry.check.kind === "journey") {
      for (const need of entry.check.needs) {
        all.add(need);
      }
    }
  }

  return coverage.filter((entry) => all.has(entry.id));
};

const vitestLine = /Tests\s+\d+/u;

const runCheck = async (
  entry: Entry,
  check: Exclude<Check, { readonly kind: "journey" | "websweep" | "compiled" }>
): Promise<Row> => {
  const base = { name: entry.id, rule: entry.rule };

  if (check.kind === "model") {
    const model = await exec("bun", [path.join(src, "formal.ts"), check.model]);

    const witness = await exec("bun", ["run", "test", ...check.witness]);

    return {
      ...base,
      evidence: `${check.model}: ${passCount(model.output)} formal assertions pass. Witness: ${lastMatch(witness.output, vitestLine)}`,
      ok: model.ok && witness.ok,
    };
  }

  const tests = await exec("bun", ["run", "test", ...check.files]);

  return {
    ...base,
    evidence: lastMatch(tests.output, vitestLine),
    ok: tests.ok,
  };
};

const sweepFailures = (output: string): readonly string[] => {
  const lines = output.split("\n");

  const start = lines.findIndex((line) => line.trim() === "## Failures");

  if (start === -1) {
    return [];
  }

  return lines
    .slice(start + 1)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2))
    .filter((line) => line !== "None.");
};

const sweepEvidence = (output: string, ok: boolean): string => {
  const failures = sweepFailures(output);

  const shown = failures
    .slice(0, 3)
    .join("; ")
    .replaceAll("|", String.raw`\|`);

  const more = failures.length > 3 ? "; ..." : "";

  if (!ok && failures.length === 0) {
    return `artifacts/verify/websweep/report.md, ${lastMatch(output, /Result:/u)}`;
  }

  return `artifacts/verify/websweep/report.md, ${failures.length} failure(s)${shown === "" ? "" : `: ${shown}${more}`}`;
};

const runWebChecks = async (
  entries: readonly Entry[]
): Promise<readonly Row[]> => {
  const journeys = entries.filter((entry) => entry.check.kind === "journey");

  const sweeps = entries.filter((entry) => entry.check.kind === "websweep");

  const compiledEntries = entries.filter(
    (entry) => entry.check.kind === "compiled"
  );

  const rows: Row[] = [];

  if (journeys.length > 0 || sweeps.length > 0) {
    const up = await exec("bun", [path.join(src, "stack.ts"), "up", run]);

    if (up.ok) {
      for (const entry of journeys) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- journeys share one stack and later journeys need the earlier ones seeded
        const drive = await exec(
          "bun",
          [
            path.join(src, "drive.ts"),
            path.join(root, "packages/verify/journeys", `${entry.id}.json`),
            run,
          ],
          entry.check.kind === "journey" && entry.check.width !== undefined
            ? { VERIFY_WIDTH: String(entry.check.width) }
            : {}
        );

        rows.push({
          evidence: `artifacts/verify/${run}/${entry.id}/, ${lastMatch(drive.output, /^console errors/u)}`,
          name: entry.id,
          ok: drive.ok,
          rule: entry.rule,
        });
      }

      for (const entry of sweeps) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- the sweep shares the stack started above
        const sweep = await exec("bun", [path.join(src, "websweep.ts"), run]);

        rows.push({
          evidence: sweepEvidence(sweep.output, sweep.ok),
          name: entry.id,
          ok: sweep.ok,
          rule: entry.rule,
        });
      }

      await exec("bun", [path.join(src, "stack.ts"), "down", run]);
    } else {
      if (journeys.length > 0) {
        rows.push({
          evidence: `stack.ts up failed, see .verify/${run}/`,
          name: "stack",
          ok: false,
          rule: "The isolated web, API and Postgres stack starts.",
        });
      }

      for (const entry of sweeps) {
        rows.push({
          evidence: `stack.ts up failed, see .verify/${run}/`,
          name: entry.id,
          ok: false,
          rule: entry.rule,
        });
      }
    }
  }

  for (const entry of compiledEntries) {
    if (entry.check.kind !== "compiled") {
      continue;
    }

    // oxlint-disable-next-line eslint/no-await-in-loop -- the binary is rebuilt so a fresh checkout proves the current code, not a stale artifact
    const build = await exec("bun", ["run", "build:server"]);

    if (!build.ok) {
      rows.push({
        evidence:
          "bun run build:server failed before the compiled stack started",
        name: entry.id,
        ok: false,
        rule: entry.rule,
      });
      continue;
    }

    // oxlint-disable-next-line eslint/no-await-in-loop -- compiled checks run one at a time on their own stack
    const up = await exec("bun", [
      path.join(src, "stack.ts"),
      "up",
      run,
      "--compiled",
    ]);

    if (!up.ok) {
      rows.push({
        evidence: `stack.ts up --compiled failed, see .verify/${run}/`,
        name: entry.id,
        ok: false,
        rule: entry.rule,
      });
      continue;
    }

    let ok = true;
    const evidence: string[] = [];

    for (const journey of entry.check.journeys) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- journeys share one compiled stack and later journeys need the earlier ones seeded
      const drive = await exec("bun", [
        path.join(src, "drive.ts"),
        path.join(root, "packages/verify/journeys", `${journey}.json`),
        run,
      ]);

      evidence.push(
        `artifacts/verify/${run}/${journey}/, ${lastMatch(drive.output, /^console errors/u)}`
      );
      ok &&= drive.ok;
    }

    // oxlint-disable-next-line eslint/no-await-in-loop -- the compiled stack stops before the next entry starts its own
    await exec("bun", [path.join(src, "stack.ts"), "down", run]);

    rows.push({
      evidence: evidence.join(" "),
      name: entry.id,
      ok,
      rule: entry.rule,
    });
  }

  return rows;
};

const sourceFile = (file: string): boolean =>
  path.matchesGlob(file, "{apps,packages}/*/src/**") &&
  !file.startsWith("packages/ui-nativescript") &&
  !file.startsWith("packages/verify/");

if (args.includes("--list")) {
  for (const entry of coverage) {
    console.log(
      `${entry.id} (${entry.check.kind})\n  ${entry.rule}\n  covers ${entry.covers.join(", ")}`
    );
  }

  process.exit(0);
}

const unknown = ids.filter((id) => !coverage.some((entry) => entry.id === id));

if (unknown.length > 0) {
  console.error(
    `Unknown check ${unknown.join(", ")}. Run bun run proof --list to see the ids.`
  );
  process.exit(2);
}

interface Plan {
  readonly rows: readonly Row[];
  readonly scope: string;
  readonly selected: readonly Entry[];
  readonly uncovered: readonly string[] | undefined;
}

const journeysOnly = (): Entry[] =>
  coverage.filter((entry) => entry.check.kind === "journey");

const plan = async (): Promise<Plan> => {
  if (args.includes("--all")) {
    const gate = await exec("bun", ["run", "check"]);

    return {
      rows: [
        {
          evidence: `${lastMatch(gate.output, vitestLine)}. ${passCount(gate.output)} formal assertions pass.`,
          name: "gate",
          ok: gate.ok,
          rule: "Lint, format, tsc 7, formal models and every Vitest test pass.",
        },
      ],
      scope: "everything",
      selected: journeysOnly(),
      uncovered: undefined,
    };
  }

  if (args.includes("--journeys")) {
    return {
      rows: [],
      scope: "every journey",
      selected: journeysOnly(),
      uncovered: undefined,
    };
  }

  if (ids.length > 0) {
    return {
      rows: [],
      scope: ids.join(", "),
      selected: withNeeds(new Set(ids)),
      uncovered: undefined,
    };
  }

  const changed = await changedFiles();

  const lint = await exec("bun", ["run", "lint"]);

  const fmt = await exec("bun", ["run", "fmt"]);

  const types = await exec("bun", ["run", "typecheck"]);

  return {
    rows: [
      {
        evidence: `lint ${lint.ok ? "clean" : "failed"}, format ${fmt.ok ? "clean" : "failed"}, tsc 7 ${types.ok ? "clean" : "failed"}`,
        name: "static",
        ok: lint.ok && fmt.ok && types.ok,
        rule: "Lint, format and tsc 7 with Effect rules pass.",
      },
    ],
    scope: `${changed.length} files changed since origin/main`,
    selected: withNeeds(
      new Set(
        coverage
          .filter((entry) => touches(entry, changed))
          .map((entry) => entry.id)
      )
    ),
    uncovered: changed.filter(
      (file) =>
        sourceFile(file) && !coverage.some((entry) => touches(entry, [file]))
    ),
  };
};

const { scope, selected, uncovered, ...planned } = await plan();

const webChecks = selected.filter(
  (entry) =>
    entry.check.kind === "journey" ||
    entry.check.kind === "websweep" ||
    entry.check.kind === "compiled"
);

const rows: Row[] = [...planned.rows];

for (const entry of selected) {
  if (
    entry.check.kind === "journey" ||
    entry.check.kind === "websweep" ||
    entry.check.kind === "compiled"
  ) {
    continue;
  }

  // oxlint-disable-next-line eslint/no-await-in-loop -- checks run one at a time so their output stays in coverage order
  rows.push(await runCheck(entry, entry.check));
}

rows.push(...(webChecks.length > 0 ? await runWebChecks(webChecks) : []));

const [head = "unknown"] = await git(["rev-parse", "--short", "HEAD"]);

const statusLines = await git(["status", "--porcelain"]);

const tree = statusLines.length === 0 ? "clean" : "with uncommitted changes";

const passed = rows.every((row) => row.ok);

const coverageNote = (files: readonly string[] | undefined): string => {
  if (files === undefined) {
    return "Checks were chosen by hand, so changed files were not matched against the coverage list.";
  }

  if (files.length === 0) {
    return "Every changed source file is covered by a named check.";
  }

  return `Changed with no named check:\n\n${files.map((file) => `- \`${file}\``).join("\n")}`;
};

const report = [
  `# Proof ${run}`,
  "",
  `Commit \`${head}\`, tree ${tree}. Scope: ${scope}. Result: ${passed ? "PASS" : "FAIL"}.`,
  "",
  "| Check | Rule | Result | Evidence |",
  "| --- | --- | --- | --- |",
  ...rows.map(
    (row) =>
      `| ${row.name} | ${row.rule} | ${row.ok ? "PASS" : "FAIL"} | ${row.evidence} |`
  ),
  "",
  coverageNote(uncovered),
  "",
  "Not covered by any proof: native apps (CI builds only) and desktop hosts.",
  "",
].join("\n");

const reportDir = path.join(root, "artifacts/verify", run);

mkdirSync(reportDir, { recursive: true });

await Bun.write(path.join(reportDir, "report.md"), report);

console.log(`\n${report}\nReport: artifacts/verify/${run}/report.md`);

process.exit(passed ? 0 : 1);
