import * as Schema from "effect/Schema";

export class FileTooLarge extends Schema.TaggedError<
  FileTooLarge,
  { readonly brand: unique symbol }
>()("FileTooLarge", { size: Schema.Int }, { httpApiStatus: 413 }) {}
