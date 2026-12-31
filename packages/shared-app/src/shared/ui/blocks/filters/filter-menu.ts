import * as Arr from "effect/Array";
import * as Equal from "effect/Equal";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from "lucide";

import { Button } from "#ui/button";
import { Input, InputGroup, InputIcon } from "#ui/input";
import { PopoverPopup, PopoverPositioner } from "#ui/popover";

import { LucideIcon } from "../lucide-icon.ts";
import { SheetDialog, SheetHeader } from "../picker-surface.ts";
import { FilterChoices, highlightedLabel } from "./filter-choices.ts";
import {
  activeCount,
  activeFilter,
  clearAll,
  clearFilter,
  cloneFilterValue,
  FilterDefinitionSchema,
  FilterValueSchema,
  groupHeading,
  optionLabel,
  searchFilters,
  summaryFor,
  toggleOption,
  visibleFilters,
} from "./filter-model.ts";

export const FiltersPropsSchema = Schema.Struct({
  definitions: Schema.Array(FilterDefinitionSchema),
  resultText: Schema.optional(Schema.String),
  surface: Schema.Literals(["desktop", "phone"]),
  value: FilterValueSchema,
});

export const FiltersEvents = UiSchema.TaggedEnum({
  Changed: { value: FilterValueSchema },
  Retried: { filterId: Schema.String },
  SearchedOptions: { filterId: Schema.String, text: Schema.String },
});

export type FiltersEvent = typeof FiltersEvents.Type;

const FiltersMessage = UiSchema.TaggedEnum({
  Back: {},
  ClearedAll: {},
  ClearedFilter: { filterId: Schema.String },
  Closed: {},
  DetailOpened: { filterId: Schema.String },
  Drilled: { value: Schema.String },
  FilterSearch: { text: Schema.String },
  Noop: {},
  Opened: {},
  OptionSearch: { text: Schema.String },
  OptionToggled: { filterId: Schema.String, value: Schema.String },
  Retried: { filterId: Schema.String },
  Shown: {},
});

const FiltersModel = Schema.Struct({
  activeId: Schema.String,
  detail: Schema.Boolean,
  draft: FilterValueSchema,
  filterSearch: Schema.String,
  open: Schema.Boolean,
  optionSearch: Schema.String,
  path: Schema.Array(Schema.String),
});

