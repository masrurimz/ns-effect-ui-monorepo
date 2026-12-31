import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Component, UiSchema } from "effect/ui";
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

const makeLayer = (api: MoneyTestApi) =>
  Layer.mergeAll(
    testKeyboard().layer,
    testViewport({
      height: 900,
      isNative: false,
      pointerCoarse: false,
      tracksScroll: true,
      width: 1440,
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
    Layer.provideMerge(TestHost.layer())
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

const pickCategory = (
  play: Pick<HtmlPlay.HtmlPlay<unknown, never, never>, "keydown">
) =>
  Effect.gen(function* pick() {
    yield* play.keydown(
      HtmlLocator.role("combobox", { name: "Category" }),
      "ArrowDown"
    );
    yield* play.keydown(HtmlLocator.role("listbox"), "ArrowDown");
    yield* play.keydown(HtmlLocator.role("listbox"), "Enter");
  });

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
    yield* play.expect(Locator.text("Spent")).toExist();
    yield* play.expect(Locator.text("Waiting")).toExist();
    yield* play.expect(Locator.text("Left")).toExist();
    yield* play.expect(Locator.text("62% of the budget")).toExist();
    yield* play.expect(Locator.text("Still to spend")).toExist();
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
    yield* play.expect(Locator.text("62% of the budget")).toExist();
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
      yield* play.type(HtmlLocator.label("Amount (IDR)"), "500000");
      yield* play.type(HtmlLocator.label("Issued on"), "2026-01-15");
      yield* play.click(Locator.attr("id", "submit-invoice-btn"));
      yield* TestHost.settle;
      assert.strictEqual(projectsLog.length, 2);
    }).pipe(Effect.provide(withProjectsLog(api, projectsLog)));
  }
);

it.effect(
  "the invoice date is a plain date field that keeps the typed day",
  () => {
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

      yield* play.type(HtmlLocator.label("Issued on"), "2026-01-15");
      yield* play.click(Locator.attr("id", "submit-invoice-btn"));
      yield* play.expect(Locator.text("Pick the issue date")).toBeAbsent();
      yield* play.expect(Locator.text("Enter the amount")).toExist();
    }).pipe(Effect.provide(makeLayer(api)));
  }
);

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
    yield* play
      .expect(
        Locator.and(
          Locator.attr("role", "alert"),
          Locator.text("Pick a category")
        )
      )
      .toExist();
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

it.effect("the status filter opens and narrows the list", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(InvoicesPage, {
      adding: false,
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Beta Build")).toExist();
    yield* play.keydown(
      HtmlLocator.role("combobox", { name: "Filter by status" }),
      "ArrowDown"
    );
    yield* play.keydown(HtmlLocator.role("listbox"), "ArrowDown");
    yield* play.keydown(HtmlLocator.role("listbox"), "Enter");
    yield* play.expect(Locator.text("Alpha Build")).toExist();
    yield* play.expect(Locator.text("Beta Build")).toBeAbsent();
  }).pipe(
    Effect.provide(
      makeLayer(
        moneyTestApi({
          invoices: [
            waitingInvoice({
              id: "inv-1",
              projectId: "p1",
              supplier: "Alpha Build",
            }),
            invoiceSeed({
              id: "inv-2",
              projectId: "p1",
              status: "approved",
              supplier: "Beta Build",
            }),
          ],
        })
      )
    )
  )
);
