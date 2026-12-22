import { describe, expect, it } from "vitest";

import {
  median,
  parseChecks,
  parseLogcat,
  parsePssMb,
  parseStartTime,
  summarize,
} from "../../scripts/bench-parse.ts";

const logcatText = [
  "12-07 10:15:00.001  1234  1234 I chromium: Noise line from the browser",
  '12-07 10:15:00.102  5678  5678 I TestRunner: BENCH_RESULT {"metric":"M2","value":512.25,"unit":"ms","run":1}',
  '12-07 10:15:00.110  5678  5678 I TestRunner: unrelated text BENCH_RESULT {"metric":"M2v","value":121.5,"unit":"ms","run":1} trailing',
  "12-07 10:15:00.120  5678  5678 I TestRunner: BENCH_RESULT not-json",
  '12-07 10:15:00.130  5678  5678 I TestRunner: BENCH_RESULT {"metric":"M2","value":"oops","unit":"ms","run":1}',
  '12-07 10:15:00.140  5678  5678 I TestRunner: BENCH_RESULT {"metric":"M2","value":490,"unit":"ms","run":2}',
  '12-07 10:15:00.150  5678  5678 I TestRunner: BENCH_RESULT {"metric":"M2v","value":98,"unit":"ms","run":2}',
  '12-07 10:15:00.160  5678  5678 I TestRunner: BENCH_RESULT {"metric":"M3","value":21,"unit":"ms","run":1}',
  '12-07 10:15:00.170  5678  5678 I TestRunner: BENCH_RESULT {"metric":"M3","value":25,"unit":"ms","run":2}',
  '12-07 10:15:00.180  5678  5678 I TestRunner: BENCH_RESULT {"metric":"M3","value":19,"unit":"ms","run":3}',
].join("\n");

describe("bench parser", () => {
  it("extracts bench results from noisy logcat and keeps bench.json shape", () => {
    const results = parseLogcat(logcatText);

    expect(results).toEqual([
      { metric: "M2", run: 1, unit: "ms", value: 512.25 },
      { metric: "M2v", run: 1, unit: "ms", value: 121.5 },
      { metric: "M2", run: 2, unit: "ms", value: 490 },
      { metric: "M2v", run: 2, unit: "ms", value: 98 },
      { metric: "M3", run: 1, unit: "ms", value: 21 },
      { metric: "M3", run: 2, unit: "ms", value: 25 },
      { metric: "M3", run: 3, unit: "ms", value: 19 },
    ]);

    const summary = summarize(
      results.map((result) => ({ ...result, mode: "rows" }))
    );

    expect(summary.M2).toEqual({
      modes: {
        rows: {
          median: 501.125,
          samples: [
            { metric: "M2", mode: "rows", run: 1, unit: "ms", value: 512.25 },
            { metric: "M2", mode: "rows", run: 2, unit: "ms", value: 490 },
          ],
        },
      },
      unit: "ms",
    });
    expect(summary.M2v?.modes.rows?.median).toBe(109.75);
    expect(summary.M3?.modes.rows?.median).toBe(21);
  });

  it("keeps start time apart for each launch mode", () => {
    const summary = summarize([
      { metric: "M1", mode: "rows", run: 1, unit: "ms", value: 1900 },
      { metric: "M1", mode: "rows", run: 2, unit: "ms", value: 2000 },
      { metric: "M1", mode: "vlist", run: 1, unit: "ms", value: 5100 },
      { metric: "M1", mode: "vlist", run: 2, unit: "ms", value: 5200 },
    ]);

    expect(summary.M1?.modes.rows?.median).toBe(1950);
    expect(summary.M1?.modes.vlist?.median).toBe(5150);
  });

  it("calculates medians for odd and even sample counts", () => {
    expect(median([9, 1, 4])).toBe(4);
    expect(median([10, 2, 8, 4])).toBe(6);
  });

  it("reads rendered-row counts only with the count unit", () => {
    const results = parseLogcat(
      [
        'I JS: BENCH_RESULT {"metric":"M6","value":31,"unit":"count","run":1}',
        'I JS: BENCH_RESULT {"metric":"M6","value":40,"unit":"ms","run":1}',
        'I JS: BENCH_RESULT {"metric":"M4","value":12.5,"unit":"ms","run":3}',
      ].join("\n")
    );

    expect(results).toEqual([
      { metric: "M6", run: 1, unit: "count", value: 31 },
      { metric: "M4", run: 3, unit: "ms", value: 12.5 },
    ]);
  });

  it("reads pass and fail checks and skips malformed ones", () => {
    const checks = parseChecks(
      [
        'I JS: BENCH_CHECK {"name":"jump-47","ok":true}',
        "I JS: BENCH_CHECK broken",
        'I JS: BENCH_CHECK {"name":"prepend-keeps-row","ok":false}',
        'I JS: BENCH_RESULT {"metric":"M4","value":1,"unit":"ms","run":1}',
      ].join("\n")
    );

    expect(checks).toEqual([
      { name: "jump-47", ok: true },
      { name: "prepend-keeps-row", ok: false },
    ]);
  });

  it("parses M1 from real am start output", () => {
    const output = [
      "Starting: Intent { act=android.intent.action.MAIN flg=0x10000000 cmp=org.nativescript.effectui/com.tns.NativeScriptActivity }",
      "Status: ok",
      "Activity: org.nativescript.effectui/com.tns.NativeScriptActivity",
      "ThisTime: 812",
      "TotalTime: 934",
      "WaitTime: 17",
      "Complete",
    ].join("\n");

    expect(parseStartTime(output)).toBe(934);
  });

  it("parses M5 total PSS from real dumpsys meminfo output", () => {
    const output = [
      "MEMORY INFO IN PID [12345] PROCESS: org.nativescript.effectui",
      "Native Heap:    12288  11111  6144     47    62     18   8192",
      "Dalvik Heap:     8192   7111   4096     21    32     11   4096",
      "",
      "TOTAL:        88145    76000    68000      13      2      0",
      "TOTAL PSS:    49672    38920    31000      15      2      0",
      "TOTAL RSS:   123456   81234    64000      20      3      0",
    ].join("\n");

    expect(parsePssMb(output)).toBe(49_672 / 1024);
  });
});
