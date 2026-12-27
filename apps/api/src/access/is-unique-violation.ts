import type { DatabaseError } from "@ns-effect-ui/domain";
import * as Str from "effect/String";

export const isUniqueViolation = (error: DatabaseError): boolean => {
  let text = "";

  try {
    text = JSON.stringify(error.cause) ?? "";
  } catch {
    text = String(error.cause);
  }

  return Str.includes(text, "23505") || Str.includes(text, "duplicate key");
};
