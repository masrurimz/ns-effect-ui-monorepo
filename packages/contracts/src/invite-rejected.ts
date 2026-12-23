import { Schema } from "effect";

export class InviteRejected extends Schema.TaggedError<
  InviteRejected,
  { readonly brand: unique symbol }
>()(
  "InviteRejected",
  {
    reason: Schema.String,
  },
  { httpApiStatus: 422 }
) {}
