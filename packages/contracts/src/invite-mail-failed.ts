import { Schema } from "effect";

export class InviteMailFailed extends Schema.TaggedError<
  InviteMailFailed,
  { readonly brand: unique symbol }
>()(
  "InviteMailFailed",
  {
    reason: Schema.String,
  },
  { httpApiStatus: 502 }
) {}
