import type { SecuritySession } from "../../../shared/auth/index.ts";
import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { CountWords, PageNews } from "../../../shared/ui/blocks/index.ts";

const words: CountWords = {
  many: ["devices", "signed in as you"],
  none: "",
  one: ["device", "signed in as you"],
};

/** `null` while loading or failed, and when the empty state already says it. */
export const devicesNews = (
  sessions: readonly SecuritySession[] | null
): PageNews | null => {
  if (sessions === null || sessions.length === 0) {
    return null;
  }

  if (sessions.length === 1 && sessions[0]?.isCurrent === true) {
    return { text: "Only this device is signed in" };
  }

  return countNews(sessions.length, words);
};
