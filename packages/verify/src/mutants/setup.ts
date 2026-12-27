import { writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, expect } from "vitest";

import mutationSwitch from "../../../../node_modules/@tanstack/oracles/oracle-gaps/mutation-switch.cjs";

const active = process.env["MUTANTS_ACTIVE"];

const reachDir = process.env["MUTANTS_REACH"];

const reached = new Set<number>();

const ignore = (): void => undefined;

Object.assign(globalThis, {
  __oracleGaps: mutationSwitch({
    active: active === undefined ? null : Number(active),
    hit: (mutant) => {
      reached.add(mutant);
    },
    infect: ignore,
    outcome: ignore,
  }),
});

afterAll(() => {
  const file = expect.getState().testPath;

  if (reachDir !== undefined && file !== undefined) {
    writeFileSync(
      path.join(reachDir, `${Bun.hash(file)}.json`),
      JSON.stringify({ file, reached: [...reached] })
    );
  }
});
