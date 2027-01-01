import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Route, Router } from "effect/ui";

const levelParams = { params: { level: Schema.String } };

const levelIdParams = {
  params: { id: Schema.String, level: Schema.String },
};

export const KitRoute = Route.union({
  Kit: Route.make("/kit"),
  KitLevel: Route.make("/kit/:level", levelParams),
  KitLevelId: Route.make("/kit/:level/:id", levelIdParams),
});

export type KitLevelId = "blocks" | "examples" | "parts" | "style";

export const kitLevelIds: readonly KitLevelId[] = [
  "blocks",
  "examples",
  "parts",
  "style",
];

export const isKitLevelId = (value: string): value is KitLevelId =>
  Arr.some(kitLevelIds, (level) => level === value);

const kitNavigation = Router.navigable(KitRoute);

export const kitHrefFor = (page: string): string =>
  page === "overview" ? "/kit" : `/kit/${page}`;

export const pushForKitPage = (page: string) => {
  if (page === "overview") {
    return kitNavigation.Kit.push(undefined).pipe(Command.asNoop);
  }

  const [level, ...rest] = Str.split(page, "/");
  const id = Arr.join(rest, "/");

  if (level === undefined) {
    return kitNavigation.Kit.push(undefined).pipe(Command.asNoop);
  }

  if (id === "") {
    return kitNavigation.KitLevel.push({ params: { level } }).pipe(
      Command.asNoop
    );
  }

  return kitNavigation.KitLevelId.push({ params: { id, level } }).pipe(
    Command.asNoop
  );
};
