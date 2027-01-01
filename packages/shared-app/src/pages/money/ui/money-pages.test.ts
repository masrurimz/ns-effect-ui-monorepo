import { assert, it } from "@effect/vitest";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  CreateInvoiceCommand,
  DecideInvoiceCommand,
  InvoicesQuery,
  MoneySummaryQuery,
  ProjectsQuery,
  RetryInvoices,
  RetryMoneySummary,
} from "../../../shared/api/index.ts";
import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  invoiceSeed,
  moneyClientLayer,
  moneyTestApi,
} from "../../../shared/testing/index.ts";
import type { MoneyTestApi } from "../../../shared/testing/index.ts";
import { InvoicesPageNoDeps } from "./invoices-page.ts";
import { InvoicesPageMessageSchema } from "./invoices-schema.ts";
import { MoneyReportsPageNoDeps } from "./money-reports-page.ts";
import { MoneySummaryPageNoDeps } from "./money-summary-page.ts";

const InvoicesPage = Component.provide(InvoicesPageNoDeps, [Device]);

const makeLayer = (api: MoneyTestApi, width = 1440) =>
  Layer.mergeAll(
    testKeyboard().layer,
    testViewport({
      height: 900,
      isNative: false,
      pointerCoarse: false,
      tracksScroll: true,
      width,
    }).layer,
    Insets.layerTest,
    RetryMoneySummary.layer,
    RetryInvoices.layer,
    MoneySummaryQuery.layer,
    InvoicesQuery.layer,
    CreateInvoiceCommand.layer,
    DecideInvoiceCommand.layer
  ).pipe(
    Layer.provide(moneyClientLayer(api.layer)),
    Layer.provideMerge(TestHost.layer()),
    Layer.provideMerge(Router.memory({ routes: AppRoute, url: "/" }))
  );

const waitingInvoice = (overrides: Parameters<typeof invoiceSeed>[0]) =>
  invoiceSeed({ canDecide: true, status: "waiting", ...overrides });

const withProjectsLog = (api: MoneyTestApi, projectsLog: string[]) =>
  Layer.mergeAll(
    makeLayer(api),
    ProjectsQuery.toLayer(() =>
      Effect.sync(() => {
        projectsLog.push("fetch");

        return [];
      })
    )
  );

type Play = Pick<HtmlPlay.HtmlPlay<unknown, never, never>, "click" | "type">;

const pickCategory = (play: Play) =>
  play.click(HtmlLocator.role("radio", { name: "Materials" }));

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const currentDayLabel = (day: number): string => {
  const iso = DateTime.toDateUtc(DateTime.nowUnsafe()).toISOString();
  const month = Number(Str.slice(iso, 5, 7));
  const year = Str.slice(iso, 0, 4);

  return `${monthNames[month - 1]} ${day}, ${year}`;
};

const issuedTrigger = HtmlLocator.role("button", {
  name: /^Issued on (?:Today, \d{1,2} \w{3}|\w{3} \d{1,2} \w{3} \d{4})$/u,
});

const yesterdayTrigger = (): RegExp => {
  const yesterday = DateTime.add(DateTime.nowUnsafe(), { days: -1 });

  const shown = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    weekday: "short",
    year: "numeric",
  }).format(DateTime.toDateUtc(yesterday));

  return new RegExp(Str.replace(shown, ",", ""), "u");
};

const pickIssuedDay = (play: Play) =>
  Effect.gen(function* pickDay() {
    yield* play.click(issuedTrigger);
    yield* play.click(
      HtmlLocator.role("button", { name: new RegExp(currentDayLabel(15), "u") })
    );
  });

const filtersTrigger = Locator.and(
  HtmlLocator.role("button", { name: /^Filters/u }),
  Locator.attr("aria-haspopup", "dialog")
);

