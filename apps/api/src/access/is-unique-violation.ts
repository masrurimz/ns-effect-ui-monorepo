import type { DatabaseError } from "@ns-effect-ui/domain";

export const isUniqueViolation = (error: DatabaseError): boolean => {
  let text = "";

  try {
    text = JSON.stringify(error.cause) ?? "";
  } catch {
    text = String(error.cause);
  }

  return text.includes("23505") || text.includes("duplicate key");
};
