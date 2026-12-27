import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { cliTypeScript } from "../../../../node_modules/@tanstack/oracles/oracle-gaps/declarations.mjs";
import { instrument } from "../../../../node_modules/@tanstack/oracles/oracle-gaps/schemata.mjs";

export const root = fileURLToPath(new URL("../../../../", import.meta.url));

export const instrumentSource = (source: string) => {
  const file = path.join(root, source);

  return instrument(cliTypeScript(), file, readFileSync(file, "utf-8"), source);
};
