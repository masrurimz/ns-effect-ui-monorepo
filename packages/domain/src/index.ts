export { ApprovalPending } from "./errors/approval-pending.ts";

export { AuthBackendError } from "./errors/auth-backend-error.ts";

export { DatabaseError } from "./errors/database-error.ts";

export {
  assignActionForRole,
  forbids,
  model,
  roleRank,
  roles,
} from "./access.ts";

export {
  agentSubject,
  hierarchy,
  orgId,
  path,
  placement,
  roleName,
  seatId,
  seatLive,
  subjectId,
  userSubject,
  validKindEdge,
} from "@ns-effect-ui/access";

export {
  and,
  ConditionValueSchema,
  context,
  DeniedSchema,
  GrantsSchema,
  not,
  or,
  resource,
  subject,
  subjectUserId,
} from "@ns-effect-ui/access";

export {
  AuthZenConfigurationSchema,
  AuthZenEvaluationResponseSchema,
  AuthZenEvaluationSchema,
  AuthZenEvaluationSemanticSchema,
  AuthZenEvaluationsRequestSchema,
  AuthZenEvaluationsResponseSchema,
} from "@ns-effect-ui/access";

export type {
  AuthZenConfiguration,
  AuthZenEvaluation,
  AuthZenEvaluationResponse,
  AuthZenEvaluationSemantic,
  AuthZenEvaluationsRequest,
  AuthZenEvaluationsResponse,
} from "@ns-effect-ui/access";

export type {
  AnyAccessModel,
  ActionContextFor,
  Delegation,
  DelegationAnchor,
  ActionName,
  ActionResourceName,
  Condition,
  ConditionValue,
  ContextField,
  NoContextAction,
  Decision,
  Grants,
  Operand,
  Override,
  ResourceValue,
  Placement,
  Scope,
  ScopeFilter,
  Seat,
  Subject as AccessSubject,
  SubjectValue,
  WriteAction,
  WriteOrCreateAction,
} from "@ns-effect-ui/access";

export { Forbidden } from "./errors/forbidden.ts";

export { CurrentUser } from "./current-user.ts";

export { RequestedTenant } from "./requested-tenant.ts";

export { NotFound } from "./errors/not-found.ts";

export {
  FilterSchema,
  initialTasks,
  PrioritySchema,
  TaskSchema,
} from "./tasks/task.ts";

export type { Filter, Priority, Task } from "./tasks/task.ts";

export { TaskNotFound } from "./tasks/task-not-found.ts";

export { Unauthorized } from "./errors/unauthorized.ts";

export { TenantSelectionRequired } from "./errors/tenant-selection-required.ts";

export { InvalidEvaluation } from "./errors/invalid-evaluation.ts";
