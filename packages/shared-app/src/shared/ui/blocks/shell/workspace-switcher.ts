import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";
import { Check } from "lucide";

import { cn } from "#lib/cn";
import type { HueClass } from "#lib/hue";
import { Button } from "#ui/button";

import { LucideIcon } from "../lucide-icon.ts";
import { SheetDialog, SheetHeader } from "../picker-surface.ts";
import type { ShellUser, ShellWorkspaceOption } from "./shell-types.ts";
import { initialsFor } from "./shell-types.ts";

export type TileSize = "xs" | "sm";

const hueKinds: Record<HueClass, string> = {
  "hue-blue": "hue-blue",
  "hue-honey": "hue-honey",
  "hue-indigo": "hue-indigo",
  "hue-plum": "hue-plum",
  "hue-slate": "hue-slate",
  "hue-violet": "hue-violet",
};

const tileSizes = {
  md: "size-9 text-[12.5px]",
  sm: "size-7.5 text-[10.5px]",
  xs: "size-6.5 text-[9.5px]",
} as const;

export const WorkspaceTile = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly hue?: HueClass | undefined;
    readonly name: string;
    readonly size?: TileSize | undefined;
  }
) =>
  h.span
    .attr("aria-hidden", "true")
    .class(
      cn(
        "bg-primary text-primary-foreground grid shrink-0 place-items-center rounded-md font-bold",
        tileSizes[options.size ?? "md"],
        options.hue === undefined ? null : hueKinds[options.hue]
      )
    )
    .children(initialsFor(options.name));

export const UserTile = <Msg>(
  h: Html.H<Msg>,
  options: { readonly user: ShellUser; readonly size?: TileSize | undefined }
) =>
  h.span
    .attr("aria-hidden", "true")
    .class(
      cn(
        "bg-brand-soft text-brand-soft-foreground relative flex shrink-0 items-center justify-center rounded-full font-bold",
        tileSizes[options.size ?? "md"]
      )
    )
    .children(
      h.span.children(options.user.initials),
      options.user.unverified
        ? h.span
            .class(
              options.size === "xs"
                ? "absolute top-0 end-0 size-2 rounded-full bg-attention"
                : "absolute top-0 end-0 size-2.5 rounded-full bg-attention"
            )
            .attr("aria-hidden", "true")
        : null
    );

const sectionLabel =
  "m-0 px-2.5 pt-2.5 pb-1.5 text-label text-muted-foreground";

const SwitcherRow = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly current: boolean;
    readonly detail: string;
    readonly name: string;
    readonly onPress: Msg | undefined;
    readonly tile: Html.Element<
      Msg,
      never,
      Html.Events,
      HTMLSpanElement,
      "span"
    >;
    readonly touch: boolean;
  }
) =>
  Button(h, {
    class: options.touch ? "min-h-13 shrink-0" : "shrink-0",
    onPress: options.onPress,
    size: "row",
    variant: "option",
  })
    .attr("aria-current", options.current ? "true" : undefined)
    .children(
      options.tile,
      h.span
        .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
        .children(
          h.span
            .class(
              options.current
                ? "min-h-0 truncate text-option-on"
                : "min-h-0 truncate text-sm leading-5 font-semibold"
            )
            .children(options.name),
          h.span
            .class("min-h-0 truncate text-option-detail text-muted-foreground")
            .children(options.detail)
        ),
      options.current
        ? LucideIcon(h, {
            class: "ml-auto size-4.5 shrink-0",
            icon: Check,
          })
        : null
    );

export interface SwitcherContentOptions<Msg> {
  readonly failed: boolean;
  readonly onOpenAccount: Msg;
  readonly onSwitch: (tenantId: string) => Msg;
  readonly touch?: boolean | undefined;
  readonly user: ShellUser;
  readonly workspaces: readonly ShellWorkspaceOption[] | null;
}

export const SwitcherContent = <Msg>(
  h: Html.H<Msg>,
  options: SwitcherContentOptions<Msg>
) => {
  let notice: string | null = null;

  if (options.workspaces === null) {
    notice = "Workspaces are loading…";
  } else if (options.workspaces.length === 0) {
    notice = "No workspaces available.";
  }

  const rows =
    notice === null
      ? Arr.map(options.workspaces ?? [], (workspace) =>
          SwitcherRow(h, {
            current: workspace.current,
            detail: workspace.role,
            name: workspace.name,
            onPress: workspace.current
              ? undefined
              : options.onSwitch(workspace.tenantId),
            tile: WorkspaceTile(h, {
              hue: workspace.hue,
              name: workspace.name,
            }),
            touch: options.touch === true,
          })
        )
      : [h.p.class("px-3 py-2 text-sm text-muted-foreground").children(notice)];

  return h.div.class("flex flex-col").children(
    h.p.class(sectionLabel).children("Workspaces"),
    options.failed
      ? h.p
          .attr("role", "alert")
          .class("m-0 px-3 py-1 text-sm text-destructive")
          .children("Could not switch workspace. Try again.")
      : null,
    ...rows,
    h.p.class(sectionLabel).children("You"),
    SwitcherRow(h, {
      current: false,
      detail: "Your account",
      name: options.user.name,
      onPress: options.onOpenAccount,
      tile: UserTile(h, { user: options.user }),
      touch: options.touch === true,
    })
  );
};

export interface WorkspaceSheetOptions<Msg> {
  readonly edgeToEdge?: boolean | undefined;
  readonly insetBottom?: number | undefined;
  readonly failed: boolean;
  readonly onCancel: Msg;
  readonly onOpenAccount: Msg;
  readonly onSwitch: (tenantId: string) => Msg;
  readonly open: boolean;
  readonly user: ShellUser;
  readonly workspaces: readonly ShellWorkspaceOption[] | null;
}

export const WorkspaceSheet = <Msg>(
  h: Html.H<Msg>,
  options: WorkspaceSheetOptions<Msg>
) =>
  SheetDialog(h, {
    edgeToEdge: options.edgeToEdge,
    insetBottom: options.insetBottom,
    label: "Workspaces",
    onCancel: options.onCancel,
    onSwipeClose: options.onCancel,
    open: options.open,
  })
    .attr("data-dismissable", "false")
    .children(
      h.div.class("mx-auto w-full max-w-160").children(
        SheetHeader(h, { label: "Workspaces", onClose: options.onCancel }),
        SwitcherContent(h, {
          failed: options.failed,
          onOpenAccount: options.onOpenAccount,
          onSwitch: options.onSwitch,
          touch: true,
          user: options.user,
          workspaces: options.workspaces,
        })
      )
    );
