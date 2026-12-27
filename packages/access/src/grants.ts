import { Array, DateTime, Hash, HashSet, Option, Record, Result } from "effect";
import * as Schema from "effect/Schema";

import type { AccessModel, ModelConfig, RoleTable } from "./model.ts";
import {
  HierarchyNameSchema,
  OrgIdSchema,
  OrgPathSchema,
  PlacementSchema,
  RoleNameSchema,
  ScopeSchema,
  SeatIdSchema,
  SubjectSchema,
  compareScopes,
  isWithin,
  subjectUserId,
  userSubject,
} from "./scope.ts";
import type { Scope, Subject } from "./scope.ts";

export const GrantAnchorSchema = Schema.Struct({
  hierarchy: HierarchyNameSchema,
  kind: Schema.Literals(["org"]),
  path: OrgPathSchema,
});

export type GrantAnchor = typeof GrantAnchorSchema.Type;

export const GrantSchema = Schema.Struct({
  action: Schema.String,
  anchor: GrantAnchorSchema,
  scope: ScopeSchema,
  seatId: SeatIdSchema,
  source: Schema.Literals(["role", "override"]),
});

export type Grant = typeof GrantSchema.Type;

export const GrantsSchema = Schema.Struct({
  grants: Schema.Array(GrantSchema),
  subject: SubjectSchema,
  version: Schema.String,
});

export type Grants = typeof GrantsSchema.Type;

export const CompiledGrantsSchema = Schema.Struct({
  grants: Schema.Array(GrantSchema),
  subject: SubjectSchema,
  unknownActions: Schema.Array(Schema.String),
  unknownRoles: Schema.Array(Schema.String),
  version: Schema.String,
});

export type CompiledGrants = typeof CompiledGrantsSchema.Type;

export const SeatSchema = Schema.Struct({
  id: SeatIdSchema,
  orgEndsAt: Schema.optional(Schema.DateTimeUtc),
  orgId: OrgIdSchema,
  placements: Schema.Array(PlacementSchema),
  role: RoleNameSchema,
  userId: Schema.String,
  validFrom: Schema.DateTimeUtc,
  validTo: Schema.optional(Schema.DateTimeUtc),
});

export type Seat = Omit<typeof SeatSchema.Type, "userId"> & {
  readonly userId: Subject["id"];
};

export const OverrideSchema = Schema.Struct({
  action: Schema.String,
  orgId: OrgIdSchema,
  orgPath: Schema.optional(OrgPathSchema),
  role: RoleNameSchema,
  scope: ScopeSchema,
});

export type Override = typeof OverrideSchema.Type;

export const DelegationAnchorSchema = Schema.Struct({
  hierarchy: HierarchyNameSchema,
  path: OrgPathSchema,
});

export type DelegationAnchor = typeof DelegationAnchorSchema.Type;

export const DelegationSchema = Schema.Struct({
  allowedActions: Schema.Array(Schema.String),
  anchors: Schema.Array(DelegationAnchorSchema),
  expiresAt: Schema.DateTimeUtc,
  revokedAt: Schema.optional(Schema.DateTimeUtc),
});

export type Delegation = typeof DelegationSchema.Type;

export const seatLive = (
  seat: Pick<Seat, "validFrom" | "validTo" | "orgEndsAt">,
  now: DateTime.Utc
): boolean => {
  if (DateTime.isGreaterThan(seat.validFrom, now)) {
    return false;
  }

  if (
    seat.validTo !== undefined &&
    DateTime.isGreaterThanOrEqualTo(now, seat.validTo)
  ) {
    return false;
  }

  if (
    seat.orgEndsAt !== undefined &&
    DateTime.isLessThanOrEqualTo(seat.orgEndsAt, now)
  ) {
    return false;
  }

  return true;
};

const encodeUnknownJson = Schema.encodeUnknownResult(
  Schema.fromJsonString(Schema.Unknown)
);

