import type { Html } from "effect/ui/html";

import type { ShellMessages } from "./shell-types.ts";

export const pressLook =
  "transition-transform duration-fast motion-reduce:transition-none active:translate-y-px motion-reduce:active:translate-y-0";

const primaryClick =
  <Msg>(toMessage: (page: string) => Msg, page: string) =>
  (payload: Html.ClickPayload): Msg | undefined =>
    payload.button === 0 &&
    !payload.ctrl &&
    !payload.meta &&
    !payload.shift &&
    !payload.alt
      ? toMessage(page)
      : undefined;

export const navLinkAttrs = <Msg>(
  element: Html.Element<Msg, never, Html.Events, HTMLAnchorElement, "a">,
  options: {
    readonly href: string;
    readonly messages: ShellMessages<Msg>;
    readonly page: string;
  }
) =>
  element
    .attr("href", options.href)
    .on("click", primaryClick(options.messages.onNavigate, options.page), {
      preventDefault: true,
    });

export const selectedMark = <Msg>(h: Html.H<Msg>) =>
  h.span
    .attr("aria-hidden", "true")
    .class(
      "absolute inset-0 rounded-md bg-nav-3 [view-transition-name:sidebar-selected]"
    );
