import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { $ } from "bun";
import { Schema } from "effect";

export const root = fileURLToPath(new URL("../", import.meta.url));

export type Env = Readonly<Record<string, string>>;

export const fail = (message: string): never => {
  throw new Error(message);
};

export const baseEnv = {
  HOME: process.env.HOME ?? "",
  PATH: process.env.PATH ?? "",
} satisfies Env;

export const readCommands = async (
  file: string,
  heading: string
): Promise<readonly string[]> => {
  const text = await Bun.file(path.join(root, file)).text();
  const section = text.split(`\n## ${heading}\n`)[1]?.split("\n## ")[0] ?? "";
  const block = section.split("```sh\n")[1]?.split("```")[0];

  return block === undefined
    ? fail(`${file} has no command block under "${heading}"`)
    : block.split("\n").filter((line) => line.trim() !== "");
};

export const runCommands = async (
  commands: readonly string[],
  env: Env
): Promise<void> => {
  const script = commands.join("\n");

  console.log(script);
  await $`bash -euo pipefail -c ${script}`.cwd(root).env(env);
};

export const request = async (
  origin: string,
  route: string,
  init?: { readonly body: unknown; readonly token?: string }
): Promise<Response> => {
  const headers = new Headers({ "content-type": "application/json", origin });

  if (init?.token !== undefined) {
    headers.set("authorization", `Bearer ${init.token}`);
  }

  return await fetch(`${origin}${route}`, {
    body: init === undefined ? null : JSON.stringify(init.body),
    headers,
    method: init === undefined ? "GET" : "POST",
  });
};

const read = async <S extends Schema.ConstraintDecoder<unknown>>(
  schema: S,
  label: string,
  response: Response
): Promise<S["Type"]> => {
  if (!response.ok) {
    fail(`${label} answered ${response.status}: ${await response.text()}`);
  }

  return Schema.decodeUnknownSync(schema)(await response.json());
};

const isHealthy = async (origin: string): Promise<boolean> => {
  try {
    const response = await request(origin, "/api/health");

    return response.ok;
  } catch {
    return false;
  }
};

export const waitForHealth = async (
  origin: string,
  deadline = Date.now() + 60_000
): Promise<void> => {
  if (await isHealthy(origin)) {
    return;
  }

  if (Date.now() > deadline) {
    fail(`${origin}/api/health did not answer within 60 seconds`);
  }

  await sleep(500);
  await waitForHealth(origin, deadline);
};

export const signUpAndCreateTask = async (
  origin: string,
  title: string
): Promise<void> => {
  const signUp = await request(origin, "/api/auth/sign-up/email", {
    body: {
      email: "doc-check@example.com",
      name: "Doc check",
      password: "doc-check-password",
    },
  });

  const token =
    signUp.headers.get("set-auth-token") ??
    fail(`Sign-up answered ${signUp.status} with no set-auth-token header`);

  await read(
    Schema.Struct({ id: Schema.String }),
    "Creating a task",
    await request(origin, "/api/tasks", {
      body: { priority: "normal", tag: "General", title },
      token,
    })
  );
};
