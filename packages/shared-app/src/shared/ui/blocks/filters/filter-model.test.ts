import { describe, expect, it } from "@effect/vitest";
import * as Arr from "effect/Array";

import type { FilterDefinition, FilterValue } from "./filter-model.ts";
import {
  activeCount,
  appliedTokens,
  clearAll,
  clearFilter,
  searchFilters,
  searchOptions,
  toggleOption,
  visibleFilters,
} from "./filter-model.ts";

const origin: FilterDefinition = {
  group: "Origin",
  id: "origin",
  kind: "many",
  label: "Origin",
  options: [
    {
      children: [
        {
          children: [
            { label: "Kenjeran", value: "kenjeran" },
            { label: "Wonokromo", value: "wonokromo" },
          ],
          label: "Surabaya",
          value: "surabaya",
        },
        {
          children: [{ label: "Klojen", value: "klojen" }],
          label: "Malang",
          value: "malang",
        },
      ],
      label: "East Java",
      value: "east-java",
    },
    {
      children: [
        {
          children: [{ label: "Tembalang", value: "tembalang" }],
          label: "Semarang",
          value: "semarang",
        },
      ],
      label: "Central Java",
      value: "central-java",
    },
  ],
};

const airline: FilterDefinition = {
  group: "Travel",
  id: "airline",
  kind: "many",
  label: "Airline",
  options: [
    { label: "Citilink", value: "citilink" },
    { label: "Garuda Indonesia", value: "garuda" },
  ],
  parent: { id: "vehicle", values: ["plane"] },
};

const definitions: readonly FilterDefinition[] = [
  {
    group: "Registration",
    id: "status",
    kind: "one",
    label: "Status",
    options: [
      { label: "Registered", value: "registered" },
      { label: "Pending", value: "pending" },
      { label: "Completed", value: "completed" },
    ],
  },
  origin,
  {
    group: "Travel",
    id: "vehicle",
    kind: "one",
    label: "Vehicle",
    options: [
      { label: "Road", value: "road" },
      { label: "Plane", value: "plane" },
    ],
  },
  airline,
  {
    group: "Travel",
    id: "flightCode",
    kind: "many",
    label: "Flight code",
    options: [{ label: "QG 800", value: "qg800" }],
    parent: { id: "airline" },
  },
];

const idsFor = (value: FilterValue) =>
  Arr.map(visibleFilters(definitions, value), (filter) => filter.id);

describe("toggleOption", () => {
  it("replaces the value of a one filter and clears it when retoggled", () => {
    const picked = toggleOption(definitions, {}, "status", "registered");
    expect(picked).toEqual({ status: ["registered"] });
    expect(toggleOption(definitions, picked, "status", "pending")).toEqual({
      status: ["pending"],
    });
    expect(toggleOption(definitions, picked, "status", "registered")).toEqual(
      {}
    );
  });

  it("toggles membership in a many filter", () => {
    const picked = toggleOption(definitions, {}, "origin", "kenjeran");
    expect(toggleOption(definitions, picked, "origin", "wonokromo")).toEqual({
      origin: ["kenjeran", "wonokromo"],
    });
    expect(toggleOption(definitions, picked, "origin", "kenjeran")).toEqual({});
  });

  it("leaves the value alone for an unknown filter", () => {
    expect(toggleOption(definitions, {}, "nope", "x")).toEqual({});
  });
});

describe("parent chains", () => {
  it("shows a child only while its parent applies", () => {
    expect(idsFor({})).not.toContain("airline");
    expect(idsFor({ vehicle: ["plane"] })).toContain("airline");
    expect(idsFor({ vehicle: ["road"] })).not.toContain("airline");
    expect(idsFor({ vehicle: ["plane"], airline: ["garuda"] })).toContain(
      "flightCode"
    );
  });

  it("clears the whole chain when the parent changes or clears", () => {
    const value = {
      airline: ["garuda"],
      flightCode: ["qg800"],
      vehicle: ["plane"],
    };

    expect(toggleOption(definitions, value, "vehicle", "road")).toEqual({
      vehicle: ["road"],
    });
    expect(clearFilter(definitions, value, "vehicle")).toEqual({});
    expect(clearFilter(definitions, value, "airline")).toEqual({
      vehicle: ["plane"],
    });
  });
});

describe("counts and tokens", () => {
  it("counts selected values and clears everything", () => {
    const value = {
      airline: ["garuda"],
      status: ["registered"],
      vehicle: ["plane"],
    };

    expect(activeCount(definitions, value)).toBe(3);
    expect(clearAll()).toEqual({});
  });

  it("names a single value and counts several", () => {
    expect(
      Arr.map(
        appliedTokens(definitions, {
          origin: ["kenjeran", "wonokromo"],
          status: ["registered"],
        }),
        (token) => token.text
      )
    ).toEqual(["Status Registered", "Origin 2"]);
  });
});

describe("search", () => {
  it("finds filters by name, group and search label", () => {
    expect(
      Arr.map(searchFilters(definitions, "travel"), (filter) => filter.id)
    ).toEqual(["vehicle", "airline", "flightCode"]);
    expect(searchFilters(definitions, "")).toHaveLength(definitions.length);
    expect(searchFilters(definitions, "zzz")).toEqual([]);
  });

  it("finds options at every level with their path", () => {
    const hits = searchOptions(origin, "wono");
    expect(Arr.map(hits, (hit) => hit.option.value)).toEqual(["wonokromo"]);
    expect(hits[0]?.path).toEqual(["East Java", "Surabaya"]);

    const byParent = searchOptions(origin, "surabaya");
    expect(Arr.map(byParent, (hit) => hit.option.value)).toEqual([
      "surabaya",
      "kenjeran",
      "wonokromo",
    ]);
    expect(searchOptions(airline, "")).toEqual([]);
  });
});
