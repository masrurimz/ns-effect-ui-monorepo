import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Checkbox, CheckboxGroup } from "effect/ui/kit";
import { ChevronRight, Search } from "lucide";

import { cn } from "#lib/cn";
import { Button } from "#ui/button";
import { CheckboxIndicator, CheckboxRoot } from "#ui/checkbox";
import { CheckboxGroupItem, CheckboxGroupRoot } from "#ui/checkbox-group";
import { Input, InputGroup, InputIcon } from "#ui/input";
import { Skeleton } from "#ui/skeleton";

import { LucideIcon } from "../lucide-icon.ts";
import type {
  FilterDefinition,
  FilterOption,
  FilterOptionMatch,
} from "./filter-model.ts";
import { optionsAtPath, pathLabels, searchOptions } from "./filter-model.ts";

export interface FilterChoicesOptions<Msg> {
  readonly filter: FilterDefinition;
  readonly selected: readonly string[];
  readonly path: readonly string[];
  readonly query: string;
  readonly onToggle: (optionValue: string) => Msg;
  readonly onQuery?: ((text: string) => Msg | undefined) | undefined;
  readonly onDrill?: ((option: FilterOption) => Msg) | undefined;
  readonly onRetry?: Msg | undefined;
  readonly searchTone?: "field" | "soft" | "sheet" | undefined;
}

export const highlightedLabel = <Msg>(
  h: Html.H<Msg>,
  text: string,
  query: string
) => {
  const needle = Str.trim(query);

  if (needle === "") {
    return [text];
  }

  const at = Option.getOrElse(
    Str.indexOf(Str.toLowerCase(text), Str.toLowerCase(needle)),
    () => -1
  );

  if (at < 0) {
    return [text];
  }

  return [
    Str.slice(text, 0, at),
    h.mark
      .class("bg-brand-soft text-brand-soft-foreground rounded-sm px-0.5")
      .children(Str.slice(text, at, at + needle.length)),
    Str.slice(text, at + needle.length),
  ];
};

interface Row {
  readonly option: FilterOption;
  readonly path: readonly string[];
}

