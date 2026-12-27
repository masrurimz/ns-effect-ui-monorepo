import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, openSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { $ } from "bun";
import { Exit, Schema } from "effect";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const StateSchema = Schema.Struct({
  apiPid: Schema.Int,
  apiPort: Schema.Int,
  container: Schema.String,
  dbPort: Schema.Int,
  mailContainer: Schema.String,
  mailPort: Schema.Int,
  smtpPort: Schema.Int,
  webPid: Schema.Int,
  webPort: Schema.Int,
});

type State = typeof StateSchema.Type;

const decodeState = Schema.decodeUnknownExit(
  Schema.fromJsonString(StateSchema)
);

const [command = ""] = process.argv.slice(2);

const compiled = process.argv.includes("--compiled");

const run =
  process.argv.slice(3).find((arg) => !arg.startsWith("--")) ??
  process.env["VERIFY_RUN"] ??
  "local";

const runDir = path.join(root, ".verify", run);

const stateFile = path.join(runDir, "state.json");

const appPassword = "verify-app";

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const AddressSchema = Schema.Struct({ port: Schema.Int });

const freePort = async (): Promise<number> => {
  const server = createServer().listen(0, "127.0.0.1");

  await once(server, "listening");

  const { port } = Schema.decodeUnknownSync(AddressSchema)(server.address());

  server.close();

  return port;
};

const until = async (
  label: string,
  probe: () => Promise<boolean> | boolean,
  deadline: number
): Promise<void> => {
  if (await probe()) {
    return;
  }

  if (Date.now() > deadline) {
    fail(`${label} not ready in time. Logs: ${runDir}`);
  }

  await sleep(500);

  await until(label, probe, deadline);
};

const within = (seconds: number): number => Date.now() + seconds * 1000;

const fetchOk = async (url: string, needle: string): Promise<boolean> => {
  try {
    const response = await fetch(url);
    const text = await response.text();

    return response.ok && text.includes(needle);
  } catch {
    return false;
  }
};

const readState = async (): Promise<State> => {
  if (!existsSync(stateFile)) {
    return fail(
      `No run "${run}". Start one with: bun ${process.argv[1]} up ${run}`
    );
  }

  const decoded = decodeState(await Bun.file(stateFile).text());

  return Exit.isSuccess(decoded)
    ? decoded.value
    : fail(`Unreadable ${stateFile}`);
};

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
};

const startDetached = (
  name: string,
  args: readonly string[],
  cwd: string,
  env: Readonly<Record<string, string>>
): number => {
  const log = openSync(path.join(runDir, `${name}.log`), "a");

  const child = spawn(args[0] ?? "", args.slice(1), {
    cwd,
    detached: true,
    env: { ...process.env, ...env },
    stdio: ["ignore", log, log],
  });

  child.unref();

  return child.pid ?? fail(`${name} did not start`);
};

