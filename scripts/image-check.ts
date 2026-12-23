import { existsSync } from "node:fs";
import path from "node:path";

import { $ } from "bun";

import {
  baseEnv,
  fail,
  readCommands,
  request,
  root,
  runCommands,
  signUpAndCreateTask,
  waitForHealth,
} from "./doc-check.ts";

const origin = "http://localhost:43800";

const title = "Deployed task";

const env = {
  ...baseEnv,
  APP_DATABASE_PASSWORD: "image-check-app",
  APP_PORT: "43800",
  BETTER_AUTH_SECRET: "image-check-secret-0123456789abcdef0123456789",
  BETTER_AUTH_URL: origin,
  COMPOSE_PROJECT_NAME: "image-check",
  MAIL_TRANSPORT: "log",
  POSTGRES_PASSWORD: "image-check-owner",
};

const compose = ["docker", "compose", "-f", "docker-compose.prod.yml"];

const psql = async (statement: string): Promise<string> => {
  const rows =
    await $`${compose} exec -T db psql -U postgres -d app -Atc ${statement}`
      .cwd(root)
      .env(env)
      .text();

  return rows.trim();
};

const guessPassword = async (): Promise<number> => {
  const response = await request(origin, "/api/auth/sign-in/email", {
    body: { email: "doc-check@example.com", password: "wrong-password" },
  });

  return response.status;
};

if (existsSync(path.join(root, "backup.dump"))) {
  fail("This check writes backup.dump. Move the existing file first.");
}

try {
  await runCommands(await readCommands("docs/deploy.md", "Start it"), env);
  await waitForHealth(origin);

  const page = await fetch(`${origin}/tasks/new`, {
    headers: { accept: "text/html" },
  });

  const html = await page.text();

  if (!html.includes('<div id="app"')) {
    fail(`The deep link /tasks/new answered ${page.status} without the app`);
  }

  await signUpAndCreateTask(origin, title);

  const guesses = [
    await guessPassword(),
    await guessPassword(),
    await guessPassword(),
    await guessPassword(),
  ];

  if (guesses.at(-1) !== 429) {
    fail(`Four wrong passwords answered ${guesses.join(", ")}, want a 429`);
  }

  await runCommands(await readCommands("docs/deploy.md", "Back up"), env);
  await psql("DELETE FROM tasks");
  await runCommands(await readCommands("docs/deploy.md", "Restore"), env);
  await waitForHealth(origin);

  const restored = await psql("SELECT title FROM tasks");

  if (restored !== title) {
    fail(`After a restore the tasks read "${restored}"`);
  }

  console.log("VERIFIED deploy guide: start, sign-up, rate limit, restore");
} finally {
  await $`${compose} logs --tail 20 app migrate`.cwd(root).env(env).nothrow();
  await $`${compose} down -v`.cwd(root).env(env).nothrow().quiet();
  await $`rm -f backup.dump`.cwd(root);
}
