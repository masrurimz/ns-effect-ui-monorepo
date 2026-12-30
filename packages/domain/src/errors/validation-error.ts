import * as Schema from "effect/Schema";

export class ValidationError extends Schema.TaggedError<
  ValidationError,
  { readonly brand: unique symbol }
>()(
  "ValidationError",
  {
    message: Schema.String,
  },
  { httpApiStatus: 400 }
) {}
