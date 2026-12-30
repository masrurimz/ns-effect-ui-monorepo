import type { MembersView } from "@ns-effect-ui/contracts";
import type { AlertsView, ProjectSummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import type { Html } from "effect/ui/html";
import { ChevronRight } from "lucide";

import { AvatarGroup } from "#ui/avatar";
import { Card } from "#ui/card";

import type { WorkspacesView } from "../../../shared/api/index.ts";
import { projectHue } from "../../../shared/lib/hue.ts";
import type { HueClass } from "../../../shared/lib/hue.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  GroupedSeparator,
  LucideIcon,
  RowText,
  WorkspaceTile,
  PersonAvatar,
} from "../../../shared/ui/blocks/index.ts";

export interface HomeWorkspaceCardOptions {
  readonly invitesWaiting: number;
  readonly people: readonly { readonly id: string; readonly name: string }[];
  readonly projects: readonly {
    readonly hue: HueClass;
    readonly id: string;
    readonly name: string;
    readonly note: string;
  }[];
  readonly workspaceName: string;
}

export const homeWorkspaceFor = (views: {
  readonly alerts: Option.Option<AlertsView>;
  readonly members: Option.Option<MembersView>;
  readonly projects: Option.Option<readonly ProjectSummary[]>;
  readonly workspaces: Option.Option<WorkspacesView>;
}): HomeWorkspaceCardOptions | null =>
  Option.getOrNull(
    Option.map(
      Option.all({
        current: Option.flatMap(
          views.workspaces,
          ({ currentTenantId, workspaces }) =>
            Arr.findFirst(
              workspaces,
              (workspace) => workspace.tenantId === currentTenantId
            )
        ),
        members: views.members,
      }),
      ({ current, members }) => ({
        invitesWaiting: Option.match(views.alerts, {
          onNone: () => 0,
          onSome: ({ counts }) => counts.invites,
        }),
        people: Arr.map(members.members, (member) => ({
          id: member.userId,
          name: member.name,
        })),
        projects: Arr.map(
          Option.getOrElse(views.projects, () => []),
          (project) => ({
            hue: projectHue(project),
            id: project.id,
            name: project.name,
            note: project.note,
          })
        ),
        workspaceName: current.name,
      })
    )
  );

const rowLook =
  "flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2 text-foreground no-underline hover:bg-accent";

const counted = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

const chevron = <Msg>(h: Html.H<Msg>) =>
  LucideIcon(h, {
    class: "ms-auto size-4.5 shrink-0 text-muted-foreground",
    icon: ChevronRight,
  });

export const HomeWorkspaceCard = <Msg>(
  h: Html.H<Msg>,
  options: HomeWorkspaceCardOptions
) => {
  const { invitesWaiting, people, projects, workspaceName } = options;

  if (people.length === 0 && projects.length === 0) {
    return null;
  }

  const peopleCount = counted(people.length, "person", "people");

  const peopleRow =
    people.length === 0
      ? null
      : h.a
          .attr(
            "href",
            invitesWaiting > 0
              ? AppRoute.MembersInvites.href()
              : AppRoute.MembersPeople.href()
          )
          .class(rowLook)
          .children(
            AvatarGroup(h).children(
              Arr.map(Arr.take(people, 2), (person) =>
                PersonAvatar(h, { id: person.id, name: person.name })
              )
            ),
            RowText(h, {
              detail: invitesWaiting > 0 ? `${peopleCount} so far` : null,
              title:
                invitesWaiting > 0
                  ? `${counted(invitesWaiting, "invite", "invites")} waiting`
                  : peopleCount,
            }),
            chevron(h)
          );

  const projectRows = Arr.flatMap(Arr.take(projects, 3), (project, index) => [
    index === 0 ? null : GroupedSeparator(h),
    h.a
      .key(project.id)
      .attr(
        "href",
        AppRoute.ProjectOverview.href({ params: { projectId: project.id } })
      )
      .class(rowLook)
      .children(
        WorkspaceTile(h, { hue: project.hue, name: project.name, size: "sm" }),
        RowText(h, {
          detail: project.note === "" ? null : project.note,
          title: project.name,
        }),
        chevron(h)
      ),
  ]);

  return h.section
    .attr("aria-label", `In ${workspaceName}`)
    .class("flex min-w-0 flex-col gap-2.5")
    .children(
      h.h2.class("m-0 text-bar-title").children(`In ${workspaceName}`),
      Card(h, { size: "list" }).children(
        ...projectRows,
        projectRows.length > 0 && peopleRow !== null
          ? GroupedSeparator(h)
          : null,
        peopleRow
      )
    );
};
