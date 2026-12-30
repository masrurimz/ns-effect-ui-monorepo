import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";

import { Button } from "#ui/button";
import { Card } from "#ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "#ui/empty";
import { Skeleton } from "#ui/skeleton";

export const LoadingRows = <Msg>(h: Html.H<Msg>, label: string) =>
  Card(h, { size: "list" })
    .attr("aria-busy", "true")
    .children(
      h.span.attr("role", "status").class("sr-only").children(label),
      Arr.map(["one", "two", "three"], (key) =>
        h.div
          .key(key)
          .class("flex min-h-15 min-w-0 flex-row items-center px-4 py-2")
          .children(Skeleton(h, { class: "h-5 w-40" }))
      )
    );

export const LoadFailedCard = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly buttonId?: string | undefined;
    readonly description?: string | undefined;
    readonly onRetry: Msg;
    readonly title: string;
  }
) =>
  Empty(h, { variant: "outline" })
    .attr("role", "alert")
    .children(
      EmptyHeader(h).children(
        EmptyTitle(h).children(options.title),
        EmptyDescription(h).children(
          options.description ?? "Check your connection and try again."
        )
      ),
      EmptyContent(h).children(
        Button(h, {
          onPress: options.onRetry,
          size: "touch",
          variant: "secondary",
        })
          .id(options.buttonId ?? "")
          .children("Try again")
      )
    );
