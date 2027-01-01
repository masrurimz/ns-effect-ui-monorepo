import { TeamRoleSchema } from "@ns-effect-ui/domain";
import type { TeamView } from "@ns-effect-ui/domain";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  AddTeamMemberCommand,
  InviteTeamMemberCommand,
  RemoveTeamMemberCommand,
  RetryTeam,
  SetTeamRoleCommand,
  TeamQuery,
} from "../../../shared/api/index.ts";
import { Device } from "../../../shared/device/index.ts";
import {
  LoadFailedCard,
  LoadingRows,
  Page,
} from "../../../shared/ui/blocks/index.ts";
import {
  CandidatesCard,
  TeamCard,
  TeamInviteCard,
} from "./project-team-cards.ts";
import { projectTeamNews } from "./project-team-page-news.ts";
import {
  blankTeamInvite,
  ProjectTeamPageMessageSchema,
  ProjectTeamPageModelSchema,
  TeamInviteValidation,
} from "./project-team-schema.ts";

const isTeamRole = Schema.is(TeamRoleSchema);

const saved =
  (notice: string) => (): typeof ProjectTeamPageMessageSchema.Type =>
    ProjectTeamPageMessageSchema.Saved({ notice });

type TeamFailure = Error & { readonly _tag: string };

const refused =
  (message: string) =>
  (error: TeamFailure): typeof ProjectTeamPageMessageSchema.Type =>
    ProjectTeamPageMessageSchema.SaveFailed({
      message: Predicate.isTagged("Forbidden")(error)
        ? message
        : "Something went wrong. Try again.",
    });

const viewOf = (
  result: AsyncResult.AsyncResult<TeamView, unknown>
): TeamView | null => Option.getOrNull(AsyncResult.value(result));

export const ProjectTeamPageNoDeps = Html.component({
  message: ProjectTeamPageMessageSchema,
  model: ProjectTeamPageModelSchema,
  name: "ProjectTeamPage",
  props: Schema.Struct({
    projectId: Schema.String,
    tenantId: Schema.String,
  }),
  queries: {
    team: {
      args: ({ props }) => ({
        orgId: props.projectId,
        tenantId: props.tenantId,
      }),
      dropPrevious: true,
      query: TeamQuery,
    },
  },
  reads: { device: Device },
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({
    confirmingRemoveId: null,
    error: "",
    form: blankTeamInvite,
    inviteRole: null,
    notice: "",
    openPicker: null,
    saving: false,
  }),
  update: {
    AddPicked: ($, { roleKey, userId }) =>
      $.model.saving || !isTeamRole(roleKey)
        ? $.evolve({ openPicker: null })
        : $.evolve({
            error: "",
            notice: "",
            openPicker: null,
            saving: true,
          }).run(
            AddTeamMemberCommand.make({
              orgId: $.props.projectId,
              roleKey,
              userId,
            }).pipe(
              Command.match({
                onFailure: refused("You cannot add this person."),
                onSuccess: saved("Person added."),
              }),
              Command.afterRefetch("5 seconds")
            )
          ),
    EmailChanged: ($, { value }) =>
      $.evolve({
        form: TeamInviteValidation.change($.model.form, "email", value),
      }),
    InviteRolePicked: ($, { roleKey }) =>
      $.evolve({ inviteRole: roleKey, openPicker: null }),
    InviteSubmitted: ($) => {
      const form = TeamInviteValidation.submit($.model.form);
      const { value } = TeamInviteValidation.validate(form);

      const roleKey =
        $.model.inviteRole ?? viewOf($.queries.team)?.assignableRoles.at(-1);

      if ($.model.saving || Option.isNone(value) || !isTeamRole(roleKey)) {
        return $.evolve({ form });
      }

      return $.evolve({
        error: "",
        form,
        notice: "",
        saving: true,
      }).run(
        InviteTeamMemberCommand.make({
          email: Str.trim(value.value.email),
          orgId: $.props.projectId,
          roleKey,
        }).pipe(
          Command.match({
            onFailure: refused("You cannot invite this person."),
            onSuccess: () => ProjectTeamPageMessageSchema.InviteSucceeded(),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
    InviteSucceeded: ($) =>
      $.evolve({
        form: blankTeamInvite,
        notice: "Invite sent.",
        saving: false,
      }),
    PickerOpenChanged: ($, { id, open }) =>
      $.evolve({ openPicker: open ? id : null }),
    RemoveCancelled: ($) => $.evolve({ confirmingRemoveId: null }),
    RemoveClicked: ($, { userId }) =>
      $.evolve({ confirmingRemoveId: userId, error: "", notice: "" }),
    RemoveConfirmed: ($) => {
      const { confirmingRemoveId, saving } = $.model;

      if (confirmingRemoveId === null || saving) {
        return $.model;
      }

      return $.evolve({ saving: true }).run(
        RemoveTeamMemberCommand.make({
          orgId: $.props.projectId,
          userId: confirmingRemoveId,
        }).pipe(
          Command.match({
            onFailure: refused(
              "This person cannot be removed. A project needs at least one chair."
            ),
            onSuccess: saved("Person removed."),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
    Retried: ($) => $.run(RetryTeam.make({})),
    RolePicked: ($, { roleKey, userId }) =>
      $.model.saving || !isTeamRole(roleKey)
        ? $.evolve({ openPicker: null })
        : $.evolve({
            error: "",
            notice: "",
            openPicker: null,
            saving: true,
          }).run(
            SetTeamRoleCommand.make({
              orgId: $.props.projectId,
              roleKey,
              userId,
            }).pipe(
              Command.match({
                onFailure: refused(
                  "This role cannot change. A project needs at least one chair."
                ),
                onSuccess: saved("Role changed."),
              }),
              Command.afterRefetch("5 seconds")
            )
          ),
    Saved: ($, { notice }) =>
      $.evolve({ confirmingRemoveId: null, notice, saving: false }),
    SaveFailed: ($, { message }) =>
      $.evolve({ confirmingRemoveId: null, error: message, saving: false }),
  },
  view: (h, model) => {
    const view = viewOf(h.queries.team);

    return Page(h, {
      news: view === null ? null : projectTeamNews(view.members),
      title: "Team",
    }).children(
      h.p
        .attr("role", "alert")
        .class("m-0 text-sm text-destructive empty:hidden")
        .children(model.error === "" ? null : model.error),
      h.p
        .attr("role", "status")
        .class("m-0 text-sm text-muted-foreground empty:hidden")
        .children(model.notice === "" ? null : model.notice),
      AsyncResult.match(h.queries.team, {
        onFailure: () =>
          LoadFailedCard(h, {
            onRetry: ProjectTeamPageMessageSchema.Retried(),
            title: "Could not load the team",
          }),
        onInitial: () => LoadingRows(h, "Loading team"),
        onSuccess: ({ value }) => {
          const options = { device: h.reads.device, model, view: value };
          const canAdd = value.assignableRoles.length > 0;

          return h.div.class("flex min-w-0 flex-col gap-5.5").children(
            TeamCard(h, options),
            canAdd && value.candidates.length > 0
              ? CandidatesCard(h, {
                  ...options,
                  candidates: value.candidates,
                })
              : null,
            canAdd ? TeamInviteCard(h, options) : null
          );
        },
      })
    );
  },
});
