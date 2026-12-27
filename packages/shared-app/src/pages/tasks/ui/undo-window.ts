import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

export const UndoWindow = Command.make(
  "UndoWindow",
  { args: { id: Schema.String }, mode: "switch" },
  ({ id }) => Effect.sleep("6 seconds").pipe(Effect.as(id))
);
