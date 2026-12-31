import type { MoneySummary, ProjectSummary, Task } from "@ns-effect-ui/domain";
import { DateTime, Order } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ChevronRight, ReceiptText, Wallet } from "lucide";

import { Badge } from "#ui/badge";
import { Button, ButtonLink } from "#ui/button";
import { Card } from "#ui/card";
import { Skeleton } from "#ui/skeleton";

import {
  ProjectDraftSchema,
  ProjectForm,
} from "../../../features/project-form/index.ts";
import {
  ArchiveProjectCommand,
  MoneySummaryQuery,
  ProjectsQuery,
  RefreshProjectsCommand,
  TasksQuery,
  UpdateProjectCommand,
} from "../../../shared/api/index.ts";
import { Device } from "../../../shared/device/index.ts";
import { formatIdr } from "../../../shared/lib/idr.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  ConfirmDialog,
  formatDueDate,
  GroupedSeparator,
  LoadingRows,
  LucideIcon,
  Page,
  ProgressCard,
  RowText,
  SectionTitle,
} from "../../../shared/ui/blocks/index.ts";

export const ProjectOverviewPageMessageSchema = UiSchema.TaggedEnum({
  ArchiveCancelled: {},
  ArchiveClicked: {},
  ArchiveConfirmed: {},
  ArchiveFailed: {},
  Archived: {},
  EditCancelled: {},
  Retried: {},
  SaveFailed: {},
  Saved: {},
  Submitted: { draft: ProjectDraftSchema },
});

export const ProjectOverviewPageEventsSchema = UiSchema.TaggedEnum({
  Archived: {},
  ClosedForm: {},
});

const rowLook =
  "flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2 text-foreground no-underline";

const byDue = Order.mapInput(
  Order.Number,
  (task: Task) => task.dueAt?.epochMilliseconds ?? Number.MAX_SAFE_INTEGER
);

const findProject = (
  projects: AsyncResult.AsyncResult<readonly ProjectSummary[], unknown>,
  id: string
): ProjectSummary | null =>
  Option.getOrNull(
    Option.flatMap(
      AsyncResult.value(projects),
      Arr.findFirst((project) => project.id === id)
    )
  );

const editBody = (
  h: Html.H<typeof ProjectOverviewPageMessageSchema.Type>,
  project: ProjectSummary,
  options: {
    readonly failure: string;
    readonly money: MoneySummary | null;
    readonly saving: boolean;
    readonly waiting: boolean;
  }
) => {
  if (options.waiting) {
    return Page(h, {
      eyebrow: project.name,
      title: "Edit project",
    }).children(LoadingRows(h, "Loading project…"));
  }

  return Page(h, { eyebrow: project.name, title: "Edit project" }).children(
    ProjectForm(h, {
      key: `edit-${project.id}`,
      onEmit: {
        Cancelled: () => ProjectOverviewPageMessageSchema.EditCancelled(),
        Submitted: ({ draft }) =>
          ProjectOverviewPageMessageSchema.Submitted({ draft }),
      },
      props: {
        draft: {
          budget: options.money?.budget ?? null,
          endsOn: project.endsOn,
          hue: project.hue,
          name: project.name,
          note: project.note,
          startsOn: project.startsOn,
        },
        failure: options.failure,
        saving: options.saving,
        showBudget: options.money !== null,
        submitLabel: "Save changes",
      },
    })
  );
};

