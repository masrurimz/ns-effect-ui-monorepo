export { AuthClient } from "./auth-client.ts";

export type {
  AuthClientService,
  AuthCredentials,
  SignUpCredentials,
} from "./auth-client.ts";

export {
  AuthFailure,
  AuthFailureReasonSchema,
  NetworkReasonSchema,
  UnauthorizedReasonSchema,
} from "./auth-failure.ts";

export type { AuthFailureReason } from "./auth-failure.ts";

export { decodeStoredToken, TokenStore } from "./token-store.ts";

export type { TokenStoreService } from "./token-store.ts";

export { CurrentUserQuery } from "./current-user-query.ts";

export { MIN_PASSWORD_LENGTH, PASSWORD_TOO_SHORT } from "./password.ts";

export { SessionQuery, SessionUserSchema } from "./session.ts";

export { Authenticate } from "./authenticate.ts";

export {
  AuthFieldError,
  AuthMark,
  AuthPasswordField,
  AuthTextField,
  authFailureErrors,
} from "./auth-ui.ts";

export type {
  AuthFailureErrors,
  AuthMarkVariant,
  AuthPasswordFieldOptions,
  AuthTextFieldOptions,
} from "./auth-ui.ts";

export { SignOut } from "./sign-out.ts";

export type { SessionUser } from "./auth-client.ts";
