import { assert, it } from "@effect/vitest";

import { teamSeed } from "../../../shared/testing/index.ts";
import { projectTeamNews } from "./project-team-page-news.ts";

it("returns null while loading and for no members", () => {
  assert.isNull(projectTeamNews(null));
  assert.isNull(projectTeamNews([]));
});

it("says one person on this project", () => {
  assert.deepStrictEqual(projectTeamNews(teamSeed().members.slice(0, 1)), {
    detail: undefined,
    strong: "1 person",
    text: "on this project",
  });
});

it("says how many people are on this project", () => {
  assert.deepStrictEqual(projectTeamNews(teamSeed().members), {
    detail: undefined,
    strong: "2 people",
    text: "on this project",
  });
});
