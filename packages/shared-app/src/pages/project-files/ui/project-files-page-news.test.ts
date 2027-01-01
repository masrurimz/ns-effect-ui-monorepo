import { assert, it } from "@effect/vitest";

import { fileSeed } from "../../../shared/testing/index.ts";
import { projectFilesNews } from "./project-files-page-news.ts";

const plan = fileSeed({
  id: "file-1",
  name: "site-plan.pdf",
  projectId: "p1",
});

const photo = fileSeed({
  id: "file-2",
  name: "roof.jpg",
  projectId: "p1",
});

it("returns null while loading and for no files", () => {
  assert.isNull(projectFilesNews(null));
  assert.isNull(projectFilesNews([]));
});

it("says one file is shared here", () => {
  assert.deepStrictEqual(projectFilesNews([plan]), {
    detail: undefined,
    strong: "1 file",
    text: "shared here",
  });
});

it("says how many files are shared here", () => {
  assert.deepStrictEqual(projectFilesNews([plan, photo]), {
    detail: undefined,
    strong: "2 files",
    text: "shared here",
  });
});
