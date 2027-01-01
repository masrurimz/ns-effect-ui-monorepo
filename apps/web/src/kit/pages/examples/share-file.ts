import { FileUp } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const shareFilePage: ExamplePage = {
  files: [
    "pages/project-files/ui/project-files-page.ts",
    "pages/project-files/ui/project-files-parts.ts",
    "pages/project-files/ui/project-files-row.ts",
  ],
  group: "People",
  icon: FileUp,
  id: "share-file",
  level: "examples",
  steps: [
    {
      path: "/projects/lestari/files",
      title: "Open the project files",
    },
  ],
  summary: "Open a project file list with the shared files on it.",
  title: "Share a file",
  why: [
    "Each file shows its type, size and date, so you can pick the right one at a glance.",
    "Download is on the row itself, so a shared file leaves the project in one tap.",
    "The upload box sits under the list, so adding a file takes the same page.",
  ],
};
