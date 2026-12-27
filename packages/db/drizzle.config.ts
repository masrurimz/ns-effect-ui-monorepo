import { defineConfig } from "drizzle-kit";
import { Config, ConfigProvider, Effect, Option } from "effect";

const databaseUrl = Option.getOrUndefined(
  Effect.runSync(
    Config.String("DATABASE_URL").pipe(
      Effect.option,
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv()
      )
    )
  )
);

export default defineConfig({
  dbCredentials:
    databaseUrl === undefined || databaseUrl.length === 0
      ? undefined
      : { url: databaseUrl },
  dialect: "postgresql",
  out: "./migrations",
  schema: "./src/schema.ts",
});
