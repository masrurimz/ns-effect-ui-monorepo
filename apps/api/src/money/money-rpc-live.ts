import { MoneyRpc } from "@ns-effect-ui/contracts";
import { Effect } from "effect";

import { subjectRunner } from "../access/request-services.ts";
import {
  createHandler,
  decideHandler,
  listHandler,
  summaryHandler,
} from "./handlers.ts";

export const moneyRpcLive = MoneyRpc.toLayer(
  Effect.gen(function* buildMoneyRpc() {
    const withSubject = yield* subjectRunner;

    return {
      "invoices.create": (payload) => withSubject(createHandler(payload)),
      "invoices.decide": (payload) => withSubject(decideHandler(payload)),
      "invoices.list": (payload) => withSubject(listHandler(payload)),
      "money.summary": (payload) => withSubject(summaryHandler(payload)),
    };
  })
);