const grantsVersion = (subject: Subject, grants: readonly Grant[]): string => {
  const encoded = encodeUnknownJson({
    grants: Array.map(grants, (grant) => ({
      action: grant.action,
      hierarchy: grant.anchor.hierarchy,
      path: grant.anchor.path,
      scope: grant.scope,
      seatId: grant.seatId,
      source: grant.source,
    })),
    subject,
  });

  if (Result.isFailure(encoded)) {
    throw encoded.failure;
  }

  return String(Hash.string(encoded.success));
};

const actionResource = <C extends ModelConfig>(
  model: AccessModel<C>,
  action: string
): string | undefined =>
  Option.getOrUndefined(
    Option.map(
      Record.get(model.config.actions, action),
      (definition) => definition.on
    )
  );

const resourceHasOwner = <C extends ModelConfig>(
  model: AccessModel<C>,
  action: string
): boolean => {
  const resourceName = actionResource(model, action);

  if (resourceName === undefined) {
    return false;
  }

  return Option.getOrElse(
    Option.map(
      Record.get(model.config.resources, resourceName),
      (resource) => resource.owner === true
    ),
    () => false
  );
};

const isLockedOverride = <C extends ModelConfig>(
  model: AccessModel<C>,
  roles: Readonly<Record<string, Readonly<Partial<Record<string, Scope>>>>>,
  override: Override
): boolean => {
  if (override.role === model.ceiling) {
    return true;
  }

  if (HashSet.has(model.locked, override.action)) {
    return true;
  }

  if (override.scope === "tree") {
    return true;
  }

  if (override.scope === "self" && !resourceHasOwner(model, override.action)) {
    return true;
  }

  const chairScope: Scope = roles[model.ceiling]?.[override.action] ?? "none";

  return compareScopes(override.scope, chairScope) > 0;
};

const actionHierarchy = <C extends ModelConfig>(
  model: AccessModel<C>,
  action: string
): string | undefined =>
  Option.getOrUndefined(
    Option.map(
      Record.get(model.config.actions, action),
      (definition) => definition.hierarchy
    )
  );

const collectRoleGrants = <C extends ModelConfig>(
  model: AccessModel<C>,
  seat: Seat,
  row: Readonly<Partial<Record<string, Scope>>>,
  grants: Grant[],
  unknownActions: HashSet.HashSet<string>
): HashSet.HashSet<string> => {
  let unknown = unknownActions;

  for (const action of Record.keys(row)) {
    if (!Record.has(model.actions, action)) {
      unknown = HashSet.add(unknown, action);
    }
  }

  for (const action of Record.keys(model.config.actions)) {
    const scope: Scope = row[action] ?? "none";

    if (scope === "none") {
      continue;
    }

    const hierarchy = actionHierarchy(model, action);

    for (const placement of seat.placements) {
      if (hierarchy !== "ref" && hierarchy !== placement.hierarchy) {
        continue;
      }

      grants.push({
        action,
        anchor: {
          hierarchy: placement.hierarchy,
          kind: "org",
          path: placement.path,
        },
        scope,
        seatId: seat.id,
        source: "role",
      });
    }
  }

  return unknown;
};

const collectOverrideGrants = <C extends ModelConfig>(
  model: AccessModel<C>,
  roles: Readonly<Record<string, Readonly<Partial<Record<string, Scope>>>>>,
  seats: readonly Seat[],
  overrides: readonly Override[],
  now: DateTime.Utc,
  grants: Grant[],
  unknownActions: HashSet.HashSet<string>
): HashSet.HashSet<string> => {
  let unknown = unknownActions;

  for (const seat of seats) {
    if (!seatLive(seat, now)) {
      continue;
    }

    if (!Record.has(roles, seat.role)) {
      continue;
    }

    for (const override of overrides) {
      if (override.orgId !== seat.orgId) {
        continue;
      }

      if (override.role !== seat.role) {
        continue;
      }

      if (!Record.has(model.actions, override.action)) {
        unknown = HashSet.add(unknown, override.action);
        continue;
      }

      if (override.scope === "none") {
        continue;
      }

      if (isLockedOverride(model, roles, override)) {
        continue;
      }

      const hierarchy = actionHierarchy(model, override.action);

      for (const placement of seat.placements) {
        if (
          override.orgPath !== undefined &&
          override.orgPath !== placement.path
        ) {
          continue;
        }

        if (hierarchy !== "ref" && hierarchy !== placement.hierarchy) {
          continue;
        }

        grants.push({
          action: override.action,
          anchor: {
            hierarchy: placement.hierarchy,
            kind: "org",
            path: placement.path,
          },
          scope: override.scope,
          seatId: seat.id,
          source: "override",
        });
      }
    }
  }

  return unknown;
};

