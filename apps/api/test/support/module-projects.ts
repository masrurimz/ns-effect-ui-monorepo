import { Database, projects, tasks } from "@ns-effect-ui/db";
import { Effect } from "effect";

import { seedSiblingProjects, siblingTenantId } from "./sibling-projects.ts";

export const seedModuleProjects = Effect.gen(function* seedModule() {
  yield* seedSiblingProjects;

  const db = yield* Database;

  yield* db.withTenant(
    siblingTenantId,
    Effect.gen(function* seedTenantProjects() {
      yield* db.insert(projects).values([
        {
          budget: 1_000_000,
          endsOn: "2026-12-31",
          ledgerPath: "root.east",
          note: "East quarters",
          orgId: "east",
          ownerId: "chair",
          startsOn: "2026-01-01",
          tenantId: siblingTenantId,
        },
        {
          ledgerPath: "root.west",
          note: "",
          orgId: "west",
          ownerId: "chair",
          tenantId: siblingTenantId,
        },
      ]);

      yield* db.insert(tasks).values({
        done: true,
        id: "task-east-done",
        ledgerPath: "root.east",
        notes: "",
        orgId: "east",
        ownerId: "eastmember",
        priority: "normal",
        startedAt: null,
        tag: "core",
        tenantId: siblingTenantId,
        title: "task-east-done",
      });
    })
  );
});
