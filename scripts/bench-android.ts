import { BunRuntime, BunServices } from "@effect/platform-bun";
import {
  Console,
  Effect,
  FileSystem,
  Option,
  Schedule,
  Schema,
  Stream,
} from "effect";
import { Command, Flag } from "effect/cli";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import type { Scope } from "effect/Scope";

import {
  MetricSchema,
  parseChecks,
  parseLogcat,
  parsePssMb,
  parseStartTime,
  summarize,
} from "./bench-parse.ts";
import type { BenchResult, Metric, ModeResult } from "./bench-parse.ts";

const PACKAGE_NAME = "org.nativescript.effectui";

const ACTIVITY = "com.tns.NativeScriptActivity";

const MODES = ["rows", "list", "update", "vlist", "vdash"] as const;

type BenchMode = (typeof MODES)[number];

interface Expected {
  readonly checks: readonly string[];
  readonly metrics: readonly (readonly [Metric, number])[];
}

const expected: Record<BenchMode, Expected> = {
  list: { checks: [], metrics: [["M2v", 1]] },
  rows: { checks: [], metrics: [["M2", 1]] },
  update: { checks: [], metrics: [["M3", 20]] },
  vdash: {
    checks: [
      "grid-lanes",
      "grid-windowed",
      "dashboard-jump",
      "content-before-keeps-row",
      "sticky-mounted",
    ],
    metrics: [["M7", 1]],
  },
  vlist: {
    checks: ["first-window", "prepend-keeps-row", "windowed"],
    metrics: [
      ["M2k", 1],
      ["M4", 20],
      ["M6", 1],
    ],
  },
};

interface Options {
  readonly apk: string | undefined;
  readonly runs: number;
  readonly out: string;
  readonly serial: string | undefined;
}

class BenchError extends Schema.TaggedError<
  BenchError,
  { readonly brand: unique symbol }
>()("BenchError", {
  message: Schema.String,
}) {}

const adb: (
  options: Options,
  args: readonly string[],
  allowFailure?: boolean
) => Effect.Effect<
  string,
  BenchError,
  ChildProcessSpawner.ChildProcessSpawner
> = Effect.fn("bench.adb")(function* adb(
  options: Options,
  args: readonly string[],
  allowFailure = false
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const fullArgs =
    options.serial === undefined ? args : ["-s", options.serial, ...args];

  const run: Effect.Effect<
    { readonly exitCode: number; readonly output: string },
    BenchError,
    Scope
  > = Effect.gen(function* run() {
    const handle = yield* spawner.spawn(ChildProcess.make("adb", fullArgs));
    const output = yield* handle.all.pipe(Stream.decodeText(), Stream.mkString);
    const exitCode = yield* handle.exitCode;

    return { exitCode, output };
  }).pipe(
    Effect.mapError(
      () =>
        new BenchError({
          message: `adb ${args.join(" ")} could not run`,
        })
    )
  );

  const { exitCode, output } = yield* Effect.scoped(run);

  if (!allowFailure && exitCode !== 0) {
    return yield* new BenchError({
      message: `adb ${args.join(" ")} failed: ${output.trim() || "no output"}`,
    });
  }

  return output;
});

const chooseDevice: (
  options: Options
) => Effect.Effect<
  string,
  BenchError,
  ChildProcessSpawner.ChildProcessSpawner
> = Effect.fn("bench.chooseDevice")(function* chooseDevice(options: Options) {
  if (options.serial !== undefined) {
    yield* adb(options, ["shell", "echo", "ok"], true);

    return options.serial;
  }

  const output = yield* adb(options, ["devices"]);

  const devices = output
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(/\s+/u))
    .filter(
      (parts): parts is [string, string] =>
        parts[0] !== undefined && parts[1] === "device"
    )
    .map((parts) => parts[0]);

  const [serial] = devices;

  if (serial === undefined) {
    return yield* new BenchError({
      message:
        "No ADB device or emulator is available. Start an emulator or connect a device, then rerun the bench.",
    });
  }

  if (devices.length > 1) {
    return yield* new BenchError({
      message: `More than one ADB device is available (${devices.join(", ")}). Rerun with --serial <id>.`,
    });
  }

  return serial;
});

const waitForResults: (
  options: Options,
  mode: BenchMode
) => Effect.Effect<
  BenchResult[],
  BenchError,
  ChildProcessSpawner.ChildProcessSpawner
> = Effect.fn("bench.waitForResults")(function* waitForResults(
  options: Options,
  mode: BenchMode
) {
  const { checks, metrics } = expected[mode];
  let found: BenchResult[] | undefined;
  let failed: readonly string[] = [];

  yield* Effect.repeat(
    Effect.gen(function* poll() {
      const logcat = yield* adb(options, ["logcat", "-d"]);
      const results = parseLogcat(logcat);
      const reported = parseChecks(logcat);

      failed = reported.filter((check) => !check.ok).map((check) => check.name);

      const complete =
        metrics.every(
          ([metric, count]) =>
            results.filter((result) => result.metric === metric).length >= count
        ) &&
        checks.every((name) => reported.some((check) => check.name === name));

      if (complete) {
        found = metrics.flatMap(([metric, count]) =>
          results.filter((result) => result.metric === metric).slice(-count)
        );
      }
    }),
    Schedule.spaced("250 millis").pipe(
      Schedule.while(() => found === undefined && failed.length === 0),
      Schedule.upTo({ times: 240 })
    )
  );

  if (failed.length > 0) {
    return yield* new BenchError({
      message: `Bench mode ${mode} failed checks: ${failed.join(", ")}`,
    });
  }

  if (found === undefined) {
    return yield* new BenchError({
      message: `Bench mode ${mode} did not report ${[...metrics.map(([metric, count]) => `${count} ${metric}`), ...checks].join(", ")} in logcat`,
    });
  }

  return found;
});

