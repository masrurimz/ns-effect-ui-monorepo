import { it } from "@effect/vitest";
import { RuleTester } from "oxlint/plugins-dev";

import { matchQueryResult } from "./oxlint-plugin-views.ts";

const errors = [{ messageId: "match" }];

it("rejects a view that drops the failed state of a query", () => {
  new RuleTester().run("match-query-result", matchQueryResult, {
    invalid: [
      {
        code: "const user = AsyncResult.isSuccess(h.queries.user) ? h.queries.user.value : null;",
        errors,
      },
      {
        code: "const user = !AsyncResult.isSuccess(h.queries.user) ? null : h.queries.user.value;",
        errors,
      },
    ],
    valid: [
      "AsyncResult.match(h.queries.user, { onFailure, onInitial, onSuccess });",
      "const user = AsyncResult.isSuccess($.queries.user) ? $.queries.user.value : null;",
      "const loaded = AsyncResult.isSuccess(h.queries.user);",
      "const label = h.props.open ? 'Close' : 'Open';",
    ],
  });
});
