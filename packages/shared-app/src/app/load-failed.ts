import type { Html } from "effect/ui/html";

import { Button } from "#ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "#ui/empty";

export const loadFailed =
  <Msg>(h: Html.H<Msg>, onRetry: Msg) =>
  () =>
    Empty(h, { class: "min-h-80" })
      .attr("role", "alert")
      .children(
        EmptyHeader(h).children(
          EmptyTitle(h).children("This did not load"),
          EmptyDescription(h).children(
            "Something went wrong on our side. Your saved work is safe."
          )
        ),
        EmptyContent(h).children(
          Button(h, { onPress: onRetry, size: "touch" }).children("Try again")
        )
      );
