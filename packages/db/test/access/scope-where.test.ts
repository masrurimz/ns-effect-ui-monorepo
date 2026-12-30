import { expect, it } from "@effect/vitest";
import { and, context, resource } from "@ns-effect-ui/domain";
import type { Condition, ScopeFilter } from "@ns-effect-ui/domain";

import { scopeWhere } from "../../src/access/scope-where.ts";
import { tasks } from "../../src/tasks/schema.ts";

const contextEquals: Condition = context("targetUserId").eq("u1").condition;

const filterWithForbid = (condition: Condition): ScopeFilter => ({
  action: "task.toggle",
  forbids: [{ actions: ["task.toggle"], condition, name: "no-self" }],
  grants: [],
  subjectId: "u1",
});

it("refuses to build a list filter from a forbid that reads context", () => {
  const nested = and(resource("done").eq(true), contextEquals).condition;

  expect(() => scopeWhere(tasks, filterWithForbid(contextEquals))).toThrow(
    "context"
  );
  expect(() => scopeWhere(tasks, filterWithForbid(nested))).toThrow("context");
});
