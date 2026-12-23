import { Mailer } from "@ns-effect-ui/identity";
import { Effect, Layer, Option } from "effect";

export const MailerFromContext = Layer.unwrap(
  Effect.gen(function* findMailer() {
    const found = yield* Effect.serviceOption(Mailer);

    return Option.isSome(found)
      ? Layer.succeed(Mailer, found.value)
      : Mailer.layer;
  })
);
