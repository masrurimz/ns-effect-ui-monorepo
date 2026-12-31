import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";
import type { IconNode } from "lucide";

import { Button, ButtonLink } from "#ui/button";
import type { ButtonSize } from "#ui/button";
import { ButtonGroup } from "#ui/button-group";

import { shellModeFor } from "../../../device/shell-mode.ts";
import { LucideIcon } from "../lucide-icon.ts";

export type FormPlacement = "phone" | "footer";

/** The shell's bottom bar shows on native phones and narrow windows. */
export const formPlacementFor = (device: {
  readonly viewportNative: boolean;
  readonly viewportWidth: number;
}): FormPlacement =>
  shellModeFor({
    height: 0,
    isNative: device.viewportNative,
    sidebarClosed: false,
    sidebarOverOpen: false,
    width: device.viewportWidth,
  }) === "bar"
    ? "phone"
    : "footer";

export interface FormActionsSubmitOptions {
  readonly busy?: boolean | undefined;
  readonly busyLabel?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly icon?: IconNode | undefined;
  readonly id: string;
  readonly label: string;
}

export interface FormActionsBackOptions<Msg> {
  readonly label: string;
  readonly onPress: Msg;
}

export interface FormActionsCancelPressOptions<Msg> {
  readonly label: string;
  readonly onPress: Msg;
}

export interface FormActionsCancelLinkOptions {
  readonly href: string;
  readonly label: string;
}

export type FormActionsCancelOptions<Msg> =
  | FormActionsCancelPressOptions<Msg>
  | FormActionsCancelLinkOptions;

export interface FormActionsSuggestionOptions<Msg> {
  readonly label: string;
  readonly onPress: Msg;
}

export interface FormActionsOptions<Msg> {
  readonly back?: FormActionsBackOptions<Msg> | undefined;
  readonly cancel?: FormActionsCancelOptions<Msg> | undefined;
  readonly insetBottom?: number | undefined;
  readonly keyboardHeight?: number | undefined;
  readonly next?: { readonly onPress: Msg } | undefined;
  readonly placement: FormPlacement;
  readonly submit: FormActionsSubmitOptions;
  readonly suggestions?:
    | readonly FormActionsSuggestionOptions<Msg>[]
    | undefined;
}

const submitIconClasses = {
  "size-5.25 shrink-0": "size-5.25 shrink-0",
  "size-4 shrink-0": "size-4 shrink-0",
  "size-5 shrink-0": "size-5 shrink-0",
} as const;

type SubmitIconClass = keyof typeof submitIconClasses;

const submitButton = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly iconClass: SubmitIconClass;
    readonly size: ButtonSize;
    readonly submit: FormActionsSubmitOptions;
  }
) => {
  const { submit } = options;
  const busy = submit.busy === true;

  return Button(h, {
    loading: busy,
    props: busy
      ? { type: "submit" }
      : { disabled: submit.disabled === true, type: "submit" },
    size: options.size,
  })
    .id(submit.id)
    .children(
      submit.icon === undefined
        ? null
        : LucideIcon(h, {
            class: submitIconClasses[options.iconClass],
            icon: submit.icon,
          }),
      busy ? (submit.busyLabel ?? submit.label) : submit.label
    );
};

const cancelButton = <Msg>(
  h: Html.H<Msg>,
  cancel: FormActionsCancelOptions<Msg>
) =>
  "href" in cancel
    ? ButtonLink(h, {
        href: cancel.href,
        size: "touch",
        variant: "ghost",
      }).children(cancel.label)
    : Button(h, {
        onPress: cancel.onPress,
        size: "touch",
        variant: "ghost",
      }).children(cancel.label);

