import type { Html } from "effect/ui/html";

import { Separator } from "#ui/separator";

export const GroupedSeparator = <Msg>(h: Html.H<Msg>) =>
  h.div.attr("data-row-separator", "").class("ms-5").children(Separator(h));
