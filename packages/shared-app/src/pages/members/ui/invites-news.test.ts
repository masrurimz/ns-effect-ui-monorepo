import { expect, it } from "@effect/vitest";

import { invitesNews } from "./invites-news.ts";
import type { PendingRow } from "./members-schema.ts";

const invite = (id: string): PendingRow => ({
  email: `${id}@example.com`,
  id,
  place: "Studio",
  roleKey: "member",
});

it("is null while loading and when there is nothing waiting", () => {
  expect(invitesNews(null)).toBeNull();
  expect(invitesNews([])).toBeNull();
});

it("counts only the pending invites it is given", () => {
  expect(invitesNews([invite("one")])).toEqual({
    strong: "1 invite",
    text: "not accepted yet",
  });
  expect(invitesNews([invite("a"), invite("b")])).toEqual({
    strong: "2 invites",
    text: "not accepted yet",
  });
});
