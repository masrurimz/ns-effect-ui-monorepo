import type { InvitePlace, InviteRole } from "@ns-effect-ui/contracts";
import { InviteRoleSchema } from "@ns-effect-ui/contracts";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, UiStruct } from "effect/ui";
import { Html } from "effect/ui/html";
import { UserRoundPlus } from "lucide";

import { ButtonLink } from "#ui/button";

import { ResendVerification } from "../../../features/resend-verification/index.ts";
import type { AccessApiFailure } from "../../../shared/api/index.ts";
import {
  MembersQuery,
  PendingInvitesQuery,
} from "../../../shared/api/index.ts";
import { CurrentUserQuery } from "../../../shared/auth/index.ts";
import { Device, isPhoneDevice } from "../../../shared/device/index.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  compactInputFor,
  LucideIcon,
  Page,
  pickerSurface,
} from "../../../shared/ui/blocks/index.ts";
import { InviteMember } from "./invite-member.ts";
import { invitesNews } from "./invites-news.ts";
import {
  MembersInviteSections,
  MembersStatusSections,
} from "./members-cards.ts";
import {
  blankInviteForm,
  InviteValidation,
  MembersEventsSchema,
  MembersMessageSchema,
  MembersPageModelSchema,
  MembersSectionSchema,
} from "./members-schema.ts";
import { peopleNews } from "./people-news.ts";
import { RetryMembers } from "./retry-members.ts";
import { RevokeInvite } from "./revoke-invite.ts";

const successOr = <A, E>(
  result: AsyncResult.AsyncResult<A, E>,
  fallback: A
): A => Option.getOrElse(AsyncResult.value(result), () => fallback);

const decodeRole = (value: string): InviteRole | undefined =>
  Option.getOrUndefined(Schema.decodeUnknownOption(InviteRoleSchema)(value));

const assignableRoles = (roles: readonly string[]): readonly InviteRole[] =>
  Arr.flatMap(roles, (role) => {
    const decoded = decodeRole(role);

    return decoded === undefined ? [] : [decoded];
  });

const pickPlace = (
  places: readonly InvitePlace[],
  placeId: string | null
): InvitePlace | undefined =>
  Option.getOrUndefined(
    Option.orElse(
      Arr.findFirst(places, (place) => place.orgId === placeId),
      () => Arr.head(places)
    )
  );

const pickRole = (roles: readonly InviteRole[], current: InviteRole) =>
  roles.includes(current) ? current : (roles[0] ?? current);

const membersSections = (input: {
  readonly canInviteByDefault: boolean;
  readonly emailVerified: boolean;
  readonly pendingCount: number;
  readonly placeCount: number;
  readonly roleCount: number;
  readonly userLoaded: boolean;
}) => ({
  showConfirm: input.placeCount > 0 && input.userLoaded && !input.emailVerified,
  showForm:
    input.placeCount > 0 &&
    input.userLoaded &&
    input.emailVerified &&
    input.roleCount > 0,
  showPending: input.pendingCount > 0 && input.placeCount > 0,
  showPlace: input.placeCount > 1 || !input.canInviteByDefault,
});

