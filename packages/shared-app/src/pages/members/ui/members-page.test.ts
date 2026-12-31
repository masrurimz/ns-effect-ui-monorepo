import { assert, it } from "@effect/vitest";
import type { MembersViewSchema } from "@ns-effect-ui/contracts";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Ref from "effect/Ref";
import { TestClock } from "effect/testing";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { ResendVerification } from "../../../features/resend-verification/index.ts";
import {
  AccessApiFailure,
  AccessClient,
  MembersQuery,
  PendingInvitesQuery,
} from "../../../shared/api/index.ts";
import {
  AuthClient,
  CurrentUserQuery,
  TokenStore,
} from "../../../shared/auth/index.ts";
import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import { InviteMember } from "./invite-member.ts";
import { MembersPageNoDeps } from "./members-page.ts";
import { RetryMembers } from "./retry-members.ts";
import { RevokeInvite } from "./revoke-invite.ts";

const keyboard = testKeyboard();
const viewport = testViewport();

const byId = (id: string) => Locator.attr("id", id);

const emailField = HtmlLocator.label("Email");
const sendInvite = HtmlLocator.role("button", { name: "Send invite" });

const MembersPage = Component.provide(MembersPageNoDeps, [Device]);

const tokenStore = TokenStore.layerTest();

const clients = Layer.mergeAll(
  AccessClient.layerTest(),
  AuthClient.layerTest().pipe(Layer.provide(tokenStore))
).pipe(Layer.provide(tokenStore));

const failingInvite = InviteMember.toLayer(() =>
  Effect.fail(
    new AccessApiFailure({
      code: "invalid",
      message: "That address is already invited.",
    })
  )
);

const testLayer = (
  inviteLayer: Layer.Layer<InviteMember, never, AccessClient>
) =>
  Layer.mergeAll(
    keyboard.layer,
    viewport.layer,
    Insets.layerTest,
    CurrentUserQuery.toLayer(() =>
      Effect.succeed({
        email: "owner@example.com",
        emailVerified: true,
        name: "Owner",
      })
    ),
    MembersQuery.toLayer(() =>
      Effect.succeed({
        assignableRoles: ["member"],
        canInvite: true,
        invitePlaces: [
          { assignableRoles: ["member"], name: "Studio", orgId: "root" },
        ],
        members: [
          {
            email: "owner@example.com",
            name: "Owner",
            roleKey: "chair",
            userId: "user-1",
          },
        ],
        myRoleKey: "chair",
      })
    ),
    PendingInvitesQuery.toLayer(() =>
      Effect.succeed([
        {
          email: "pending@example.com",
          expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
          id: "invite-1",
          place: "Studio",
          roleKey: "member",
        },
      ])
    ),
    Layer.mergeAll(
      inviteLayer,
      RetryMembers.layer,
      RevokeInvite.layer,
      ResendVerification.layer
    ).pipe(Layer.provide(clients))
  ).pipe(Layer.provideMerge(TestHost.layer()));

const memberView = {
  assignableRoles: ["member"],
  canInvite: false,
  invitePlaces: [],
  members: [
    {
      email: "owner@example.com",
      name: "Owner",
      roleKey: "member",
      userId: "user-1",
    },
  ],
  myRoleKey: "member",
};

const placesLayer = (
  view: {
    readonly canInvite: boolean;
    readonly invitePlaces: (typeof MembersViewSchema.Type)["invitePlaces"];
  },
  sent: {
    readonly email: string;
    readonly orgId: string;
    readonly roleKey: string;
  }[]
) =>
  Layer.mergeAll(
    keyboard.layer,
    viewport.layer,
    Insets.layerTest,
    CurrentUserQuery.toLayer(() =>
      Effect.succeed({
        email: "owner@example.com",
        emailVerified: true,
        name: "Owner",
      })
    ),
    MembersQuery.toLayer(() => Effect.succeed({ ...memberView, ...view })),
    PendingInvitesQuery.toLayer(() =>
      Effect.succeed([
        {
          email: "pending@example.com",
          expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
          id: "invite-1",
          place: "Kopi Senja",
          roleKey: "member",
        },
      ])
    ),
    Layer.mergeAll(
      InviteMember.toLayer((input) =>
        Effect.sync(() => {
          sent.push(input);
        })
      ),
      RetryMembers.layer,
      RevokeInvite.layer,
      ResendVerification.layer
    ).pipe(Layer.provide(clients))
  ).pipe(Layer.provideMerge(TestHost.layer()));

const studio = {
  assignableRoles: ["chair", "officer", "member"],
  name: "Studio",
  orgId: "root",
};

const kopiSenja = {
  assignableRoles: ["member"],
  name: "Kopi Senja",
  orgId: "senja",
};

const button = (name: string) => HtmlLocator.role("button", { name });