export const Filters = Html.component({
  events: FiltersEvents,
  message: FiltersMessage,
  model: FiltersModel,
  name: "Filters",
  props: FiltersPropsSchema,
}).make({
  init: ($) => ({
    activeId: visibleFilters($.props.definitions, $.props.value)[0]?.id ?? "",
    detail: false,
    draft: cloneFilterValue($.props.value),
    filterSearch: "",
    open: false,
    optionSearch: "",
    path: [],
  }),
  update: {
    Back: ($) =>
      $.model.path.length === 0
        ? $.evolve({ detail: false })
        : $.evolve({ path: $.model.path.slice(0, -1) }),
    ClearedAll: ($) =>
      $.props.surface === "phone"
        ? $.evolve({ draft: clearAll() })
        : $.emit(FiltersEvents.Changed({ value: clearAll() })),
    ClearedFilter: ($, { filterId }) => {
      const base = $.props.surface === "phone" ? $.model.draft : $.props.value;
      const next = clearFilter($.props.definitions, base, filterId);

      return $.props.surface === "phone"
        ? $.evolve({ draft: next })
        : $.emit(FiltersEvents.Changed({ value: next }));
    },
    Closed: ($) =>
      $.evolve({
        detail: false,
        draft: cloneFilterValue($.props.value),
        filterSearch: "",
        open: false,
        optionSearch: "",
        path: [],
      }),
    Noop: ($) => $.evolve({}),
    DetailOpened: ($, { filterId }) =>
      $.evolve({
        activeId: filterId,
        detail: true,
        optionSearch: "",
        path: [],
      }),
    Drilled: ($, { value }) =>
      $.evolve({ optionSearch: "", path: [...$.model.path, value] }),
    FilterSearch: ($, { text }) => $.evolve({ filterSearch: text }),
    Opened: ($) =>
      $.evolve({
        detail: false,
        draft: cloneFilterValue($.props.value),
        open: true,
        optionSearch: "",
        path: [],
      }),
    OptionSearch: ($, { text }) => {
      const base = $.props.surface === "phone" ? $.model.draft : $.props.value;
      const active = activeFilter($.props.definitions, base, $.model.activeId);

      return $.evolve({ optionSearch: text }).emit(
        FiltersEvents.SearchedOptions({
          filterId: active?.id ?? $.model.activeId,
          text,
        })
      );
    },
    OptionToggled: ($, { filterId, value }) => {
      const base = $.props.surface === "phone" ? $.model.draft : $.props.value;
      const next = toggleOption($.props.definitions, base, filterId, value);

      return $.props.surface === "phone"
        ? $.evolve({ draft: next })
        : $.emit(FiltersEvents.Changed({ value: next }));
    },
    Retried: ($, { filterId }) => $.emit(FiltersEvents.Retried({ filterId })),
    Shown: ($) =>
      $.evolve({ detail: false, open: false, path: [] }).emit(
        FiltersEvents.Changed({ value: cloneFilterValue($.model.draft) })
      ),
  },
  view: (h, model) => {
    const { definitions } = h.props;
    const { surface } = h.props;
    const applied = surface === "phone" ? model.draft : h.props.value;
    const visible = visibleFilters(definitions, applied);
    const active = activeFilter(definitions, applied, model.activeId);
    const count = activeCount(definitions, h.props.value);
    const draftChanged = !Equal.equals(applied, h.props.value);
    const resultText = h.props.resultText ?? "";
    const searched = searchFilters(visible, model.filterSearch);

    const trigger = (phonePress: boolean) =>
      Button(h, {
        onPress: phonePress ? FiltersMessage.Opened() : undefined,
        size: "pill-sm",
        variant: "outline",
      })
        .attr(
          "aria-label",
          count === 0 ? "Filters" : `Filters, ${count} active`
        )
        .attr("aria-haspopup", phonePress ? "dialog" : undefined)
        .children(
          LucideIcon(h, { class: "size-4 shrink-0", icon: SlidersHorizontal }),
          h.span.children("Filters"),
          count === 0
            ? null
            : h.span
                .class(
                  "inline-flex min-w-5 items-center justify-center rounded-full bg-brand-soft px-1.5 text-xs text-brand-soft-foreground"
                )
                .children(String(count))
        );

    if (surface === "phone") {
      const header =
        model.detail && active !== undefined
          ? h.div
              .class("mb-3 flex min-h-12 flex-row items-center gap-1")
              .children(
                Button(h, {
                  onPress: FiltersMessage.Back(),
                  size: "touch-icon",
                  variant: "ghost",
                })
                  .attr("aria-label", "Back")
                  .children(
                    LucideIcon(h, {
                      class: "size-5 shrink-0",
                      icon: ChevronLeft,
                    })
                  ),
                h.h2
                  .class(
                    "min-w-0 flex-1 text-center text-lg leading-6 font-semibold"
                  )
                  .children(
                    model.path.length === 0
                      ? active.label
                      : (optionLabel(active.options, model.path.at(-1) ?? "") ??
                          active.label)
                  ),
                Button(h, {
                  onPress: FiltersMessage.ClearedFilter({
                    filterId: active.id,
                  }),
                  props: { disabled: (applied[active.id]?.length ?? 0) === 0 },
                  size: "sm",
                  variant: "ghost",
                }).children("Clear")
              )
          : SheetHeader(h, {
              label: "Filter",
              onClose: FiltersMessage.Closed(),
              trailing: Button(h, {
                onPress: FiltersMessage.ClearedAll(),
                props: { disabled: count === 0 },
                size: "sm",
                variant: "ghost",
              }).children("Clear all"),
            });

      const listRows = Arr.flatMap(searched, (filter, index) => {
        const heading = groupHeading(searched, index, filter);

        return [
          heading === undefined
            ? null
            : h.span
                .key(`group-${heading}`)
                .class("px-4 pt-2 pb-0.5 text-xs text-muted-foreground")
                .children(heading),
          Button(h, {
            class: "w-full",
            onPress: FiltersMessage.DetailOpened({
              filterId: filter.id,
            }),
            size: filter.parent === undefined ? "touch-row" : "touch-row-child",
            variant: "surface",
          })
            .key(filter.id)
            .children(
              h.span
                .class("min-w-0 flex-1 truncate text-start")
                .children(
                  highlightedLabel(h, filter.label, model.filterSearch)
                ),
              h.span
                .class(
                  (applied[filter.id]?.length ?? 0) === 0
                    ? "shrink-0 text-sm text-muted-foreground"
                    : "shrink-0 text-sm text-brand"
                )
                .children(summaryFor(filter, applied)),
              LucideIcon(h, {
                class: "size-4 shrink-0 text-muted-foreground",
                icon: ChevronRight,
              })
            ),
        ];
      });

      return h.div.class("flex flex-col").children(
        trigger(true),
        SheetDialog(h, {
          label: "Filter",
          onCancel: FiltersMessage.Closed(),
          onSwipeClose: FiltersMessage.Closed(),
          open: model.open,
        }).children(
          h.div.class("mx-auto flex w-full max-w-160 flex-col gap-3").children(
            header,
            model.detail && active !== undefined
              ? FilterChoices(h, {
                  filter: active,
                  onDrill: (option) =>
                    FiltersMessage.Drilled({ value: option.value }),
                  onQuery: (text) => FiltersMessage.OptionSearch({ text }),
                  onRetry: FiltersMessage.Retried({ filterId: active.id }),
                  onToggle: (value) =>
                    FiltersMessage.OptionToggled({
                      filterId: active.id,
                      value,
                    }),
                  path: model.path,
                  query: model.optionSearch,
                  selected: applied[active.id] ?? [],
                })
              : h.div
                  .class("flex flex-col gap-1")
                  .children(
                    searched.length === 0
                      ? h.p
                          .class("m-0 px-1 py-2 text-sm text-muted-foreground")
                          .children("No filters match.")
                      : null,
                    ...listRows
                  ),
            Button(h, {
              class: "w-full",
              onPress: FiltersMessage.Shown(),
              size: "touch-lg",
            }).children(
              draftChanged || resultText === ""
                ? "Show results"
                : `Show ${resultText}`
            )
          )
        )
      );
    }

    return Popover(h, {
      key: "filters-popover",
      onEmit: {
        RequestedClose: () => FiltersMessage.Closed(),
        RequestedOpen: () => FiltersMessage.Opened(),
        Settled: () => FiltersMessage.Noop(),
      },
      props: { align: "start", open: model.open, sideOffset: 8 },
      view: (popover) => {
        const leftRows = Arr.flatMap(searched, (filter, index) => {
          const heading = groupHeading(searched, index, filter);
          const isActive = active?.id === filter.id;
          const selectedCount = applied[filter.id]?.length ?? 0;

          return [
            heading === undefined
              ? null
              : h.span
                  .key(`group-${heading}`)
                  .class("px-2 pt-2 pb-0.5 text-xs text-muted-foreground")
                  .children(heading),
            Button(h, {
              class: "w-full",
              onPress: FiltersMessage.DetailOpened({
                filterId: filter.id,
              }),
              size: "row",
              variant: isActive ? "brand-active" : "ghost",
            })
              .key(filter.id)
              .attr("aria-current", isActive ? "true" : undefined)
              .children(
                h.span
                  .class("min-w-0 flex-1 truncate text-start")
                  .children(
                    highlightedLabel(h, filter.label, model.filterSearch)
                  ),
                selectedCount === 0
                  ? null
                  : h.span
                      .class("shrink-0 text-xs text-muted-foreground")
                      .children(String(selectedCount)),
                isActive
                  ? LucideIcon(h, {
                      class: "size-4 shrink-0",
                      icon: ChevronRight,
                    })
                  : null
              ),
          ];
        });

        const rightCard = h.div
          .class(
            "m-2 ms-0 flex min-w-0 flex-1 flex-col rounded-xl border border-border bg-card p-3"
          )
          .children(
            active === undefined
              ? h.p
                  .class("m-0 text-sm text-muted-foreground")
                  .children("No filters.")
              : null,
            active === undefined
              ? null
              : h.div
                  .class(
                    "mb-2 flex flex-row items-center justify-between gap-2"
                  )
                  .children(
                    h.span
                      .class("min-w-0 flex-1 truncate font-semibold")
                      .children(active.label),
                    Button(h, {
                      onPress: FiltersMessage.ClearedFilter({
                        filterId: active.id,
                      }),
                      props: {
                        disabled: (applied[active.id]?.length ?? 0) === 0,
                      },
                      size: "sm",
                      variant: "ghost",
                    }).children("Clear")
                  ),
            active === undefined
              ? null
              : h.div.class("min-h-0 flex-1 overflow-y-auto").children(
                  FilterChoices(h, {
                    filter: active,
                    onDrill: (option) =>
                      FiltersMessage.Drilled({ value: option.value }),
                    onQuery: (text) => FiltersMessage.OptionSearch({ text }),
                    onRetry: FiltersMessage.Retried({
                      filterId: active.id,
                    }),
                    onToggle: (value) =>
                      FiltersMessage.OptionToggled({
                        filterId: active.id,
                        value,
                      }),
                    path: model.path,
                    query: model.optionSearch,
                    selected: applied[active.id] ?? [],
                  })
                )
          );

        const popup = PopoverPopup(h, popover, { size: "panel" }).children(
          h.div.class("flex min-h-0 min-w-0 flex-1 flex-row").children(
            h.div
              .class(
                "flex w-56 shrink-0 flex-col gap-1 overflow-y-auto bg-nav-1 p-3 text-foreground"
              )
              .children(
                InputGroup(h, { size: "search" }).children(
                  InputIcon(h).children(
                    LucideIcon(h, { class: "size-4 shrink-0", icon: Search })
                  ),
                  Input(h, {
                    onUpdate: ({ value }) =>
                      FiltersMessage.FilterSearch({ text: value }),
                    props: { value: model.filterSearch },
                  })
                    .attr("aria-label", "Search filters")
                    .attr("placeholder", "Search filters")
                ),
                searched.length === 0
                  ? h.p
                      .class("m-0 px-2 py-2 text-sm text-muted-foreground")
                      .children("No filters match.")
                  : null,
                ...leftRows
              ),
            rightCard
          ),
          h.div
            .class(
              "flex shrink-0 flex-row items-center justify-between gap-2 border-t border-border px-4 py-2"
            )
            .children(
              h.span
                .class("text-sm text-muted-foreground")
                .children(resultText),
              Button(h, {
                onPress: FiltersMessage.ClearedAll(),
                props: { disabled: count === 0 },
                size: "sm",
                variant: "ghost",
              }).children("Clear all")
            )
        );

        return h.div
          .class("flex flex-col")
          .children(
            popover.trigger({ element: trigger(false) }),
            popover
              .portal(h.div)
              ?.children(PopoverPositioner(h, popover).children(popup))
          );
      },
    });
  },
});
