import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as HashMap from "effect/HashMap";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Ref from "effect/Ref";
import type { RpcMessage } from "effect/rpc";
import { RpcClient } from "effect/rpc";

export interface RecoverProtocolOptions {
  readonly onTenantMissing: Effect.Effect<void>;
  readonly onUnauthorized: Effect.Effect<void>;
}

const failedWith = (
  message: RpcMessage.ResponseExitEncoded,
  tag: string
): boolean =>
  Predicate.isTagged("Failure")(message.exit) &&
  Arr.some(
    message.exit.cause,
    (reason) =>
      Predicate.isTagged("Fail")(reason) &&
      Predicate.isTagged(tag)(reason.error)
  );

export const recoverProtocol = Effect.fn("api.recoverProtocol")(
  function* recoverProtocol(options: RecoverProtocolOptions) {
    const protocol = yield* RpcClient.Protocol;

    const sent = yield* Ref.make(
      HashMap.empty<string, RpcMessage.RequestEncoded>()
    );

    const takeSent = (id: string) =>
      Ref.modify(sent, (requests) => [
        HashMap.get(requests, id),
        HashMap.remove(requests, id),
      ]);

    return RpcClient.Protocol.of({
      ...protocol,
      run: (clientId, receive) =>
        protocol.run(clientId, (message) =>
          Effect.gen(function* recover() {
            if (!Predicate.isTagged("Exit")(message)) {
              return yield* receive(message);
            }

            const request = yield* takeSent(String(message.requestId));

            if (failedWith(message, "Unauthorized")) {
              yield* options.onUnauthorized;
            }

            if (
              Option.isSome(request) &&
              failedWith(message, "TenantSelectionRequired")
            ) {
              yield* options.onTenantMissing;

              return yield* protocol
                .send(clientId, request.value)
                .pipe(Effect.catch(() => receive(message)));
            }

            return yield* receive(message);
          })
        ),
      send: (clientId, message, transferables) =>
        Predicate.isTagged("Request")(message)
          ? Ref.update(sent, HashMap.set(String(message.id), message)).pipe(
              Effect.andThen(protocol.send(clientId, message, transferables)),
              Effect.onError(() => takeSent(String(message.id)))
            )
          : protocol.send(clientId, message, transferables),
    });
  }
);
