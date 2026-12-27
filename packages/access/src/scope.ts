import { Order, Result } from "effect";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";

export const ScopeSchema = Schema.Literals([
  "none",
  "self",
  "own_org",
  "subtree",
  "tree",
]);

export type Scope = typeof ScopeSchema.Type;

const scopeRanks: Record<Scope, number> = {
  none: 0,
  own_org: 2,
  self: 1,
  subtree: 3,
  tree: 4,
};

const scopeRank = (scope: Scope): number => scopeRanks[scope];

export const scopeOrder = Order.mapInput(Order.Number, scopeRank);

export const OrgIdSchema = Schema.String.check(
  Schema.isPattern(/^[a-z0-9]+$/u)
).pipe(Schema.brand("OrgId"));

export type OrgId = typeof OrgIdSchema.Type;

export const OrgPathSchema = Schema.String.check(
  Schema.isPattern(/^[a-z0-9]+(?:\.[a-z0-9]+)*$/u)
).pipe(Schema.brand("OrgPath"));

export type OrgPath = typeof OrgPathSchema.Type;

export const SubjectIdSchema = Schema.String.check(
  Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]*$/u)
).pipe(Schema.brand("SubjectId"));

export type SubjectId = typeof SubjectIdSchema.Type;

export const HierarchyNameSchema = Schema.String.check(
  Schema.isPattern(/^[a-z][a-z0-9_]*$/u)
).pipe(Schema.brand("HierarchyName"));

export type HierarchyName = typeof HierarchyNameSchema.Type;

export const PlacementSchema = Schema.Struct({
  hierarchy: HierarchyNameSchema,
  path: OrgPathSchema,
});

export type Placement = typeof PlacementSchema.Type;

export const UserSubjectSchema = Schema.Struct({
  id: SubjectIdSchema,
  type: Schema.Literal("User"),
});

export const AgentSubjectSchema = Schema.Struct({
  delegatingUserId: SubjectIdSchema,
  id: SubjectIdSchema,
  type: Schema.Literal("Agent"),
});

export const SubjectSchema = Schema.Union([
  UserSubjectSchema,
  AgentSubjectSchema,
]);

export type Subject = typeof SubjectSchema.Type;

export const SeatIdSchema = Schema.String.check(
  Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]*$/u)
).pipe(Schema.brand("SeatId"));

export type SeatId = typeof SeatIdSchema.Type;

export const RoleNameSchema = Schema.String.check(
  Schema.isPattern(/^[a-z][a-z0-9_]*$/u)
).pipe(Schema.brand("RoleName"));

export type RoleName = typeof RoleNameSchema.Type;

const decodeBranded =
  <A, I>(schema: Schema.Codec<A, I>) =>
  (input: I): A => {
    const decoded = Schema.decodeResult(schema)(input);

    if (Result.isFailure(decoded)) {
      throw decoded.failure;
    }

    return decoded.success;
  };

export const path = decodeBranded(OrgPathSchema);

export const orgId = decodeBranded(OrgIdSchema);

export const subjectId = decodeBranded(SubjectIdSchema);

export const userSubject = (id: string): Subject =>
  UserSubjectSchema.make({ id: subjectId(id), type: "User" });

export const agentSubject = (id: string, delegatingUserId: string): Subject =>
  AgentSubjectSchema.make({
    delegatingUserId: subjectId(delegatingUserId),
    id: subjectId(id),
    type: "Agent",
  });

export const subjectUserId = (subject: Subject): SubjectId =>
  subject.type === "User" ? subject.id : subject.delegatingUserId;

export const seatId = decodeBranded(SeatIdSchema);

export const roleName = decodeBranded(RoleNameSchema);

export const hierarchy = decodeBranded(HierarchyNameSchema);

export const placement = (
  hierarchyName: string,
  pathValue: string
): Placement => ({
  hierarchy: hierarchy(hierarchyName),
  path: path(pathValue),
});

export const pathFromIds = (ids: readonly OrgId[]): OrgPath =>
  path(Arr.join(ids, "."));

export const pathSegments = (value: string): readonly OrgId[] =>
  Arr.map(Str.split(value, "."), (part) => orgId(part));

export const rootOf = (value: string): OrgId => {
  const [root = ""] = pathSegments(value);

  return orgId(root);
};

export const parentPath = (value: string): OrgPath | undefined => {
  const segments = pathSegments(value);

  if (segments.length < 2) {
    return undefined;
  }

  return pathFromIds(segments.slice(0, -1));
};

export const isWithin = (anchor: string, candidate: string): boolean =>
  candidate === anchor || Str.startsWith(candidate, `${anchor}.`);

export const compareScopes = scopeOrder;

export const scopeAtLeast = Order.isGreaterThanOrEqualTo(scopeOrder);
