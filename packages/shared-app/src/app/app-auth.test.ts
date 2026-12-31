import { assert, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";

import { SessionQuery } from "../shared/auth/index.ts";
import { AppRoute } from "../shared/routes/index.ts";
import {
  byId,
  deleteDialogTask,
  dialogTask,
  dialogTitle,
  fireInput,
  goTo,
  hapticsLog,
  serverHas,
  signIn,
  recordedSignUpNames,
  clearHaptics,
} from "./app-test-helpers.ts";
import { makeAppTestLayer } from "./app-test-layer.ts";
import { App } from "./app.ts";

type AppPlay = Parameters<typeof signIn>[0];

const signInAs = (play: AppPlay, email: string) =>
  Effect.gen(function* runSignInAs() {
    yield* play.fire(byId("email-input"), "input", {
      checked: false,
      composing: false,
      files: [],
      inputType: "insertText",
      value: email,
    });
    yield* play.click(Locator.text("Use a password"));
    yield* play.fire(byId("password-input"), "input", {
      checked: false,
      composing: false,
      files: [],
      inputType: "insertText",
      value: "password",
    });
    yield* play.fire(Locator.tag("form"), "submit", {
      entries: [
        ["email", email],
        ["password", "password"],
      ],
      fields: { email, password: "password" },
    });
  });

layer(
  Layer.merge(
    makeAppTestLayer(),
    SessionQuery.toLayer(() => Effect.never)
  ),
  { buildPerTest: true }
)("Shared sample app checking the session", (it) => {
  it.effect("does not show sign-in before it knows who is signed in", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.expect(byId("submit-auth-btn")).toBeAbsent();
      yield* play.expect(byId("new-task-btn")).toBeAbsent();
    })
  );
});

layer(makeAppTestLayer(), { buildPerTest: true })(
  "Shared sample app (portable across BrowserHost & MasonHost)",
  (it) => {
    it.effect("signing in on the sign-in page opens Home", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* goTo("/sign-in");
        yield* signIn(play);
        yield* play.expect(byId("new-task-btn")).toExist();
        yield* play
          .expect(Locator.text("This page does not exist"))
          .toBeAbsent();
        yield* TestHost.settle;
        assert.include(play.root.head().title ?? "", "Home");
      })
    );

    it.effect("settings on the account page apply to the task list", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/account/look");
        yield* play.expect(byId("switch-compact-list")).toExist();
        yield* play.click(byId("switch-compact-list"));
        yield* play
          .expect(byId("switch-compact-list"))
          .toHaveAttribute("aria-checked", "true");

        clearHaptics();
        yield* play.click(byId("switch-haptics"));
        yield* play
          .expect(byId("switch-haptics"))
          .toHaveAttribute("aria-checked", "false");

        yield* goTo("/");
        yield* play
          .expect(
            Locator.className("py-1").pipe(Locator.inside(byId("main-content")))
          )
          .toHaveCount(3);
        yield* play.click(byId("new-task-btn"));
        yield* play.expect(byId("draft-title-input")).toExist();
        assert.deepStrictEqual(hapticsLog, []);
      })
    );

    it.effect("a delete is final once the undo window ends", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* TestClock.adjust("5 seconds");
        assert.isTrue(yield* serverHas(dialogTitle));

        yield* TestClock.adjust("2 seconds");
        yield* play
          .expect(HtmlLocator.role("button", { name: "Undo" }))
          .toHaveAttribute("disabled");
        yield* play.expect(dialogTask).toBeAbsent();
        assert.isFalse(yield* serverHas(dialogTitle));
      })
    );

    it.effect(
      "a second delete finishes the first and can still be undone",
      () =>
        Effect.gen(function* test() {
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(deleteDialogTask);
          yield* play.click(
            Locator.attr(
              "aria-label",
              "Delete Trigger native Haptics through Effect Layers"
            )
          );
          yield* play.click(HtmlLocator.role("button", { name: "Undo" }));
          yield* play
            .expect(
              Locator.text("Trigger native Haptics through Effect Layers")
            )
            .toExist();
          yield* play.expect(dialogTask).toBeAbsent();
          assert.isFalse(yield* serverHas(dialogTitle));
        })
    );

    it.effect("leaving the task list finishes a pending delete", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* goTo("/account");
        yield* play.expect(byId("sign-out-btn")).toExist();
        assert.isFalse(yield* serverHas(dialogTitle));
      })
    );
  }
);

