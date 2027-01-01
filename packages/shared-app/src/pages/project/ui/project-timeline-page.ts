import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Card } from "#ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "#ui/empty";

import {
  ProjectsQuery,
  RefreshProjectTasksCommand,
  TasksQuery,
} from "../../../shared/api/index.ts";
import { Device } from "../../../shared/device/index.ts";
import {
  formatShortDay,
  GroupedSeparator,
  LoadFailedCard,
  LoadingRows,
  Page,
  RowText,
} from "../../../shared/ui/blocks/index.ts";
import { findProject } from "./find-project.ts";
import { projectTimelineNews } from "./project-timeline-page-news.ts";
import { timelineOf } from "./project-timeline.ts";
import type { TimelineBar } from "./project-timeline.ts";

export const ProjectTimelinePageMessageSchema = UiSchema.TaggedEnum({
  Retried: {},
});

type ProjectTimelinePageMessage = typeof ProjectTimelinePageMessageSchema.Type;

const barRow = (
  h: Html.H<ProjectTimelinePageMessage>,
  bar: TimelineBar,
  timeZone: string
) =>
  h.div
    .key(bar.tag)
    .class("flex min-h-15 min-w-0 flex-row items-center gap-4 px-4 py-2")
    .children(
      h.div.class("w-28 shrink-0 sm:w-40").children(
        RowText(h, {
          detail: `${formatShortDay(bar.start, timeZone)} – ${formatShortDay(bar.end, timeZone)}`,
          title: bar.tag,
        }),
        h.span
          .class("sr-only")
          .children(`${bar.done} of ${bar.total} tasks done`)
      ),
      h.div
        .attr("aria-hidden", "true")
        .class("h-2.5 min-w-0 flex-1 rounded-full bg-muted")
        .children(
          h.span
            .class(
              bar.started
                ? "block h-full rounded-full bg-primary"
                : "block h-full rounded-full bg-muted-foreground/40"
            )
            .style({ marginLeft: `${bar.offset}%`, width: `${bar.width}%` })
        )
    );

export const ProjectTimelinePageNoDeps = Html.component({
  message: ProjectTimelinePageMessageSchema,
  model: Schema.Struct({}),
  name: "ProjectTimelinePage",
  props: Schema.Struct({
    projectId: Schema.String,
    tenantId: Schema.String,
  }),
  queries: {
    projects: {
      args: ({ props }) => ({ tenantId: props.tenantId }),
      dropPrevious: true,
      query: ProjectsQuery,
    },
    tasks: {
      args: ({ props }) => ({
        orgId: props.projectId,
        tenantId: props.tenantId,
      }),
      dropPrevious: true,
      query: TasksQuery,
    },
  },
  reads: { device: Device },
}).make({
  init: () => ({}),
  update: {
    Retried: ($) => $.run(RefreshProjectTasksCommand.make()),
  },
  view: (h) => {
    const { timeZone } = h.reads.device;
    const project = findProject(h.queries.projects, h.props.projectId);

    return Page(h, {
      news:
        project === null
          ? null
          : projectTimelineNews(project.endsOn, DateTime.nowUnsafe(), timeZone),
      title: "Timeline",
    }).children(
      AsyncResult.match(h.queries.tasks, {
        onFailure: () =>
          LoadFailedCard(h, {
            onRetry: ProjectTimelinePageMessageSchema.Retried(),
            title: "Could not load the timeline",
          }),
        onInitial: () => LoadingRows(h, "Loading timeline"),
        onSuccess: ({ value }) => {
          const { bars, undated } = timelineOf(value);

          return h.div
            .class("flex min-w-0 flex-col gap-3")
            .children(
              bars.length === 0
                ? Empty(h, { variant: "outline" }).children(
                    EmptyHeader(h).children(
                      EmptyTitle(h).children("Nothing scheduled yet"),
                      EmptyDescription(h).children(
                        "Give a task a due date and it shows here."
                      )
                    )
                  )
                : Card(h, { size: "list" }).children(
                    Arr.flatMap(bars, (bar, index) => [
                      index === 0 ? null : GroupedSeparator(h),
                      barRow(h, bar, timeZone),
                    ])
                  ),
              bars.length > 0 && undated > 0
                ? h.p
                    .class("m-0 text-sm text-muted-foreground")
                    .children(
                      undated === 1
                        ? "1 task has no due date."
                        : `${undated} tasks have no due date.`
                    )
                : null
            );
        },
      })
    );
  },
});
