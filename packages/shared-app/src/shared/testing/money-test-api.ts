import { AlertsRpc, FilesRpc, MoneyRpc } from "@ns-effect-ui/contracts";
import type {
  FileSummary,
  InvoiceSummary,
  MoneySummary,
} from "@ns-effect-ui/domain";
import { ApprovalPending, Forbidden, NotFound } from "@ns-effect-ui/domain";
import { DateTime, Effect, Layer, Ref } from "effect";
import * as Arr from "effect/Array";
import { FetchHttpClient } from "effect/http";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import { RpcServer } from "effect/rpc";
import * as Str from "effect/String";

import { ApiBaseUrl } from "../api/api-base-url.ts";
import { ApiClient } from "../api/api-client.ts";
import { TokenStore } from "../auth/token-store.ts";
import { testApiHttp } from "./test-api.ts";

export interface InvoiceSeed extends InvoiceSummary {
  readonly projectId: string;
}

export interface FileSeed extends FileSummary {
  readonly projectId: string;
  readonly bytes: Uint8Array;
}

export const invoiceSeed = (
  overrides: Partial<InvoiceSeed> & {
    readonly id: string;
    readonly projectId: string;
  }
): InvoiceSeed => ({
  amount: 12_400_000,
  canDecide: false,
  category: "materials",
  decidedAt: null,
  decidedBy: null,
  issuedOn: "2026-12-01",
  status: "waiting",
  supplier: "Toko Bangunan Jaya",
  ...overrides,
});

export const fileSeed = (
  overrides: Partial<FileSeed> & {
    readonly id: string;
    readonly name: string;
    readonly projectId: string;
  }
): FileSeed => ({
  bytes: new Uint8Array([0x61, 0x62, 0x63]),
  canDelete: true,
  createdAt: DateTime.makeUnsafe("2026-12-01T09:00:00Z"),
  mime: "application/pdf",
  ownerId: "test-user",
  size: 3,
  ...overrides,
});

interface MoneyTestCalls {
  alerts: number;
  decide: number;
  releaseUpload: (() => void) | undefined;
  upload: number;
}

interface FailState {
  files: number;
  invoices: number;
  summary: number;
  upload: number;
}

const failNext = (state: FailState, key: keyof FailState): boolean => {
  if (state[key] <= 0) {
    return false;
  }

  state[key] -= 1;

  return true;
};

export interface MoneyTestApiInput {
  readonly budget?: number | null;
  readonly canCreateInvoice?: boolean;
  readonly failDecideMessage?: string;
  readonly failFilesTimes?: number;
  readonly failInvoicesTimes?: number;
  readonly failSummaryTimes?: number;
  readonly failUploadTimes?: number;
  readonly files?: readonly FileSeed[];
  readonly forbidden?: boolean;
  readonly holdFiles?: boolean;
  readonly holdInvoices?: boolean;
  readonly holdSummary?: boolean;
  readonly holdUpload?: boolean;
  readonly invoices?: readonly InvoiceSeed[];
}

const forbiddenFailure = () =>
  new Forbidden({
    decisionId: "deny",
    message: "You cannot see this project's money or files.",
    rules: ["money", "files"],
  });

export const summaryFor = (
  projectId: string,
  rows: readonly {
    readonly projectId: string;
    readonly invoice: InvoiceSummary;
  }[],
  budget: number | null,
  canCreateInvoice: boolean
): MoneySummary => {
  const invoices = Arr.map(
    Arr.filter(rows, (row) => row.projectId === projectId),
    (row) => row.invoice
  );

  const approved = Arr.filter(
    invoices,
    (invoice) => invoice.status === "approved"
  );

  const waiting = Arr.filter(
    invoices,
    (invoice) => invoice.status === "waiting"
  );

  const spent = Arr.reduce(approved, 0, (sum, invoice) => sum + invoice.amount);

  const waitingTotal = Arr.reduce(
    waiting,
    0,
    (sum, invoice) => sum + invoice.amount
  );

  const months = new Map<
    string,
    {
      readonly labour: number;
      readonly materials: number;
      readonly month: string;
    }
  >();

  const suppliers = new Map<string, number>();

  for (const invoice of approved) {
    const month = Str.slice(0, 7)(invoice.issuedOn);

    const current = months.get(month) ?? {
      labour: 0,
      materials: 0,
      month,
    };

    months.set(
      month,
      invoice.category === "materials"
        ? { ...current, materials: current.materials + invoice.amount }
        : { ...current, labour: current.labour + invoice.amount }
    );
    suppliers.set(
      invoice.supplier,
      (suppliers.get(invoice.supplier) ?? 0) + invoice.amount
    );
  }

  return {
    budget,
    byMonth: [...months.values()],
    bySupplier: Array.from(suppliers, ([supplier, amount]) => ({
      amount,
      supplier,
    })),
    canCreateInvoice,
    left: budget === null ? null : budget - spent,
    spent,
    waiting: waitingTotal,
  };
};

