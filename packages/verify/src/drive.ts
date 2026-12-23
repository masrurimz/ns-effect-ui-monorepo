import { appendFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { $ } from "bun";
import { Exit, Schema } from "effect";

import { createAndroidDriver } from "./drivers/android.ts";
import { createWebDriver } from "./drivers/web.ts";
import { Step } from "./journey.ts";
import type { Driver, RunPorts, StepValue } from "./journey.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const StateSchema = Schema.Struct({
  apiPort: Schema.Int,
  container: Schema.String,
  webPort: Schema.Int,
});

const decodeSteps = Schema.decodeUnknownExit(
  Schema.fromJsonString(Schema.Array(Step))
);

const decodeState = Schema.decodeUnknownExit(
  Schema.fromJsonString(StateSchema)
);

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const drivers = {
  android: createAndroidDriver,
  web: createWebDriver,
} satisfies Record<string, (ports: RunPorts) => Promise<Driver>>;

const isPlatform = (value: string): value is keyof typeof drivers =>
  Object.hasOwn(drivers, value);

const [journeyFile = "", runArg, platformArg] = process.argv.slice(2);

const run = runArg ?? process.env.VERIFY_RUN ?? "local";

const platform = platformArg ?? "web";

if (journeyFile === "") {
  fail(
    "Usage: bun packages/verify/src/drive.ts <journey.json> [run] [platform]"
  );
}

const createDriver = isPlatform(platform)
  ? drivers[platform]
  : fail(
      `Unknown platform "${platform}". Usage: bun packages/verify/src/drive.ts <journey.json> [run] [platform]`
    );

const stateFile = path.join(root, ".verify", run, "state.json");

const stateExit = existsSync(stateFile)
  ? decodeState(await Bun.file(stateFile).text())
  : undefined;

const state =
  stateExit !== undefined && Exit.isSuccess(stateExit)
    ? stateExit.value
    : fail(`No healthy run "${run}". Run stack.ts up ${run} first.`);

const stepsExit = decodeSteps(await Bun.file(journeyFile).text());

const steps = Exit.isSuccess(stepsExit)
  ? stepsExit.value
  : fail(`Invalid journey ${journeyFile}: ${String(stepsExit.cause)}`);

const journey = path.basename(journeyFile, ".json");

const evidence = path.join(root, "artifacts", "verify", run, journey);

rmSync(evidence, { force: true, recursive: true });

mkdirSync(evidence, { recursive: true });

const logFile = path.join(evidence, "steps.log");

const log = (line: string): void => {
  console.log(line);
  appendFileSync(logFile, `${line}\n`);
};

const describe = (step: StepValue): string => JSON.stringify(step);

const sqlValue = async (query: string): Promise<string> => {
  const result =
    await $`docker exec ${state.container} psql -U postgres -d app -tAc ${query}`
      .nothrow()
      .quiet();

  return result.stdout.toString().trim();
};

const base = `http://127.0.0.1:${state.webPort}`;

const driver = await createDriver(state);

const perform = async (step: StepValue): Promise<string> => {
  switch (step.do) {
    case "goto": {
      await driver.goto(step.path);

      return "ok";
    }

    case "back": {
      return await driver.back();
    }

    case "dismiss": {
      return await driver.dismiss();
    }

    case "foreground": {
      return await driver.foreground();
    }

    case "expectComposerDialog": {
      return await driver.expectComposerDialog();
    }

    case "url": {
      return await driver.url(step.path);
    }

    case "reload": {
      await driver.reload();

      return "ok";
    }

    case "click": {
      await driver.click(step);

      return "ok";
    }

    case "fill": {
      await driver.fill(step, step.value);

      return "ok";
    }

    case "expect": {
      if (step.gone === true) {
        await driver.expectGone(step);

        return "gone";
      }

      return await driver.expect(step, step.has);
    }

    case "expectFullWidth": {
      return await driver.expectFullWidth(step);
    }

    case "expectMinHeight": {
      return await driver.expectMinHeight(step, step.dp);
    }

    case "expectThumbInside": {
      return await driver.expectThumbInside(step);
    }

    case "expectCentered": {
      return await driver.expectCentered(step);
    }

    case "expectCalendarColumns": {
      return await driver.expectCalendarColumns();
    }

    case "sql": {
      const value = await sqlValue(step.query);

      if (value !== step.equals) {
        throw new Error(`sql returned "${value}", want "${step.equals}"`);
      }

      return `sql "${value}"`;
    }

    case "shot": {
      await driver.shot(path.join(evidence, `${step.name}.png`));

      return `saved ${step.name}.png`;
    }

    default: {
      return fail(`Unknown step ${describe(step)}`);
    }
  }
};

const runFrom = async (index: number): Promise<boolean> => {
  const step = steps[index];

  if (step === undefined) {
    return true;
  }

  const number = String(index + 1).padStart(2, "0");

  try {
    log(`PASS ${number} ${describe(step)} -> ${await perform(step)}`);
  } catch (error) {
    log(`FAIL ${number} ${describe(step)} -> ${String(error)}`);

    await driver.shot(path.join(evidence, `failed-${number}.png`));

    return false;
  }

  return await runFrom(index + 1);
};

log(`journey ${journey} run=${run} url=${base}`);

const passed = await runFrom(0);

const consoleErrors = await driver.errors();

log(`console errors: ${consoleErrors.length}`);

for (const message of consoleErrors) {
  log(`  ${message}`);
}

await driver.close();

log(`${passed ? "VERIFIED" : "FAILED"} ${journey}. Evidence: ${evidence}`);

process.exit(passed ? 0 : 1);
