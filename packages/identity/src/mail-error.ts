import * as Schema from "effect/Schema";

export class MailError extends Schema.TaggedError<
  MailError,
  { readonly brand: unique symbol }
>()("MailError", {
  cause: Schema.suspend(() => Schema.Unknown),
}) {}
