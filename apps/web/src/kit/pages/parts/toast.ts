import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastIcon,
  ToastText,
  ToastTitle,
  ToastViewport,
  Toaster,
} from "@ns-effect-ui/shared/ui/toast";
import type { ToastPosition } from "@ns-effect-ui/shared/ui/toast";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ToastData, ToastProvider } from "effect/ui/kit";
import { BellRing } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const toastPositions: readonly ToastPosition[] = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

const ToastMessageSchema = UiSchema.TaggedEnum({
  ToastAdded: { toast: ToastData },
  ToastClosed: { id: Schema.String },
  ToastActioned: { id: Schema.String },
});

const ToastModelSchema = Schema.Struct({});

type ToastKind =
  | "success"
  | "error"
  | "warning"
  | "info"
  | "loading"
  | "sticky"
  | "priority"
  | "undo";

const toastData: Readonly<Record<ToastKind, ToastData>> = {
  error: {
    description: "Check the amount and try again.",
    id: "toast-error",
    title: "Could not save",
    type: "error",
  },
  info: {
    description: "Undo is open for a while.",
    id: "toast-info",
    title: "Deleted",
    type: "info",
  },
  loading: {
    description: "Saving the invoice.",
    id: "toast-loading",
    title: "Loading",
    type: "loading",
  },
  priority: {
    description: "Announced at once.",
    id: "toast-priority",
    priority: "high",
    title: "Could not save",
    type: "error",
  },
  sticky: {
    description: "Stays until you close it.",
    id: "toast-sticky",
    timeout: 0,
    title: "Saved",
    type: "success",
  },
  success: {
    description: "Materials approved.",
    id: "toast-success",
    title: "Saved",
    type: "success",
  },
  undo: {
    description: "Deleted. Undo is open for a while.",
    id: "toast-undo",
    title: "Deleted “Labour”",
    type: "info",
  },
  warning: {
    description: "Still waiting on Pak Asep.",
    id: "toast-warning",
    title: "Waiting",
    type: "warning",
  },
};

const toastPositionData: Readonly<Record<ToastPosition, ToastData>> = {
  "bottom-center": {
    description: "Shown at bottom-center.",
    id: "toast-bottom-center",
    title: "Saved",
    type: "success",
  },
  "bottom-left": {
    description: "Shown at bottom-left.",
    id: "toast-bottom-left",
    title: "Saved",
    type: "success",
  },
  "bottom-right": {
    description: "Shown at bottom-right.",
    id: "toast-bottom-right",
    title: "Saved",
    type: "success",
  },
  "top-center": {
    description: "Shown at top-center.",
    id: "toast-top-center",
    title: "Saved",
    type: "success",
  },
  "top-left": {
    description: "Shown at top-left.",
    id: "toast-top-left",
    title: "Saved",
    type: "success",
  },
  "top-right": {
    description: "Shown at top-right.",
    id: "toast-top-right",
    title: "Saved",
    type: "success",
  },
};

const ToastPropsSchema = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals([
    "success",
    "error",
    "warning",
    "info",
    "loading",
    "sticky",
    "priority",
  ]),
  position: Schema.optional(
    Schema.Literals([
      "top-left",
      "top-center",
      "top-right",
      "bottom-left",
      "bottom-center",
      "bottom-right",
    ])
  ),
});

const ToastComponent = Html.component({
  message: ToastMessageSchema,
  model: ToastModelSchema,
  name: "ToastSpecimen",
  props: ToastPropsSchema,
}).make({
  init: () => ({}),
  update: {
    ToastAdded: ($) => $.model,
    ToastClosed: ($) => $.model,
    ToastActioned: ($) => $.model,
  },
  view: (h) => {
    const { props } = h;
    const toast = toastData[props.kind];

    return ToastProvider(h, {
      key: `toast-provider-${props.id}`,
      onEmit: {
        Dismissed: ({ id: dismissedId }) =>
          ToastMessageSchema.ToastClosed({ id: dismissedId }),
      },
      props: {},
      view: (toastProvider) =>
        h.div.class("flex flex-col gap-2").children(
          Button(h, {
            onPress: ToastMessageSchema.ToastAdded({ toast }),
            variant: "secondary",
          }).children(
            props.kind === "priority"
              ? "Could not save, urgent"
              : `Show ${toast.title ?? "toast"}`
          ),
          Toaster(h, toastProvider, { position: props.position })
        ),
    });
  },
});

const PositionToastComponent = Html.component({
  message: ToastMessageSchema,
  model: ToastModelSchema,
  name: "PositionToastSpecimen",
  props: Schema.Struct({
    position: Schema.Literals([
      "top-left",
      "top-center",
      "top-right",
      "bottom-left",
      "bottom-center",
      "bottom-right",
    ]),
  }),
}).make({
  init: () => ({}),
  update: {
    ToastAdded: ($) => $.model,
    ToastClosed: ($) => $.model,
    ToastActioned: ($) => $.model,
  },
  view: (h) => {
    const { position } = h.props;
    const toast = toastPositionData[position];

    return ToastProvider(h, {
      key: `toast-provider-position-${position}`,
      onEmit: {
        Dismissed: ({ id: dismissedId }) =>
          ToastMessageSchema.ToastClosed({ id: dismissedId }),
      },
      props: {},
      view: (toastProvider) =>
        h.div.class("flex flex-col gap-2").children(
          Button(h, {
            onPress: ToastMessageSchema.ToastAdded({ toast }),
            variant: "secondary",
          }).children(`Saved, ${Str.replace(position, "-", " ")}`),
          Toaster(h, toastProvider, { position })
        ),
    });
  },
});

