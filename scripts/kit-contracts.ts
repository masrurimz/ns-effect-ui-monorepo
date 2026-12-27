import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import * as Arr from "effect/Array";
import * as Str from "effect/String";

const kitDirectory = fileURLToPath(
  new URL("../packages/shared-app/src/shared/ui/", import.meta.url)
);

const component =
  /^export const (?<name>[A-Z]\w*) = <[^>]*>\(\s*h: [^,]*?(?:\{[^}]*\})?,\s*(?<second>\w+)/gmu;

const replacements: ReadonlyMap<string, string> = new Map([
  ["Button", "button"],
  ["Input", "input"],
  ["Textarea", "textarea"],
]);

interface KitComponent {
  readonly from: string;
  readonly name: string;
  readonly optionsIndex: number;
}

export const kitComponents: readonly KitComponent[] = Arr.flatMap(
  Arr.filter(readdirSync(kitDirectory), (file: string) =>
    Str.endsWith(file, ".ts")
  ),
  (file: string) => {
    const source = readFileSync(path.join(kitDirectory, file), "utf-8");

    return Arr.flatMap([...source.matchAll(component)], ({ groups }) =>
      groups?.name === undefined
        ? []
        : [
            {
              from: `#ui/${path.basename(file, ".ts")}`,
              name: groups.name,
              optionsIndex: groups.second === "options" ? 1 : 2,
            },
          ]
    );
  }
);

export const kitContracts = Arr.map(kitComponents, ({ from, name }) => {
  const replaced = replacements.get(name);

  return {
    allowClassGroups: ["layout", "placement"] as const,
    from,
    name,
    replaces: replaced === undefined ? [] : [replaced],
  };
});

export const kitOptionsIndex = Object.fromEntries(
  Arr.map(
    [...Map.groupBy(kitComponents, ({ from }) => from)],
    ([from, components]) => [
      from,
      Object.fromEntries(
        Arr.map(components, ({ name, optionsIndex }) => [name, optionsIndex])
      ),
    ]
  )
);
