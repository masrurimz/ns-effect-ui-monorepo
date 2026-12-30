import { assert, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";
import type { Component } from "effect/ui";
import { Html } from "effect/ui/html";
import { Locator, Play, TestHost } from "effect/ui/testing";

import {
  AuthClient,
  AuthFailure,
  Authenticate,
  CurrentUserQuery,
  ExpiredCodeReasonSchema,
  InvalidCodeReasonSchema,
  NetworkReasonSchema,
  RateLimitedReasonSchema,
  RejectedReasonSchema,
  RequestCode,
  SessionQuery,
  SetName,
  SignInWithCode,
  TooManyAttemptsReasonSchema,
  TokenStore,
} from "../../../shared/auth/index.ts";
import type { AuthFailureReason } from "../../../shared/auth/index.ts";
import { SignInPageNoDeps } from "./sign-in-page.ts";

type SignInPlay = Play.Play<
  Component.Model<typeof SignInPageNoDeps>,
  Component.Message<typeof SignInPageNoDeps>,
  Component.Events<typeof SignInPageNoDeps>
>;

const byId = (id: string) => Locator.attr("id", id);

interface AuthBehaviours {
  readonly codeRequestReason?: AuthFailureReason | undefined;
  readonly codeSignInReason?: AuthFailureReason | undefined;
  readonly needsName?: boolean | undefined;
  readonly passwordRemoved?: boolean | undefined;
  readonly seedSession?: boolean | undefined;
  readonly sessionName?: string | undefined;
  readonly setNameFailures?: number | undefined;
}

interface AuthCalls {
  requestCodeCount: number;
  readonly savedNames: string[];
}

const fail = (reason: AuthFailureReason) =>
  Effect.fail(new AuthFailure({ cause: reason._tag, reason }));

const authLayer = (behaviours: AuthBehaviours, calls: AuthCalls) =>
  Layer.effect(
    AuthClient,
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;

      let sessionName = behaviours.sessionName ?? "Test User";

      let setNameFailuresLeft = behaviours.setNameFailures ?? 0;

      if (behaviours.seedSession === true) {
        yield* tokenStore.set(Option.some(Redacted.make("test-token-old")));
      }

      return AuthClient.of({
        baseUrl: "test://api",
        getSessionUser: Effect.gen(function* getUser() {
          const token = yield* tokenStore.get;

          return Option.isSome(token)
            ? Option.some({
                email: "dewi@example.com",
                emailVerified: true,
                name: sessionName,
              })
            : Option.none();
        }),
        requestCode: () => {
          calls.requestCodeCount += 1;

          return behaviours.codeRequestReason === undefined
            ? Effect.void
            : fail(behaviours.codeRequestReason);
        },
        requestPasswordReset: () => Effect.void,
        resetPassword: () => Effect.void,
        sendVerificationEmail: () => Effect.void,
        setName: (input) => {
          if (setNameFailuresLeft > 0) {
            setNameFailuresLeft -= 1;

            return fail(NetworkReasonSchema.make({ cause: "offline" }));
          }

          sessionName = input.name;
          calls.savedNames.push(input.name);

          return Effect.void;
        },
        signIn: (input) =>
          tokenStore.set(
            Option.some(Redacted.make(`test-token-${input.email}`))
          ),
        signInWithCode: (input) => {
          if (behaviours.codeSignInReason !== undefined) {
            return fail(behaviours.codeSignInReason);
          }

          return tokenStore
            .set(Option.some(Redacted.make(`test-token-${input.email}`)))
            .pipe(
              Effect.as({
                needsName: behaviours.needsName ?? false,
                passwordRemoved: behaviours.passwordRemoved ?? false,
              })
            );
        },
        signOut: Effect.gen(function* clear() {
          yield* tokenStore.set(Option.none());
          yield* tokenStore.setTenant(Option.none());
        }),
        signUp: (input) =>
          tokenStore.set(
            Option.some(Redacted.make(`test-token-${input.email}`))
          ),
        verifyEmail: () => Effect.void,
      });
    })
  );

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

