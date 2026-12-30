import { assert, describe, it } from "@effect/vitest";
import * as Option from "effect/Option";

import { AppRoute } from "./routes.ts";

describe("AppRoute", () => {
  it("parses every contract route with typed params", () => {
    assert.deepStrictEqual(
      Option.getOrThrow(AppRoute.parse("/projects/p1/money/reports/monthly")),
      AppRoute.ProjectMoneyReportsMonthly({ params: { projectId: "p1" } })
    );
    assert.deepStrictEqual(
      Option.getOrThrow(AppRoute.parse("/tasks/all/t-9")),
      AppRoute.TaskDetail({ params: { taskId: "t-9", view: "all" } })
    );
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/charts/bars"))._tag,
      "ChartsBars"
    );
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/members/invites"))._tag,
      "MembersInvites"
    );
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/account/security/devices"))._tag,
      "AccountSecurityDevices"
    );
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/account/look"))._tag,
      "AccountLook"
    );
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/settings"))._tag,
      "Settings"
    );
  });

  it("redirects the bare charts, members and project paths", () => {
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/charts"))._tag,
      "ChartsBars"
    );
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/members"))._tag,
      "MembersPeople"
    );
    assert.deepStrictEqual(
      Option.getOrThrow(AppRoute.parse("/projects/p2")),
      AppRoute.ProjectOverview({ params: { projectId: "p2" } })
    );
  });

  it("sends the removed account paths and unknown addresses to NotFound", () => {
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/account/settings"))._tag,
      "NotFound"
    );
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/account/workspaces"))._tag,
      "NotFound"
    );
    assert.strictEqual(
      Option.getOrThrow(AppRoute.parse("/no-such-page"))._tag,
      "NotFound"
    );
  });

  it("prints project hrefs from typed params", () => {
    assert.strictEqual(
      AppRoute.ProjectMoneyReportsMonthly.href({ params: { projectId: "p3" } }),
      "/projects/p3/money/reports/monthly"
    );
    assert.strictEqual(
      AppRoute.TaskDetail.href({
        params: { taskId: "t-1", view: "today" },
      }),
      "/tasks/today/t-1"
    );
  });
});
