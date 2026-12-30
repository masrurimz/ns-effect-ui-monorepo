import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import * as Arr from "effect/Array";
import * as Str from "effect/String";

const kitDirectory = fileURLToPath(
  new URL("../packages/shared-app/src/shared/ui/", import.meta.url)
);

const component = /^export const (?<name>[A-Z]\w*) = <[^>]*>\((?=\s*h: )/gmu;

const optionsIndexOf = (parameters: string): number => {
  let depth = 0;
  let index = 0;

  for (const [position, char] of Str.split(parameters, "").entries()) {
    if ("({[<".includes(char)) {
      depth += 1;
    } else if (")}]>".includes(char)) {
      depth -= 1;
    } else if (char === "," && depth === 0) {
      index += 1;
    }

    if (depth < 0) {
      return 2;
    }

    if (depth === 0 && /^options\??:/u.test(parameters.slice(position))) {
      return index;
    }
  }

  return 2;
};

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

    return Arr.flatMap(
      [...source.matchAll(component)],
      ({ 0: match, groups, index }) =>
        groups?.name === undefined
          ? []
          : [
              {
                from: `#ui/${path.basename(file, ".ts")}`,
                name: groups.name,
                optionsIndex: optionsIndexOf(
                  source.slice(index + match.length)
                ),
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