const makeLayer = (behaviours: AuthBehaviours, calls: AuthCalls) =>
  Layer.mergeAll(
    TestHost.layer(),
    htmlHostStub,
    Layer.mergeAll(
      Authenticate.layer,
      RequestCode.layer,
      SignInWithCode.layer,
      SetName.layer,
      CurrentUserQuery.layer,
      SessionQuery.layer
    ).pipe(
      Layer.provide(authLayer(behaviours, calls)),
      Layer.provide(TokenStore.layerTest())
    )
  );

const fireValue = (play: SignInPlay, id: string, value: string) =>
  play.fire(byId(id), "input", {
    checked: false,
    composing: false,
    files: [],
    inputType: "insertText",
    value,
  });

const fillEmail = (play: SignInPlay) =>
  fireValue(play, "email-input", "dewi@example.com");

const submitEmailForm = (play: SignInPlay) =>
  play.fire(Locator.tag("form"), "submit", {
    entries: [["email", "dewi@example.com"]],
    fields: { email: "dewi@example.com" },
  });

const submitNameForm = (play: SignInPlay) =>
  play.fire(Locator.tag("form"), "submit", {
    entries: [["name", "Dewi Lestari"]],
    fields: { name: "Dewi Lestari" },
  });

const fillCode = (play: SignInPlay, digits: readonly string[]) =>
  Effect.gen(function* typeCode() {
    for (const [index, digit] of digits.entries()) {
      yield* fireValue(
        play,
        index === 0 ? "code-input" : `code-input-${index + 1}`,
        digit
      );
    }
  });

const toCodeStep = (play: SignInPlay) =>
  Effect.gen(function* enterEmail() {
    yield* fillEmail(play);
    yield* submitEmailForm(play);
    yield* play.expect(byId("code-input")).toExist();
  });

const isAuthenticated = (play: SignInPlay) =>
  Arr.some(play.root.emitted, (event) =>
    Predicate.isTagged("Authenticated")(event)
  );

it.effect(
  "rejects a bad address on the email step without sending a code",
  () => {
    const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

    return Effect.gen(function* test() {
      const play = yield* Play.make(SignInPageNoDeps, {});

      yield* play.expect(byId("email-input")).toExist();
      yield* fireValue(play, "email-input", "not-an-email");
      yield* submitEmailForm(play);
      yield* play
        .expect(Locator.text("Enter a valid email address."))
        .toExist();
      yield* play.expect(byId("code-input")).toBeAbsent();
      assert.strictEqual(calls.requestCodeCount, 0);
    }).pipe(Effect.provide(makeLayer({}, calls)));
  }
);

it.effect("sends one code on a double tap and shows the resend wait", () => {
  const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

  return Effect.gen(function* test() {
    const play = yield* Play.make(SignInPageNoDeps, {});

    yield* fillEmail(play);
    yield* submitEmailForm(play);
    yield* submitEmailForm(play);
    yield* play.expect(byId("code-input")).toExist();
    yield* play.expect(Locator.text("dewi@example.com")).toExist();
    yield* play.expect(Locator.text("send a new code in 0:30")).toExist();
    assert.strictEqual(calls.requestCodeCount, 1);
  }).pipe(Effect.provide(makeLayer({}, calls)));
});

it.effect("change returns to the email step and keeps the address", () =>
  Effect.gen(function* test() {
    const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

    return yield* Effect.gen(function* run() {
      const play = yield* Play.make(SignInPageNoDeps, {});

      yield* toCodeStep(play);
      yield* play.click(byId("change-email-btn"));
      yield* play.expect(byId("email-input")).toExist();
      yield* submitEmailForm(play);
      yield* play.expect(byId("code-input")).toExist();
      assert.strictEqual(calls.requestCodeCount, 2);
    }).pipe(Effect.provide(makeLayer({}, calls)));
  })
);

