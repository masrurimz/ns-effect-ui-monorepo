import type { TeamMember } from "@ns-effect-ui/domain";

import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { PageNews } from "../../../shared/ui/blocks/index.ts";

export const projectTeamNews = (
  members: readonly TeamMember[] | null
): PageNews | null =>
  members === null || members.length === 0
    ? null
    : countNews(members.length, {
        many: ["people", "on this project"],
        none: "No one on this project",
        one: ["person", "on this project"],
      });