layer(makeAppTestLayer({ failFirstTasksFetch: true }), { buildPerTest: true })(
  "Shared sample app task refresh",
  (it) => {
    it.effect("Retry refetches tasks after a failed load", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play.fire(byId("email-input"), "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "user@example.com",
        });
        yield* play.click(Locator.text("Use a password"));
        yield* play.fire(byId("password-input"), "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "password",
        });
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [
            ["email", "user@example.com"],
            ["password", "password"],
          ],
          fields: { email: "user@example.com", password: "password" },
        });
        yield* play
          .expect(byId("task-error"))
          .toHaveText(/Tasks could not be loaded\./u);

        yield* play.click(byId("retry-tasks-btn"));

        yield* play.expect(dialogTask).toExist();
        yield* play.expect(byId("task-progress")).toBeAbsent();
        yield* play.expect(byId("task-error")).toBeAbsent();
      })
    );
  }
);

layer(makeAppTestLayer({ failPasswordReset: true }))(
  "Shared sample app password reset failure",
  (it) => {
    it.effect(
      "never claims a reset link was sent when the request failed",
      () =>
        Effect.gen(function* test() {
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* play.click(Locator.text("Use a password"));
          yield* play.click(Locator.text("Forgot password?"));
          yield* fireInput(play, "forgot-email-input", "user@example.com");
          yield* play.fire(Locator.tag("form"), "submit", {
            entries: [["email", "user@example.com"]],
            fields: { email: "user@example.com" },
          });

          yield* play
            .expect(Locator.text("Could not send the link. Try again."))
            .toExist();
          yield* play.expect(byId("submit-forgot-btn")).toExist();
        })
    );
  }
);

layer(makeAppTestLayer({ signUpNames: recordedSignUpNames }), {
  buildPerTest: true,
})("Shared sample app sign-up", (it) => {
  it.effect("refuses an empty name under the name field", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.click(Locator.text("Use a password"));
      yield* play.click(Locator.text("Create an account"));
      yield* fireInput(play, "email-input", "dewi@example.com");
      yield* fireInput(play, "password-input", "password-123");
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [
          ["email", "dewi@example.com"],
          ["password", "password-123"],
        ],
        fields: { email: "dewi@example.com", password: "password-123" },
      });
      yield* play.expect(Locator.text("Enter your name.")).toExist();
      yield* play
        .expect(byId("name-input"))
        .toHaveAttribute("aria-invalid", "true");
      yield* play
        .expect(byId("name-input"))
        .toHaveAttribute("aria-describedby");
      yield* play
        .expect(
          byId(
            play.root.get(byId("name-input")).attrs?.["aria-describedby"] ?? ""
          )
        )
        .toExist();
      yield* play.expect(byId("submit-auth-btn")).toExist();
    })
  );

  it.effect("shows and hides the password", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.click(Locator.text("Use a password"));
      yield* fireInput(play, "password-input", "password-123");
      yield* play
        .expect(byId("password-input"))
        .toHaveAttribute("type", "password");
      yield* play.click(Locator.attr("aria-label", "Show password"));
      yield* play
        .expect(byId("password-input"))
        .toHaveAttribute("type", "text");
      yield* play
        .expect(byId("password-input-toggle"))
        .toHaveAttribute("aria-pressed", "true");
      yield* play.click(Locator.attr("aria-label", "Hide password"));
      yield* play
        .expect(byId("password-input"))
        .toHaveAttribute("type", "password");
    })
  );
});

layer(makeAppTestLayer({ failAuthentication: true }))(
  "Shared sample app authentication failure",
  (it) => {
    it.effect("puts empty-field errors under their fields", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play.click(Locator.text("Use a password"));
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [
            ["email", ""],
            ["password", ""],
          ],
          fields: { email: "", password: "" },
        });
        yield* play
          .expect(byId("email-input"))
          .toHaveAttribute("aria-describedby");
        yield* play
          .expect(
            byId(
              play.root.get(byId("email-input")).attrs?.["aria-describedby"] ??
                ""
            )
          )
          .toExist();
        yield* play
          .expect(
            byId(
              play.root.get(byId("password-input")).attrs?.[
                "aria-describedby"
              ] ?? ""
            )
          )
          .toExist();
      })
    );
  }
);

