export { AuthClient } from "./auth-client.ts";

export {
  AuthFailure,
  AuthFailureReasonSchema,
  ExpiredCodeReasonSchema,
  InvalidCodeReasonSchema,
  NetworkReasonSchema,
  RateLimitedReasonSchema,
  RejectedReasonSchema,
  TooManyAttemptsReasonSchema,
  UnauthorizedReasonSchema,
} from "./auth-failure.ts";

export type { AuthFailureReason } from "./auth-failure.ts";

export { TokenStore } from "./token-store.ts";

export { CurrentUserQuery } from "./current-user-query.ts";

export { RefreshCurrentUser } from "./refresh-current-user.ts";

export { MIN_PASSWORD_LENGTH, PASSWORD_TOO_SHORT } from "./password.ts";

export { SessionQuery } from "./session.ts";

export { Authenticate } from "./authenticate.ts";

export { AuthLayout } from "./auth-layout.ts";

export { RequestCode } from "./request-code.ts";

export { SetName } from "./set-name.ts";

export { SignInWithCode } from "./sign-in-with-code.ts";

export {
  AuthAddressPill,
  AuthCodeField,
  FocusFirstFieldMount,
  AuthStepPasswordField,
  AuthStepTextField,
  codeRequestErrorText,
  codeVerifyErrorText,
  formatWait,
} from "./auth-step-ui.ts";

export {
  AuthFieldError,
  AuthPasswordField,
  AuthTextField,
  authFailureErrors,
  emailLooksValid,
} from "./auth-ui.ts";

export { SignOut } from "./sign-out.ts";

export type { SessionUser } from "./auth-client.ts";