export const FilterChoices = <Msg>(
  h: Html.H<Msg>,
  options: FilterChoicesOptions<Msg>
) => {
  const { filter } = options;
  const level = optionsAtPath(filter, options.path);
  const searching = Str.trim(options.query) !== "";

  const needsSearch =
    level.length > 8 ||
    Arr.some(level, (option) => (option.children?.length ?? 0) > 0);

  const rows: readonly Row[] = searching
    ? Arr.map(
        searchOptions(filter, options.query),
        (match: FilterOptionMatch) => ({
          option: match.option,
          path: match.path,
        })
      )
    : Arr.map(level, (option) => ({
        option,
        path: pathLabels(filter, options.path),
      }));

  const shownValues = new Set(Arr.map(rows, (row) => row.option.value));

  const levelSelected = Arr.filter(options.selected, (value) =>
    shownValues.has(value)
  );

  const crumbs = pathLabels(filter, options.path);

  const breadcrumb =
    options.path.length === 0
      ? null
      : h.div.class("flex flex-wrap items-center gap-1 text-detail").children(
          Arr.flatMap(crumbs, (label, index) => {
            const last = index === crumbs.length - 1;

            const current = h.span
              .class(last ? "text-foreground" : "text-muted-foreground")
              .children(label);

            return index === 0
              ? [current]
              : [
                  h.span
                    .class("text-muted-foreground")
                    .attr("aria-hidden", "true")
                    .children(">"),
                  current,
                ];
          })
        );

  let searchGroupSize: "touch" | "filter-search" | "sheet-search" = "touch";

  if (options.searchTone === "soft") {
    searchGroupSize = "filter-search";
  } else if (options.searchTone === "sheet") {
    searchGroupSize = "sheet-search";
  }

  const sheetTone = options.searchTone === "sheet";

  const searchBox =
    !needsSearch || options.onQuery === undefined
      ? null
      : InputGroup(h, {
          size: searchGroupSize,
        }).children(
          InputIcon(h, {
            class: sheetTone ? "ms-3.5 me-2.5 [&_svg]:size-[18px]" : undefined,
          }).children(
            LucideIcon(h, {
              class: sheetTone ? "size-[18px] shrink-0" : "size-4 shrink-0",
              icon: Search,
            })
          ),
          Input(h, {
            onUpdate: ({ value }) => options.onQuery?.(value),
            props: { value: options.query },
          })
            .attr("aria-label", `Search ${filter.searchLabel ?? filter.label}`)
            .attr("placeholder", `Search ${filter.searchLabel ?? filter.label}`)
        );

  const loadingBody =
    filter.status === "loading"
      ? h.div
          .attr("aria-busy", "true")
          .class("flex flex-col gap-2.5 py-1")
          .children(
            h.span
              .attr("role", "status")
              .class("sr-only")
              .children(`Loading ${filter.label} choices`),
            Skeleton(h, { class: "h-5 w-40" }),
            Skeleton(h, { class: "h-5 w-32" }),
            Skeleton(h, { class: "h-5 w-36" })
          )
      : null;

  const failedBody =
    filter.status === "failed"
      ? h.div
          .attr("role", "alert")
          .class("flex flex-col items-start gap-2 py-1")
          .children(
            h.p
              .class("m-0 text-sm text-muted-foreground")
              .children(`Choices for ${filter.label} failed to load.`),
            options.onRetry === undefined
              ? null
              : Button(h, {
                  onPress: options.onRetry,
                  size: "sm",
                  variant: "secondary",
                }).children("Retry")
          )
      : null;

  const choicesBody =
    rows.length === 0
      ? h.p
          .class("m-0 py-1 text-sm text-muted-foreground")
          .children(searching ? "No choices match your search." : "No choices.")
      : CheckboxGroup(h, {
          onEmit: {
            Updated: ({ value: next }) => {
              const added = Option.getOrUndefined(
                Arr.findFirst(next, (value) => !levelSelected.includes(value))
              );

              const removed = Option.getOrUndefined(
                Arr.findFirst(levelSelected, (value) => !next.includes(value))
              );

              const toggled = added ?? removed;

              return toggled === undefined
                ? undefined
                : options.onToggle(toggled);
            },
          },
          props: { name: filter.id, value: levelSelected },
          view: (group) =>
            CheckboxGroupRoot(h, group, { class: "gap-1" })
              .attr("aria-label", filter.label)
              .children(
                Arr.map(rows, (row) => {
                  const selected = options.selected.includes(row.option.value);

                  const hasChildren = (row.option.children?.length ?? 0) > 0;

                  const secondLine =
                    searching && row.path.length > 0
                      ? Arr.join(row.path, " > ")
                      : (row.option.description ?? "");

                  return h.div
                    .key(row.option.value)
                    .class("flex min-h-11 flex-row items-center gap-1")
                    .children(
                      CheckboxGroupItem(h, {
                        class: "min-w-0 flex-1",
                      }).children(
                        Checkbox(h, {
                          key: `box-${row.option.value}`,
                          props: { value: row.option.value },
                          view: (checkbox) =>
                            CheckboxRoot(h, checkbox)
                              .attr("aria-label", row.option.label)
                              .children(CheckboxIndicator(h, checkbox)),
                        }),
                        h.span
                          .class(
                            cn(
                              "flex min-w-0 flex-1 flex-col",
                              selected ? "font-semibold" : undefined
                            )
                          )
                          .children(
                            h.span
                              .class("min-h-0 truncate")
                              .children(
                                highlightedLabel(
                                  h,
                                  row.option.label,
                                  options.query
                                )
                              ),
                            secondLine === ""
                              ? null
                              : h.span
                                  .class(
                                    "min-h-0 truncate text-xs text-muted-foreground"
                                  )
                                  .children(secondLine),
                            row.option.description !== undefined &&
                              searching &&
                              row.path.length > 0
                              ? h.span
                                  .class(
                                    "min-h-0 truncate text-xs text-muted-foreground"
                                  )
                                  .children(row.option.description)
                              : null
                          ),
                        row.option.count === undefined
                          ? null
                          : h.span
                              .class("shrink-0 text-xs text-muted-foreground")
                              .children(String(row.option.count))
                      ),
                      hasChildren && options.onDrill !== undefined
                        ? Button(h, {
                            onPress: options.onDrill(row.option),
                            size: "icon-sm",
                            variant: "ghost",
                          })
                            .attr("aria-label", `Open ${row.option.label}`)
                            .children(
                              LucideIcon(h, {
                                class: "size-4 shrink-0",
                                icon: ChevronRight,
                              })
                            )
                        : null
                    );
                })
              ),
        });

  const body = loadingBody ?? failedBody ?? choicesBody;

  return h.div
    .class("flex min-w-0 flex-col gap-2")
    .children(breadcrumb, searchBox, body);
};
