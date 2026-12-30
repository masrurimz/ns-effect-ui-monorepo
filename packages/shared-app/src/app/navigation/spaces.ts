import * as Schema from "effect/Schema";
import {
  Building2,
  CalendarDays,
  ChartColumn,
  CircleCheck,
  CircleUserRound,
  House,
  Layers,
  ListChecks,
  SlidersHorizontal,
  Sun,
  UsersRound,
} from "lucide";

import type { AppRoute } from "../routes.ts";
import type { NavSpace } from "./nav-model.ts";

type RouteTag = (typeof AppRoute.Type)["_tag"];

export const AppPageSchema = Schema.Literals([
  "Account",
  "AccountSettings",
  "AccountWorkspaces",
  "Charts",
  "Home",
  "Members",
  "TasksAll",
  "TasksDone",
  "TasksToday",
  "TasksUpcoming",
]);

export type AppPage = typeof AppPageSchema.Type;

export type SpaceId = "workspace" | "you";

export const spaces: readonly NavSpace<AppPage, SpaceId>[] = [
  {
    groups: [
      {
        items: [
          { icon: House, id: "home", label: "Home", page: "Home" },
          {
            children: [
              { icon: Sun, id: "today", label: "Today", page: "TasksToday" },
              {
                icon: CalendarDays,
                id: "upcoming",
                label: "Upcoming",
                page: "TasksUpcoming",
              },
              { icon: Layers, id: "all", label: "All", page: "TasksAll" },
              {
                icon: CircleCheck,
                id: "done",
                label: "Done",
                page: "TasksDone",
              },
            ],
            icon: ListChecks,
            id: "tasks",
            label: "Tasks",
          },
          { icon: ChartColumn, id: "charts", label: "Charts", page: "Charts" },
        ],
        label: null,
      },
      {
        items: [
          {
            icon: UsersRound,
            id: "members",
            label: "Members",
            page: "Members",
          },
        ],
        label: "Manage",
      },
    ],
    id: "workspace",
    kind: "Workspace",
    parent: null,
  },
  {
    groups: [
      {
        items: [
          {
            icon: CircleUserRound,
            id: "profile",
            label: "Profile",
            page: "Account",
          },
          {
            icon: Building2,
            id: "workspaces",
            label: "Workspaces",
            page: "AccountWorkspaces",
          },
          {
            icon: SlidersHorizontal,
            id: "settings",
            label: "Settings",
            page: "AccountSettings",
          },
        ],
        label: null,
      },
    ],
    id: "you",
    kind: "Your account",
    parent: "workspace",
  },
];

const pages: Readonly<Record<AppPage, true>> = {
  Account: true,
  AccountSettings: true,
  AccountWorkspaces: true,
  Charts: true,
  Home: true,
  Members: true,
  TasksAll: true,
  TasksDone: true,
  TasksToday: true,
  TasksUpcoming: true,
};

const isAppPage = (tag: RouteTag): tag is AppPage => tag in pages;

export const pageOf = (tag: RouteTag): AppPage =>
  isAppPage(tag) ? tag : "Home";
