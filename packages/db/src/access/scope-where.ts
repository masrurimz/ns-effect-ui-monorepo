import type { Condition, Operand, ScopeFilter } from "@ns-effect-ui/domain";
import { model } from "@ns-effect-ui/domain";
import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { Match, Option } from "effect";
import * as Arr from "effect/Array";
import * as Rec from "effect/Record";
import * as Str from "effect/String";

type ScopedTable = PgTable & {
  readonly done?: PgColumn;
  readonly id?: PgColumn;
  readonly orgId?: PgColumn;
  readonly ownerId?: PgColumn;
  readonly path?: PgColumn;
  readonly targetOrgId?: PgColumn;
};

const anchorOrgOf = (anchorPath: string): string => {
  const segments = Str.split(anchorPath, ".");

  return segments.at(-1) ?? anchorPath;
};

const rootOfPath = (value: string): string => {
  const segments = Str.split(value, ".");

  return segments.at(0) ?? value;
};

const subtreeCondition = (anchorPath: string): SQL => {
  const low = `${anchorPath}.`;
  const high = `${anchorPath}/`;

  return sql`(path COLLATE "C" = ${anchorPath} OR (path COLLATE "C" > ${low} AND path COLLATE "C" < ${high}))`;
};

const treeCondition = (anchorPath: string): SQL => {
  const root = rootOfPath(anchorPath);
  const low = `${root}.`;
  const high = `${root}/`;

  return sql`(path COLLATE "C" = ${root} OR (path COLLATE "C" > ${low} AND path COLLATE "C" < ${high}))`;
};

const grantCondition = (
  table: ScopedTable,
  subjectId: string,
  grant: ScopeFilter["grants"][number]
): SQL => {
  const orgColumn = table.orgId ?? table.targetOrgId;

  if (orgColumn !== undefined) {
    if (grant.scope === "self") {
      if (table.ownerId === undefined) {
        return sql`false`;
      }

      return sql`(${orgColumn} = ${anchorOrgOf(grant.anchor.path)} AND ${table.ownerId} = ${subjectId})`;
    }

    if (grant.scope === "own_org") {
      return sql`(${orgColumn} = ${anchorOrgOf(grant.anchor.path)})`;
    }

    if (grant.scope === "subtree") {
      return sql`${orgColumn} IN (SELECT org_id FROM org_paths WHERE tenant_id = nullif(current_setting('app.tenant_id', true), '') AND hierarchy = ${grant.anchor.hierarchy} AND ${subtreeCondition(grant.anchor.path)})`;
    }

    return sql`${orgColumn} IN (SELECT org_id FROM org_paths WHERE tenant_id = nullif(current_setting('app.tenant_id', true), '') AND hierarchy = ${grant.anchor.hierarchy} AND ${treeCondition(grant.anchor.path)})`;
  }

  if (grant.scope === "self" || grant.scope === "own_org") {
    return sql`path COLLATE "C" = ${grant.anchor.path}`;
  }

  if (grant.scope === "subtree") {
    return subtreeCondition(grant.anchor.path);
  }

  return treeCondition(grant.anchor.path);
};

const untranslatable = (detail: string): never => {
  throw new Error(`scopeWhere cannot translate ${detail}`);
};

const presentColumn = (column: PgColumn | undefined, field: string): PgColumn =>
  column ?? untranslatable(`resource field ${field} on this table`);

const resourceColumn = (table: ScopedTable, field: string): PgColumn => {
  switch (field) {
    case "done": {
      return presentColumn(table.done, field);
    }

    case "id": {
      return presentColumn(table.id, field);
    }

    case "orgId": {
      return presentColumn(table.orgId, field);
    }

    case "ownerId": {
      return presentColumn(table.ownerId, field);
    }

    case "placements": {
      return presentColumn(table.path, field);
    }

    default: {
      return untranslatable(`resource field ${field} on this table`);
    }
  }
};

