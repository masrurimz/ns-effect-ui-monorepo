import { it } from "@effect/vitest";
import { RuleTester } from "oxlint/plugins-dev";

import { matchQueryResult, maxModelFields } from "./oxlint-plugin-views.ts";

const errors = [{ messageId: "match" }];

const fields = (count: number): string =>
  Array.from(
    { length: count },
    (_entry, index) => `field${index}: Schema.String`
  ).join(", ");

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

it("limits a component model to 12 fields", () => {
  new RuleTester().run("max-model-fields", maxModelFields, {
    invalid: [
      {
        code: `Html.component({ model: Schema.Struct({ ${fields(13)} }) });`,
        errors: [{ messageId: "too-many-fields" }],
      },
      {
        code: `const ModelSchema = Schema.Struct({ ${fields(13)} }); Html.component({ model: ModelSchema });`,
        errors: [{ messageId: "too-many-fields" }],
      },
      {
        code: `Component.define({ model: Schema.Struct({ ${fields(13)} }) });`,
        errors: [{ messageId: "too-many-fields" }],
      },
    ],
    valid: [
      `Html.component({ model: Schema.Struct({ ${fields(12)} }) });`,
      `const ModelSchema = Schema.Struct({ ${fields(12)} }); Html.component({ model: ModelSchema });`,
      `Component.define({ model: Schema.Struct({ ${fields(12)} }) });`,
      "Html.component({ model: ImportedModel });",
    ],
  });
});
