import type { WorkspaceSummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Check } from "lucide";

import { Button } from "#ui/button";
import { Card } from "#ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "#ui/empty";
import { Skeleton } from "#ui/skeleton";

import { RetryWorkspaces, WorkspacesQuery } from "../../../shared/api/index.ts";
import { hueClassFor } from "../../../shared/lib/hue.ts";
import {
  GroupedSeparator,
  LucideIcon,
  Page,
  RowText,
  roleLabel,
  WorkspaceTile,
} from "../../../shared/ui/blocks/index.ts";
import { spacesNews } from "./spaces-news.ts";

export const SpacesPageEventsSchema = UiSchema.TaggedEnum({
  RequestedWorkspaceSwitch: { tenantId: Schema.String },
});

export const SpacesPageMessageSchema = UiSchema.TaggedEnum({
  ClickedWorkspace: { tenantId: Schema.String },
  Retried: {},
});

export type SpacesPageMessage = typeof SpacesPageMessageSchema.Type;

const WorkspaceRow = (
  h: Html.H<SpacesPageMessage>,
  workspace: WorkspaceSummary,
  current: boolean
) =>
  Button(h, {
    class: "w-full justify-start",
    onPress: SpacesPageMessageSchema.ClickedWorkspace({
      tenantId: workspace.tenantId,
    }),
    size: "touch-row",
    variant: "ghost",
  })
    .id(`space-${workspace.tenantId}`)
    .attr("aria-label", `Switch to ${workspace.name}`)
    .attr("aria-current", current ? "true" : undefined)
    .children(
      WorkspaceTile(h, { hue: hueClassFor(workspace), name: workspace.name }),
      RowText(h, {
        detail: roleLabel(workspace.roleKey),
        title: workspace.name,
      }),
      current
        ? LucideIcon(h, {
            class: "ms-auto size-5 shrink-0 text-foreground",
            icon: Check,
          })
        : null
    );

export const SpacesPageNoDeps = Html.component({
  events: SpacesPageEventsSchema,
  message: SpacesPageMessageSchema,
  model: Schema.Struct({}),
  name: "SpacesPage",
  props: Schema.Struct({ switchFailed: Schema.Boolean }),
  queries: {
    workspaces: { args: () => ({}), query: WorkspacesQuery },
  },
}).make({
  init: () => ({}),
  update: {
    ClickedWorkspace: ($, { tenantId }) => {
      const current = AsyncResult.isSuccess($.queries.workspaces)
        ? $.queries.workspaces.value.currentTenantId
        : null;

      if (current === tenantId) {
        return $.model;
      }

      return $.emit(
        SpacesPageEventsSchema.RequestedWorkspaceSwitch({ tenantId })
      );
    },
    Retried: ($) => $.run(RetryWorkspaces.make()),
  },
  view(h) {
    const result = h.queries.workspaces;

    return Page(h, {
      news: spacesNews(
        AsyncResult.isSuccess(result) ? result.value.workspaces : null
      ),
      title: "Spaces",
    }).children(
      AsyncResult.isInitial(result)
        ? Card(h, { size: "list" }).children(
            Arr.map(Arr.make(2), () =>
              h.div
                .class(
                  "flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2"
                )
                .children(
                  Skeleton(h, { class: "size-10", shape: "circle" }),
                  Skeleton(h, { class: "h-5 w-40" })
                )
            )
          )
        : null,
      AsyncResult.isFailure(result)
        ? Card(h, { size: "list" }).children(
            h.div
              .class(
                "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
              )
              .children(
                RowText(h, {
                  detail: "Try again in a moment.",
                  title: "Could not load spaces.",
                }),
                Button(h, {
                  onPress: SpacesPageMessageSchema.Retried(),
                  size: "touch",
                  variant: "secondary",
                })
                  .id("retry-spaces-btn")
                  .children("Retry")
              )
          )
        : null,
      AsyncResult.isSuccess(result) && result.value.workspaces.length === 0
        ? Empty(h, { variant: "outline" }).children(
            EmptyHeader(h).children(
              EmptyTitle(h).children("No workspaces yet"),
              EmptyDescription(h).children(
                "Workspaces you belong to will show here."
              )
            )
          )
        : null,
      AsyncResult.isSuccess(result)
        ? Card(h, { size: "list" }).children(
            Arr.flatMap(result.value.workspaces, (workspace, index) => [
              index === 0 ? null : GroupedSeparator(h),
              WorkspaceRow(
                h,
                workspace,
                workspace.tenantId === result.value.currentTenantId
              ),
            ])
          )
        : null,
      h.p
        .attr("role", "alert")
        .class("m-0 text-sm text-destructive")
        .children(
          h.props.switchFailed ? "Could not switch workspace. Try again." : null
        )
    );
  },
});
