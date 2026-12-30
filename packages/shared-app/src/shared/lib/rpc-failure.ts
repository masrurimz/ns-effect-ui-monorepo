import * as Cause from "effect/Cause";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import type { AsyncResult } from "effect/reactivity/AsyncResult";
import * as AsyncResultModule from "effect/reactivity/AsyncResult";

const failureTag = <A, E>(
  result: AsyncResult<A, E>,
  tag: "NotFound" | "Forbidden"
): boolean => {
  if (!AsyncResultModule.isFailure(result)) {
    return false;
  }

  const error = Option.getOrUndefined(Cause.findErrorOption(result.cause));

  return error !== undefined && Predicate.isTagged(tag)(error);
};

export const isNotFoundFailure = <A, E>(result: AsyncResult<A, E>): boolean =>
  failureTag(result, "NotFound");

export const isForbiddenFailure = <A, E>(result: AsyncResult<A, E>): boolean =>
  failureTag(result, "Forbidden");
