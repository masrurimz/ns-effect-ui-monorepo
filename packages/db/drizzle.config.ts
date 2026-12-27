import { defineConfig } from "drizzle-kit";

const databaseUrl = process.env["DATABASE_URL"];

export default defineConfig({
  dbCredentials:
    databaseUrl === undefined || databaseUrl.length === 0
      ? undefined
      : { url: databaseUrl },
  dialect: "postgresql",
  out: "./migrations",
  schema: "./src/schema.ts",
});
