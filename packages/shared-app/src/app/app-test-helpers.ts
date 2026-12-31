import type { HapticStyle } from "@effect/ui-nativescript/Platform";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import { Router } from "effect/ui";
import { TestGlobalEvents, HtmlLocator } from "effect/ui/html/testing";
import type { Play } from "effect/ui/testing";
import { Locator } from "effect/ui/testing";

import { ApiClient } from "../shared/api/index.ts";
import { testKeyboard, testViewport } from "../shared/device/index.ts";
import type { AppRoute } from "../shared/routes/index.ts";

export const hapticsLog: HapticStyle[] = [];

export const focusLog: string[] = [];

export const clearHaptics = (): void => {
  hapticsLog.length = 0;
};

export const clearFocus = (): void => {
  focusLog.length = 0;
};

export const keyboard = testKeyboard();

export const viewport = testViewport();

export type AppPlay = Play.Play<
  { readonly loads: number },
  never,
  never,
  { readonly route: typeof AppRoute.Type }
>;

export const byId = (id: string) => Locator.attr("id", id);

export const dialogTitle = "Present <dialog> natively via showModal";

export const dialogTask = Locator.text(dialogTitle);

export const deleteDialogTask = Locator.attr(
  "aria-label",
  `Delete ${dialogTitle}`
);

export const serverHas = (title: string) =>
  Effect.gen(function* listServerTasks() {
    const client = yield* ApiClient;
    const tasks = yield* client["tasks.list"]({});

    return Arr.some(tasks, (task) => task.title === title);
  });

export const fireInput = (play: AppPlay, id: string, value: string) =>
  play.fire(byId(id), "input", {
    checked: false,
    composing: false,
    files: [],
    inputType: "insertText",
    value,
  });

export const signIn = (play: AppPlay) =>
  Effect.gen(function* runSignIn() {
    yield* play.fire(byId("email-input"), "input", {
      checked: false,
      composing: false,
      files: [],
      inputType: "insertText",
      value: "user@example.com",
    });
    yield* play.click(Locator.text("Use a password"));
    yield* play.fire(byId("password-input"), "input", {
      checked: false,
      composing: false,
      files: [],
      inputType: "insertText",
      value: "password",
    });
    yield* play.fire(Locator.tag("form"), "submit", {
      entries: [
        ["email", "user@example.com"],
        ["password", "password"],
      ],
      fields: { email: "user@example.com", password: "password" },
    });
  });

export const dispatchShortcut = (key: string) =>
  Effect.gen(function* pressShortcut() {
    const events = yield* TestGlobalEvents.TestGlobalEvents;

    return events.fire("document", "keydown", { ctrl: true, key });
  });

export const goTo = (href: string) =>
  Effect.gen(function* navigate() {
    const router = yield* Router.Router;

    yield* router.navigate(href);
  });

export const recordedSignUpNames: string[] = [];

export const ownerView = {
  assignableRoles: ["chair", "member"],
  canInvite: true,
  invitePlaces: [
    { assignableRoles: ["chair", "member"], name: "Studio", orgId: "root" },
  ],
  members: [
    {
      email: "owner@example.com",
      name: "Owner",
      roleKey: "chair",
      userId: "owner-1",
    },
  ],
  myRoleKey: "chair",
} as const;

export const desktopViewport = {
  height: 900,
  isNative: false,
  pointerCoarse: false,
  tracksScroll: true,
  width: 1440,
};

export const tabletViewport = {
  height: 1180,
  isNative: false,
  pointerCoarse: false,
  tracksScroll: true,
  width: 820,
};

export const phoneViewport = {
  height: 844,
  isNative: false,
  pointerCoarse: false,
  tracksScroll: true,
  width: 390,
};

export const twoWorkspaces = [
  { hue: null, name: "Studio Ruang", roleKey: "chair", tenantId: "tenant-1" },
  { hue: null, name: "Warga RT 05", roleKey: "member", tenantId: "tenant-2" },
];

export const sentInviteEmails: string[] = [];

export const pendingDeleteLog: string[] = [];

export const switchWorkspaceFromSidebar = (play: AppPlay) => {
  const workspaceNav = Locator.attr("aria-label", "Workspace");

  return Effect.gen(function* switchWorkspace() {
    yield* play.click(
      Locator.attr("aria-label", "Studio Ruang").pipe(
        Locator.inside(workspaceNav)
      )
    );
    yield* play.click(
      Locator.text("Warga RT 05").pipe(Locator.inside(workspaceNav))
    );
    yield* play
      .expect(
        Locator.attr("aria-label", "Warga RT 05").pipe(
          Locator.inside(workspaceNav)
        )
      )
      .toExist();
  });
};

export const switchFetchLog: string[] = [];

export const circleT3 = (done: string, justFinished: string) =>
  Locator.and(
    HtmlLocator.role("checkbox", {
      name: "Mark Present <dialog> natively via showModal done",
    }),
    Locator.attr("id", "task-t-3-done"),
    Locator.attr("data-done", done),
    Locator.attr("data-just-finished", justFinished)
  );

export const doneDots = Locator.attr("data-task-done-dot");

export const clearPendingDeleteLog = (): void => {
  pendingDeleteLog.length = 0;
};

export const clearSentInviteEmails = (): void => {
  sentInviteEmails.length = 0;
};

export const clearSwitchFetchLog = (): void => {
  switchFetchLog.length = 0;
};
