import type { Html } from "effect/ui/html";

import { Button } from "#ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "#ui/empty";

import { Page } from "./page.ts";

export const NotFoundBody = <Msg>(
  h: Html.H<Msg>,
  options: { readonly onHome: Msg }
) =>
  Page(h, { title: "Not found" }).children(
    Empty(h, { size: "sm", variant: "outline" }).children(
      EmptyHeader(h).children(
        EmptyTitle(h).children("This page does not exist"),
        EmptyDescription(h).children(
          "The link may be old, or the page may be hidden from your account."
        )
      ),
      EmptyContent(h).children(
        Button(h, { onPress: options.onHome, size: "touch" }).children(
          "Back to home"
        )
      )
    )
  );

export const ForbiddenBody = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly detail: string;
    readonly heading: string;
    readonly onHome: Msg;
    readonly title: string;
  }
) =>
  Page(h, { title: options.title }).children(
    Empty(h, { size: "sm", variant: "outline" }).children(
      EmptyHeader(h).children(
        EmptyTitle(h).children(options.heading),
        EmptyDescription(h).children(options.detail)
      ),
      EmptyContent(h).children(
        Button(h, { onPress: options.onHome, size: "touch" }).children(
          "Back to home"
        )
      )
    )
  );
