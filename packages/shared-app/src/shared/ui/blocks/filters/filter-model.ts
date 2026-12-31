import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Record from "effect/Record";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";

export type FilterKind = "one" | "many";

export type FilterStatus = "ready" | "loading" | "failed";

export interface FilterOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly count?: number | undefined;
  readonly children?: readonly FilterOption[] | undefined;
}

export interface FilterParent {
  readonly id: string;
  readonly values?: readonly string[] | undefined;
}

export interface FilterDefinition {
  readonly id: string;
  readonly label: string;
  readonly group?: string | undefined;
  readonly kind: FilterKind;
  readonly options: readonly FilterOption[];
  readonly parent?: FilterParent | undefined;
  readonly searchLabel?: string | undefined;
  readonly status?: FilterStatus | undefined;
}

export type FilterValue = Readonly<Record<string, readonly string[]>>;

export const FilterValueSchema = Schema.Record(
  Schema.String,
  Schema.Array(Schema.String)
);

const FilterOptionSchema: Schema.Codec<FilterOption> = Schema.suspend(() =>
  Schema.Struct({
    children: Schema.optional(Schema.Array(FilterOptionSchema)),
    count: Schema.optional(Schema.Finite),
    description: Schema.optional(Schema.String),
    label: Schema.String,
    value: Schema.String,
  })
);

const FilterParentSchema = Schema.Struct({
  id: Schema.String,
  values: Schema.optional(Schema.Array(Schema.String)),
});

export const FilterDefinitionSchema: Schema.Codec<FilterDefinition> =
  Schema.Struct({
    group: Schema.optional(Schema.String),
    id: Schema.String,
    kind: Schema.Literals(["one", "many"]),
    label: Schema.String,
    options: Schema.Array(FilterOptionSchema),
    parent: Schema.optional(FilterParentSchema),
    searchLabel: Schema.optional(Schema.String),
    status: Schema.optional(Schema.Literals(["ready", "loading", "failed"])),
  });

export interface FilterToken {
  readonly filterId: string;
  readonly label: string;
  readonly text: string;
  readonly values: readonly string[];
}

export interface FilterOptionMatch {
  readonly option: FilterOption;
  readonly path: readonly string[];
}

const definitionById = (
  definitions: readonly FilterDefinition[],
  id: string
): FilterDefinition | undefined =>
  Option.getOrUndefined(Arr.findFirst(definitions, (def) => def.id === id));

const applies = (value: FilterValue, filter: FilterDefinition): boolean => {
  if (filter.parent === undefined) {
    return true;
  }

  const parentValues = value[filter.parent.id] ?? [];

  if (parentValues.length === 0) {
    return false;
  }

  const wanted = filter.parent.values;

  return (
    wanted === undefined ||
    Arr.some(parentValues, (parentValue) => wanted.includes(parentValue))
  );
};

const prune = (
  definitions: readonly FilterDefinition[],
  value: FilterValue
): FilterValue => {
  let current = value;
  let changed = true;

  while (changed) {
    changed = false;

    for (const filter of definitions) {
      if (current[filter.id] !== undefined && !applies(current, filter)) {
        current = Record.remove(current, filter.id);
        changed = true;
      }
    }
  }

  return current;
};

const withSelection = (
  value: FilterValue,
  id: string,
  selected: readonly string[]
) => {
  if (selected.length === 0) {
    return Record.remove(value, id);
  }

  return { ...value, [id]: selected };
};

/**
 * Toggle one option of one filter. A `one` filter keeps a single value and
 * toggling the selected value clears it; a `many` filter toggles membership.
 * Changing a filter clears children in filters that stop applying.
 */
export const toggleOption = (
  definitions: readonly FilterDefinition[],
  value: FilterValue,
  filterId: string,
  optionValue: string
): FilterValue => {
  const filter = definitionById(definitions, filterId);

  if (filter === undefined) {
    return value;
  }

  const selected = value[filterId] ?? [];
  const isSelected = selected.includes(optionValue);

  let next: readonly string[];

  if (isSelected) {
    next = Arr.filter(selected, (item) => item !== optionValue);
  } else if (filter.kind === "one") {
    next = [optionValue];
  } else {
    next = [...selected, optionValue];
  }

  return prune(definitions, withSelection(value, filterId, next));
};

export const clearFilter = (
  definitions: readonly FilterDefinition[],
  value: FilterValue,
  filterId: string
): FilterValue => prune(definitions, withSelection(value, filterId, []));

export const clearAll = (): FilterValue => ({});

/** Filters whose parent currently applies. A child shows only then. */
export const visibleFilters = (
  definitions: readonly FilterDefinition[],
  value: FilterValue
): readonly FilterDefinition[] =>
  Arr.filter(definitions, (filter) => applies(value, filter));

export const activeCount = (
  definitions: readonly FilterDefinition[],
  value: FilterValue
): number => {
  let count = 0;

  for (const filter of visibleFilters(definitions, value)) {
    count += value[filter.id]?.length ?? 0;
  }

  return count;
};

