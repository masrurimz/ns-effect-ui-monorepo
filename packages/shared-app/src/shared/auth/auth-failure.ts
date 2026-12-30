import * as Schema from "effect/Schema";

export const ExpiredCodeReasonSchema = Schema.TaggedStruct("ExpiredCode", {
  message: Schema.String,
});

export const ForbiddenReasonSchema = Schema.TaggedStruct("Forbidden", {
  rules: Schema.Array(Schema.String),
});

export const InvalidCodeReasonSchema = Schema.TaggedStruct("InvalidCode", {
  message: Schema.String,
});

export const RateLimitedReasonSchema = Schema.TaggedStruct("RateLimited", {
  message: Schema.String,
});

export const RejectedReasonSchema = Schema.TaggedStruct("Rejected", {
  message: Schema.String,
});

export const TooManyAttemptsReasonSchema = Schema.TaggedStruct(
  "TooManyAttempts",
  {
    message: Schema.String,
  }
);

export const UnauthorizedReasonSchema = Schema.TaggedStruct("Unauthorized", {
  message: Schema.String,
});

export const NetworkReasonSchema = Schema.TaggedStruct("Network", {
  cause: Schema.suspend(() => Schema.Unknown),
});

export const DecodeFailedReasonSchema = Schema.TaggedStruct("DecodeFailed", {
  cause: Schema.suspend(() => Schema.Unknown),
});

export const AuthFailureReasonSchema = Schema.TaggedUnion({
  DecodeFailed: { cause: Schema.suspend(() => Schema.Unknown) },
  ExpiredCode: { message: Schema.String },
  Forbidden: { rules: Schema.Array(Schema.String) },
  InvalidCode: { message: Schema.String },
  Network: { cause: Schema.suspend(() => Schema.Unknown) },
  RateLimited: { message: Schema.String },
  Rejected: { message: Schema.String },
  TooManyAttempts: { message: Schema.String },
  Unauthorized: { message: Schema.String },
});

export type AuthFailureReason = typeof AuthFailureReasonSchema.Type;

export class AuthFailure extends Schema.TaggedError<
  AuthFailure,
  { readonly brand: unique symbol }
>()("AuthFailure", {
  cause: Schema.suspend(() => Schema.Unknown),
  reason: AuthFailureReasonSchema,
}) {}
