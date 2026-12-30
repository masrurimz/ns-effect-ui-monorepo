import { assert, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { Router } from "effect/ui";
import { Locator, Play } from "effect/ui/testing";

import { AppRoute } from "../shared/routes/index.ts";
import {
  clearSentInviteEmails,
  byId,
  fireInput,
  goTo,
  signIn,
  viewport,
  phoneViewport,
  sentInviteEmails,
  tabletViewport,
} from "./app-test-helpers.ts";
import { makeAppTestLayer } from "./app-test-layer.ts";
import { App } from "./app.ts";

layer(makeAppTestLayer({ inviteEmails: sentInviteEmails }), {
  buildPerTest: true,
})("Shared sample app panel state", (it) => {
  it.effect(
    "keeps a typed invite email when the floating sidebar opens and the phone rotates",
    () =>
      Effect.gen(function* test() {
        clearSentInviteEmails();
        viewport.emit(tabletViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/members/invites");
        yield* play.expect(byId("invite-email-input")).toExist();
        yield* fireInput(play, "invite-email-input", "person@example.com");
        yield* play.click(Locator.attr("aria-label", "Open sidebar"));
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toBeAbsent();
        yield* play.expect(byId("invite-email-input")).toExist();
        yield* play.fire(byId("shell-search-trigger"), "keydown", {
          code: "Escape",
          key: "Escape",
        });
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        viewport.emit(phoneViewport);
        yield* play
          .expect(Locator.attr("aria-label", "Members menu"))
          .toExist();
        viewport.emit({
          height: 390,
          isNative: false,
          pointerCoarse: false,
          tracksScroll: true,
          width: 844,
        });
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [["email", "person@example.com"]],
          fields: { email: "person@example.com" },
        });
        yield* play.expect(Locator.text("Invite sent.")).toExist();
        assert.deepStrictEqual(sentInviteEmails, ["person@example.com"]);
      })
  );
});
