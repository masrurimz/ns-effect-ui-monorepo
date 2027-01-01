import { expect, it } from "@effect/vitest";

import type { MemberRow } from "./members-schema.ts";
import { peopleNews } from "./people-news.ts";

const member = (userId: string): MemberRow => ({
  email: `${userId}@example.com`,
  name: userId,
  roleKey: "member",
  userId,
});

it("is null while loading and when the empty state says it", () => {
  expect(peopleNews(null)).toBeNull();
  expect(peopleNews([])).toBeNull();
});

it("says one and many people", () => {
  expect(peopleNews([member("one")])).toEqual({
    strong: "1 person",
    text: "works here",
  });
  expect(peopleNews([member("a"), member("b"), member("c")])).toEqual({
    strong: "3 people",
    text: "work here",
  });
});