const intersectGrant = (
  grant: Grant,
  anchor: DelegationAnchor
): Grant | undefined => {
  if (grant.anchor.hierarchy !== anchor.hierarchy) {
    return undefined;
  }

  if (grant.scope === "none") {
    return undefined;
  }

  if (grant.scope === "self") {
    return grant;
  }

  if (isWithin(grant.anchor.path, anchor.path)) {
    if (grant.scope === "own_org") {
      return grant.anchor.path === anchor.path ? grant : undefined;
    }

    return {
      ...grant,
      anchor: { hierarchy: anchor.hierarchy, kind: "org", path: anchor.path },
      scope: "subtree",
    };
  }

  if (isWithin(anchor.path, grant.anchor.path)) {
    return grant;
  }

  return undefined;
};

const intersectWithDelegation = (
  grants: readonly Grant[],
  delegation: Delegation,
  now: DateTime.Utc
): Grant[] => {
  if (DateTime.isGreaterThanOrEqualTo(now, delegation.expiresAt)) {
    return [];
  }

  if (
    delegation.revokedAt !== undefined &&
    DateTime.isGreaterThanOrEqualTo(now, delegation.revokedAt)
  ) {
    return [];
  }

  return Array.flatMap(grants, (grant) =>
    delegation.allowedActions.includes(grant.action)
      ? Array.flatMap(delegation.anchors, (anchor) => {
          const intersected = intersectGrant(grant, anchor);

          return intersected === undefined ? [] : [intersected];
        })
      : []
  );
};

export const compileGrants = <C extends ModelConfig>(
  model: AccessModel<C>,
  roles:
    | RoleTable
    | Readonly<Record<string, Readonly<Partial<Record<string, Scope>>>>>,
  seats: readonly Seat[],
  overrides: readonly Override[],
  now: DateTime.Utc,
  subject?: Subject,
  delegation?: Delegation
): CompiledGrants => {
  let unknownRoles: HashSet.HashSet<string> = HashSet.empty();

  let unknownActions: HashSet.HashSet<string> = HashSet.empty();

  const resolvedSubject: Subject =
    subject ??
    Option.getOrElse(
      Option.map(Array.head(seats), (seat) => userSubject(seat.userId)),
      () => userSubject("unknown")
    );

  const grants: Grant[] = [];

  for (const seat of seats) {
    if (!seatLive(seat, now)) {
      continue;
    }

    if (seat.userId !== subjectUserId(resolvedSubject)) {
      continue;
    }

    const row = Option.getOrUndefined(Record.get(roles, seat.role));

    if (row === undefined) {
      unknownRoles = HashSet.add(unknownRoles, seat.role);
      continue;
    }

    unknownActions = collectRoleGrants(
      model,
      seat,
      row,
      grants,
      unknownActions
    );
  }

  unknownActions = collectOverrideGrants(
    model,
    roles,
    Array.filter(
      seats,
      (seat) => seat.userId === subjectUserId(resolvedSubject)
    ),
    overrides,
    now,
    grants,
    unknownActions
  );

  let effectiveGrants = grants;

  if (resolvedSubject.type === "Agent") {
    effectiveGrants =
      delegation === undefined
        ? []
        : intersectWithDelegation(grants, delegation, now);
  }

  return {
    grants: effectiveGrants,
    subject: resolvedSubject,
    unknownActions: [...unknownActions],
    unknownRoles: [...unknownRoles],
    version: grantsVersion(resolvedSubject, effectiveGrants),
  };
};

export const stripCompiledGrants = (grants: CompiledGrants): Grants => ({
  grants: grants.grants,
  subject: grants.subject,
  version: grants.version,
});
