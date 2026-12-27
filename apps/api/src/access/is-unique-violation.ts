import type { DatabaseError } from "@ns-effect-ui/domain";
import { Result, Schema } from "effect";
import * as Str from "effect/String";

const encodeUnknownJson = Schema.encodeUnknownResult(
  Schema.fromJsonString(Schema.Unknown)
);

export const isUniqueViolation = (error: DatabaseError): boolean => {
  const encoded = encodeUnknownJson(error.cause);

  const text = Result.isSuccess(encoded)
    ? encoded.success
    : String(error.cause);

  return Str.includes(text, "23505") || Str.includes(text, "duplicate key");
};
