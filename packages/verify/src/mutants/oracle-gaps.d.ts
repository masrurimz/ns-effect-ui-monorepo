declare module "*/oracle-gaps/schemata.mjs" {
  import type { TypeScriptApi } from "*/oracle-gaps/declarations.mjs";

  export interface Mutant {
    readonly endLine: number;
    readonly line: number;
    readonly number: number;
    readonly operator: string;
    readonly original: string;
    readonly replacement: string;
  }

  export const instrument: (
    typescript: TypeScriptApi,
    path: string,
    text: string,
    source: string
  ) => { readonly code: string; readonly mutants: readonly Mutant[] };
}

declare module "*/oracle-gaps/declarations.mjs" {
  export interface TypeScriptApi {
    readonly version: string;
  }

  export const cliTypeScript: () => TypeScriptApi;
}

declare module "*/oracle-gaps/mutation-switch.cjs" {
  const mutationSwitch: (hooks: {
    readonly active: number | null;
    readonly hit: (mutant: number) => void;
    readonly infect: (mutant: number) => void;
    readonly outcome: (mutant: number, value: boolean) => void;
  }) => object;

  export default mutationSwitch;
}
