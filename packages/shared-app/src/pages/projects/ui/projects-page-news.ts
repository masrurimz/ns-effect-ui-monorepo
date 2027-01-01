import type { ProjectSummary } from "@ns-effect-ui/domain";

import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { PageNews } from "../../../shared/ui/blocks/index.ts";

export const projectsNews = (
  projects: readonly ProjectSummary[] | null
): PageNews | null =>
  projects === null || projects.length === 0
    ? null
    : countNews(projects.length, {
        many: ["projects", "running"],
        none: "No projects running",
        one: ["project", "running"],
      });