const ToastActionComponent = Html.component({
  message: ToastMessageSchema,
  model: ToastModelSchema,
  name: "ToastActionSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({}),
  update: {
    ToastAdded: ($) => $.model,
    ToastClosed: ($) => $.model,
    ToastActioned: ($) => $.model,
  },
  view: (h) =>
    ToastProvider(h, {
      key: "toast-provider-action",
      onEmit: {
        Dismissed: ({ id: dismissedId }) =>
          ToastMessageSchema.ToastClosed({ id: dismissedId }),
      },
      props: {},
      view: (toastProvider) =>
        h.div.class("flex flex-col gap-2").children(
          Button(h, {
            onPress: ToastMessageSchema.ToastAdded({ toast: toastData.undo }),
            variant: "secondary",
          }).children("Deleted “Labour”"),
          ToastViewport(h, toastProvider).children(
            Arr.map(toastProvider.toasts, (toast) =>
              Toast(h, toastProvider, toast).children(
                ToastContent(h, toastProvider, toast).children(
                  ToastIcon(h, toast),
                  ToastText(h).children(
                    ToastTitle(h, toastProvider, toast),
                    toast.description === undefined
                      ? null
                      : ToastDescription(h, toastProvider, toast)
                  ),
                  toast.type === "info"
                    ? ToastAction(h, toastProvider, toast)
                        .on(
                          "click",
                          ToastMessageSchema.ToastActioned({ id: toast.id })
                        )
                        .children("Undo")
                    : null,
                  ToastClose(h, toastProvider, toast)
                )
              )
            )
          )
        ),
    }),
});

const types: KitView = (h) =>
  h.div.class("flex flex-wrap gap-2").children(
    Arr.map(
      ["success", "error", "warning", "info", "loading"] as const,
      (kind) =>
        ToastComponent(h, {
          key: `toast-type-${kind}`,
          props: { id: `type-${kind}`, kind },
        })
    )
  );

const positions: KitView = (h) =>
  h.div.class("flex flex-col gap-3").children(
    Arr.map(toastPositions, (position) =>
      h.div
        .key(`toast-position-${position}`)
        .class("flex flex-col gap-1.5")
        .children(
          h.p.class("m-0 text-sm font-medium").children(position),
          PositionToastComponent(h, {
            key: `toast-position-${position}`,
            props: { position },
          })
        )
    )
  );

const withAction: KitView = (h) =>
  ToastActionComponent(h, { key: "toast-action", props: {} });

const sticky: KitView = (h) =>
  ToastComponent(h, {
    key: "toast-sticky",
    props: { id: "sticky", kind: "sticky" },
  });

const priority: KitView = (h) =>
  ToastComponent(h, {
    key: "toast-priority",
    props: { id: "priority", kind: "priority" },
  });

const coverToast: Parameters<typeof Toast>[2] = {
  ...toastData.success,
  limited: false,
  transitionStatus: undefined,
};

const cover: KitView = (h) =>
  ToastProvider(h, {
    key: "toast-cover-provider",
    onEmit: {
      Dismissed: (): undefined => undefined,
    },
    props: {},
    view: (toastProvider) =>
      ToastViewport(h, toastProvider).children(
        Toast(h, toastProvider, coverToast).children(
          ToastContent(h, toastProvider, coverToast).children(
            ToastIcon(h, coverToast),
            ToastText(h).children(
              ToastTitle(h, toastProvider, coverToast),
              ToastDescription(h, toastProvider, coverToast)
            ),
            ToastClose(h, toastProvider, coverToast)
          )
        )
      ),
  });

export const toastPage: PartPage = {
  cover,
  coverFramed: true,
  files: ["toast"],
  group: "Overlays",
  icon: BellRing,
  id: "toast",
  keys: [{ does: "Dismiss the toast", key: "Escape" }],
  level: "parts",
  specimens: [
    { name: "types", title: "Types", view: types },
    { name: "positions", title: "Positions", view: positions },
    {
      name: "withAction",
      note: "The action button is the consumer's own. It sends a message and closes the toast.",
      title: "With an action",
      view: withAction,
    },
    {
      name: "sticky",
      note: "A timeout of 0 keeps it until it is closed.",
      title: "Stays until closed",
      view: sticky,
    },
    {
      name: "priority",
      note: "High priority announces the toast at once, as an alert.",
      title: "High priority",
      view: priority,
    },
  ],
  summary: "A short note that appears, then goes away.",
  title: "Toast",
  usage: [
    {
      good: true,
      text: "One line on what happened, with Undo when it matters.",
      view: (h) =>
        h.div
          .class("flex flex-col gap-1")
          .children(
            h.p.class("m-0 text-sm font-medium").children("Deleted “Labour”"),
            h.p
              .class("m-0 text-sm text-muted-foreground")
              .children("Undo is open for a while.")
          ),
    },
    {
      good: false,
      text: "A toast for an error with no way back.",
      view: (h) =>
        h.p.class("m-0 text-sm font-medium").children("Deleted. No undo."),
    },
  ],
};
