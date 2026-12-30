import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Html } from "effect/ui/html";
import { HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { hueClasses } from "../../../shared/lib/hue.ts";
import { HomeWorkspaceCard } from "./home-workspace-card.ts";

const HomeCardHost = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "HomeCardHost",
  props: Schema.Struct({
    invitesWaiting: Schema.Finite,
    people: Schema.Array(
      Schema.Struct({ id: Schema.String, name: Schema.String })
    ),
    projects: Schema.Array(
      Schema.Struct({
        hue: Schema.Literals(hueClasses),
        id: Schema.String,
        name: Schema.String,
        note: Schema.String,
      })
    ),
  }),
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    h.div.children(
      HomeWorkspaceCard(h, {
        invitesWaiting: h.props.invitesWaiting,
        people: h.props.people,
        projects: h.props.projects,
        workspaceName: "Studio Ruang",
      })
    ),
});

const sameNamePeople = [
  { id: "user-1", name: "Sam Lee" },
  { id: "user-2", name: "Sam Lee" },
];

it.effect("lists projects and people, even two with one name", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(HomeCardHost, {
      invitesWaiting: 0,
      people: sameNamePeople,
      projects: [
        { hue: "hue-honey", id: "p1", name: "Kopi Senja", note: "Fit-out" },
        { hue: "hue-plum", id: "p2", name: "Rumah Lestari", note: "" },
      ],
    });

    yield* play.expect(Locator.attr("data-slot", "fallback")).toHaveCount(2);
    yield* play
      .expect(Locator.attr("href", "/projects/p1/overview"))
      .toHaveText(/Kopi Senja/u);
    yield* play
      .expect(Locator.attr("href", "/members/people"))
      .toHaveText(/2 people/u);
  }).pipe(Effect.provide(TestHost.layer()))
);

it.effect("waiting invites lead to the invites page", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(HomeCardHost, {
      invitesWaiting: 1,
      people: sameNamePeople,
      projects: [],
    });

    yield* play
      .expect(Locator.attr("href", "/members/invites"))
      .toHaveText(/1 invite waiting/u);
  }).pipe(Effect.provide(TestHost.layer()))
);

it.effect("shows nothing with no people and no projects", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(HomeCardHost, {
      invitesWaiting: 0,
      people: [],
      projects: [],
    });

    yield* play.expect(Locator.text("In Studio Ruang")).toBeAbsent();
  }).pipe(Effect.provide(TestHost.layer()))
);
