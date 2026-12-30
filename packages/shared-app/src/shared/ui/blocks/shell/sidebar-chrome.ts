import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";

import { Button } from "#ui/button";
import type { ButtonSize, ButtonVariant } from "#ui/button";
import { PopoverPositioner } from "#ui/popover";

import { ScrollEdge } from "../scroll-edge.ts";
import { isShellBranch } from "./shell-types.ts";
import type {
  ShellGroup,
  ShellMessages,
  ShellNode,
  ShellUser,
} from "./shell-types.ts";
import {
  SwitcherContent,
  UserTile,
  WorkspaceTile,
} from "./workspace-switcher.ts";
import type { SwitcherContentOptions } from "./workspace-switcher.ts";

interface ScrollRect {
  readonly bottom: number;
  readonly top: number;
}

interface ScrollableNode {
  readonly getBoundingClientRect?: (() => ScrollRect) | undefined;
  readonly querySelector?: (
    selector: string
  ) => { readonly getBoundingClientRect: () => ScrollRect } | null | undefined;
  scrollTop?: number | undefined;
}

const scrollCurrentIntoView = (node: ScrollableNode): void => {
  const current = node.querySelector?.('[aria-current="page"]');
  const box = node.getBoundingClientRect?.();

  if (
    current === undefined ||
    current === null ||
    box === undefined ||
    node.scrollTop === undefined
  ) {
    return;
  }

  const rect = current.getBoundingClientRect();

  if (rect.top < box.top) {
    node.scrollTop -= box.top - rect.top;
  } else if (rect.bottom > box.bottom) {
    node.scrollTop += rect.bottom - box.bottom;
  }
};

export const ScrollCurrentIntoView = Mount.make(
  "ScrollCurrentIntoView",
  { args: { current: Schema.NullOr(Schema.String) } },
  (node: ScrollableNode & Element, _args, changes) =>
    Stream.runForEach(changes, () =>
      Effect.sync(() => {
        scrollCurrentIntoView(node);
      })
    ).pipe(Effect.as(Component.noop))
);

const ignoreSettled = (): undefined => undefined;

const currentLeafIdOfNode = <Page>(node: ShellNode<Page>): string | null => {
  if (!isShellBranch(node)) {
    return node.id;
  }

  const found = Arr.findFirst(node.children, (child) => child.current);

  return Option.isNone(found) ? null : currentLeafIdOfNode(found.value);
};

export const currentLeafIdOf = <Page>(
  groups: readonly ShellGroup<Page>[]
): string | null => {
  const found = Arr.findFirst(
    Arr.flatMap(groups, (group) => group.items),
    (node) => node.current
  );

  return Option.isNone(found) ? null : currentLeafIdOfNode(found.value);
};

export const scrollArea = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly children: readonly Html.Element<
      Msg,
      never,
      Html.Events,
      HTMLDivElement,
      "div"
    >[];
    readonly current: string | null;
    readonly innerClassName: string;
    readonly outerClassName: string;
  }
) =>
  h.div.class(options.outerClassName).children(
    h.div
      .class(options.innerClassName)
      .onMount(ScrollCurrentIntoView({ current: options.current }))
      .children(...options.children),
    ScrollEdge(h, {
      at: "top",
      className: "scroll-edge-fade-run-top z-10",
      variant: "fade",
    }),
    ScrollEdge(h, {
      className: "scroll-edge-fade-run z-10",
      variant: "fade",
    })
  );

const currentHue = (
  workspaces: SwitcherContentOptions<unknown>["workspaces"]
) =>
  Option.getOrUndefined(
    Arr.findFirst(workspaces ?? [], (workspace) => workspace.current)
  )?.hue;

const popupClasses = {
  "switcher-open":
    "relative flex w-61.5 origin-[var(--transform-origin)] flex-col rounded-xl bg-popover p-1.5 text-popover-foreground shadow-float transition-[opacity,scale] duration-fast ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[instant]:duration-0",
  "switcher-rail":
    "relative flex w-72 origin-[var(--transform-origin)] flex-col rounded-xl bg-popover p-1.5 text-popover-foreground shadow-float transition-[opacity,scale] duration-fast ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[instant]:duration-0",
} as const;

type PopupKind = keyof typeof popupClasses;

export interface WorkspaceSwitcherOptions<Msg, Page = string> {
  readonly buttonClassName: string;
  readonly buttonSize?: ButtonSize | undefined;
  readonly buttonVariant: ButtonVariant;
  readonly messages: ShellMessages<Msg, Page>;
  readonly name: string;
  readonly open: boolean;
  readonly popupKind: PopupKind;
  readonly side: "bottom" | "inline-end";
  readonly sideOffset: number;
  readonly switcher: SwitcherContentOptions<Msg>;
  readonly text?:
    | Html.Element<Msg, never, Html.Events, HTMLSpanElement, "span">
    | undefined;
  readonly tile: "user" | "workspace";
  readonly user: ShellUser;
  readonly wrapperClassName: string;
}

export const WorkspaceSwitcher = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: WorkspaceSwitcherOptions<Msg, Page>
) => {
  const tile =
    options.tile === "user"
      ? UserTile(h, { user: options.user })
      : WorkspaceTile(h, {
          name: options.name,
          hue: currentHue(options.switcher.workspaces),
        });

  const triggerContent =
    options.text === undefined ? [tile] : [tile, options.text];

  const switcherContent = SwitcherContent(h, {
    failed: options.switcher.failed,
    onOpenAccount: options.switcher.onOpenAccount,
    onSwitch: options.switcher.onSwitch,
    user: options.switcher.user,
    workspaces: options.switcher.workspaces,
  });

  return Popover(h, {
    key: "shell-workspace-switcher",
    onEmit: {
      RequestedClose: () => options.messages.onCloseWorkspaceSwitcher,
      RequestedOpen: () => options.messages.onOpenWorkspaceSwitcher,
      Settled: ignoreSettled,
    },
    props: {
      align: "start",
      open: options.open,
      side: options.side,
      sideOffset: options.sideOffset,
      topLayer: true,
    },
    view: (popover) =>
      h.div.class(options.wrapperClassName).children(
        popover
          .trigger({
            element: Button(h, {
              class: options.buttonClassName,
              size: options.buttonSize,
              variant: options.buttonVariant,
            })
              .id("shell-workspace-trigger")
              .attr("aria-label", options.name),
          })
          .children(...triggerContent),
        popover
          .portal(h.div)
          ?.children(
            PopoverPositioner(h, popover).children(
              popover
                .popup(h.div.class(popupClasses[options.popupKind]))
                .attr("aria-label", "Workspaces")
                .children(switcherContent)
            )
          )
      ),
  });
};