const keyboardBar = <Msg>(h: Html.H<Msg>, options: FormActionsOptions<Msg>) => {
  const suggestions = options.suggestions ?? [];

  return h.div.class("relative w-full").children(
    h.div.class("glass flex w-full items-center gap-1.5 px-2 py-1.5").children(
      suggestions.length === 0
        ? null
        : h.div
            .class("flex min-w-0 items-center gap-1.5 overflow-x-auto")
            .children(
              ...Arr.map(suggestions, (suggestion) =>
                Button(h, {
                  onPress: suggestion.onPress,
                  size: "bar",
                  variant: "surface",
                }).children(suggestion.label)
              )
            ),
      h.div.class("ms-auto flex shrink-0 items-center gap-1.5").children(
        options.next === undefined
          ? null
          : Button(h, {
              onPress: options.next.onPress,
              size: "bar",
              variant: "ghost",
            }).children("Next"),
        submitButton(h, {
          iconClass: "size-4 shrink-0",
          size: "bar",
          submit: options.submit,
        })
      )
    ),
    h.div
      .attr("aria-hidden", "true")
      .class("scroll-edge-fade pointer-events-none absolute inset-x-0 top-full")
      .style({ "--edge-dir": "to bottom" })
  );
};

const floatingActions = <Msg>(
  h: Html.H<Msg>,
  options: FormActionsOptions<Msg>
) => {
  const { back } = options;

  if (back === undefined) {
    return submitButton(h, {
      iconClass: "size-5.25 shrink-0",
      size: "phone-action",
      submit: options.submit,
    });
  }

  return ButtonGroup(h, {
    label: `${back.label}, ${options.submit.label}`,
    variant: "glass",
  }).children(
    Button(h, {
      onPress: back.onPress,
      size: "phone-group",
      variant: "ghost",
    }).children(back.label),
    submitButton(h, {
      iconClass: "size-5 shrink-0",
      size: "phone-group",
      submit: options.submit,
    })
  );
};

/**
 * The actions at the end of a form, drawn for the surface the form is on.
 * Put it inside the form: the submit button is a real `type="submit"`, so
 * the caller's form handles it. On a phone it floats in a manual popover,
 * in the top layer above the shell's glass bar but still inside the form
 * in the DOM; a sheet or dialog opened later covers it. Without popover
 * support it stays in flow as a right-aligned row at the end of the form.
 * `insetBottom` lifts it clear of the device inset, in px.
 */
export const FormActions = <Msg>(
  h: Html.H<Msg>,
  options: FormActionsOptions<Msg>
) => {
  if (options.placement === "footer") {
    return h.div.class("flex flex-row items-center justify-end gap-2").children(
      options.cancel === undefined ? null : cancelButton(h, options.cancel),
      submitButton(h, {
        iconClass: "size-4 shrink-0",
        size: "touch",
        submit: options.submit,
      })
    );
  }

  const insetBottom = options.insetBottom ?? 0;
  const keyboardHeight = options.keyboardHeight ?? 0;
  const keyboardOpen = keyboardHeight > 0;

  return h.div
    .attr("data-form-actions", "")
    .popover("manual", true)
    .class(
      keyboardOpen
        ? "form-actions-popover start-0 end-0 bottom-[var(--form-actions-keyboard-bottom)] flex w-full"
        : "form-actions-popover bottom-[calc(var(--form-action-bottom)+var(--form-actions-inset-bottom))] start-auto end-[var(--form-action-right)] flex items-end justify-end"
    )
    .style(
      keyboardOpen
        ? {
            "--form-actions-keyboard-bottom": `${keyboardHeight + insetBottom}px`,
          }
        : { "--form-actions-inset-bottom": `${insetBottom}px` }
    )
    .children(
      keyboardOpen ? keyboardBar(h, options) : floatingActions(h, options)
    );
};

export interface FormActionsSpacerOptions {
  readonly insetBottom?: number | undefined;
  readonly keyboardHeight?: number | undefined;
  readonly placement: FormPlacement;
  readonly withBack?: boolean | undefined;
}

/** In-flow clearance so the form's last row scrolls clear of the floating actions. */
export const FormActionsSpacer = <Msg>(
  h: Html.H<Msg>,
  options: FormActionsSpacerOptions
) => {
  const insetBottom = options.insetBottom ?? 0;

  let height = 84 + insetBottom;

  if (options.placement === "footer") {
    height = 0;
  } else if ((options.keyboardHeight ?? 0) > 0) {
    height = 56 + insetBottom;
  } else if (options.withBack === true) {
    height = 90 + insetBottom;
  }

  return h.div
    .attr("aria-hidden", "true")
    .class(options.placement === "footer" ? "hidden" : "shrink-0")
    .style({ height: `${height}px` });
};