it.effect("invites go to the default place until another is picked", () => {
  const sent: {
    readonly email: string;
    readonly orgId: string;
    readonly roleKey: string;
  }[] = [];

  return Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.expect(Locator.text("pending@example.com")).toExist();
    yield* play.expect(Locator.text("Kopi Senja")).toExist();
    yield* play.type(emailField, "one@example.com");
    yield* play.click(sendInvite);
    yield* play.expect(Locator.text("Invite sent.")).toExist();

    yield* play.click(button("Role Member"));
    yield* play.click(button("Role Chair"));
    yield* play.click(button("Invite to Studio"));
    yield* play.click(button("Invite to Kopi Senja"));
    yield* play.type(emailField, "two@example.com");
    yield* play.click(sendInvite);

    assert.deepStrictEqual(sent, [
      { email: "one@example.com", orgId: "root", roleKey: "member" },
      { email: "two@example.com", orgId: "senja", roleKey: "member" },
    ]);
  }).pipe(
    Effect.provide(
      placesLayer({ canInvite: true, invitePlaces: [studio, kopiSenja] }, sent)
    )
  );
});

it.effect("someone who can invite only lower down sees where it goes", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.expect(Locator.text("You cannot invite people.")).toBeAbsent();
    yield* play.expect(button("Invite to Kopi Senja")).toExist();
    yield* play.expect(sendInvite).toExist();
    yield* play.expect(Locator.text("pending@example.com")).toExist();
  }).pipe(
    Effect.provide(
      placesLayer({ canInvite: false, invitePlaces: [kopiSenja] }, [])
    )
  )
);

it.effect("one possible place shows no place picker", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.expect(sendInvite).toExist();
    yield* play.expect(button("Invite to Studio")).toBeAbsent();
  }).pipe(
    Effect.provide(placesLayer({ canInvite: true, invitePlaces: [studio] }, []))
  )
);

it.effect("people shows the member list without the invite form", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "people" });

    yield* play.expect(Locator.text("Owner")).toExist();
    yield* play.expect(Locator.text("Chair")).toExist();
    yield* play.expect(Locator.text("owner@example.com")).toExist();
    yield* play.expect(Locator.text("Waiting")).toBeAbsent();
    yield* play.expect(byId("send-invite-btn")).toBeAbsent();
  }).pipe(Effect.provide(testLayer(InviteMember.layer)))
);

it.effect("invites shows pending invites and the invite form", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.expect(Locator.text("Waiting")).toExist();
    yield* play.expect(Locator.text("pending@example.com")).toExist();
    yield* play.expect(byId("send-invite-btn")).toExist();
  }).pipe(Effect.provide(testLayer(InviteMember.layer)))
);

it.effect("rejects an invalid email before sending", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.type(emailField, "not-an-email");
    yield* play.click(sendInvite);
    yield* play.expect(Locator.text("Enter a valid email address")).toExist();
    yield* play.expect(sendInvite).toExist();
    assert.isFalse(play.root.model()?.sending ?? true);
  }).pipe(Effect.provide(testLayer(InviteMember.layer)))
);

it.effect("sends a valid invite and clears the form", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.type(emailField, "new@example.com");
    yield* play.click(sendInvite);
    yield* play.expect(Locator.text("Invite sent.")).toExist();
    assert.strictEqual(play.root.model()?.form.values.email, "");
    assert.isFalse(play.root.model()?.sending ?? true);
  }).pipe(Effect.provide(testLayer(InviteMember.layer)))
);

it.effect("asks before revoking an invite and confirms it", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.expect(byId("revoke-invite-invite-1")).toExist();
    yield* play.expect(byId("confirm-revoke-invite-invite-1-btn")).toBeAbsent();

    yield* play.click(byId("revoke-invite-invite-1"));
    yield* play.expect(Locator.text("Revoke this invite?")).toExist();
    yield* play
      .expect(Locator.text("pending@example.com will no longer be invited."))
      .toExist();
    yield* play.expect(byId("confirm-revoke-invite-invite-1-btn")).toExist();

    yield* play.click(byId("confirm-revoke-invite-invite-1-btn"));
    yield* play.expect(Locator.text("Invite revoked.")).toExist();
  }).pipe(Effect.provide(testLayer(InviteMember.layer)))
);

it.effect("cancelling the revoke dialog keeps the invite", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.click(byId("revoke-invite-invite-1"));
    yield* play.expect(byId("confirm-revoke-invite-invite-1-btn")).toExist();

    yield* play.click(byId("cancel-revoke-invite-invite-1-btn"));
    yield* play.expect(byId("confirm-revoke-invite-invite-1-btn")).toBeAbsent();
    yield* play.expect(Locator.text("pending@example.com")).toExist();
    yield* play.expect(Locator.text("Invite revoked.")).toBeAbsent();
  }).pipe(Effect.provide(testLayer(InviteMember.layer)))
);

