import type { FileSummary } from "@ns-effect-ui/domain";

import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { PageNews } from "../../../shared/ui/blocks/index.ts";

export const projectFilesNews = (
  files: readonly FileSummary[] | null
): PageNews | null =>
  files === null || files.length === 0
    ? null
    : countNews(files.length, {
        many: ["files", "shared here"],
        none: "No files shared here",
        one: ["file", "shared here"],
      });