const codeFailureTest = (
  name: string,
  reason: AuthFailureReason,
  message: string
) => {
  it.effect(name, () => {
    const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

    return Effect.gen(function* test() {
      const play = yield* Play.make(SignInPageNoDeps, {});

      yield* toCodeStep(play);
      yield* fillCode(play, ["1", "1", "1", "1", "1", "1"]).pipe(Effect.exit);
      yield* TestHost.expectProblem("InterruptedByRemount");
      yield* play.expect(Locator.text(message)).toExist();
      assert.isFalse(isAuthenticated(play));
    }).pipe(Effect.provide(makeLayer({ codeSignInReason: reason }, calls)));
  });
};

codeFailureTest(
  "clears a wrong code and says it is not right",
  InvalidCodeReasonSchema.make({
    message: "That code is not right. Check the code and try again.",
  }),
  "That code is not right. Check the code and try again."
);

it.effect("a cleared code asks for the six digits again on submit", () => {
  const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

  return Effect.gen(function* test() {
    const play = yield* Play.make(SignInPageNoDeps, {});

    yield* toCodeStep(play);
    yield* fillCode(play, ["1", "1", "1", "1", "1", "1"]).pipe(Effect.exit);
    yield* TestHost.expectProblem("InterruptedByRemount");
    yield* play
      .expect(
        Locator.text("That code is not right. Check the code and try again.")
      )
      .toExist();
    yield* play.fire(Locator.tag("form"), "submit", {
      entries: [["code", ""]],
      fields: { code: "" },
    });
    yield* play.expect(Locator.text("Enter the 6-digit code.")).toExist();
  }).pipe(
    Effect.provide(
      makeLayer(
        {
          codeSignInReason: InvalidCodeReasonSchema.make({
            message: "That code is not right. Check the code and try again.",
          }),
        },
        calls
      )
    )
  );
});

codeFailureTest(
  "says an expired code needs a new code",
  ExpiredCodeReasonSchema.make({
    message: "That code has expired. Ask for a new code.",
  }),
  "That code has expired. Ask for a new code."
);

codeFailureTest(
  "says too many wrong tries needs a new code",
  TooManyAttemptsReasonSchema.make({
    message: "Too many wrong tries. Ask for a new code.",
  }),
  "Too many wrong tries. Ask for a new code."
);

const requestFailureTest = (
  name: string,
  reason: AuthFailureReason,
  message: string
) => {
  it.effect(name, () => {
    const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

    return Effect.gen(function* test() {
      const play = yield* Play.make(SignInPageNoDeps, {});

      yield* fillEmail(play);
      yield* submitEmailForm(play);
      yield* play.expect(Locator.text(message)).toExist();
      yield* play.expect(byId("code-input")).toBeAbsent();
    }).pipe(Effect.provide(makeLayer({ codeRequestReason: reason }, calls)));
  });
};

requestFailureTest(
  "says there is no connection when the code cannot be requested",
  NetworkReasonSchema.make({ cause: "offline" }),
  "Cannot reach the server. Check your connection."
);

requestFailureTest(
  "says too many codes were requested",
  RateLimitedReasonSchema.make({
    message: "Too many codes requested. Wait a minute and try again.",
  }),
  "Too many codes requested. Wait a minute and try again."
);

requestFailureTest(
  "says the code could not be sent to the address",
  RejectedReasonSchema.make({ message: "Use a valid email address." }),
  "We could not send a code to that address. Check the address and try again."
);

it.effect("signs an existing person in by code with no name step", () => {
  const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

  return Effect.gen(function* test() {
    const play = yield* Play.make(SignInPageNoDeps, {});

    yield* toCodeStep(play);
    yield* fillCode(play, ["1", "2", "3", "4", "5", "6"]);
    yield* play.expect(byId("name-input")).toBeAbsent();
    assert.isTrue(isAuthenticated(play));
  }).pipe(Effect.provide(makeLayer({}, calls)));
});

it.effect("asks a new person for a name, then signs in", () => {
  const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

  return Effect.gen(function* test() {
    const play = yield* Play.make(SignInPageNoDeps, {});

    yield* toCodeStep(play);
    yield* fillCode(play, ["1", "2", "3", "4", "5", "6"]);
    yield* play.expect(byId("name-input")).toExist();
    yield* submitNameForm(play);
    yield* play.expect(Locator.text("Enter your name.")).toExist();
    yield* fireValue(play, "name-input", "Dewi Lestari");
    yield* submitNameForm(play);
    assert.deepStrictEqual(calls.savedNames, ["Dewi Lestari"]);
    assert.isTrue(isAuthenticated(play));
  }).pipe(Effect.provide(makeLayer({ needsName: true }, calls)));
});

