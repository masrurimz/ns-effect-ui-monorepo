import * as Arr from "effect/Array";
import * as Option from "effect/Option";

import { resolveNav, spaceItems } from "./nav-model.ts";
import type { NavSpace, ResolvedNav } from "./nav-model.ts";
import type { AppPage, SpaceId } from "./spaces.ts";

export type NavTravel = "cross" | "fall" | "next" | "none" | "prev" | "rise";

export const travelTypeTo = (
  spaces: readonly NavSpace<AppPage, SpaceId>[],
  from: AppPage,
  to: string
): string | null => {
  switch (to) {
    case "Account":
    case "AccountSettings":
    case "AccountWorkspaces":
    case "Charts":
    case "Home":
    case "Members":
    case "TasksAll":
    case "TasksDone":
    case "TasksToday":
    case "TasksUpcoming": {
      return travelType(spaces, from, to);
    }

    default: {
      return "page-cross";
    }
  }
};

export const travelKind = (
  spaces: readonly NavSpace<AppPage, SpaceId>[],
  from: AppPage,
  to: AppPage
): NavTravel => {
  if (from === to) {
    return "none";
  }

  const resolvedFrom = resolveNav(spaces, from);
  const resolvedTo = resolveNav(spaces, to);

  if (Option.isNone(resolvedFrom) || Option.isNone(resolvedTo)) {
    return "cross";
  }

  const a = resolvedFrom.value;
  const b = resolvedTo.value;

  if (a.space.id !== b.space.id) {
    return "cross";
  }

  const aPath = [...Arr.map(a.parents, (node) => node.id), a.current.id];
  const bPath = [...Arr.map(b.parents, (node) => node.id), b.current.id];

  if (
    a.parents.length === b.parents.length &&
    samePath(aPath.slice(0, -1), bPath.slice(0, -1))
  ) {
    const siblings = siblingList(a);
    const fromIndex = indexOfId(siblings, a.current.id);
    const toIndex = indexOfId(siblings, b.current.id);

    if (
      fromIndex !== undefined &&
      toIndex !== undefined &&
      fromIndex !== toIndex
    ) {
      return toIndex > fromIndex ? "next" : "prev";
    }

    return "cross";
  }

  if (bPath.length > aPath.length) {
    return "rise";
  }

  if (bPath.length < aPath.length) {
    return "fall";
  }

  return "cross";
};

export const travelType = (
  spaces: readonly NavSpace<AppPage, SpaceId>[],
  from: AppPage,
  to: AppPage
): string | null => {
  const travel = travelKind(spaces, from, to);

  return travel === "none" ? null : `page-${travel}`;
};

const samePath = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && Arr.every(a, (id, index) => id === b[index]);

const indexOfId = (
  nodes: readonly { readonly id: string }[],
  id: string
): number | undefined =>
  Arr.findFirstIndex(nodes, (node) => node.id === id).pipe(
    Option.getOrUndefined
  );

const siblingList = (
  resolved: ResolvedNav<AppPage, SpaceId>
): readonly { readonly id: string }[] => {
  const parent = Arr.last(resolved.parents).pipe(Option.getOrUndefined);

  return parent === undefined ? spaceItems(resolved.space) : parent.children;
};
