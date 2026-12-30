import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

export const SignedTokenHeaders = Schema.Struct({
  "set-auth-token": Schema.RedactedFromValue(Schema.String),
});

const StoredTokenSchema = Schema.NonEmptyString;

export const decodeStoredToken = (
  raw: string | null
): Option.Option<Redacted.Redacted> =>
  Schema.decodeUnknownOption(StoredTokenSchema)(raw).pipe(
    Option.map((value) => Redacted.make(value))
  );

export interface TokenStoreService {
  readonly get: Effect.Effect<Option.Option<Redacted.Redacted>>;
  readonly set: (
    token: Option.Option<Redacted.Redacted>
  ) => Effect.Effect<void>;
  readonly getTenant: Effect.Effect<Option.Option<Redacted.Redacted>>;
  readonly setTenant: (
    tenant: Option.Option<Redacted.Redacted>
  ) => Effect.Effect<void>;
}

export class TokenStore extends Context.Service<
  TokenStore,
  TokenStoreService
>()("shared/TokenStore") {
  static readonly layerTest = (initialTenant?: string, initialToken?: string) =>
    Layer.sync(TokenStore, () => {
      let token: Option.Option<Redacted.Redacted> =
        initialToken === undefined
          ? Option.none()
          : Option.some(Redacted.make(initialToken));

      let tenant: Option.Option<Redacted.Redacted> =
        initialTenant === undefined
          ? Option.none()
          : Option.some(Redacted.make(initialTenant));

      return TokenStore.of({
        get: Effect.sync(() => token),
        getTenant: Effect.sync(() => tenant),
        set: (next) =>
          Effect.sync(() => {
            token = next;
          }),
        setTenant: (next) =>
          Effect.sync(() => {
            tenant = next;
          }),
      });
    });

  static readonly layerMemory = TokenStore.layerTest();
}
