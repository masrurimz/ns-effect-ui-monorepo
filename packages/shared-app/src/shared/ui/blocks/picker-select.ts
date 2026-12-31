import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import type { Html } from "effect/ui/html";
import { Select } from "effect/ui/kit";
import { Check, ChevronDown } from "lucide";
import type { IconNode } from "lucide";

import { Button } from "#ui/button";
import {
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectLabel,
  SelectList,
  SelectPositioner,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "#ui/select";

import { FormRowFrame } from "./form/form-row.ts";
import { LucideIcon } from "./lucide-icon.ts";
import {
  PickerOption,
  pickerOptionDescriptionId,
  pickerOptionKitItem,
  pickerOptionRuns,
} from "./picker-option.ts";
import type { PickerOptionFields } from "./picker-option.ts";
import {
  PickerFieldTrigger,
  PickerRowLabel,
  PickerRowMessage,
  PickerRowTrigger,
  SheetDialog,
  SheetHeader,
  pickerRowMessageId,
} from "./picker-surface.ts";
import type { PickerRowOptions, PickerSurfaceKind } from "./picker-surface.ts";

export type PickerSelectItem<Msg = never> = {
  readonly disabled?: boolean | undefined;
  readonly label: string;
  readonly value: string;
} & PickerOptionFields<Msg>;

export interface PickerSelectOptions<Msg> extends PickerRowOptions<Msg> {
  readonly compact?: boolean | undefined;
  readonly edgeToEdge?: boolean | undefined;
  readonly icon?: IconNode | undefined;
  readonly id?: string | undefined;
  readonly key?: string | undefined;
  readonly insetBottom?: number | undefined;
  readonly items: readonly PickerSelectItem<Msg>[];
  readonly keyboardHeight?: number | undefined;
  readonly label: string;
  readonly name?: string | undefined;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly onPicked: (value: string) => Msg;
  readonly onSettled?: (() => Msg) | undefined;
  readonly open: boolean;
  readonly placeholder?: string | undefined;
  readonly surface: PickerSurfaceKind;
  readonly value: string;
}

export const PickerSelect = <Msg>(
  h: Html.H<Msg>,
  options: PickerSelectOptions<Msg>
) => {
  const row = options.look === "row";

  const labelHidden = row
    ? false
    : options.compact === true || options.icon !== undefined;

  const baseId = options.id ?? "picker-select";

  if (options.surface === "sheet") {
    const current = Option.getOrUndefined(
      Arr.findFirst(options.items, (item) => item.value === options.value)
    );

    const messageId = pickerRowMessageId(options.id);

    const trigger =
      options.icon === undefined
        ? PickerFieldTrigger(h, {
            compact: options.compact,
            id: options.id,
            label: options.label,
            onOpen: options.onOpenChange(true),
            placeholder: options.placeholder,
            text: current?.label ?? "",
          })
        : Button(h, {
            onPress: options.onOpenChange(true),
            size: "touch-icon",
            variant: "ghost",
          })
            .attr("aria-label", options.label)
            .children(
              LucideIcon(h, { class: "size-5 shrink-0", icon: options.icon })
            );

    const rowMessage = PickerRowMessage(h, {
      error: options.error,
      help: options.help,
      id: options.id,
    });

    const rowTrigger = FormRowFrame(h, {
      label: PickerRowLabel(h, {
        htmlFor: options.id,
        label: options.label,
        optional: options.optional ?? false,
      }),
      control: PickerRowTrigger(h, {
        describedBy:
          options.error === undefined && options.help === undefined
            ? undefined
            : messageId,
        disabled: options.locked ?? false,
        id: options.id,
        invalid: options.error !== undefined,
        label: options.label,
        onOpen: options.onOpenChange(true),
        placeholder: options.placeholder,
        text: current?.label ?? "",
      }),
      leading: options.leading,
      message: rowMessage ?? undefined,
      invalid: options.error !== undefined,
      locked: options.locked ?? false,
    });

    const sheet = SheetDialog(h, {
      edgeToEdge: options.edgeToEdge,
      insetBottom: options.insetBottom,
      keyboardHeight: options.keyboardHeight,
      label: options.label,
      onCancel: options.onOpenChange(false),
      onSwipeClose: options.onOpenChange(false),
      open: options.open,
    }).children(
      h.div.class("mx-auto w-full max-w-160").children(
        SheetHeader(h, {
          label: options.label,
          onClose: options.onOpenChange(false),
        }),
        h.div
          .attr("role", "group")
          .attr("aria-label", options.label)
          .class("flex flex-col gap-1")
          .children(
            Arr.flatMap(pickerOptionRuns(options.items), (run) => [
              run.group === null
                ? null
                : h.div
                    .class(
                      "px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground"
                    )
                    .children(run.group),
              ...Arr.map(run.items, (item) => {
                const selected = item.value === options.value;

                return Button(h, {
                  onPress: options.onPicked(item.value),
                  props: { disabled: item.disabled ?? false },
                  size: "touch-row",
                  variant: "option",
                })
                  .key(item.value)
                  .attr("aria-current", selected ? "true" : undefined)
                  .attr(
                    "aria-describedby",
                    item.description === undefined
                      ? undefined
                      : pickerOptionDescriptionId(baseId, item.value)
                  )
                  .attr("aria-label", `${options.label} ${item.label}`)
                  .children(
                    PickerOption(h, {
                      description: item.description,
                      descriptionId:
                        item.description === undefined
                          ? undefined
                          : pickerOptionDescriptionId(baseId, item.value),
                      eyebrow: item.eyebrow,
                      icon: item.icon,
                      leading: item.leading,
                      selected,
                      title: item.label,
                      trailing: item.trailing,
                    })
                  );
              }),
            ])
          )
      )
    );

    const sheetLabel = labelHidden
      ? null
      : h.label
          .class("mb-1.5 text-sm leading-snug font-semibold text-foreground")
          .children(options.label);

    return h.div
      .class("flex flex-col")
      .children(row ? rowTrigger : sheetLabel, row ? null : trigger, sheet);
  }

  return Select(h, {
    key: options.key,
    onEmit: {
      Picked: ({ value }) => options.onPicked(String(value)),
      RequestedClose: () => options.onOpenChange(false),
      RequestedOpen: () => options.onOpenChange(true),
      Settled: () => options.onSettled?.(),
    },
    props: {
      id: options.id,
      items: Arr.map(options.items, (item) => pickerOptionKitItem(item, false)),
      name: options.name,
      open: options.open,
      placeholder: options.placeholder,
      topLayer: true,
      value: options.value,
    },
    view: (select) => {
      const popup = SelectPopup(h, select, {
        size: options.icon === undefined ? "touch" : "icon",
      }).children(
        SelectList(h, select).children(
          Arr.flatMap(pickerOptionRuns(options.items), (run) => {
            const entries = Arr.map(run.items, (item) => {
              const selected = item.value === options.value;

              const option = PickerOption(h, {
                description: item.description,
                descriptionId:
                  item.description === undefined
                    ? undefined
                    : pickerOptionDescriptionId(baseId, item.value),
                eyebrow: item.eyebrow,
                icon: item.icon,
                leading: item.leading,
                selected: false,
                title: item.label,
                trailing: item.trailing,
              });

              const entry = SelectItem(h, select, {
                value: item.value,
              })
                .key(item.value)
                .attr(
                  "aria-describedby",
                  item.description === undefined
                    ? undefined
                    : pickerOptionDescriptionId(baseId, item.value)
                )
                .attr("aria-label", `${options.label} ${item.label}`)
                .children(
                  option,
                  selected
                    ? LucideIcon(h, {
                        class: "text-foreground size-4 shrink-0",
                        icon: Check,
                      })
                    : h.span.class("size-4 shrink-0")
                );

              return entry;
            });

            return run.group === null
              ? entries
              : [
                  SelectGroup(h, select, { group: run.group }).children(
                    SelectGroupLabel(h, select, {
                      group: run.group,
                    }).children(run.group),
                    ...entries
                  ),
                ];
          })
        )
      );

      const positioned = SelectPositioner(h, select).children(popup);

      const messageId = pickerRowMessageId(options.id);

      let triggerSize: "bare" | "default" | "touch" = "touch";

      if (row) {
        triggerSize = "bare";
      } else if (options.compact === true) {
        triggerSize = "default";
      }

      const control =
        options.icon === undefined
          ? SelectTrigger(h, select, {
              class: options.compact === true ? "min-w-32" : undefined,
              size: triggerSize,
            })
              .attr(
                "aria-describedby",
                row &&
                  (options.error !== undefined || options.help !== undefined)
                  ? messageId
                  : undefined
              )
              .attr(
                "aria-invalid",
                row && options.error !== undefined ? "true" : undefined
              )
              .children(
                SelectValue(h, select),
                LucideIcon(h, {
                  class: "text-muted-foreground size-[18px] shrink-0",
                  icon: ChevronDown,
                })
              )
          : SelectTrigger(h, select, { size: "icon" }).children(
              LucideIcon(h, { class: "size-5 shrink-0", icon: options.icon })
            );

      const label = SelectLabel(h, select, {
        hidden: row ? false : labelHidden,
        size: row ? "row" : undefined,
      }).children(options.label);

      const rowMessage = PickerRowMessage(h, {
        error: options.error,
        help: options.help,
        id: options.id,
      });

      return h.div.class("flex flex-col").children(
        row
          ? FormRowFrame(h, {
              label,
              control,
              leading: options.leading,
              message: rowMessage ?? undefined,
              invalid: options.error !== undefined,
              locked: options.locked ?? false,
            })
          : label,
        row ? null : control,
        positioned
      );
    },
  });
};