export const MembersPageNoDeps = Html.component({
  events: MembersEventsSchema,
  message: MembersMessageSchema,
  model: MembersPageModelSchema,
  name: "MembersPage",
  props: Schema.Struct({ section: MembersSectionSchema }),
  reads: { device: Device },
  restore: (model) =>
    UiStruct.evolve(model, {
      confirmingRevokeId: null,
      revoking: false,
      sending: false,
    }),
  queries: {
    currentUser: { args: () => ({}), query: CurrentUserQuery },
    members: { args: () => ({}), query: MembersQuery },
    pendingInvites: { args: () => ({}), query: PendingInvitesQuery },
  },
}).make({
  init: () => ({
    confirmingRevokeId: null,
    error: "",
    form: blankInviteForm,
    notice: "",
    placeId: null,
    placeOpen: false,
    revoking: false,
    roleKey: "member",
    roleOpen: false,
    sending: false,
  }),
  update: {
    ClickedInvite: ($) => {
      const form = InviteValidation.submit($.model.form);

      return Option.match(InviteValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ email }) => {
          if ($.model.sending) {
            return $.model;
          }

          const view = AsyncResult.isSuccess($.queries.members)
            ? $.queries.members.value
            : null;

          const place = pickPlace(view?.invitePlaces ?? [], $.model.placeId);

          if (place === undefined) {
            return $.model;
          }

          const roleKey = pickRole(
            assignableRoles(place.assignableRoles),
            $.model.roleKey
          );

          return $.evolve({ error: "", form, notice: "", sending: true }).run(
            InviteMember.make({ email, orgId: place.orgId, roleKey }).pipe(
              Command.match({
                onFailure: (error: AccessApiFailure) =>
                  MembersMessageSchema.InviteFailed({ message: error.message }),
                onSuccess: () => MembersMessageSchema.InviteSucceeded(),
              }),
              Command.afterRefetch("5 seconds")
            )
          );
        },
      });
    },
    CancelRevoke: ($) => $.evolve({ confirmingRevokeId: null }),
    ClickedRevoke: ($, { id }) => $.evolve({ confirmingRevokeId: id }),
    RevokeConfirmed: ($, { id }) =>
      $.model.revoking
        ? $.model
        : $.evolve({ revoking: true }).run(
            RevokeInvite.make({ id }).pipe(
              Command.match({
                onFailure: (error: AccessApiFailure) =>
                  MembersMessageSchema.RevokeFailed({
                    message: error.message,
                  }),
                onSuccess: () => MembersMessageSchema.RevokeSucceeded(),
              }),
              Command.afterRefetch("5 seconds")
            )
          ),
    ClickedResend: ($) => {
      const user = AsyncResult.isSuccess($.queries.currentUser)
        ? $.queries.currentUser.value
        : null;

      return user === null
        ? $.model
        : $.run(
            ResendVerification.make({ email: user.email }).pipe(
              Command.match({
                onFailure: () => MembersMessageSchema.ResendFailed(),
                onSuccess: () => MembersMessageSchema.ResendSucceeded(),
              })
            )
          );
    },
    EmailUpdated: ($, { value }) =>
      $.evolve({ form: InviteValidation.change($.model.form, "email", value) }),
    InviteFailed: ($, { message }) =>
      $.evolve({
        form: InviteValidation.reject($.model.form, { email: [message] }),
        sending: false,
      }),
    InviteSucceeded: ($) =>
      $.evolve({
        error: "",
        form: blankInviteForm,
        notice: "Invite sent.",
        sending: false,
      }),
    PlacePicked: ($, { value }) =>
      $.evolve({ placeId: value, placeOpen: false }),
    RequestedClosePlace: ($) => $.evolve({ placeOpen: false }),
    RequestedOpenPlace: ($) => $.evolve({ placeOpen: true }),
    RequestedCloseRole: ($) => $.evolve({ roleOpen: false }),
    RequestedOpenRole: ($) => $.evolve({ roleOpen: true }),
    ResendFailed: ($) =>
      $.evolve({ notice: "Could not send the email. Try again." }),
    ResendSucceeded: ($) => $.evolve({ notice: "Verification email sent." }),
    Retried: ($) => $.run(RetryMembers.make()),
    RevokeFailed: ($, { message }) =>
      $.evolve({
        confirmingRevokeId: null,
        error: message,
        notice: "",
        revoking: false,
      }),
    RevokeSucceeded: ($) =>
      $.evolve({
        confirmingRevokeId: null,
        error: "",
        notice: "Invite revoked.",
        revoking: false,
      }),
    RolePicked: ($, { value }) =>
      $.evolve({
        roleKey: decodeRole(value) ?? $.model.roleKey,
        roleOpen: false,
      }),
  },
  view(h, model) {
    const view = successOr(h.queries.members, null);
    const members = view?.members ?? [];
    const pending = successOr(h.queries.pendingInvites, []);
    const failed = AsyncResult.isFailure(h.queries.members);
    const loaded = AsyncResult.isSuccess(h.queries.members);

    const loading = AsyncResult.isInitial(h.queries.members);

    const places = view?.invitePlaces ?? [];

    const place = pickPlace(places, model.placeId);

    const roles = assignableRoles(place?.assignableRoles ?? []);

    const surface = pickerSurface(compactInputFor(h.reads.device));

    const roleKey = pickRole(roles, model.roleKey);

    const currentUser = successOr(h.queries.currentUser, null);

    const sections = membersSections({
      canInviteByDefault: view?.canInvite === true,
      emailVerified: currentUser?.emailVerified === true,
      pendingCount: pending.length,
      placeCount: places.length,
      roleCount: roles.length,
      userLoaded: AsyncResult.isSuccess(h.queries.currentUser),
    });

    const { section } = h.props;

    const header =
      section === "people"
        ? {
            action:
              places.length > 0 && !isPhoneDevice(h.reads.device)
                ? ButtonLink(h, {
                    href: AppRoute.MembersInvites.href(),
                    size: "touch",
                  })
                    .id("invite-link")
                    .children(
                      LucideIcon(h, {
                        class: "size-4.5 shrink-0",
                        icon: UserRoundPlus,
                      }),
                      "Invite"
                    )
                : undefined,
            news: peopleNews(loaded ? members : null),
            title: "People",
          }
        : {
            action: undefined,
            news: invitesNews(
              AsyncResult.match(h.queries.pendingInvites, {
                onFailure: () => null,
                onInitial: () => null,
                onSuccess: () => pending,
              })
            ),
            title: "Invites",
          };

    return Page(h, header).children(
      ...MembersStatusSections(h, {
        failed,
        inviteBlocked: loaded && places.length === 0,
        loaded,
        loading,
        members,
        section,
      }),
      ...MembersInviteSections(h, {
        insetBottom: h.reads.device.insetBottom,
        keyboardHeight: h.reads.device.keyboardHeight,
        model,
        pending,
        placeId: place?.orgId ?? "",
        places,
        roleKey,
        roles,
        section,
        sections,
        surface,
      }),
      h.p
        .id("invite-error")
        .attr("role", "alert")
        .class("m-0 text-sm text-destructive")
        .children(model.error === "" ? null : model.error),
      h.p
        .attr("role", "status")
        .class("m-0 text-sm text-muted-foreground")
        .children(model.notice === "" ? null : model.notice)
    );
  },
});
