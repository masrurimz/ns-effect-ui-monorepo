import { existsSync } from "node:fs";
import path from "node:path";

import { $ } from "bun";

import {
  baseEnv,
  fail,
  readCommands,
  root,
  runCommands,
  signUpAndCreateTask,
  waitForHealth,
} from "./doc-check.ts";

const webOrigin = "http://localhost:5173";

const title = "Quick start task";

const env = { ...baseEnv, COMPOSE_PROJECT_NAME: "quickstart-check" };

const commands = await readCommands("README.md", "Get started");

const serve = commands.at(-1);

if (serve !== "bun run dev") {
  fail(`The last Get started command is "${serve}", want "bun run dev"`);
}

if (existsSync(path.join(root, ".env"))) {
  fail("This check creates .env. Run it in a clean checkout.");
}

const storedTitles = async (): Promise<string> => {
  const rows =
    await $`docker compose exec -T db psql -U postgres -d app -Atc ${"SELECT title FROM tasks"}`
      .cwd(root)
      .env(env)
      .text();

  return rows.trim();
};

try {
  await runCommands(commands.slice(0, -1), env);

  const app = Bun.spawn(["bun", "--no-orphans", "run", "dev"], {
    cwd: root,
    env,
    stderr: "inherit",
    stdout: "inherit",
  });

  try {
    await waitForHealth(webOrigin);
    await signUpAndCreateTask(webOrigin, title);
  } finally {
    app.kill();
    await app.exited;
  }

  await $`docker compose down`.cwd(root).env(env).quiet();
  await $`docker compose up -d --wait db`.cwd(root).env(env).quiet();

  const stored = await storedTitles();

  if (stored !== title) {
    fail(`After a database restart the tasks read "${stored}"`);
  }

  console.log("VERIFIED Get started: sign-up, a task, a database restart");
} finally {
  await $`docker compose down -v`.cwd(root).env(env).nothrow().quiet();
  await $`rm -f .env`.cwd(root);
}
