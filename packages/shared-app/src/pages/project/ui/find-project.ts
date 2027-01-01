import type { ProjectSummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";

export const findProject = (
  projects: AsyncResult.AsyncResult<readonly ProjectSummary[], unknown>,
  id: string
): ProjectSummary | null =>
  Option.getOrNull(
    Option.flatMap(
      AsyncResult.value(projects),
      Arr.findFirst((project) => project.id === id)
    )
  );
