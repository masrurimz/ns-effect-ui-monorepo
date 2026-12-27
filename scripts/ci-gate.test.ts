import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, it } from "@effect/vitest";
import { YAML } from "bun";
import { Schema } from "effect";

const root = fileURLToPath(new URL("../", import.meta.url));

const WorkflowSchema = Schema.Struct({
  jobs: Schema.Record(
    Schema.String,
    Schema.Struct({
      needs: Schema.optional(Schema.Array(Schema.String)),
    })
  ),
});

it("the required gate job waits for every other CI job", () => {
  const { jobs } = Schema.decodeUnknownSync(WorkflowSchema)(
    YAML.parse(readFileSync(`${root}.github/workflows/ci.yml`, "utf-8"))
  );

  const others = Object.keys(jobs).filter((name) => name !== "gate");

  expect(jobs["gate"]?.needs?.toSorted()).toStrictEqual(others.toSorted());
});
