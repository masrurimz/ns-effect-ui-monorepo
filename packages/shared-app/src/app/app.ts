import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { Command, Component, Query, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ToastProvider } from "effect/ui/kit";

import {
  Toast,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastIcon,
  ToastText,
  ToastTitle,
  ToastViewport,
} from "#ui/toast";

import {
  PendingDelete,
  PendingDeleteMessageSchema,
} from "../pages/tasks/index.ts";
import { AppRoute } from "../shared/routes/index.ts";
import { AppRoot } from "./app-root.ts";
import { loadFailed } from "./load-failed.ts";
import { AppNavigation } from "./navigation/push-page.ts";
import { UndoButton } from "./undo-button.ts";
import { undoToastId } from "./undo-toast.ts";

const RootMessageSchema = UiSchema.TaggedEnum({
  DismissedToast: { id: Schema.String },
  Reloaded: {},
  SignedOut: {},
});

const AppNoDeps = Html.component({
  message: RootMessageSchema,
  model: Schema.Struct({ loads: Schema.Finite }),
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  reads: { pendingDelete: PendingDelete },
}).make({
  init: () => ({ loads: 1 }),
  update: {
    DismissedToast: ($, { id }) =>
      id === undoToastId
        ? $.send(PendingDelete, PendingDeleteMessageSchema.RemovePending())
        : $.model,
    Reloaded: ($) => $.evolve({ loads: (count) => count + 1 }),
    SignedOut: ($) =>
      $.evolve({ loads: (count) => count + 1 }).run(
        AppNavigation.SignIn.replace().pipe(Command.asNoop)
      ),
  },
  view: (h, model) =>
    ToastProvider(h, {
      onEmit: {
        Dismissed: ({ id }) => RootMessageSchema.DismissedToast({ id }),
      },
      view: (toastProvider) =>
        h.div.class("contents").children(
          AppRoot(h, {
            fallback: loadFailed(h, RootMessageSchema.Reloaded()),
            key: `load-${model.loads}`,
            onEmit: {
              RequestedReload: () => RootMessageSchema.Reloaded(),
              SignedOut: () => RootMessageSchema.SignedOut(),
            },
            props: { route: h.props.route },
          }),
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
                  toast.id === undoToastId ? UndoButton(h, {}) : null,
                  ToastClose(h, toastProvider, toast)
                )
              )
            )
          )
        ),
    }),
});

const AppHosted = AppNoDeps.pipe(Component.provide([PendingDelete]));

export const App = Component.provide(AppHosted, {
  key: (_props, model) => model.loads,
  layer: () => Query.layer(),
});
