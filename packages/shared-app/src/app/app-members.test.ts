import { layer } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { Router } from "effect/ui";
import { Locator, Play } from "effect/ui/testing";

import { AcceptInvite } from "../pages/invite/index.ts";
import { AccessApiFailure, ProjectsQuery } from "../shared/api/index.ts";
import { AppRoute } from "../shared/routes/index.ts";
import {
  byId,
  fireInput,
  goTo,
  signIn,
  ownerView,
} from "./app-test-helpers.ts";
import { makeAppTestLayer } from "./app-test-layer.ts";
import { App } from "./app.ts";

layer(
  makeAppTestLayer({
    initialUrl: "/invite?token=test-token",
    testUserEmail: "invitee@example.com",
  }),
  { buildPerTest: true }
)("Shared sample app invite token", (it) => {
  it.effect("keeps the invite token across sign-in and sign-up switches", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.click(byId("invite-use-password-btn"));
      yield* play.expect(byId("invite-auth-btn")).toExist();
      yield* play.click(byId("invite-mode-btn"));
      yield* play.expect(byId("invite-email-input")).toExist();
      yield* play.click(byId("invite-mode-btn"));
      yield* play.expect(byId("invite-name-input")).toExist();
      yield* fireInput(play, "invite-name-input", "Invitee");
      yield* fireInput(play, "invite-password-input", "invitee-password-123");
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [
          ["name", "Invitee"],
          ["password", "invitee-password-123"],
        ],
        fields: { name: "Invitee", password: "invitee-password-123" },
      });
      yield* play.expect(byId("accept-invite-btn")).toExist();
      yield* play.click(byId("accept-invite-btn"));
      yield* play.expect(byId("new-task-btn")).toExist();
    })
  );
});

const joinedProject = {
  can: { archive: false, invite: false, money: false, update: false },
  doneTasks: 0,
  endsOn: null,
  hue: null,
  id: "project-joined",
  invoicesWaiting: 0,
  name: "Joined Project",
  note: "",
  startsOn: null,
  totalTasks: 0,
};

const joinLayer = Layer.unwrap(
  Effect.gen(function* buildJoin() {
    const projects = yield* Ref.make([
      {
        ...joinedProject,
        id: "project-existing",
        name: "Existing Project",
      },
    ]);

    return Layer.mergeAll(
      ProjectsQuery.toLayer(() => Ref.get(projects)),
      AcceptInvite.toLayer(() =>
        Effect.as(
          Ref.update(projects, (current) => [...current, joinedProject]),
          { orgId: "test-org", roleKey: "member", tenantId: "test-tenant" }
        )
      )
    );
  })
);

layer(
  Layer.merge(
    makeAppTestLayer({
      initialUrl: "/invite?token=test-token",
      testUserEmail: "invitee@example.com",
      workspacesByEmail: {
        "invitee@example.com": [
          {
            hue: null,
            name: "Test workspace",
            roleKey: "member",
            tenantId: "tenant-1",
          },
        ],
      },
    }),
    joinLayer
  ),
  { buildPerTest: true }
)("Shared sample app accept invite refetch", (it) => {
  it.effect("shows the joined project after accepting the invite", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.click(byId("invite-use-password-btn"));
      yield* play.expect(byId("invite-auth-btn")).toExist();
      yield* play.click(byId("invite-mode-btn"));
      yield* play.expect(byId("invite-email-input")).toExist();
      yield* play.click(byId("invite-mode-btn"));
      yield* play.expect(byId("invite-name-input")).toExist();
      yield* fireInput(play, "invite-name-input", "Invitee");
      yield* fireInput(play, "invite-password-input", "invitee-password-123");
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [
          ["name", "Invitee"],
          ["password", "invitee-password-123"],
        ],
        fields: { name: "Invitee", password: "invitee-password-123" },
      });
      yield* play.expect(byId("accept-invite-btn")).toExist();
      yield* play.click(byId("accept-invite-btn"));
      yield* play.expect(byId("new-task-btn")).toExist();
      yield* play.expect(Locator.text("Joined Project")).toExist();
    })
  );
});

layer(
  makeAppTestLayer({
    members: { ...ownerView, canInvite: false, invitePlaces: [] },
    pendingError: new AccessApiFailure({
      code: "forbidden",
      message: "You are not allowed to do that.",
    }),
  }),
  { buildPerTest: true }
)("Shared sample app member invites", (it) => {
  it.effect(
    "shows members without an error when invites cannot be listed",
    () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/members/people");
        yield* play.expect(Locator.text("owner@example.com")).toExist();
        yield* play
          .expect(Locator.text("Could not load members. Reload the page."))
          .toBeAbsent();
        yield* play.expect(byId("send-invite-btn")).toBeAbsent();
      })
  );
});

layer(
  makeAppTestLayer({
    membersError: new AccessApiFailure({
      code: "unknown",
      message: "Something went wrong. Try again.",
    }),
  }),
  { buildPerTest: true }
)("Shared sample app members failure", (it) => {
  it.effect("shows the load error and no invite form on failure", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* goTo("/members/people");
      yield* play.expect(Locator.text("Could not load members.")).toExist();
      yield* play.expect(byId("send-invite-btn")).toBeAbsent();
    })
  );
});

layer(makeAppTestLayer({ delayMembersMs: 400, members: ownerView }), {
  buildPerTest: true,
})("Shared sample app members loading", (it) => {
  it.effect("shows a loading line while members load", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* goTo("/members/people");
      yield* play
        .expect(
          Locator.and(
            Locator.className("animate-pulse"),
            Locator.attr("aria-hidden", "true")
          )
        )
        .toExist();
      yield* play.expect(byId("send-invite-btn")).toBeAbsent();
    })
  );
});

layer(
  makeAppTestLayer({
    failFirstInvite: true,
    failFirstRevoke: true,
    members: ownerView,
    pendingInvites: [
      {
        email: "pending@example.com",
        expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
        id: "test-invite-1",
        place: "Studio",
        roleKey: "member",
      },
    ],
  }),
  { buildPerTest: true }
)("Shared sample app invite notices", (it) => {
  it.effect("never shows an invite notice and error together", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* goTo("/members/invites");
      yield* play.expect(byId("send-invite-btn")).toExist();
      yield* play.fire(byId("invite-email-input"), "input", {
        checked: false,
        composing: false,
        files: [],
        inputType: "insertText",
        value: "new@example.com",
      });
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [["email", "new@example.com"]],
        fields: { email: "new@example.com" },
      });
      yield* play.expect(byId("invite-error")).toExist();
      yield* fireInput(play, "invite-email-input", "new@example.com");
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [["email", "new@example.com"]],
        fields: { email: "new@example.com" },
      });
      yield* play.expect(Locator.text("Invite sent.")).toExist();
      yield* play.expect(byId("invite-error")).toHaveText(/^$/u);
      yield* play.click(byId("revoke-invite-test-invite-1"));
      yield* play.click(byId("confirm-revoke-invite-test-invite-1-btn"));
      yield* play.expect(byId("invite-error")).toExist();
      yield* play.expect(Locator.text("Invite sent.")).toBeAbsent();
      yield* play.click(byId("revoke-invite-test-invite-1"));
      yield* play.click(byId("confirm-revoke-invite-test-invite-1-btn"));
      yield* play.expect(Locator.text("Invite revoked.")).toExist();
      yield* play.expect(byId("invite-error")).toHaveText(/^$/u);
    })
  );
});