layer(
  makeAppTestLayer({
    delayMembersMs: 5000,
    delayWorkspacesMs: 2000,
    members: {
      assignableRoles: ["member"],
      canInvite: true,
      invitePlaces: [
        { assignableRoles: ["member"], name: "Studio", orgId: "root" },
      ],
      members: [
        {
          email: "colleague@example.com",
          name: "Old Colleague",
          roleKey: "member",
          userId: "user-colleague",
        },
      ],
      myRoleKey: "chair",
    },
    workspacesByEmail: {
      "first@example.com": [
        {
          hue: null,
          name: "First Person Studio",
          roleKey: "chair",
          tenantId: "tenant-first",
        },
      ],
      "second@example.com": [
        {
          hue: null,
          name: "Second Person Studio",
          roleKey: "member",
          tenantId: "tenant-second",
        },
      ],
    },
  }),
  { buildPerTest: true }
)("Shared sample app user-scoped cache", (it) => {
  it.effect(
    "signing out then in as a second person never shows the first person's workspaces",
    () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signInAs(play, "first@example.com");
        yield* TestClock.adjust("2 seconds");
        yield* goTo("/account/spaces");
        yield* play.expect(Locator.text("First Person Studio")).toExist();
        yield* play.expect(Locator.text("Second Person Studio")).toBeAbsent();

        yield* goTo("/account");
        yield* play.expect(byId("sign-out-btn")).toExist();
        yield* play.click(byId("sign-out-btn"));
        yield* play.expect(byId("email-input")).toExist();
        yield* play.expect(Locator.text("First Person Studio")).toBeAbsent();
        yield* play.expect(Locator.text("Second Person Studio")).toBeAbsent();

        yield* signInAs(play, "second@example.com");
        yield* play.expect(Locator.text("First Person Studio")).toBeAbsent();
        yield* goTo("/account/spaces");
        yield* play.expect(Locator.text("First Person Studio")).toBeAbsent();
        yield* TestClock.adjust("2 seconds");
        yield* play.expect(Locator.text("Second Person Studio")).toExist();
        yield* play.expect(Locator.text("First Person Studio")).toBeAbsent();
      })
  );

  it.effect("text typed right after signing out stays in the form", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signInAs(play, "first@example.com");

      yield* TestClock.adjust("5 seconds");

      yield* goTo("/account");

      yield* play.click(byId("sign-out-btn"));

      yield* fireInput(play, "email-input", "second@example.com");

      yield* TestClock.adjust("10 seconds");

      assert.strictEqual(
        play.root.get(byId("email-input"))?.props?.value,
        "second@example.com"
      );
    })
  );

  it.effect(
    "a page the first person opened loads fresh for the second person",
    () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signInAs(play, "first@example.com");
        yield* TestClock.adjust("2 seconds");
        yield* goTo("/members/people");
        yield* TestClock.adjust("5 seconds");
        yield* play.expect(Locator.text("Old Colleague")).toExist();

        yield* goTo("/account");
        yield* play.click(byId("sign-out-btn"));
        yield* play.expect(byId("email-input")).toExist();

        yield* signInAs(play, "second@example.com");
        yield* TestClock.adjust("2 seconds");
        yield* goTo("/members/people");
        yield* play.expect(Locator.text("Old Colleague")).toBeAbsent();
        yield* TestClock.adjust("5 seconds");
        yield* play.expect(Locator.text("Old Colleague")).toExist();
      })
  );
});

const htmlHostStub = Layer.succeed(Html.Host, {
  blur: () => {},
  focus: () => {},
  measure: () => ({
    bottom: 0,
    height: 0,
    left: 0,
    right: 0,
    top: 0,
    width: 0,
    x: 0,
    y: 0,
  }),
  requestSubmit: () => true,
  scrollIntoView: () => {},
  select: () => {},
  showPicker: () => false,
});

layer(
  Layer.merge(
    makeAppTestLayer({
      workspaces: [
        {
          hue: null,
          name: "Studio Ruang",
          roleKey: "chair",
          tenantId: "tenant-1",
        },
      ],
    }),
    htmlHostStub
  ),
  { buildPerTest: true }
)("Shared sample app email-code sign-in", (it) => {
  it.effect(
    "loads the workspaces right after signing in with a code, without a visibility round trip",
    () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* goTo("/sign-in");
        yield* play.expect(byId("email-input")).toExist();
        yield* fireInput(play, "email-input", "dewi@example.com");
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [["email", "dewi@example.com"]],
          fields: { email: "dewi@example.com" },
        });
        yield* play.expect(byId("code-input")).toExist();

        for (const [index, digit] of ["1", "2", "3", "4", "5", "6"].entries()) {
          yield* play.fire(
            byId(index === 0 ? "code-input" : `code-input-${index + 1}`),
            "input",
            {
              checked: false,
              composing: false,
              files: [],
              inputType: "insertText",
              value: digit,
            }
          );
        }

        yield* play.expect(byId("new-task-btn")).toExist();
        yield* goTo("/account/spaces");
        yield* play.expect(Locator.text("Studio Ruang")).toExist();
        yield* play.expect(Locator.text("Could not load spaces.")).toBeAbsent();
      })
  );
});