const ensureAppInstalled: (
  options: Options
) => Effect.Effect<void, BenchError, ChildProcessSpawner.ChildProcessSpawner> =
  Effect.fn("bench.ensureAppInstalled")(function* ensureAppInstalled(
    options: Options
  ) {
    const output = yield* adb(options, ["shell", "pm", "path", PACKAGE_NAME]);

    if (
      output.trim() === "" ||
      output.includes("No such") ||
      !output.includes(PACKAGE_NAME)
    ) {
      return yield* new BenchError({
        message: `Android app ${PACKAGE_NAME} is not installed. Build an APK in CI and run: bun scripts/bench-android.ts --apk <apk>`,
      });
    }

    return yield* Effect.void;
  });

const runOnce: (
  options: Options,
  mode: BenchMode,
  run: number
) => Effect.Effect<
  ModeResult[],
  BenchError,
  ChildProcessSpawner.ChildProcessSpawner
> = Effect.fn("bench.runOnce")(function* runOnce(
  options: Options,
  mode: BenchMode,
  run: number
) {
  yield* adb(options, ["shell", "am", "force-stop", PACKAGE_NAME], true);
  yield* adb(options, ["logcat", "-c"], true);

  const startOutput = yield* adb(options, [
    "shell",
    "am",
    "start",
    "-W",
    "-n",
    `${PACKAGE_NAME}/${ACTIVITY}`,
    "-e",
    "benchMode",
    mode,
  ]);

  if (startOutput.includes("Error:")) {
    return yield* new BenchError({
      message: `am start failed for ${mode}: ${startOutput.trim()}`,
    });
  }

  const results = yield* waitForResults(options, mode);

  const meminfo = yield* adb(options, [
    "shell",
    "dumpsys",
    "meminfo",
    PACKAGE_NAME,
  ]);

  const measured: BenchResult[] = [
    { metric: "M1", run, unit: "ms", value: parseStartTime(startOutput) },
    ...results.map((result) => ({ ...result, run })),
    { metric: "M5", run, unit: "MB", value: parsePssMb(meminfo) },
  ];

  return measured.map((result) => ({ ...result, mode }));
});

const bench = Command.make(
  "bench-android",
  {
    apk: Flag.String("apk").pipe(
      Flag.withDescription("Install this APK before benchmarking"),
      Flag.optional
    ),
    out: Flag.String("out").pipe(
      Flag.withDescription("Where to write the summary JSON"),
      Flag.withDefault("bench.json")
    ),
    runs: Flag.String("runs").pipe(
      Flag.withDescription("Benchmark runs per mode"),
      Flag.withDefault("5"),
      Flag.withSchema(
        Schema.FiniteFromString.pipe(
          Schema.check(Schema.isInt(), Schema.isGreaterThan(0))
        )
      )
    ),
    serial: Flag.String("serial").pipe(
      Flag.withDescription("adb device or emulator serial"),
      Flag.optional
    ),
  },
  Effect.fn(function* bench(input) {
    const options: Options = {
      apk: Option.getOrUndefined(input.apk),
      out: input.out,
      runs: input.runs,
      serial: Option.getOrUndefined(input.serial),
    };

    const chosenSerial = yield* chooseDevice(options);
    const active: Options = { ...options, serial: chosenSerial };

    if (active.apk === undefined) {
      yield* ensureAppInstalled(active);
    } else {
      const { apk } = active;

      yield* adb(active, ["install", "-r", apk]).pipe(
        Effect.catchIf(
          (error) =>
            error.message.includes("INSTALL_FAILED_UPDATE_INCOMPATIBLE"),
          () =>
            adb(active, ["uninstall", PACKAGE_NAME]).pipe(
              Effect.andThen(adb(active, ["install", apk]))
            )
        )
      );
    }

    const all: ModeResult[] = [];

    for (const mode of MODES) {
      for (let run = 1; run <= active.runs; run += 1) {
        all.push(...(yield* runOnce(active, mode, run)));
      }
    }

    const summary = summarize(all);
    const missing = MetricSchema.literals.filter((metric) => !summary[metric]);

    if (missing.length > 0) {
      return yield* new BenchError({
        message: `Bench did not collect all metrics. Missing: ${missing.join(", ")}`,
      });
    }

    const fs = yield* FileSystem.FileSystem;

    yield* fs.writeFileString(
      active.out,
      `${JSON.stringify(summary, null, 2)}\n`
    );
    yield* Console.log(`Wrote ${active.out}`);

    return yield* Effect.void;
  })
).pipe(
  Command.withDescription(
    "Measure Android cold start, list scroll, row layout, update and PSS metrics."
  ),
  Command.withExamples([
    {
      command: "bun scripts/bench-android.ts --apk apps/mobile/build.apk",
      description: "Install an APK and run 5 benchmark rounds per mode",
    },
    {
      command: "bun scripts/bench-android.ts --serial emulator-5554 --runs 3",
      description: "Benchmark 3 rounds on a specific emulator",
    },
  ])
);

BunRuntime.runMain(
  bench.pipe(
    Command.run({ version: "0.1.0" }),
    Effect.provide(BunServices.layer)
  )
);
