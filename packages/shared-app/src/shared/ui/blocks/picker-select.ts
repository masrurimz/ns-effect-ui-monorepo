import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import type { Html } from "effect/ui/html";
import { Select } from "effect/ui/kit";
import { Check, ChevronDown } from "lucide";

import {
  SelectItem,
  SelectItemText,
  SelectLabel,
  SelectList,
  SelectPositioner,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "#ui/select";

import { SheetOptionRow } from "./grouped-row.ts";
import { LucideIcon } from "./lucide-icon.ts";
import {
  PickerFieldTrigger,
  SheetDialog,
  SheetHeader,
} from "./picker-surface.ts";
import type { PickerSurfaceKind } from "./picker-surface.ts";

export interface PickerSelectItem {
  readonly disabled?: boolean | undefined;
  readonly label: string;
  readonly value: string;
}

export interface PickerSelectOptions<Msg> {
  readonly edgeToEdge?: boolean | undefined;
  readonly id?: string | undefined;
  readonly insetBottom?: number | undefined;
  readonly items: readonly PickerSelectItem[];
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
  if (options.surface === "sheet") {
    const current = Option.getOrUndefined(
      Arr.findFirst(options.items, (item) => item.value === options.value)
    );

    const trigger = PickerFieldTrigger(h, {
      id: options.id,
      label: options.label,
      onOpen: options.onOpenChange(true),
      placeholder: options.placeholder,
      text: current?.label ?? "",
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
          .attr("role", "listbox")
          .attr("aria-label", `${options.label} options`)
          .class("flex flex-col gap-1")
          .children(
            Arr.map(options.items, (item) => {
              const selected = item.value === options.value;

              return SheetOptionRow(h, {
                ariaLabel: `${options.label} ${item.label}`,
                disabled: item.disabled,
                id:
                  options.id === undefined
                    ? undefined
                    : `${options.id}-option-${item.value}`,
                onPicked:
                  item.disabled === true
                    ? undefined
                    : options.onPicked(item.value),
                selected,
              }).children(
                h.span.class("min-w-0 flex-1 truncate").children(item.label),
                selected
                  ? LucideIcon(h, {
                      class: "text-foreground size-4 shrink-0",
                      icon: Check,
                    })
                  : h.span.class("size-4 shrink-0")
              );
            })
          )
      )
    );

    return h.div
      .class("flex flex-col")
      .children(
        h.label
          .class("mb-1.5 text-sm leading-snug font-semibold text-foreground")
          .children(options.label),
        trigger,
        sheet
      );
  }

  return Select(h, {
    onEmit: {
      Picked: ({ value }) => options.onPicked(String(value)),
      RequestedClose: () => options.onOpenChange(false),
      RequestedOpen: () => options.onOpenChange(true),
      Settled: () => options.onSettled?.(),
    },
    props: {
      id: options.id,
      items: options.items,
      name: options.name,
      open: options.open,
      placeholder: options.placeholder,
      topLayer: true,
      value: options.value,
    },
    view: (select) => {
      const popup = SelectPopup(h, select, { size: "touch" }).children(
        SelectList(h, select).children(
          Arr.map(options.items, (item) => {
            const selected = item.value === options.value;

            return SelectItem(h, select, {
              value: item.value,
            })
              .attr("aria-label", `${options.label} ${item.label}`)
              .children(
                SelectItemText(h, select).children(item.label),
                selected
                  ? LucideIcon(h, {
                      class: "text-foreground size-4 shrink-0",
                      icon: Check,
                    })
                  : h.span.class("size-4 shrink-0")
              );
          })
        )
      );

      const positioned = SelectPositioner(h, select).children(popup);

      return h.div.class("flex flex-col").children(
        SelectLabel(h, select).children(options.label),
        SelectTrigger(h, select, { size: "touch" }).children(
          SelectValue(h, select),
          LucideIcon(h, {
            class: "text-muted-foreground size-4 shrink-0",
            icon: ChevronDown,
          })
        ),
        positioned
      );
    },
  });
};
