import { assert, it } from "@effect/vitest";

import { projectSeed } from "../../../shared/testing/index.ts";
import { projectsNews } from "./projects-page-news.ts";

it("returns null while loading and for no projects", () => {
  assert.isNull(projectsNews(null));
  assert.isNull(projectsNews([]));
});

it("says one project running", () => {
  assert.deepStrictEqual(projectsNews([projectSeed()]), {
    detail: undefined,
    strong: "1 project",
    text: "running",
  });
});

it("says how many projects are running", () => {
  assert.deepStrictEqual(
    projectsNews([
      projectSeed(),
      projectSeed({ id: "p2", name: "Kopi Senja" }),
      projectSeed({ id: "p3", name: "Gudang" }),
    ]),
    { detail: undefined, strong: "3 projects", text: "running" }
  );
});
