import type {
  ApprovalPending,
  AuthBackendError,
  Forbidden,
  NotFound,
  TenantSelectionRequired,
  Unauthorized,
} from "@ns-effect-ui/domain";
import * as Match from "effect/Match";
import type { UiRpc } from "effect/ui";

export type MoneyActionFailure =
  | ApprovalPending
  | AuthBackendError
  | Forbidden
  | NotFound
  | TenantSelectionRequired
  | Unauthorized
  | UiRpc.UiRpcError;

export const decisionErrorText = (error: MoneyActionFailure): string =>
  Match.value(error).pipe(
    Match.tag("ApprovalPending", (pending) =>
      pending.message === ""
        ? "That invoice needs approval first. Try again later."
        : pending.message
    ),
    Match.tag(
      "Forbidden",
      () => "You cannot decide invoices for this project."
    ),
    Match.tag(
      "NotFound",
      () => "That invoice no longer exists. Refresh and check its status."
    ),
    Match.tag(
      "TenantSelectionRequired",
      () => "Choose a workspace first, then try again."
    ),
    Match.orElse(() => "Could not decide that invoice. Try again.")
  );

export const invoiceCreateErrorText = (error: MoneyActionFailure): string =>
  Match.value(error).pipe(
    Match.tag("ApprovalPending", (pending) =>
      pending.message === ""
        ? "This invoice needs approval first. Try again later."
        : pending.message
    ),
    Match.tag("Forbidden", () => "You cannot add invoices to this project."),
    Match.tag(
      "NotFound",
      () => "That project no longer exists. Refresh and check its status."
    ),
    Match.tag(
      "TenantSelectionRequired",
      () => "Choose a workspace first, then try again."
    ),
    Match.orElse(
      () => "Could not add the invoice. Check the details and try again."
    )
  );
