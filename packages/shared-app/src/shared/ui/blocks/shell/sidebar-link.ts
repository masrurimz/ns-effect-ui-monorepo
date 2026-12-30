import type { Html } from "effect/ui/html";

import type { ShellMessages } from "./shell-types.ts";

export const pressLook =
  "transition-transform duration-fast motion-reduce:transition-none active:translate-y-px motion-reduce:active:translate-y-0";

const primaryClick =
  <Msg, Page>(toMessage: (page: Page) => Msg, page: Page) =>
  (payload: Html.ClickPayload): Msg | undefined =>
    payload.button === 0 &&
    !payload.ctrl &&
    !payload.meta &&
    !payload.shift &&
    !payload.alt
      ? toMessage(page)
      : undefined;

export const navLinkAttrs = <Msg, Page = string>(
  element: Html.Element<Msg, never, Html.Events, HTMLAnchorElement, "a">,
  options: {
    readonly href: string;
    readonly messages: ShellMessages<Msg, Page>;
    readonly page: Page;
    readonly projectId?: string | undefined;
  }
) =>
  element.attr("href", options.href).on(
    "click",
    primaryClick(
      (page) => options.messages.onNavigate(page, options.projectId),
      options.page
    ),
    {
      preventDefault: true,
    }
  );

export const selectedMark = <Msg>(h: Html.H<Msg>) =>
  h.span
    .attr("aria-hidden", "true")
    .class(
      "absolute inset-0 rounded-md bg-nav-3 [view-transition-name:sidebar-selected]"
    );
