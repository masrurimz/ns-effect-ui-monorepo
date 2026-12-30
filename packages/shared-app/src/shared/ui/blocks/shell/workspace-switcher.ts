import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";
import { Check } from "lucide";

import { cn } from "#lib/cn";
import type { HueClass } from "#lib/hue";
import { hueClassFor } from "#lib/hue";
import { Button } from "#ui/button";

import { LucideIcon } from "../lucide-icon.ts";
import { SheetDialog, SheetHeader } from "../picker-surface.ts";
import type { ShellUser, ShellWorkspaceOption } from "./shell-types.ts";
import { initialsFor } from "./shell-types.ts";

const hueLooks: Record<HueClass, string> = {
  "hue-blue": "hue-blue",
  "hue-green": "hue-green",
  "hue-honey": "hue-honey",
  "hue-indigo": "hue-indigo",
  "hue-plum": "hue-plum",
  "hue-slate": "hue-slate",
  "hue-teal": "hue-teal",
  "hue-violet": "hue-violet",
};

export const WorkspaceTile = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly name: string;
    readonly small?: boolean | undefined;
    readonly tenantId?: string | undefined;
  }
) =>
  h.span
    .attr("aria-hidden", "true")
    .class(
      cn(
        "bg-primary text-primary-foreground grid shrink-0 place-items-center rounded-xl text-sm font-bold",
        options.small === true ? "size-8 text-xs" : "size-9",
        options.tenantId === undefined
          ? null
          : hueLooks[hueClassFor(options.tenantId)]
      )
    )
    .children(initialsFor(options.name));

export const UserTile = <Msg>(
  h: Html.H<Msg>,
  options: { readonly user: ShellUser; readonly small?: boolean | undefined }
) =>
  h.span
    .attr("aria-hidden", "true")
    .class(
      `relative grid shrink-0 place-items-center rounded-full bg-secondary text-sm font-bold text-secondary-foreground ${options.small === true ? "size-8 text-xs" : "size-9"}`
    )
    .children(
      options.user.initials,
      options.user.unverified
        ? h.span
            .class(
              "absolute -top-0.5 -end-0.5 size-2.5 rounded-full bg-destructive ring-2 ring-frame"
            )
            .attr("aria-hidden", "true")
        : null
    );

export interface SwitcherContentOptions<Msg> {
  readonly failed: boolean;
  readonly onOpenAccount: Msg;
  readonly onSwitch: (tenantId: string) => Msg;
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
          Button(h, {
            class: "min-h-11 w-full shrink-0",
            onPress: workspace.current
              ? undefined
              : options.onSwitch(workspace.tenantId),
            variant: "bare",
          })
            .attr("aria-current", workspace.current ? "true" : undefined)
            .children(
              WorkspaceTile(h, {
                name: workspace.name,
                small: true,
                tenantId: workspace.tenantId,
              }),
              h.span
                .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
                .children(
                  h.span
                    .class("min-h-0 truncate text-sm leading-5 font-semibold")
                    .children(workspace.name),
                  h.span
                    .class(
                      "min-h-0 truncate text-xs leading-4 text-muted-foreground"
                    )
                    .children(workspace.role)
                ),
              workspace.current
                ? LucideIcon(h, {
                    class: "ml-auto size-4 shrink-0 text-brand",
                    icon: Check,
                  })
                : null
            )
        )
      : [h.p.class("px-3 py-2 text-sm text-muted-foreground").children(notice)];

  return h.div.class("flex flex-col gap-1").children(
    h.p
      .class(
        "m-0 px-3 pt-2 pb-1 text-xs leading-4 font-semibold text-muted-foreground"
      )
      .children("Workspaces"),
    options.failed
      ? h.p
          .attr("role", "alert")
          .class("m-0 px-3 py-1 text-sm text-destructive")
          .children("Could not switch workspace. Try again.")
      : null,
    ...rows,
    h.p
      .class(
        "m-0 px-3 pt-3 pb-1 text-xs leading-4 font-semibold text-muted-foreground"
      )
      .children("You"),
    Button(h, {
      class: "min-h-11 w-full shrink-0",
      onPress: options.onOpenAccount,
      variant: "bare",
    }).children(
      UserTile(h, { small: true, user: options.user }),
      h.span
        .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
        .children(
          h.span
            .class("min-h-0 truncate text-sm leading-5 font-semibold")
            .children(options.user.name),
          h.span
            .class("min-h-0 truncate text-xs leading-4 text-muted-foreground")
            .children("Your account")
        )
    )
  );
};

export interface WorkspaceSheetOptions<Msg> {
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
          user: options.user,
          workspaces: options.workspaces,
        })
      )
    );
