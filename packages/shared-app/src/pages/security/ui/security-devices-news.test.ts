import { expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";

import type { SecuritySession } from "../../../shared/auth/index.ts";
import { devicesNews } from "./security-devices-news.ts";

const session = (id: string, isCurrent: boolean): SecuritySession => ({
  id,
  isCurrent,
  lastActiveAt: DateTime.makeUnsafe("2026-12-30T10:00:00.000Z"),
  title: id,
});

it("is null while loading and when the empty state says it", () => {
  expect(devicesNews(null)).toBeNull();
  expect(devicesNews([])).toBeNull();
});

it("says only this device when the one session is the current one", () => {
  expect(devicesNews([session("current", true)])).toEqual({
    text: "Only this device is signed in",
  });
});

it("counts a lone other device and many devices", () => {
  expect(devicesNews([session("other", false)])).toEqual({
    strong: "1 device",
    text: "signed in as you",
  });
  expect(
    devicesNews([session("current", true), session("other", false)])
  ).toEqual({
    strong: "2 devices",
    text: "signed in as you",
  });
});