const pendingRefetchLayer = Layer.unwrap(
  Effect.gen(function* buildPending() {
    const pending = yield* Ref.make([
      {
        email: "pending@example.com",
        expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
        id: "invite-1",
        place: "Studio",
        roleKey: "member",
      },
    ]);

    return Layer.mergeAll(
      keyboard.layer,
      viewport.layer,
      Insets.layerTest,
      CurrentUserQuery.toLayer(() =>
        Effect.succeed({
          email: "owner@example.com",
          emailVerified: true,
          name: "Owner",
        })
      ),
      MembersQuery.toLayer(() =>
        Effect.succeed({
          assignableRoles: ["member"],
          canInvite: true,
          invitePlaces: [
            { assignableRoles: ["member"], name: "Studio", orgId: "root" },
          ],
          members: [
            {
              email: "owner@example.com",
              name: "Owner",
              roleKey: "chair",
              userId: "user-1",
            },
          ],
          myRoleKey: "chair",
        })
      ),
      PendingInvitesQuery.toLayer(
        Effect.gen(function* loadPending() {
          const calls = yield* Ref.make(0);

          return () =>
            Effect.gen(function* fetchPending() {
              const call = yield* Ref.updateAndGet(calls, Num.increment);
              const list = yield* Ref.get(pending);

              return call <= 1
                ? list
                : yield* Effect.sleep("2 seconds").pipe(Effect.as(list));
            });
        })
      ),
      Layer.mergeAll(
        InviteMember.layer,
        RetryMembers.layer,
        RevokeInvite.toLayer(() =>
          Effect.as(
            Ref.update(pending, () => []),
            true
          )
        ),
        ResendVerification.layer
      ).pipe(Layer.provide(clients))
    ).pipe(Layer.provideMerge(TestHost.layer()));
  })
);

it.effect("shows the notice only after the pending list refetches", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.click(byId("revoke-invite-invite-1"));
    yield* play.click(byId("confirm-revoke-invite-invite-1-btn"));

    yield* play.expect(Locator.text("Invite revoked.")).toBeAbsent();
    yield* play.expect(byId("revoke-invite-invite-1")).toExist();

    yield* TestClock.adjust("2 seconds");

    yield* play.expect(Locator.text("Invite revoked.")).toExist();
    yield* play.expect(byId("revoke-invite-invite-1")).toBeAbsent();
  }).pipe(Effect.provide(pendingRefetchLayer))
);

const membersStateLayer = (membersLayer: Layer.Layer<MembersQuery>) =>
  Layer.mergeAll(
    keyboard.layer,
    viewport.layer,
    Insets.layerTest,
    CurrentUserQuery.toLayer(() =>
      Effect.succeed({
        email: "owner@example.com",
        emailVerified: true,
        name: "Owner",
      })
    ),
    membersLayer,
    PendingInvitesQuery.toLayer(() => Effect.succeed([])),
    Layer.mergeAll(
      InviteMember.layer,
      RetryMembers.layer,
      RevokeInvite.layer,
      ResendVerification.layer
    ).pipe(Layer.provide(clients))
  ).pipe(Layer.provideMerge(TestHost.layer()));

it.effect("shows progress while members load", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "people" });
    yield* play.expect(Locator.text("No one here yet")).toBeAbsent();

    yield* play.expect(Locator.text("Could not load members.")).toBeAbsent();
    yield* play.expect(byId("retry-members-btn")).toBeAbsent();
  }).pipe(
    Effect.provide(membersStateLayer(MembersQuery.toLayer(() => Effect.never)))
  )
);

it.effect("failed members load offers Retry and then loads", () => {
  const flaky = MembersQuery.toLayer(
    Effect.gen(function* build() {
      const calls = yield* Ref.make(0);

      return () =>
        Effect.gen(function* fetchMembers() {
          const attempt = yield* Ref.updateAndGet(calls, Num.increment);

          if (attempt === 1) {
            return yield* new AccessApiFailure({
              code: "network",
              message: "Offline.",
            });
          }

          return memberView;
        });
    })
  );

  return Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "people" });

    yield* play.expect(Locator.text("Could not load members.")).toExist();
    yield* play.click(byId("retry-members-btn"));
    yield* play.expect(Locator.text("owner@example.com")).toExist();
  }).pipe(Effect.provide(membersStateLayer(flaky)));
});

it.effect("empty people list shows the empty state", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "people" });

    yield* play.expect(Locator.text("No one here yet")).toExist();
  }).pipe(
    Effect.provide(
      membersStateLayer(
        MembersQuery.toLayer(() =>
          Effect.succeed({ ...memberView, members: [] })
        )
      )
    )
  )
);

it.effect("a member sees no invite form on invites", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.expect(Locator.text("You cannot invite people.")).toExist();
    yield* play.expect(byId("send-invite-btn")).toBeAbsent();
  }).pipe(
    Effect.provide(
      membersStateLayer(MembersQuery.toLayer(() => Effect.succeed(memberView)))
    )
  )
);

it.effect("shows the server refusal on the email field", () =>
  Effect.gen(function* run() {
    const play = yield* HtmlPlay.make(MembersPage, { section: "invites" });

    yield* play.type(emailField, "new@example.com");
    yield* play.click(sendInvite);
    yield* play
      .expect(Locator.text("That address is already invited."))
      .toExist();
    assert.isFalse(play.root.model()?.sending ?? true);
  }).pipe(Effect.provide(testLayer(failingInvite)))
);
