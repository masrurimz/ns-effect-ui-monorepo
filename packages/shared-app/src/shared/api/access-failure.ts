import * as Schema from "effect/Schema";

export class AccessApiFailure extends Schema.TaggedError<
  AccessApiFailure,
  { readonly brand: unique symbol }
>()("AccessApiFailure", {
  message: Schema.String,
}) {}
