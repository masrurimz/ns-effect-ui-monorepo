import * as Schema from "effect/Schema";

export class AccessApiFailure extends Schema.TaggedError<
  AccessApiFailure,
  { readonly brand: unique symbol }
>()("AccessApiFailure", {
  code: Schema.String,
  message: Schema.String,
}) {}
