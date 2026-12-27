import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const migrationsDir = fileURLToPath(
  new URL("../packages/db/migrations/", import.meta.url)
);

const migrationSql = (): string =>
  readdirSync(migrationsDir)
    .toSorted()
    .flatMap((entry) => {
      const file = path.join(migrationsDir, entry, "migration.sql");

      try {
        return [readFileSync(file, "utf-8")];
      } catch {
        return [];
      }
    })
    .join("\n");

const tenantTablesOf = (sql: string): string[] => {
  const tables: string[] = [];

  for (const match of sql.matchAll(
    /CREATE TABLE\s+"?(?<table>[a-z][a-z0-9_]*)"?\s*\((?<body>[\s\S]*?)\n\);/gu
  )) {
    const body = match.groups?.["body"] ?? "";

    if (/"tenant_id"\s/u.test(body)) {
      tables.push(match.groups?.["table"] ?? "");
    }
  }

  return tables;
};

describe("tenant table row-level security", () => {
  it("grants and isolates every tenant table", () => {
    const sql = migrationSql();
    const tables = tenantTablesOf(sql);

    expect(tables.length).toBeGreaterThan(5);

    const blanketGrant = sql.lastIndexOf("GRANT ALL ON ALL TABLES");

    for (const table of tables) {
      const grantedLater = new RegExp(
        `GRANT ALL ON TABLE\\s+"?${table}"?\\s+TO ns_app`,
        "u"
      ).test(sql);

      const createdBefore =
        sql.search(new RegExp(`CREATE TABLE\\s+"?${table}"?\\s`, "u")) <
        blanketGrant;

      expect(grantedLater || createdBefore, `${table} GRANT`).toBe(true);
      expect(
        new RegExp(
          `ALTER TABLE\\s+"?${table}"?\\s+ENABLE ROW LEVEL SECURITY`,
          "u"
        ).test(sql),
        `${table} ENABLE`
      ).toBe(true);
      expect(
        new RegExp(
          `ALTER TABLE\\s+"?${table}"?\\s+FORCE ROW LEVEL SECURITY`,
          "u"
        ).test(sql),
        `${table} FORCE`
      ).toBe(true);
      expect(
        new RegExp(`CREATE POLICY\\s+"?${table}_tenant_isolation`, "u").test(
          sql
        ),
        `${table} policy`
      ).toBe(true);
    }
  });
});