const ProjectsWatcherNoDeps = Html.component({
  message: UiSchema.TaggedEnum({}),
  model: Schema.Struct({}),
  name: "ProjectsWatcher",
  props: Schema.Struct({ tenantId: Schema.String }),
  queries: {
    projects: {
      args: ({ props }) => ({ tenantId: props.tenantId }),
      query: ProjectsQuery,
    },
  },
}).make({
  init: () => ({}),
  update: {},
  view: (h) => {
    const result = h.queries.projects;

    return h.div.id("projects-watcher").children(
      AsyncResult.match(result, {
        onFailure: () => "projects failed",
        onInitial: () => "projects loading",
        onSuccess: ({ value }) => `projects:${value.length}`,
      })
    );
  },
});

const InvoicesWithWatcherNoDeps = Html.component({
  message: UiSchema.TaggedEnum({}),
  model: Schema.Struct({}),
  name: "InvoicesWithWatcher",
  props: Schema.Struct({
    adding: Schema.Boolean,
    projectId: Schema.String,
    tenantId: Schema.String,
  }),
}).make({
  init: () => ({}),
  update: {},
  view: (h) =>
    h.div.children(
      ProjectsWatcherNoDeps(h, {
        key: "watcher",
        props: { tenantId: h.props.tenantId },
      }),
      InvoicesPage(h, {
        key: "invoices",
        props: h.props,
      })
    ),
});

const InvoicesWithWatcher = Component.provide(InvoicesWithWatcherNoDeps, [
  Device,
]);

