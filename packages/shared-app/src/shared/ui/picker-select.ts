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
} from "./effectcn/index.ts";
import { FIELD_CLASS, FIELD_LABEL_CLASS } from "./form-field.ts";
import {
  GroupedSeparator,
  popoverOptionRowClass,
  SheetOptionRow,
  sheetCardClass,
} from "./grouped-row.ts";
import { LucideIcon } from "./lucide-icon.ts";
import {
  PickerFieldTrigger,
  SheetCloseButton,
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
    const current = options.items.find((item) => item.value === options.value);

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
      onCancel: options.onOpenChange(false),
      open: options.open,
    }).children(
      h.div.class("mx-auto w-full max-w-[640px]").children(
        SheetHeader(h, {
          label: options.label,
          trailing: SheetCloseButton(h, options.onOpenChange(false)),
        }),
        h.div
          .attr("data-sheet-card", "")
          .attr("role", "listbox")
          .attr("aria-label", `${options.label} options`)
          .class(sheetCardClass)
          .children(
            options.items.flatMap((item, index) => {
              const selected = item.value === options.value;

              const row = SheetOptionRow(h, {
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
                  ? LucideIcon(h, Check, "text-foreground size-4 shrink-0")
                  : h.span.class("size-4 shrink-0")
              );

              return index === 0 ? [row] : [GroupedSeparator(h), row];
            })
          )
      )
    );

    return h.div
      .class("flex flex-col")
      .children(
        h.label.class(`${FIELD_LABEL_CLASS} mb-1.5`).children(options.label),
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
      const popup = SelectPopup(h, select, { class: "bg-card" }).children(
        SelectList(h, select).children(
          options.items.map((item) => {
            const selected = item.value === options.value;

            return SelectItem(h, select, {
              class: `${popoverOptionRowClass} [&_svg]:size-4 [&_svg]:text-foreground`,
              value: item.value,
            })
              .attr("aria-label", `${options.label} ${item.label}`)
              .children(
                SelectItemText(h, select).children(item.label),
                selected
                  ? LucideIcon(h, Check, "text-foreground size-4 shrink-0")
                  : h.span.class("size-4 shrink-0")
              );
          })
        )
      );

      const positioned = SelectPositioner(h, select).children(popup);

      return h.div.class("flex flex-col").children(
        SelectLabel(h, select, {
          class: `${FIELD_LABEL_CLASS} mb-1.5`,
        }).children(options.label),
        SelectTrigger(h, select, { class: FIELD_CLASS }).children(
          SelectValue(h, select),
          LucideIcon(h, ChevronDown, "text-muted-foreground size-4 shrink-0")
        ),
        positioned
      );
    },
  });
};