export const ProjectOverviewPageNoDeps = Html.component({
  events: ProjectOverviewPageEventsSchema,
  message: ProjectOverviewPageMessageSchema,
  model: Schema.Struct({
    archiving: Schema.Boolean,
    confirmingArchive: Schema.Boolean,
    failure: Schema.String,
    saving: Schema.Boolean,
  }),
  name: "ProjectOverviewPage",
  props: Schema.Struct({
    editing: Schema.Boolean,
    projectId: Schema.String,
    tenantId: Schema.String,
  }),
  queries: {
    money: {
      args: ({ props, queries }) =>
        findProject(queries.projects, props.projectId)?.can.money === true
          ? { projectId: props.projectId, tenantId: props.tenantId }
          : undefined,
      dropPrevious: true,
      query: MoneySummaryQuery,
    },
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
  restore: (model) => ({ ...model, archiving: false, saving: false }),
}).make({
  init: () => ({
    archiving: false,
    confirmingArchive: false,
    failure: "",
    saving: false,
  }),
  update: {
    ArchiveCancelled: ($) => $.evolve({ confirmingArchive: false }),
    ArchiveClicked: ($) => $.evolve({ confirmingArchive: true, failure: "" }),
    ArchiveConfirmed: ($) =>
      $.model.archiving
        ? $.model
        : $.evolve({ archiving: true }).run(
            ArchiveProjectCommand.make({ id: $.props.projectId }).pipe(
              Command.match({
                onFailure: () =>
                  ProjectOverviewPageMessageSchema.ArchiveFailed(),
                onSuccess: () => ProjectOverviewPageMessageSchema.Archived(),
              }),
              Command.afterRefetch("5 seconds")
            )
          ),
    ArchiveFailed: ($) =>
      $.evolve({
        archiving: false,
        confirmingArchive: false,
        failure: "Could not archive the project. Try again.",
      }),
    Archived: ($) =>
      $.evolve({ archiving: false, confirmingArchive: false }).emit(
        ProjectOverviewPageEventsSchema.Archived()
      ),
    EditCancelled: ($) =>
      $.evolve({ failure: "" }).emit(
        ProjectOverviewPageEventsSchema.ClosedForm()
      ),
    Retried: ($) => $.run(RefreshProjectsCommand.make()),
    SaveFailed: ($) =>
      $.evolve({
        failure: "Could not save the project. Try again.",
        saving: false,
      }),
    Saved: ($) =>
      $.evolve({ saving: false }).emit(
        ProjectOverviewPageEventsSchema.ClosedForm()
      ),
    Submitted: ($, { draft }) => {
      const { budget, ...details } = draft;
      const id = $.props.projectId;

      return $.evolve({ failure: "", saving: true }).run(
        UpdateProjectCommand.make(
          AsyncResult.isSuccess($.queries.money)
            ? { ...details, budget, id }
            : { ...details, id }
        ).pipe(
          Command.match({
            onFailure: () => ProjectOverviewPageMessageSchema.SaveFailed(),
            onSuccess: () => ProjectOverviewPageMessageSchema.Saved(),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
  },
  view: (h, model) => {
    const { projectId } = h.props;
    const project = findProject(h.queries.projects, projectId);

    if (project === null) {
      if (AsyncResult.isInitial(h.queries.projects)) {
        return Page(h, { title: "Overview" }).children(
          Card(h, { size: "list" }).children(
            h.div.class(rowLook).children(Skeleton(h, { class: "h-5 w-48" }))
          )
        );
      }

      return AsyncResult.isFailure(h.queries.projects)
        ? Page(h, { title: "Overview" }).children(
            Card(h, { size: "list" }).children(
              h.div.class(rowLook).children(
                RowText(h, {
                  detail: "Try again in a moment.",
                  title: "Could not load the project.",
                }),
                Button(h, {
                  onPress: ProjectOverviewPageMessageSchema.Retried(),
                  size: "touch",
                  variant: "secondary",
                })
                  .id("retry-project-btn")
                  .children("Retry")
              )
            )
          )
        : Page(h, {
            subtitle: "It may be archived, or you may not have access.",
            title: "Project not found",
          });
    }

    const money = Option.getOrNull(AsyncResult.value(h.queries.money));

    if (h.props.editing && project.can.update) {
      return editBody(h, project, {
        failure: model.failure,
        money,
        saving: model.saving,
        waiting: project.can.money && AsyncResult.isInitial(h.queries.money),
      });
    }

    const { timeZone } = h.reads.device;

    const today = DateTime.startOf(
      DateTime.setZoneNamedUnsafe(DateTime.nowUnsafe(), timeZone),
      "day"
    );

    const nextWeek = DateTime.add(today, { days: 7 });

    const open = Arr.sort(
      Arr.filter(
        Option.getOrElse(AsyncResult.value(h.queries.tasks), () => []),
        (task) => !task.done
      ),
      byDue
    );

    const thisWeek = Arr.filter(
      open,
      (task) =>
        task.dueAt !== null &&
        task.dueAt !== undefined &&
        DateTime.isGreaterThanOrEqualTo(task.dueAt, today) &&
        DateTime.isLessThan(task.dueAt, nextWeek)
    );

    const next = AsyncResult.match(h.queries.tasks, {
      onFailure: () => "Tasks could not load",
      onInitial: () => "Loading tasks…",
      onSuccess: () =>
        Option.match(Arr.head(open), {
          onNone: () => "Nothing left to do",
          onSome: ({ dueAt, title }) =>
            dueAt === null || dueAt === undefined
              ? `Next: ${title}`
              : `Next: ${title}, ${formatDueDate(dueAt, timeZone)}`,
        }),
    });

    const percent =
      project.totalTasks === 0
        ? 0
        : Math.round((project.doneTasks / project.totalTasks) * 100);

    const chevron = LucideIcon(h, {
      class: "size-5 shrink-0 text-muted-foreground",
      icon: ChevronRight,
    });

    return Page(h, {
      action:
        project.can.update &&
        (!project.can.money || !AsyncResult.isInitial(h.queries.money))
          ? ButtonLink(h, {
              href: AppRoute.EditProject.href({ params: { projectId } }),
              size: "touch",
              variant: "secondary",
            })
              .id("edit-project-btn")
              .children("Edit")
          : undefined,
      subtitle: project.note === "" ? undefined : project.note,
      title: "Overview",
    }).children(
      ProgressCard(h, {
        detail: next,
        done: project.doneTasks,
        label: "Tasks done",
        title: `${percent}% done`,
        total: project.totalTasks,
      }),
      thisWeek.length === 0
        ? null
        : h.section.class("flex flex-col gap-2.5").children(
            SectionTitle(h, "This week"),
            Card(h, { size: "list" }).children(
              Arr.flatMap(thisWeek, (task, index) => [
                index === 0 ? null : GroupedSeparator(h),
                h.a
                  .key(task.id)
                  .attr(
                    "href",
                    AppRoute.TaskDetail.href({
                      params: { taskId: task.id, view: "all" },
                    })
                  )
                  .class(rowLook)
                  .children(
                    RowText(h, { detail: task.tag, title: task.title }),
                    task.dueAt === null || task.dueAt === undefined
                      ? null
                      : Badge(h, { variant: "secondary" }).children(
                          formatDueDate(task.dueAt, timeZone)
                        )
                  ),
              ])
            )
          ),
      money === null
        ? null
        : h.section.class("flex flex-col gap-2.5").children(
            SectionTitle(h, "Money"),
            Card(h, { size: "list" }).children(
              h.a
                .attr(
                  "href",
                  AppRoute.ProjectMoneySummary.href({ params: { projectId } })
                )
                .class(rowLook)
                .children(
                  LucideIcon(h, { class: "size-5 shrink-0", icon: Wallet }),
                  RowText(h, {
                    detail:
                      money.budget === null
                        ? "No budget set"
                        : `Of ${formatIdr(money.budget)}`,
                    title: "Spent so far",
                  }),
                  h.span
                    .class("shrink-0 text-base font-semibold tabular-nums")
                    .children(formatIdr(money.spent)),
                  chevron
                ),
              project.invoicesWaiting === 0 ? null : GroupedSeparator(h),
              project.invoicesWaiting === 0
                ? null
                : h.a
                    .attr(
                      "href",
                      AppRoute.ProjectMoneyInvoices.href({
                        params: { projectId },
                      })
                    )
                    .class(rowLook)
                    .children(
                      LucideIcon(h, {
                        class: "size-5 shrink-0",
                        icon: ReceiptText,
                      }),
                      RowText(h, {
                        detail: null,
                        title:
                          project.invoicesWaiting === 1
                            ? "1 invoice waiting"
                            : `${project.invoicesWaiting} invoices waiting`,
                      }),
                      chevron
                    )
            )
          ),
      model.failure === ""
        ? null
        : h.p
            .attr("role", "alert")
            .class("m-0 text-sm text-destructive")
            .children(model.failure),
      project.can.archive
        ? ConfirmDialog(h, {
            confirmLabel: "Archive project",
            description:
              "People can still read it, but nobody can add or change anything in it.",
            id: "archive-project",
            onCancel: ProjectOverviewPageMessageSchema.ArchiveCancelled(),
            onConfirm: ProjectOverviewPageMessageSchema.ArchiveConfirmed(),
            onOpen: ProjectOverviewPageMessageSchema.ArchiveClicked(),
            open: model.confirmingArchive,
            saving: model.archiving,
            title: `Archive ${project.name}?`,
            trigger: Button(h, { size: "touch", variant: "outline" })
              .id("archive-project-btn")
              .children("Archive project"),
          })
        : null
    );
  },
});
