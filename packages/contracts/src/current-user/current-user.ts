import { NameSchema, NoteSchema, PrioritySchema } from "@ns-effect-ui/domain";
import { Schema } from "effect";

export { CurrentUserHttp, CurrentUserHttpLive } from "./current-user-http.ts";

export { CurrentUserProvider } from "./current-user-provider.ts";

export { CurrentUserRpc, CurrentUserRpcLive } from "./current-user-rpc.ts";

export const CreateTask = Schema.Struct({
  dueAt: Schema.optionalKey(Schema.NullOr(Schema.DateTimeUtc)),
  notes: Schema.optionalKey(NoteSchema),
  orgId: Schema.optionalKey(Schema.String),
  priority: PrioritySchema,
  tag: NameSchema,
  title: NameSchema,
});