it.effect("keeps a new person on the name step when saving fails", () => {
  const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

  return Effect.gen(function* test() {
    const play = yield* Play.make(SignInPageNoDeps, {});

    yield* toCodeStep(play);
    yield* fillCode(play, ["1", "2", "3", "4", "5", "6"]);
    yield* play.expect(byId("name-input")).toExist();
    yield* fireValue(play, "name-input", "Dewi Lestari");
    yield* submitNameForm(play);
    yield* play
      .expect(Locator.text("Cannot reach the server. Check your connection."))
      .toExist();
    yield* play.expect(byId("name-input")).toExist();
    assert.isFalse(isAuthenticated(play));
    yield* submitNameForm(play);
    assert.deepStrictEqual(calls.savedNames, ["Dewi Lestari"]);
    assert.isTrue(isAuthenticated(play));
  }).pipe(
    Effect.provide(makeLayer({ needsName: true, setNameFailures: 1 }, calls))
  );
});

it.effect(
  "shows the name step for a signed-in nameless user after reload",
  () => {
    const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

    return Effect.gen(function* test() {
      const play = yield* Play.make(SignInPageNoDeps, {});

      yield* play.expect(byId("name-input")).toExist();
      yield* play.expect(byId("email-input")).toBeAbsent();
    }).pipe(
      Effect.provide(makeLayer({ seedSession: true, sessionName: "" }, calls))
    );
  }
);

it.effect("shows the old password notice before signing in by code", () => {
  const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

  return Effect.gen(function* test() {
    const play = yield* Play.make(SignInPageNoDeps, {});

    yield* toCodeStep(play);
    yield* fillCode(play, ["1", "2", "3", "4", "5", "6"]);
    yield* play
      .expect(Locator.text("Your old password no longer works"))
      .toExist();
    yield* play
      .expect(
        Locator.text(
          "You signed in with an email code, so we removed the old password. Set a new one any time with Forgot password."
        )
      )
      .toExist();
    assert.isFalse(isAuthenticated(play));
    yield* play.click(byId("password-removed-continue-btn"));
    assert.isTrue(isAuthenticated(play));
  }).pipe(Effect.provide(makeLayer({ passwordRemoved: true }, calls)));
});

it.effect("offers a password from the code step", () => {
  const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

  return Effect.gen(function* test() {
    const play = yield* Play.make(SignInPageNoDeps, {});

    yield* toCodeStep(play);
    yield* play.click(byId("use-password-from-code-btn"));
    yield* play.expect(byId("password-input")).toExist();
    assert.isFalse(isAuthenticated(play));
  }).pipe(Effect.provide(makeLayer({}, calls)));
});

it.effect("password step keeps its form and can go back to a code", () => {
  const calls: AuthCalls = { requestCodeCount: 0, savedNames: [] };

  return Effect.gen(function* test() {
    const play = yield* Play.make(SignInPageNoDeps, {});

    yield* fillEmail(play);
    yield* play.click(Locator.text("Use a password"));
    yield* play.expect(byId("password-input")).toExist();
    yield* play.expect(byId("submit-auth-btn")).toHaveText("Sign in");
    yield* play.click(Locator.text("Use an email code"));
    yield* play.expect(byId("email-input")).toExist();
    yield* play.expect(byId("password-input")).toBeAbsent();
    yield* play.click(Locator.text("Use a password"));
    yield* fireValue(play, "password-input", "password-123");
    yield* play.fire(Locator.tag("form"), "submit", {
      entries: [
        ["email", "dewi@example.com"],
        ["password", "password-123"],
      ],
      fields: { email: "dewi@example.com", password: "password-123" },
    });
    assert.isTrue(isAuthenticated(play));
  }).pipe(Effect.provide(makeLayer({}, calls)));
});
