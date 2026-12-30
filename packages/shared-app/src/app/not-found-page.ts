import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "#ui/empty";

import { AppMessageSchema } from "./app-schema.ts";
import type { AppMessage } from "./app-schema.ts";

export const NotFoundPageEventsSchema = UiSchema.TaggedEnum({
  RequestedHome: {},
});

export const NotFoundPageMessageSchema = UiSchema.TaggedEnum({
  RequestedHome: {},
});

export const NotFoundPageNoDeps = Html.component({
  events: NotFoundPageEventsSchema,
  message: NotFoundPageMessageSchema,
  model: Schema.Struct({}),
  name: "NotFoundPage",
  props: Schema.Struct({}),
}).make({
  init: () => ({}),
  update: {
    RequestedHome: ($) => $.emit(NotFoundPageEventsSchema.RequestedHome()),
  },
  view: (h) =>
    Empty(h, { size: "sm", variant: "outline" }).children(
      EmptyHeader(h).children(
        EmptyTitle(h).children("This page does not exist"),
        EmptyDescription(h).children(
          "The link may be old, or the page may be hidden from your account."
        )
      ),
      EmptyContent(h).children(
        Button(h, {
          onPress: NotFoundPageMessageSchema.RequestedHome(),
          size: "default",
          variant: "default",
        }).children("Back to home")
      )
    ),
});

export const notFoundBody = (h: Html.H<AppMessage>) =>
  NotFoundPageNoDeps(h, {
    key: "not-found",
    onEmit: {
      RequestedHome: () =>
        AppMessageSchema.Navigated({ page: "Home", travel: false }),
    },
  });