const operandSql = (
  table: ScopedTable,
  filter: ScopeFilter,
  operand: Operand
): SQL =>
  Match.value(operand).pipe(
    Match.tag("value", (item) => sql`${item.value}`),
    Match.tag("subject", (item) =>
      item.field === "id"
        ? sql`${filter.subjectId}`
        : untranslatable(`subject field ${item.field}`)
    ),
    Match.tag("resource", (item) => sql`${resourceColumn(table, item.field)}`),
    Match.tag("context", (item) =>
      untranslatable(`context field ${item.field} in a list query`)
    ),
    Match.exhaustive
  );

const combine = (
  parts: readonly SQL[],
  empty: SQL,
  joiner: (a: SQL, b: SQL) => SQL
): SQL => {
  const [first, ...rest] = parts;

  if (first === undefined) {
    return empty;
  }

  let combined = first;

  for (const part of rest) {
    combined = joiner(combined, part);
  }

  return combined;
};

const binarySql = (
  table: ScopedTable,
  filter: ScopeFilter,
  item: { readonly left: Operand; readonly right: Operand },
  equal: boolean
): SQL => {
  const left = operandSql(table, filter, item.left);
  const right = operandSql(table, filter, item.right);

  return equal ? sql`${left} = ${right}` : sql`${left} <> ${right}`;
};

const inSql = (
  table: ScopedTable,
  filter: ScopeFilter,
  item: { readonly left: Operand; readonly right: Operand }
): SQL => {
  const left = operandSql(table, filter, item.left);

  const values = Match.value(item.right).pipe(
    Match.tag("value", (right): readonly unknown[] =>
      Arr.isArray(right.value) ? [right.value].flat() : []
    ),
    Match.orElse(() => untranslatable("an in list that is not a value list"))
  );

  return values.length === 0
    ? sql`false`
    : sql`${left} IN (${sql.join(
        Arr.map(values, (value) => sql`${value}`),
        sql`, `
      )})`;
};

const conditionSql = (
  table: ScopedTable,
  filter: ScopeFilter,
  condition: Condition
): SQL =>
  Match.value(condition).pipe(
    Match.tag("and", (item) =>
      combine(
        Arr.map(item.conditions, (child) => conditionSql(table, filter, child)),
        sql`true`,
        (a, b) => sql`(${a} AND ${b})`
      )
    ),
    Match.tag("or", (item) =>
      combine(
        Arr.map(item.conditions, (child) => conditionSql(table, filter, child)),
        sql`false`,
        (a, b) => sql`(${a} OR ${b})`
      )
    ),
    Match.tag(
      "not",
      (item) => sql`NOT (${conditionSql(table, filter, item.condition)})`
    ),
    Match.tag("eq", (item) => binarySql(table, filter, item, true)),
    Match.tag("neq", (item) => binarySql(table, filter, item, false)),
    Match.tag("in", (item) => inSql(table, filter, item)),
    Match.exhaustive
  );

export const scopeWhere = (table: ScopedTable, filter: ScopeFilter): SQL => {
  const { actions } = model.config;

  const actionName = Option.getOrUndefined(
    Arr.findFirst(
      Rec.keys(actions),
      (name): name is keyof typeof actions => name === filter.action
    )
  );

  const action = actionName === undefined ? undefined : actions[actionName];

  const allowed =
    action !== undefined &&
    "allHierarchies" in action &&
    action.allHierarchies === true
      ? combine(
          Arr.map(Rec.keys(model.config.hierarchies), (hierarchy) =>
            combine(
              Arr.map(
                Arr.filter(
                  filter.grants,
                  (grant) => grant.anchor.hierarchy === hierarchy
                ),
                (grant) => grantCondition(table, filter.subjectId, grant)
              ),
              sql`false`,
              (a, b) => sql`(${a} OR ${b})`
            )
          ),
          sql`false`,
          (a, b) => sql`(${a} AND ${b})`
        )
      : combine(
          Arr.map(filter.grants, (grant) =>
            grantCondition(table, filter.subjectId, grant)
          ),
          sql`false`,
          (a, b) => sql`(${a} OR ${b})`
        );

  if (filter.forbids.length === 0) {
    return allowed;
  }

  const excluded = combine(
    Arr.map(filter.forbids, (forbid) =>
      conditionSql(table, filter, forbid.condition)
    ),
    sql`false`,
    (a, b) => sql`(${a} OR ${b})`
  );

  return sql`((${allowed}) AND NOT (${excluded}))`;
};