const includesFolded = (haystack: string, needle: string): boolean =>
  Str.includes(Str.toLowerCase(haystack), Str.toLowerCase(needle));

/** Filters whose label, group or search label matches `name`. */
export const searchFilters = (
  definitions: readonly FilterDefinition[],
  name: string
): readonly FilterDefinition[] => {
  const query = Str.trim(name);

  if (query === "") {
    return definitions;
  }

  return Arr.filter(
    definitions,
    (filter) =>
      includesFolded(filter.label, query) ||
      (filter.group !== undefined && includesFolded(filter.group, query)) ||
      (filter.searchLabel !== undefined &&
        includesFolded(filter.searchLabel, query))
  );
};

const collectMatches = (
  options: readonly FilterOption[],
  query: string,
  path: readonly string[],
  ancestorMatched: boolean,
  into: FilterOptionMatch[]
): void => {
  for (const option of options) {
    const matched =
      ancestorMatched ||
      includesFolded(option.label, query) ||
      (option.description !== undefined &&
        includesFolded(option.description, query));

    if (matched) {
      into.push({ option, path });
    }

    if (option.children !== undefined) {
      collectMatches(
        option.children,
        query,
        [...path, option.label],
        matched,
        into
      );
    }
  }
};

/**
 * Options matching `text` at every level. Each match carries the labels of
 * its ancestors as `path`, for a second line under the option.
 */
export const searchOptions = (
  filter: FilterDefinition,
  text: string
): readonly FilterOptionMatch[] => {
  const query = Str.trim(text);

  if (query === "") {
    return [];
  }

  const matches: FilterOptionMatch[] = [];
  collectMatches(filter.options, query, [], false, matches);

  return matches;
};

/** The options one level down the drill path (option values). */
export const optionsAtPath = (
  filter: FilterDefinition,
  path: readonly string[]
): readonly FilterOption[] => {
  let level = filter.options;

  for (const value of path) {
    const next = Option.getOrUndefined(
      Arr.findFirst(level, (option) => option.value === value)
    );

    if (next?.children === undefined) {
      return [];
    }

    level = next.children;
  }

  return level;
};

/** Labels along the drill path (option values), for a breadcrumb. */
export const pathLabels = (
  filter: FilterDefinition,
  path: readonly string[]
): readonly string[] => {
  const labels: string[] = [];
  let level = filter.options;

  for (const value of path) {
    const next = Option.getOrUndefined(
      Arr.findFirst(level, (option) => option.value === value)
    );

    if (next === undefined) {
      return labels;
    }

    labels.push(next.label);
    level = next.children ?? [];
  }

  return labels;
};

export const optionLabel = (
  options: readonly FilterOption[],
  value: string
): string | undefined => {
  for (const option of options) {
    if (option.value === value) {
      return option.label;
    }

    if (option.children !== undefined) {
      const label = optionLabel(option.children, value);

      if (label !== undefined) {
        return label;
      }
    }
  }

  return undefined;
};

/**
 * One token per filter with a selection: `Status Registered` for a single
 * value, `Status 3` when a filter holds more than one.
 */
export const appliedTokens = (
  definitions: readonly FilterDefinition[],
  value: FilterValue
): readonly FilterToken[] => {
  const tokens: FilterToken[] = [];

  for (const filter of visibleFilters(definitions, value)) {
    const values = value[filter.id] ?? [];

    if (values.length === 0) {
      continue;
    }

    const first = values[0] ?? "";

    const text =
      values.length === 1
        ? `${filter.label} ${optionLabel(filter.options, first) ?? first}`
        : `${filter.label} ${values.length}`;

    tokens.push({ filterId: filter.id, label: filter.label, text, values });
  }

  return tokens;
};

export const cloneFilterValue = (value: FilterValue): FilterValue =>
  Record.fromEntries(
    Arr.map(Record.toEntries(value), ([id, selected]) => [id, [...selected]])
  );

export const activeFilter = (
  definitions: readonly FilterDefinition[],
  value: FilterValue,
  activeId: string
): FilterDefinition | undefined => {
  const visible = visibleFilters(definitions, value);

  return (
    Option.getOrUndefined(
      Arr.findFirst(visible, (filter) => filter.id === activeId)
    ) ?? visible[0]
  );
};

export const groupHeading = (
  filters: readonly FilterDefinition[],
  index: number,
  filter: FilterDefinition
): string | undefined =>
  filter.group !== undefined && filters[index - 1]?.group !== filter.group
    ? filter.group
    : undefined;

export const summaryFor = (
  filter: FilterDefinition,
  value: FilterValue
): string => {
  const selected = value[filter.id] ?? [];

  if (selected.length === 0) {
    return "All";
  }

  if (selected.length === 1) {
    return optionLabel(filter.options, selected[0] ?? "") ?? "1 selected";
  }

  return `${selected.length} selected`;
};
