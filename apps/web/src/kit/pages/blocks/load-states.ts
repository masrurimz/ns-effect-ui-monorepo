import {
  ForbiddenBody,
  LoadFailedCard,
  LoadingRows,
  NotFoundBody,
} from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@ns-effect-ui/shared/ui/empty";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { CircleAlert } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const LoadStateExampleMessage = UiSchema.TaggedEnum({
  Home: {},
  Retry: {},
});

const LoadStateExample = Html.component({
  message: LoadStateExampleMessage,
  model: Schema.Struct({ note: Schema.String }),
  name: "LoadStateExample",
  props: Schema.Struct({
    part: Schema.Literals([
      "failed",
      "forbidden",
      "loading",
      "nothing",
      "notFound",
    ]),
  }),
}).make({
  init: () => ({ note: "" }),
  update: {
    Home: ($) => $.evolve({ note: "Back to home." }),
    Retry: ($) => $.evolve({ note: "Trying again." }),
  },
  view: (h) => {
    if (h.props.part === "loading") {
      return h.div
        .class("flex w-full max-w-120 flex-col gap-3")
        .children(LoadingRows(h, "Loading invoices…"));
    }

    if (h.props.part === "nothing") {
      return h.div.class("flex w-full max-w-120 flex-col gap-3").children(
        Empty(h, { variant: "outline" }).children(
          EmptyHeader(h).children(
            EmptyTitle(h).children("Nothing here yet"),
            EmptyDescription(h).children(
              "Create the first item to see it listed here."
            )
          ),
          EmptyContent(h).children(
            Button(h, {
              onPress: LoadStateExampleMessage.Retry(),
              size: "touch",
            }).children("Create item")
          )
        )
      );
    }

    if (h.props.part === "failed") {
      return h.div.class("flex w-full max-w-120 flex-col gap-3").children(
        LoadFailedCard(h, {
          buttonId: "kit-load-failed-retry",
          description: "Check your connection and try again.",
          onRetry: LoadStateExampleMessage.Retry(),
          title: "Could not load invoices.",
        })
      );
    }

    if (h.props.part === "forbidden") {
      return ForbiddenBody(h, {
        detail:
          "This project does not allow your role to see money. Ask a chair for access.",
        heading: "You cannot view money here",
        onHome: LoadStateExampleMessage.Home(),
        title: "Money",
      });
    }

    return NotFoundBody(h, {
      onHome: LoadStateExampleMessage.Home(),
    });
  },
});

const loading: KitView = (h) =>
  LoadStateExample(h, { key: "loading", props: { part: "loading" } });

const nothingYet: KitView = (h) =>
  LoadStateExample(h, { key: "nothing", props: { part: "nothing" } });

const couldNotLoad: KitView = (h) =>
  LoadStateExample(h, { key: "failed", props: { part: "failed" } });

const noAccess: KitView = (h) =>
  LoadStateExample(h, { key: "forbidden", props: { part: "forbidden" } });

const notFound: KitView = (h) =>
  LoadStateExample(h, { key: "not-found", props: { part: "notFound" } });

const loadStatesCover: KitView = (h) => LoadingRows(h, "Loading invoices…");

export const loadStatesPage: BlockPage = {
  cover: loadStatesCover,
  exports: ["LoadingRows", "LoadFailedCard", "ForbiddenBody", "NotFoundBody"],
  group: "Feedback",
  icon: CircleAlert,
  id: "load-states",
  level: "blocks",
  specimens: [
    {
      name: "loading",
      note: "Three ghost rows while the list loads.",
      title: "Loading",
      view: loading,
    },
    {
      name: "nothingYet",
      note: "Nothing saved yet. Offer the first action.",
      title: "Nothing yet",
      view: nothingYet,
    },
    {
      name: "couldNotLoad",
      note: "Say what failed, then offer a retry.",
      title: "Could not load",
      view: couldNotLoad,
    },
    {
      name: "noAccess",
      note: "The page exists, but the role cannot see it.",
      title: "No access",
      view: noAccess,
    },
    {
      name: "notFound",
      note: "The link may be old. Send the person home.",
      title: "Not found",
      view: notFound,
    },
  ],
  summary: "Every wait and failure gets a next step.",
  title: "Load states",
};