it.effect("summary shows budget, spent and left", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    invoices: [
      waitingInvoice({
        id: "inv-1",
        projectId: "p1",
        amount: 12_400_000,
      }),
      invoiceSeed({
        id: "inv-2",
        projectId: "p1",
        amount: 148_800_000,
        status: "approved",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneySummaryPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Budget")).toExist();
    yield* play.expect(Locator.text("Waiting")).toExist();
    yield* play.expect(Locator.text("Left")).toBeAbsent();
    yield* play.expect(Locator.text("Spent")).toExist();
    yield* play.expect(Locator.text("62% of the budget")).toExist();
    yield* play.expect(Locator.text("IDR 91.200.000")).toExist();
    yield* play
      .expect(Locator.text("left to spend", { exact: false }))
      .toExist();
    yield* play.expect(Locator.text("Of IDR 240.000.000")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("summary shows a loading shape", () => {
  const api = moneyTestApi({ holdSummary: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneySummaryPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Loading summary…")).toExist();
    yield* play.expect(Locator.text("Budget")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("summary retries after a failed load", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    failSummaryTimes: 1,
    invoices: [
      invoiceSeed({
        id: "inv-2",
        projectId: "p1",
        amount: 148_800_000,
        status: "approved",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneySummaryPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play
      .expect(Locator.text("Could not load the money summary."))
      .toExist();
    yield* play.click(Locator.attr("id", "retry-money-summary-btn"));
    yield* play.expect(Locator.text("IDR 91.200.000")).toExist();
    yield* play
      .expect(Locator.text("left to spend", { exact: false }))
      .toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("summary says when no budget is set", () => {
  const api = moneyTestApi({ budget: null });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneySummaryPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("No budget set")).toExist();
    yield* play.expect(Locator.text("IDR 0")).toExist();
    yield* play
      .expect(Locator.text("spent so far", { exact: false }))
      .toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("summary hides money from people without access", () => {
  const api = moneyTestApi({ forbidden: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneySummaryPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("You cannot view money here")).toExist();
    yield* play.expect(Locator.text("Budget")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("invoices show decide buttons only when the server allows", () => {
  const api = moneyTestApi({
    invoices: [
      waitingInvoice({
        id: "inv-1",
        projectId: "p1",
        supplier: "Alpha Build",
      }),
      invoiceSeed({
        id: "inv-2",
        projectId: "p1",
        canDecide: false,
        supplier: "Beta Build",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Alpha Build")).toExist();
    yield* play.expect(Locator.text("Beta Build")).toExist();
    yield* play.expect(Locator.attr("id", "approve-invoice-inv-1")).toExist();
    yield* play
      .expect(Locator.attr("id", "approve-invoice-inv-2"))
      .toBeAbsent();
    yield* play.expect(Locator.attr("id", "reject-invoice-inv-2")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

const phoneReviewSeeds = () => [
  waitingInvoice({
    amount: 12_400_000,
    id: "inv-1",
    projectId: "p1",
    supplier: "Alpha Build",
  }),
  waitingInvoice({
    amount: 2_500_000,
    id: "inv-2",
    projectId: "p1",
    supplier: "Beta Build",
  }),
];

it.effect("phone invoices open the first waiting row by default", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    invoices: phoneReviewSeeds(),
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Waiting for you")).toExist();
    yield* play.expect(Locator.attr("id", "approve-invoice-inv-1")).toExist();
    yield* play.expect(Locator.attr("id", "reject-invoice-inv-1")).toExist();
    yield* play
      .expect(Locator.attr("id", "approve-invoice-inv-2"))
      .toBeAbsent();
    yield* play.expect(Locator.text("Review")).toExist();
    yield* play.expect(Locator.text("Left in budget after this")).toExist();
    yield* play.expect(Locator.text("IDR 227.600.000")).toExist();
  }).pipe(Effect.provide(makeLayer(api, 390)));
});

it.effect("phone invoices switch and close the open review row", () => {
  const api = moneyTestApi({ invoices: phoneReviewSeeds() });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.attr("id", "approve-invoice-inv-1")).toExist();
    yield* play.expect(Locator.text("Left in budget after this")).toBeAbsent();

    yield* play.click(Locator.attr("id", "review-invoice-inv-2"));
    yield* play.expect(Locator.attr("id", "approve-invoice-inv-2")).toExist();
    yield* play
      .expect(Locator.attr("id", "approve-invoice-inv-1"))
      .toBeAbsent();

    yield* play.click(Locator.attr("id", "review-invoice-inv-2"));
    yield* play
      .expect(Locator.attr("id", "approve-invoice-inv-2"))
      .toBeAbsent();
    yield* play.expect(Locator.text("Review")).toExist();
  }).pipe(Effect.provide(makeLayer(api, 390)));
});

it.effect(
  "approving the last waiting invoice flips the header to caught up",
  () => {
    const api = moneyTestApi({
      invoices: [
        waitingInvoice({
          id: "inv-1",
          projectId: "p1",
          supplier: "Alpha Build",
        }),
        invoiceSeed({
          amount: 8_900_000,
          decidedAt: DateTime.makeUnsafe("2026-12-24T12:00:00Z"),
          decidedBy: "Dewi",
          id: "inv-2",
          projectId: "p1",
          status: "approved",
          supplier: "Listrik Mandiri",
        }),
      ],
    });

    return Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(InvoicesPage, {
        adding: false,
        projectId: "p1",
        tenantId: "tenant-1",
      });

      yield* play.expect(Locator.text("1 invoice")).toExist();
      yield* play
        .expect(Locator.text("waits for you", { exact: false }))
        .toExist();
      yield* play.expect(Locator.text("IDR 12.400.000 in total")).toExist();
      yield* play.click(Locator.attr("id", "approve-invoice-inv-1"));
      yield* play.expect(Locator.text("Approve this invoice?")).toExist();
      yield* play.click(
        Locator.attr("id", "confirm-approve-invoice-inv-1-btn")
      );
      yield* play
        .expect(Locator.text("You're all caught up", { exact: false }))
        .toExist();
      yield* play.expect(Locator.text("1 invoice")).toBeAbsent();
    }).pipe(Effect.provide(makeLayer(api)));
  }
);

it.effect("phone invoices open the next waiting row after a decision", () => {
  const api = moneyTestApi({ invoices: phoneReviewSeeds() });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(Locator.attr("id", "approve-invoice-inv-1"));
    yield* play.expect(Locator.text("Approve this invoice?")).toExist();
    yield* play.click(Locator.attr("id", "confirm-approve-invoice-inv-1-btn"));
    yield* play.expect(Locator.text("Invoice decision saved.")).toExist();
    yield* play.expect(Locator.attr("id", "approve-invoice-inv-2")).toExist();
    yield* play
      .expect(Locator.attr("id", "approve-invoice-inv-1"))
      .toBeAbsent();
    yield* play.expect(Locator.text("Approved")).toExist();
  }).pipe(Effect.provide(makeLayer(api, 390)));
});

it.effect("phone invoices warn when approving goes over budget", () => {
  const api = moneyTestApi({
    budget: 10_000_000,
    invoices: [
      waitingInvoice({
        amount: 2_500_000,
        id: "inv-1",
        projectId: "p1",
        supplier: "Alpha Build",
      }),
      invoiceSeed({
        amount: 9_000_000,
        id: "inv-2",
        projectId: "p1",
        status: "approved",
        supplier: "Beta Build",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Over budget after this")).toExist();
    yield* play.expect(Locator.text("IDR 1.500.000")).toExist();
    yield* play.expect(Locator.text("Left in budget after this")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api, 390)));
});

it.effect(
  "phone invoices hide review and decisions from people who cannot decide",
  () => {
    const api = moneyTestApi({
      budget: 240_000_000,
      invoices: [
        invoiceSeed({
          canDecide: false,
          id: "inv-1",
          projectId: "p1",
          status: "waiting",
          supplier: "Beta Build",
        }),
      ],
    });

    return Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(InvoicesPage, {
        adding: false,
        projectId: "p1",
        tenantId: "tenant-1",
      });

      yield* play.expect(Locator.text("Waiting for approval")).toExist();
      yield* play.expect(Locator.text("Review")).toBeAbsent();
      yield* play
        .expect(Locator.attr("id", "approve-invoice-inv-1"))
        .toBeAbsent();
      yield* play
        .expect(Locator.attr("id", "reject-invoice-inv-1"))
        .toBeAbsent();
    }).pipe(Effect.provide(makeLayer(api, 390)));
  }
);

it.effect(
  "desktop invoices show both decision buttons and decided names without a panel",
  () => {
    const api = moneyTestApi({
      budget: 240_000_000,
      invoices: [
        waitingInvoice({
          id: "inv-1",
          projectId: "p1",
          supplier: "Alpha Build",
        }),
        invoiceSeed({
          amount: 8_900_000,
          category: "labour",
          decidedAt: DateTime.makeUnsafe("2026-12-24T12:00:00Z"),
          decidedBy: "Dewi",
          id: "inv-2",
          projectId: "p1",
          status: "approved",
          supplier: "Listrik Mandiri",
        }),
        invoiceSeed({
          amount: 2_150_000,
          decidedAt: DateTime.makeUnsafe("2026-12-24T12:00:00Z"),
          decidedBy: null,
          id: "inv-3",
          projectId: "p1",
          status: "rejected",
          supplier: "Granito Jaya",
        }),
      ],
    });

    return Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(InvoicesPage, {
        adding: false,
        projectId: "p1",
        tenantId: "tenant-1",
      });

      yield* play.expect(Locator.text("Waiting for you")).toExist();
      yield* play.expect(Locator.text("Decided")).toExist();
      yield* play.expect(Locator.attr("id", "approve-invoice-inv-1")).toExist();
      yield* play.expect(Locator.attr("id", "reject-invoice-inv-1")).toExist();
      yield* play.expect(Locator.text("Review")).toBeAbsent();
      yield* play
        .expect(Locator.text("Left in budget after this"))
        .toBeAbsent();
      yield* play.expect(Locator.text("By Dewi, 24 Dec")).toExist();
      yield* play.expect(Locator.text("Decided 24 Dec")).toExist();
      yield* play.expect(Locator.text("Approved")).toExist();
      yield* play.expect(Locator.text("Rejected")).toExist();
    }).pipe(Effect.provide(makeLayer(api)));
  }
);

it.effect("invoices show a loading shape", () => {
  const api = moneyTestApi({ holdInvoices: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Loading invoices…")).toExist();
    yield* play.expect(Locator.text("No invoices yet")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("invoices retry after a failed load", () => {
  const api = moneyTestApi({
    failInvoicesTimes: 1,
    invoices: [
      waitingInvoice({
        id: "inv-1",
        projectId: "p1",
        supplier: "Alpha Build",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Could not load invoices.")).toExist();
    yield* play.click(Locator.attr("id", "retry-invoices-btn"));
    yield* play.expect(Locator.text("Alpha Build")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("invoices say so when there are none", () => {
  const api = moneyTestApi({ invoices: [] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("No invoices yet")).toExist();
    yield* play.expect(Locator.text("1 waiting for you")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("invoices hide money from people without access", () => {
  const api = moneyTestApi({ forbidden: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("You cannot view invoices here")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("invoices ask before rejecting", () => {
  const api = moneyTestApi({
    invoices: [
      waitingInvoice({
        id: "inv-1",
        projectId: "p1",
        supplier: "Alpha Build",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(Locator.attr("id", "reject-invoice-inv-1"));
    yield* play.expect(Locator.text("Reject this invoice?")).toExist();
    yield* play.click(Locator.attr("id", "confirm-reject-invoice-inv-1-btn"));
    yield* play.expect(Locator.text("Invoice decision saved.")).toExist();
    yield* play.expect(Locator.text("Rejected")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("a refused decision is explained in words", () => {
  const api = moneyTestApi({
    failDecideMessage: "Only a chair can approve this invoice.",
    invoices: [
      waitingInvoice({
        id: "inv-1",
        projectId: "p1",
        supplier: "Alpha Build",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(Locator.attr("id", "approve-invoice-inv-1"));
    yield* play.expect(Locator.text("Approve this invoice?")).toExist();
    yield* play.click(Locator.attr("id", "confirm-approve-invoice-inv-1-btn"));
    yield* play
      .expect(Locator.text("Only a chair can approve this invoice."))
      .toExist();
    assert.strictEqual(api.calls.decide, 1);
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("a double tap on Approve sends one decide request", () => {
  const api = moneyTestApi({
    invoices: [
      waitingInvoice({
        id: "inv-1",
        projectId: "p1",
        supplier: "Alpha Build",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(Locator.attr("id", "approve-invoice-inv-1"));
    yield* play.expect(Locator.text("Approve this invoice?")).toExist();

    yield* Effect.sync(() => {
      play.root.send(InvoicesPageMessageSchema.DecisionConfirmed());
      play.root.send(InvoicesPageMessageSchema.DecisionConfirmed());
    });
    yield* TestHost.settle;

    yield* play.expect(Locator.text("Invoice decision saved.")).toExist();
    assert.strictEqual(api.calls.decide, 1);
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("switching project never shows the old project's invoices", () => {
  const api = moneyTestApi({
    invoices: [
      waitingInvoice({
        id: "inv-1",
        projectId: "p1",
        supplier: "Alpha Build",
      }),
      waitingInvoice({
        id: "inv-2",
        projectId: "p2",
        supplier: "Beta Build",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Alpha Build")).toExist();

    yield* Effect.sync(() => {
      play.root.setProps({
        adding: false,
        projectId: "p2",
        tenantId: "tenant-1",
      });
    });
    yield* TestHost.settle;

    yield* play.expect(Locator.text("Beta Build")).toExist();
    yield* play.expect(Locator.text("Alpha Build")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect(
  "deciding an invoice refetches the project list behind the badges",
  () => {
    const projectsLog: string[] = [];

    const api = moneyTestApi({
      invoices: [
        waitingInvoice({
          id: "inv-1",
          projectId: "p1",
          supplier: "Alpha Build",
        }),
      ],
    });

    return Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(InvoicesWithWatcher, {
        adding: false,
        projectId: "p1",
        tenantId: "tenant-1",
      });

      yield* play.expect(Locator.text("projects:0")).toExist();
      yield* play.click(Locator.attr("id", "approve-invoice-inv-1"));
      yield* play.expect(Locator.text("Approve this invoice?")).toExist();
      yield* play.click(
        Locator.attr("id", "confirm-approve-invoice-inv-1-btn")
      );
      yield* play.expect(Locator.text("Invoice decision saved.")).toExist();
      assert.strictEqual(projectsLog.length, 2);
    }).pipe(Effect.provide(withProjectsLog(api, projectsLog)));
  }
);

it.effect(
  "adding an invoice refetches the project list behind the badges",
  () => {
    const projectsLog: string[] = [];

    const api = moneyTestApi({
      budget: 240_000_000,
      canCreateInvoice: true,
      invoices: [
        invoiceSeed({
          id: "inv-0",
          projectId: "p1",
          supplier: "Toko Bangunan Jaya",
        }),
      ],
    });

    return Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(InvoicesWithWatcher, {
        adding: true,
        projectId: "p1",
        tenantId: "tenant-1",
      });

      yield* play.expect(Locator.text("projects:0")).toExist();
      yield* play.type(HtmlLocator.label("Supplier"), "Toko Bangunan Jaya");
      yield* play.click(
        HtmlLocator.role("option", { name: "Supplier Toko Bangunan Jaya" })
      );
      yield* pickCategory(play);
      yield* play.type(HtmlLocator.label("Amount"), "500000");
      yield* pickIssuedDay(play);
      yield* play.click(Locator.attr("id", "submit-invoice-btn"));
      yield* TestHost.settle;
      assert.strictEqual(projectsLog.length, 2);
    }).pipe(Effect.provide(withProjectsLog(api, projectsLog)));
  }
);

it.effect("the invoice date is picked from the calendar and kept", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    canCreateInvoice: true,
    invoices: [],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: true,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* pickIssuedDay(play);
    yield* play.click(Locator.attr("id", "submit-invoice-btn"));
    yield* play.expect(Locator.text("Pick the issue date")).toBeAbsent();
    yield* play.expect(Locator.text("Enter the amount")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("yesterday's quick pick sets the invoice date", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    canCreateInvoice: true,
    invoices: [],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: true,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(issuedTrigger);
    yield* play.click(HtmlLocator.role("button", { name: "Yesterday" }));
    yield* play
      .expect(HtmlLocator.role("button", { name: yesterdayTrigger() }))
      .toExist();
    yield* play.click(Locator.attr("id", "submit-invoice-btn"));
    yield* play.expect(Locator.text("Pick the issue date")).toBeAbsent();
    yield* play.expect(Locator.text("Enter the amount")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("submitting with no category names the missing category", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    canCreateInvoice: true,
    invoices: [],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: true,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(Locator.attr("id", "submit-invoice-btn"));
    yield* play.expect(Locator.text("Pick a category")).toExist();
    yield* play.expect(Locator.text("Enter the amount")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("the invoice form validates empty fields", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    canCreateInvoice: true,
    invoices: [],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: true,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(Locator.attr("id", "submit-invoice-btn"));
    yield* play.expect(Locator.text("Enter the amount")).toExist();
    yield* play.expect(Locator.text("Pick a supplier")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("monthly report shows months, materials and labour", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    invoices: [
      invoiceSeed({
        id: "inv-1",
        projectId: "p1",
        amount: 12_400_000,
        category: "materials",
        issuedOn: "2026-12-01",
        status: "approved",
        supplier: "Granito Jaya",
      }),
      invoiceSeed({
        id: "inv-2",
        projectId: "p1",
        amount: 8_900_000,
        category: "labour",
        issuedOn: "2026-12-04",
        status: "approved",
        supplier: "Listrik Mandiri",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneyReportsPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
      view: "monthly",
    });

    yield* play.expect(Locator.text("Dec 2026")).toExist();
    yield* play.expect(Locator.text("Materials")).toExist();
    yield* play.expect(Locator.text("Labour")).toExist();
    yield* play.expect(Locator.text("IDR 21.300.000")).toExist();
    yield* play
      .expect(Locator.text("spent in December 2026", { exact: false }))
      .toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("suppliers report shows who we paid most", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    invoices: [
      invoiceSeed({
        id: "inv-1",
        projectId: "p1",
        amount: 62_300_000,
        status: "approved",
        supplier: "Granito Jaya",
      }),
      invoiceSeed({
        id: "inv-2",
        projectId: "p1",
        amount: 48_100_000,
        status: "approved",
        supplier: "Toko Bangunan Jaya",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneyReportsPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
      view: "suppliers",
    });

    yield* play.expect(Locator.text("Granito Jaya")).toExist();
    yield* play.expect(Locator.text("Toko Bangunan Jaya")).toExist();
    yield* play
      .expect(Locator.text("was paid the most", { exact: false }))
      .toExist();
    yield* play.expect(Locator.text("IDR 62.300.000 so far")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("reports show a loading shape", () => {
  const api = moneyTestApi({ holdSummary: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneyReportsPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
      view: "monthly",
    });

    yield* play.expect(Locator.text("Loading report…")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("reports retry after a failed load", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    failSummaryTimes: 1,
    invoices: [
      invoiceSeed({
        id: "inv-1",
        projectId: "p1",
        amount: 62_300_000,
        status: "approved",
        supplier: "Granito Jaya",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneyReportsPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
      view: "suppliers",
    });

    yield* play.expect(Locator.text("Could not load the report.")).toExist();
    yield* play.click(Locator.attr("id", "retry-money-reports-btn"));
    yield* play.expect(Locator.text("Granito Jaya")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("monthly report says so when there is no spending", () => {
  const api = moneyTestApi({ budget: 240_000_000, invoices: [] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneyReportsPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
      view: "monthly",
    });

    yield* play
      .expect(
        Locator.text(
          "No spending yet. Approved invoices will show here by month."
        )
      )
      .toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("suppliers report says so when there is no spending", () => {
  const api = moneyTestApi({ budget: 240_000_000, invoices: [] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneyReportsPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
      view: "suppliers",
    });

    yield* play
      .expect(
        Locator.text(
          "No spending yet. Approved invoices will show here by supplier."
        )
      )
      .toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("reports hide money from people without access", () => {
  const api = moneyTestApi({ forbidden: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MoneyReportsPageNoDeps, {
      projectId: "p1",
      tenantId: "tenant-1",
      view: "monthly",
    });

    yield* play.expect(Locator.text("You cannot view this report")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

const filterSeeds = () => [
  invoiceSeed({
    category: "materials",
    id: "inv-1",
    projectId: "p1",
    status: "waiting",
    supplier: "Alpha Build",
  }),
  invoiceSeed({
    category: "labour",
    id: "inv-2",
    projectId: "p1",
    status: "approved",
    supplier: "Alpha Build",
  }),
  invoiceSeed({
    category: "labour",
    id: "inv-3",
    projectId: "p1",
    status: "waiting",
    supplier: "Beta Build",
  }),
  invoiceSeed({
    category: "materials",
    id: "inv-4",
    projectId: "p1",
    status: "approved",
    supplier: "Beta Build",
  }),
];

it.effect(
  "combined status, category and supplier filters narrow the list",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(InvoicesPage, {
        adding: false,
        projectId: "p1",
        tenantId: "tenant-1",
      });

      yield* play.expect(Locator.text("4 results")).toBeAbsent();
      yield* play.click(filtersTrigger);
      yield* play.click(HtmlLocator.role("button", { name: "Status" }));
      yield* play.click(HtmlLocator.role("checkbox", { name: "Waiting" }));
      yield* play.click(HtmlLocator.role("button", { name: "Category" }));
      yield* play.click(HtmlLocator.role("checkbox", { name: "Labour" }));
      yield* play.click(HtmlLocator.role("button", { name: "Supplier" }));
      yield* play.click(HtmlLocator.role("checkbox", { name: "Beta Build" }));
      yield* play.click(filtersTrigger);

      yield* play.expect(Locator.text("1 result")).toExist();
      yield* play.expect(Locator.text("Beta Build")).toExist();
      yield* play.expect(Locator.text("Alpha Build")).toBeAbsent();
    }).pipe(
      Effect.provide(makeLayer(moneyTestApi({ invoices: filterSeeds() })))
    )
);

it.effect("clearing one applied token restores its matches", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(filtersTrigger);
    yield* play.click(HtmlLocator.role("button", { name: "Status" }));
    yield* play.click(HtmlLocator.role("checkbox", { name: "Waiting" }));
    yield* play.click(filtersTrigger);
    yield* play.expect(Locator.text("2 results")).toExist();
    yield* play.expect(Locator.text("Alpha Build")).toExist();

    yield* play.click(
      HtmlLocator.role("button", { name: "Remove Status Waiting" })
    );
    yield* play.expect(Locator.text("4 results")).toBeAbsent();
    yield* play.expect(Locator.text("Beta Build")).toExist();
  }).pipe(Effect.provide(makeLayer(moneyTestApi({ invoices: filterSeeds() }))))
);

it.effect("a filter combination with no matches offers to clear filters", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(filtersTrigger);
    yield* play.click(HtmlLocator.role("button", { name: "Status" }));
    yield* play.click(HtmlLocator.role("checkbox", { name: "Waiting" }));
    yield* play.click(HtmlLocator.role("button", { name: "Category" }));
    yield* play.click(HtmlLocator.role("checkbox", { name: "Materials" }));
    yield* play.click(HtmlLocator.role("button", { name: "Supplier" }));
    yield* play.click(HtmlLocator.role("checkbox", { name: "Beta Build" }));
    yield* play.click(filtersTrigger);

    yield* play.expect(Locator.text("0 results")).toExist();
    yield* play
      .expect(Locator.text("No invoices match these filters"))
      .toExist();
    yield* play.click(Locator.attr("id", "clear-invoice-filters-btn"));
    yield* play.expect(Locator.text("4 results")).toBeAbsent();
    yield* play.expect(Locator.text("Alpha Build")).toExist();
    yield* play.expect(Locator.text("Beta Build")).toExist();
  }).pipe(Effect.provide(makeLayer(moneyTestApi({ invoices: filterSeeds() }))))
);

it.effect("cancelling a changed invoice form asks before discarding", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    canCreateInvoice: true,
    invoices: [],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: true,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.type(HtmlLocator.label("Amount"), "5000");
    yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
    yield* play.expect(Locator.text("Discard changes?")).toExist();

    yield* play.click(Locator.attr("id", "cancel-discard-invoice-btn"));
    yield* play.expect(Locator.text("Discard changes?")).toBeAbsent();

    yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
    yield* play.expect(Locator.text("Discard changes?")).toExist();
    yield* play.click(Locator.attr("id", "confirm-discard-invoice-btn"));
    yield* play.expect(Locator.text("Discard changes?")).toBeAbsent();

    yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
    yield* play.expect(Locator.text("Discard changes?")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("cancelling a clean invoice form asks for nothing", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    canCreateInvoice: true,
    invoices: [],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: true,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(issuedTrigger).toExist();
    yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
    yield* play.expect(Locator.text("Discard changes?")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("a saved invoice form asks for nothing on cancel", () => {
  const api = moneyTestApi({
    budget: 240_000_000,
    canCreateInvoice: true,
    invoices: [
      invoiceSeed({
        id: "inv-0",
        projectId: "p1",
        supplier: "Toko Bangunan Jaya",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: true,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.type(HtmlLocator.label("Supplier"), "Toko Bangunan Jaya");
    yield* play.click(
      HtmlLocator.role("option", { name: "Supplier Toko Bangunan Jaya" })
    );
    yield* pickCategory(play);
    yield* play.type(HtmlLocator.label("Amount"), "500000");
    yield* pickIssuedDay(play);
    yield* play.click(Locator.attr("id", "submit-invoice-btn"));
    yield* TestHost.settle;

    yield* play.expect(Locator.text("Discard changes?")).toBeAbsent();
    yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
    yield* play.expect(Locator.text("Discard changes?")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});
