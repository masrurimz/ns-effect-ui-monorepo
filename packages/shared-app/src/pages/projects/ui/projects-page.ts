import type { ProjectSummary } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { FolderKanban, Plus } from "lucide";

import { Badge } from "#ui/badge";
import type { BadgeVariant } from "#ui/badge";
import { ButtonLink } from "#ui/button";
import { Card } from "#ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#ui/empty";

import {
  ProjectsQuery,
  RefreshProjectsCommand,
  WorkspaceViewQuery,
} from "../../../shared/api/index.ts";
import { Device, isPhoneDevice } from "../../../shared/device/index.ts";
import { projectHue } from "../../../shared/lib/hue.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  GroupedSeparator,
  LoadFailedCard,
  LoadingRows,
  LucideIcon,
  Page,
  RowText,
  WorkspaceTile,
} from "../../../shared/ui/blocks/index.ts";
import { projectsNews } from "./projects-page-news.ts";

export const ProjectsPageMessageSchema = UiSchema.TaggedEnum({ Retried: {} });

type ProjectsPageMessage = typeof ProjectsPageMessageSchema.Type;

interface EndLabel {
  readonly text: string;
  readonly variant: BadgeVariant;
}

const midnight = (day: string) =>
  DateTime.makeUnsafe(`${day}T00:00:00Z`).epochMilliseconds;

export const endLabel = (
  endsOn: string,
  now: DateTime.Utc,
  timeZone: string
): EndLabel => {
  const today = DateTime.formatIsoDate(
    DateTime.setZoneNamedUnsafe(now, timeZone)
  );

  const days = Math.round((midnight(endsOn) - midnight(today)) / 86_400_000);

  if (days < 0) {
    return { text: "Past its end date", variant: "warning" };
  }

  if (days === 0) {
    return { text: "Ends today", variant: "brand" };
  }

  return { text: days === 1 ? "1 day" : `${days} days`, variant: "secondary" };
};

const detailOf = (project: ProjectSummary): string =>
  Arr.join(
    Arr.filter(
      [
        project.note,
        project.totalTasks === 0
          ? "No tasks yet"
          : `${project.doneTasks} of ${project.totalTasks} done`,
      ],
      (part) => part !== ""
    ),
    " · "
  );

const projectRow = (
  h: Html.H<ProjectsPageMessage>,
  project: ProjectSummary,
  timeZone: string
) => {
  const end =
    project.endsOn === null
      ? null
      : endLabel(project.endsOn, DateTime.nowUnsafe(), timeZone);

  return h.a
    .key(project.id)
    .attr(
      "href",
      AppRoute.ProjectOverview.href({ params: { projectId: project.id } })
    )
    .class(
      "flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2 text-foreground no-underline"
    )
    .children(
      WorkspaceTile(h, { hue: projectHue(project), name: project.name }),
      h.div
        .class("min-w-0 flex-1")
        .children(
          RowText(h, { detail: detailOf(project), title: project.name })
        ),
      end === null
        ? null
        : Badge(h, { variant: end.variant }).children(end.text)
    );
};

export const ProjectsPageNoDeps = Html.component({
  message: ProjectsPageMessageSchema,
  model: Schema.Struct({}),
  name: "ProjectsPage",
  props: Schema.Struct({ tenantId: Schema.String }),
  queries: {
    projects: {
      args: ({ props }) => ({ tenantId: props.tenantId }),
      dropPrevious: true,
      query: ProjectsQuery,
    },
    workspace: {
      args: ({ props }) => ({ tenantId: props.tenantId }),
      dropPrevious: true,
      query: WorkspaceViewQuery,
    },
  },
  reads: { device: Device },
}).make({
  init: () => ({}),
  update: {
    Retried: ($) => $.run(RefreshProjectsCommand.make()),
  },
  view: (h) => {
    const { workspace } = h.queries;
    const { timeZone } = h.reads.device;
    const phone = isPhoneDevice(h.reads.device);

    const canCreate =
      AsyncResult.isSuccess(workspace) && workspace.value.can.createProject;

    const newProject = () =>
      ButtonLink(h, {
        href: AppRoute.NewProject.href(),
        size: "touch",
        variant: "brand",
      })
        .id("new-project-btn")
        .children(LucideIcon(h, { icon: Plus }), "New project");

    const empty = () =>
      Empty(h, { variant: "outline" }).children(
        EmptyHeader(h).children(
          EmptyMedia(h, { variant: "icon" }).children(
            LucideIcon(h, { class: "size-5 shrink-0", icon: FolderKanban })
          ),
          EmptyTitle(h).children("No projects yet"),
          EmptyDescription(h).children(
            canCreate
              ? "Create a project to gather its tasks, team and money in one place."
              : "Projects you are added to show here."
          )
        ),
        EmptyContent(h).children(canCreate ? newProject() : null)
      );

    const { projects } = h.queries;

    const listed = AsyncResult.isSuccess(projects) && projects.value.length > 0;

    return Page(h, {
      action: canCreate && listed && !phone ? newProject() : undefined,
      news: projectsNews(Option.getOrNull(AsyncResult.value(projects))),
      title: "Projects",
    }).children(
      AsyncResult.match(projects, {
        onFailure: () =>
          LoadFailedCard(h, {
            onRetry: ProjectsPageMessageSchema.Retried(),
            title: "Could not load projects",
          }),
        onInitial: () => LoadingRows(h, "Loading projects"),
        onSuccess: ({ value }) =>
          value.length === 0
            ? empty()
            : Card(h, { size: "list" }).children(
                Arr.flatMap(value, (project, index) => [
                  index === 0 ? null : GroupedSeparator(h),
                  projectRow(h, project, timeZone),
                ])
              ),
      })
    );
  },
});
