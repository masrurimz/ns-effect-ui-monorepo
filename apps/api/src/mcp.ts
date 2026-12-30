import { CreateTask, CurrentUserProvider } from "@ns-effect-ui/contracts";
import {
  ApprovalPending,
  CurrentUser,
  Forbidden,
  TaskNotFound,
  TaskSchema,
  TenantSelectionRequired,
} from "@ns-effect-ui/domain";
import { Effect, Layer, Predicate, Schema } from "effect";
import { McpProtocol, McpSchema, McpServer, Tool, Toolkit } from "effect/ai";

import {
  CurrentSubject,
  withCurrentSubject,
} from "./access/current-subject.ts";
import { requestServices } from "./access/request-services.ts";
import { McpTenantSelectionRequired } from "./mcp-tenant-selection-required.ts";
import {
  createHandler,
  deleteHandler,
  listHandler,
  toggleHandler,
} from "./tasks/handlers.ts";

class McpUnauthorized extends Schema.Error<
  McpUnauthorized,
  { readonly brand: unique symbol }
>("McpUnauthorized")({
  ...McpSchema.McpErrorBase.fields,
  _tag: Schema.tag("McpUnauthorized"),
  code: Schema.tag(-32_001),
}) {}

const TaskFailure = Schema.Union([
  Forbidden,
  TaskNotFound,
  TenantSelectionRequired,
]);

const WriteFailure = Schema.Union([TaskFailure, ApprovalPending]);

const TaskId = Schema.Struct({ id: Schema.String });

const taskToolDependencies = [CurrentUser, CurrentSubject] as const;

const ListTasks = Tool.make("tasks.list", {
  dependencies: [...taskToolDependencies],
  description: "List the current user's tasks",
  failure: TaskFailure,
  success: Schema.Struct({ tasks: Schema.Array(TaskSchema) }),
});

const CreateTaskTool = Tool.make("tasks.create", {
  dependencies: [...taskToolDependencies],
  description: "Create a task for the current user",
  failure: WriteFailure,
  parameters: CreateTask,
  success: TaskSchema,
});

const ToggleTask = Tool.make("tasks.toggle", {
  dependencies: [...taskToolDependencies],
  description: "Toggle whether the current user's task is done",
  failure: WriteFailure,
  parameters: TaskId,
  success: TaskSchema,
});

const DeleteTask = Tool.make("tasks.delete", {
  dependencies: [...taskToolDependencies],
  description: "Delete a task owned by the current user",
  failure: WriteFailure,
  parameters: TaskId,
});

const TasksToolkit = Toolkit.make(
  ListTasks,
  CreateTaskTool,
  ToggleTask,
  DeleteTask
);

const Registrations = Layer.unwrap(
  Effect.gen(function* buildRegistrations() {
    const provider = yield* CurrentUserProvider;
    const services = yield* requestServices;

    const Auth = McpServer.middleware<{
      provides: CurrentUser | CurrentSubject;
    }>()((effect, { headers }) =>
      Effect.gen(function* authenticate() {
        const user = yield* provider
          .get(headers)
          .pipe(
            Effect.mapError((error) =>
              Predicate.isTagged(error, "Unauthorized")
                ? new McpUnauthorized({ message: "Unauthorized" })
                : new McpSchema.InternalError({ message: "Internal error" })
            )
          );

        return yield* withCurrentSubject(effect, headers["x-tenant-id"]).pipe(
          Effect.provideContext(services),
          Effect.provideService(CurrentUser, user),
          Effect.catchTags({
            TenantSelectionRequired: () =>
              new McpTenantSelectionRequired({
                message: "Tenant selection required",
              }),
          })
        );
      })
    );

    return McpServer.toolkit(TasksToolkit).pipe(
      Layer.provide(Auth.layer),
      Layer.provide(
        TasksToolkit.toLayer({
          "tasks.create": (input) =>
            Effect.provideContext(createHandler(input), services),
          "tasks.delete": (input) =>
            Effect.provideContext(deleteHandler(input.id), services),
          "tasks.list": () =>
            Effect.map(
              Effect.provideContext(listHandler(), services),
              (tasks) => ({ tasks })
            ),
          "tasks.toggle": (input) =>
            Effect.provideContext(toggleHandler(input.id), services),
        })
      )
    );
  })
);

export const McpLive = McpServer.layerHttp({
  name: "ns-effect-ui-api",
  path: "/mcp",
  protocols: [McpProtocol.v2025_11_25],
  registrations: Registrations,
  version: "0.1.0",
});