const up = async (): Promise<void> => {
  if (existsSync(stateFile)) {
    fail(
      `Run "${run}" exists. Stop it first: bun ${process.argv[1]} down ${run}`
    );
  }

  const serverBin =
    process.env["VERIFY_SERVER_BIN"] ?? path.join(root, "dist", "ns-server");

  if (compiled && !existsSync(serverBin)) {
    fail(
      `Compiled server not found at ${serverBin}. Run bun run build:server first.`
    );
  }

  mkdirSync(runDir, { recursive: true });

  const dbPort = await freePort();
  const apiPort = await freePort();
  const webPort = compiled ? apiPort : await freePort();
  const mailPort = await freePort();
  const smtpPort = await freePort();
  const container = `ns-verify-${run}`;
  const mailContainer = `${container}-mail`;

  const docker =
    await $`docker run -d --rm --name ${container} -e POSTGRES_DB=app -e POSTGRES_PASSWORD=postgres -e POSTGRES_USER=postgres -p ${`127.0.0.1:${dbPort}:5432`} --tmpfs /var/lib/postgresql/data postgres:17-alpine`
      .nothrow()
      .quiet();

  if (docker.exitCode !== 0) {
    fail(`docker run failed: ${docker.stderr.toString()}`);
  }

  const mailpit =
    await $`docker run -d --rm --name ${mailContainer} -p ${`127.0.0.1:${smtpPort}:1025`} -p ${`127.0.0.1:${mailPort}:8025`} axllent/mailpit`
      .nothrow()
      .quiet();

  if (mailpit.exitCode !== 0) {
    fail(`docker run mailpit failed: ${mailpit.stderr.toString()}`);
  }

  const ownerUrl = `postgres://postgres:postgres@127.0.0.1:${dbPort}/app`;

  await until(
    "postgres migration",
    async () => {
      const migrated = await $`bun run db:migrate`
        .cwd(root)
        .env({
          ...process.env,
          APP_DATABASE_PASSWORD: appPassword,
          DATABASE_MIGRATE_URL: ownerUrl,
        })
        .nothrow()
        .quiet();

      return migrated.exitCode === 0;
    },
    within(60)
  );

  const apiOrigin = `http://127.0.0.1:${apiPort}`;
  const webOrigin = `http://127.0.0.1:${webPort}`;

  const mailEnv = {
    MAIL_FROM: "noreply@example.com",
    MAIL_TRANSPORT: "smtp",
    SMTP_URL: `smtp://127.0.0.1:${smtpPort}`,
  };

  const apiPid = compiled
    ? startDetached("api", [serverBin], root, {
        ...mailEnv,
        BETTER_AUTH_SECRET: "verify-secret-0123456789abcdef0123456789",
        BETTER_AUTH_TRUSTED_ORIGINS: webOrigin,
        BETTER_AUTH_URL: webOrigin,
        DATABASE_URL: `postgres://ns_app:${appPassword}@127.0.0.1:${dbPort}/app`,
        PORT: String(apiPort),
      })
    : startDetached(
        "api",
        ["bun", "run", "src/main.ts"],
        path.join(root, "apps/api"),
        {
          ...mailEnv,
          BETTER_AUTH_SECRET: "verify-secret-0123456789abcdef0123456789",
          BETTER_AUTH_TRUSTED_ORIGINS: webOrigin,
          BETTER_AUTH_URL: webOrigin,
          DATABASE_URL: `postgres://ns_app:${appPassword}@127.0.0.1:${dbPort}/app`,
          PORT: String(apiPort),
        }
      );

  const webPid = compiled
    ? apiPid
    : startDetached(
        "web",
        [
          "bun",
          "x",
          "vite",
          "--host",
          "127.0.0.1",
          "--port",
          String(webPort),
          "--strictPort",
        ],
        path.join(root, "apps/web"),
        { API_BASE_URL: apiOrigin }
      );

  const state: State = {
    apiPid,
    apiPort,
    container,
    dbPort,
    mailContainer,
    mailPort,
    smtpPort,
    webPid,
    webPort,
  };

  await Bun.write(stateFile, JSON.stringify(state, null, 2));

  await until(
    "api",
    () => fetchOk(`${apiOrigin}/api/health`, '"ok"'),
    within(60)
  );
  await until("web", () => fetchOk(webOrigin, 'id="app"'), within(60));

  if (!compiled) {
    await until(
      "web proxy",
      () => fetchOk(`${webOrigin}/api/health`, '"ok"'),
      within(30)
    );
  }

  console.log(
    `READY ${webOrigin} api=${apiOrigin} db=${dbPort} mail=${mailPort} run=${run}`
  );
};

const doctor = async (): Promise<void> => {
  const state = await readState();

  const inspected =
    await $`docker inspect -f "{{.State.Running}}" ${state.container}`
      .nothrow()
      .quiet();

  const container = inspected.stdout.toString().trim();

  const checks = [
    ["postgres container running", container === "true"],
    ["api process alive", alive(state.apiPid)],
    ["web process alive", alive(state.webPid)],
    [
      "api /api/health ok",
      await fetchOk(`http://127.0.0.1:${state.apiPort}/api/health`, '"ok"'),
    ],
    [
      "web serves the app shell",
      await fetchOk(`http://127.0.0.1:${state.webPort}`, 'id="app"'),
    ],
    [
      "web proxies /api to this api",
      await fetchOk(`http://127.0.0.1:${state.webPort}/api/health`, '"ok"'),
    ],
  ] as const;

  for (const [label, ok] of checks) {
    console.log(`${ok ? "OK  " : "FAIL"} ${label}`);
  }

  console.log(`URL http://127.0.0.1:${state.webPort} run=${run}`);

  if (checks.some(([, ok]) => !ok)) {
    process.exit(1);
  }
};

const stopGroup = (pid: number): void => {
  if (alive(pid)) {
    process.kill(-pid, "SIGTERM");
  }
};

const down = async (): Promise<void> => {
  const state = await readState();

  if (state.webPid !== state.apiPid) {
    stopGroup(state.webPid);
  }

  stopGroup(state.apiPid);
  await $`docker rm -f ${state.container} ${state.mailContainer}`
    .nothrow()
    .quiet();
  rmSync(runDir, { force: true, recursive: true });

  console.log(`STOPPED run=${run}`);
};

if (command === "up") {
  await up();
} else if (command === "doctor") {
  await doctor();
} else if (command === "down") {
  await down();
} else {
  fail(
    "Usage: bun packages/verify/src/stack.ts up|doctor|down [run] [--compiled]"
  );
}
