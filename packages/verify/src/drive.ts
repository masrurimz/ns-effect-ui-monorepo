import { appendFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { $ } from "bun";
import { Exit, Schema } from "effect";

import { coverage } from "./coverage.ts";
import { createAndroidDriver } from "./drivers/android.ts";
import { createWebDriver } from "./drivers/web.ts";
import { Step } from "./journey.ts";
import type { Driver, RunPorts, StepValue } from "./journey.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const StateSchema = Schema.Struct({
  apiPort: Schema.Int,
  container: Schema.String,
  mailPort: Schema.Int,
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

const MailpitListSchema = Schema.Struct({
  messages: Schema.optional(Schema.Array(Schema.Struct({ ID: Schema.String }))),
});

const MailpitMessageSchema = Schema.Struct({
  Created: Schema.optional(Schema.String),
  HTML: Schema.String,
  ID: Schema.String,
  Subject: Schema.optional(Schema.String),
  Text: Schema.String,
});

type MailpitMessage = typeof MailpitMessageSchema.Type;

const mailDetails = async (): Promise<readonly MailpitMessage[]> => {
  const listResponse = await fetch(
    `http://127.0.0.1:${state.mailPort}/api/v1/messages`
  );

  const listExit = Schema.decodeUnknownExit(MailpitListSchema)(
    await listResponse.json()
  );

  if (Exit.isFailure(listExit)) {
    return [];
  }

  const details = await Promise.all(
    (listExit.value.messages ?? []).map(async (entry) => {
      const detailResponse = await fetch(
        `http://127.0.0.1:${state.mailPort}/api/v1/message/${entry.ID}`
      );

      const detailExit = Schema.decodeUnknownExit(MailpitMessageSchema)(
        await detailResponse.json()
      );

      return Exit.isSuccess(detailExit) ? detailExit.value : undefined;
    })
  );

  return details.filter(
    (message): message is MailpitMessage => message !== undefined
  );
};

const findMailLink = async (needle: string): Promise<string | undefined> => {
  const details = await mailDetails();

  const escaped = needle.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const pattern = new RegExp(`https?://[^\\s"'<]+${escaped}[^\\s"'<]*`, "u");

  for (const message of details) {
    const haystack = `${message.Text}\n${message.HTML}`;
    const match = pattern.exec(haystack);

    if (match !== null) {
      const url = new URL(match[0]);

      return `${url.pathname}${url.search}`;
    }
  }

  return undefined;
};

const codeInMail = (message: MailpitMessage): string | undefined => {
  const subjectCode = /^(?<code>\d{6}) /u.exec(message.Subject ?? "");

  if (subjectCode?.groups?.code !== undefined) {
    return subjectCode.groups.code;
  }

  const textCode = /\b(?<code>\d{6})\b/u.exec(message.Text);

  return textCode?.groups?.code;
};

const newestCodeMail = (
  messages: readonly MailpitMessage[],
  needle: string,
  notBefore: number
): string | undefined => {
  const matching = messages.filter((message) => {
    const created = Date.parse(message.Created ?? "");

    return (
      (Number.isNaN(created) || created >= notBefore) &&
      `${message.Subject ?? ""}\n${message.Text}\n${message.HTML}`.includes(
        needle
      )
    );
  });

  const [newest] = matching.toSorted((a, b) =>
    (b.Created ?? "").localeCompare(a.Created ?? "")
  );

  return newest === undefined ? undefined : codeInMail(newest);
};

const findMailCode = async (
  needle: string,
  notBefore: number
): Promise<string | undefined> =>
  newestCodeMail(await mailDetails(), needle, notBefore);

const mailCodeTarget = async (
  needle: string,
  attempts: number,
  notBefore: number
): Promise<string> => {
  let found: string | undefined;

  try {
    found = await findMailCode(needle, notBefore);
  } catch {
    found = undefined;
  }

  if (found !== undefined) {
    return found;
  }

  if (attempts >= 60) {
    throw new Error(`no mail code containing ${needle} within 30s`);
  }

  await Bun.sleep(500);

  return await mailCodeTarget(needle, attempts + 1, notBefore);
};

const mailTarget = async (
  needle: string,
  attempts: number
): Promise<string> => {
  const found = await findMailLink(needle).catch(() => "");

  if (found !== undefined && found !== "") {
    return found;
  }

  if (attempts >= 60) {
    throw new Error(`no mail containing ${needle} within 30s`);
  }

  await Bun.sleep(500);

  return await mailTarget(needle, attempts + 1);
};

const sqlStep = async (query: string, equals: string): Promise<string> => {
  const value = await sqlValue(query);

  if (value !== equals) {
    throw new Error(`sql returned "${value}", want "${equals}"`);
  }

  return `sql "${value}"`;
};

const check = coverage.find((entry) => entry.id === journey)?.check;

if (check?.kind === "journey" && check.width !== undefined) {
  process.env.VERIFY_WIDTH ??= String(check.width);
}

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
      return await sqlStep(step.query, step.equals);
    }

    case "mail": {
      const target = await mailTarget(step.path, 0);

      await driver.goto(target);

      return `mail link ${target.split("?")[0]}`;
    }

    case "mailcode": {
      const code = await mailCodeTarget(step.path, 0, Date.now() - 2000);

      return await driver.mailCode(code);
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