export interface MoneyTestApi {
  readonly calls: MoneyTestCalls;
  readonly layer: Layer.Layer<never>;
}

export const moneyTestApi = (input: MoneyTestApiInput = {}): MoneyTestApi => {
  const calls: MoneyTestCalls = {
    alerts: 0,
    decide: 0,
    releaseUpload: undefined,
    upload: 0,
  };

  const failState: FailState = {
    files: input.failFilesTimes ?? 0,
    invoices: input.failInvoicesTimes ?? 0,
    summary: input.failSummaryTimes ?? 0,
    upload: input.failUploadTimes ?? 0,
  };

  const layer = testApiHttp({
    failRpcRequest: (body: string): boolean => {
      if (Str.includes('"tag":"money.summary"')(body)) {
        return failNext(failState, "summary");
      }

      if (Str.includes('"tag":"invoices.list"')(body)) {
        return failNext(failState, "invoices");
      }

      if (Str.includes('"tag":"files.list"')(body)) {
        return failNext(failState, "files");
      }

      if (Str.includes('"tag":"files.upload"')(body)) {
        const failed = failNext(failState, "upload");

        if (failed) {
          calls.upload += 1;
        }

        return failed;
      }

      return false;
    },
    rpc: RpcServer.layerHttp({
      group: MoneyRpc.merge(FilesRpc, AlertsRpc),
      path: "/rpc",
      protocol: "http",
    }).pipe(
      Layer.provide(
        AlertsRpc.toLayer(
          Effect.succeed({
            "alerts.get": () =>
              Effect.sync(() => {
                calls.alerts += 1;

                return {
                  counts: { invoices: 0, invites: 0, openTasks: 0 },
                  items: [],
                  prefs: { invoices: true, invites: true, tasksDue: true },
                };
              }),
            "alerts.setPrefs": () =>
              Effect.succeed({ invoices: true, invites: true, tasksDue: true }),
          })
        )
      ),
      Layer.provide(
        MoneyRpc.toLayer(
          Effect.gen(function* buildMoney() {
            const invoices = yield* Ref.make(
              Arr.map(input.invoices ?? [], (row) => ({
                invoice: {
                  amount: row.amount,
                  canDecide: row.canDecide,
                  category: row.category,
                  decidedAt: row.decidedAt,
                  decidedBy: row.decidedBy,
                  id: row.id,
                  issuedOn: row.issuedOn,
                  status: row.status,
                  supplier: row.supplier,
                },
                projectId: row.projectId,
              }))
            );

            const nextInvoice = yield* Ref.make(1);

            return {
              "invoices.create": (payload) =>
                Effect.gen(function* create() {
                  if (input.forbidden === true) {
                    return yield* forbiddenFailure();
                  }

                  const id = yield* Ref.getAndUpdate(
                    nextInvoice,
                    Num.increment
                  );

                  const created: InvoiceSummary = {
                    amount: payload.amount,
                    canDecide: false,
                    category: payload.category,
                    decidedAt: null,
                    decidedBy: null,
                    id: `new-invoice-${id}`,
                    issuedOn: payload.issuedOn,
                    status: "waiting",
                    supplier: payload.supplier,
                  };

                  yield* Ref.update(invoices, (current) =>
                    Arr.append(current, {
                      invoice: created,
                      projectId: payload.projectId,
                    })
                  );

                  return created;
                }),
              "invoices.decide": ({ decision, id }) =>
                Effect.gen(function* decide() {
                  calls.decide += 1;

                  if (input.forbidden === true) {
                    return yield* forbiddenFailure();
                  }

                  if (input.failDecideMessage !== undefined) {
                    return yield* new ApprovalPending({
                      approvalId: "approval-1",
                      message: input.failDecideMessage,
                    });
                  }

                  const current = yield* Ref.get(invoices);

                  const found = Arr.findFirst(
                    current,
                    (row) => row.invoice.id === id
                  );

                  if (Option.isNone(found)) {
                    return yield* new NotFound({
                      id,
                      resourceType: "Invoice",
                    });
                  }

                  if (found.value.invoice.status !== "waiting") {
                    return yield* new ApprovalPending({
                      approvalId: "approval-1",
                      message: "That invoice was already decided.",
                    });
                  }

                  const decidedAt = yield* DateTime.now;

                  yield* Ref.update(invoices, (rows) =>
                    Arr.map(rows, (row) =>
                      row.invoice.id === id
                        ? {
                            ...row,
                            invoice: {
                              ...row.invoice,
                              canDecide: false,
                              decidedAt,
                              decidedBy: "test-user",
                              status: decision,
                            },
                          }
                        : row
                    )
                  );

                  return true;
                }),
              "invoices.list": ({ projectId }) =>
                Effect.gen(function* listInvoices() {
                  if (input.forbidden === true) {
                    return yield* forbiddenFailure();
                  }

                  if (input.holdInvoices === true) {
                    return yield* Effect.never;
                  }

                  const rows = yield* Ref.get(invoices);

                  return Arr.map(
                    Arr.filter(rows, (row) => row.projectId === projectId),
                    (row) => row.invoice
                  );
                }),
              "money.summary": ({ projectId }) =>
                Effect.gen(function* summary() {
                  if (input.forbidden === true) {
                    return yield* forbiddenFailure();
                  }

                  if (input.holdSummary === true) {
                    return yield* Effect.never;
                  }

                  return summaryFor(
                    projectId,
                    yield* Ref.get(invoices),
                    input.budget ?? null,
                    input.canCreateInvoice === true
                  );
                }),
            };
          })
        )
      ),
      Layer.provide(
        FilesRpc.toLayer(
          Effect.gen(function* buildFiles() {
            const files = yield* Ref.make(input.files ?? []);
            const nextFile = yield* Ref.make(1);

            return {
              "files.delete": ({ id }) =>
                Effect.gen(function* remove() {
                  if (input.forbidden === true) {
                    return yield* forbiddenFailure();
                  }

                  const current = yield* Ref.get(files);

                  if (!Arr.some(current, (file) => file.id === id)) {
                    return yield* new NotFound({ id, resourceType: "File" });
                  }

                  yield* Ref.update(
                    files,
                    Arr.filter((file) => file.id !== id)
                  );

                  return true;
                }),
              "files.download": ({ id }) =>
                Effect.gen(function* download() {
                  if (input.forbidden === true) {
                    return yield* forbiddenFailure();
                  }

                  const current = yield* Ref.get(files);

                  const found = Arr.findFirst(
                    current,
                    (file) => file.id === id
                  );

                  if (Option.isNone(found)) {
                    return yield* new NotFound({ id, resourceType: "File" });
                  }

                  return {
                    bytes: found.value.bytes,
                    mime: found.value.mime,
                    name: found.value.name,
                  };
                }),
              "files.list": ({ projectId }) =>
                Effect.gen(function* listFiles() {
                  if (input.forbidden === true) {
                    return yield* forbiddenFailure();
                  }

                  if (input.holdFiles === true) {
                    return yield* Effect.never;
                  }

                  const current = yield* Ref.get(files);

                  return {
                    canUpload: true,
                    files: Arr.map(
                      Arr.filter(
                        current,
                        (file) => file.projectId === projectId
                      ),
                      (file) => ({
                        canDelete: file.canDelete,
                        createdAt: file.createdAt,
                        id: file.id,
                        mime: file.mime,
                        name: file.name,
                        ownerId: file.ownerId,
                        size: file.size,
                      })
                    ),
                  };
                }),
              "files.upload": (payload) =>
                Effect.gen(function* upload() {
                  calls.upload += 1;

                  if (input.forbidden === true) {
                    return yield* forbiddenFailure();
                  }

                  if (input.holdUpload === true) {
                    yield* Effect.callback<undefined>((resume) => {
                      calls.releaseUpload = () => {
                        resume(Effect.undefined);
                      };

                      return Effect.void;
                    });
                  }

                  const id = yield* Ref.getAndUpdate(nextFile, Num.increment);

                  const createdAt = yield* DateTime.now;

                  const summary: FileSummary = {
                    canDelete: true,
                    createdAt,
                    id: `uploaded-${id}`,
                    mime: payload.mime,
                    name: payload.name,
                    ownerId: "test-user",
                    size: payload.bytes.byteLength,
                  };

                  yield* Ref.update(files, (current) =>
                    Arr.append(current, {
                      ...summary,
                      bytes: payload.bytes,
                      projectId: payload.projectId,
                    })
                  );

                  return summary;
                }),
            };
          })
        )
      )
    ),
  });

  return { calls, layer };
};

export const moneyClientLayer = (api: Layer.Layer<never>) =>
  ApiClient.layer.pipe(
    Layer.provideMerge(TokenStore.layerMemory),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(api),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );
