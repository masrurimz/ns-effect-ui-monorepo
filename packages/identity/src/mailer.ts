import { Config, Context, Effect, Layer, Redacted } from "effect";
import * as Arr from "effect/Array";
import * as nodemailer from "nodemailer";

import { MailError } from "./mail-error.ts";

export interface MailMessage {
  readonly html: string;
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

export interface MailerService {
  readonly send: (message: MailMessage) => Effect.Effect<void, MailError>;
}

const formatMessage = (from: string, message: MailMessage) =>
  Arr.join(
    [
      `From: ${from}`,
      `To: ${message.to}`,
      `Subject: ${message.subject}`,
      "",
      message.text,
      "",
      message.html,
    ],
    "\n"
  );

export class Mailer extends Context.Service<Mailer, MailerService>()(
  "identity/Mailer"
) {
  static readonly layerTest = (sent: MailMessage[]) =>
    Layer.succeed(
      Mailer,
      Mailer.of({
        send: (message) =>
          Effect.sync(() => {
            sent.push(message);
          }),
      })
    );

  static readonly layerFailing = (cause: unknown) =>
    Layer.succeed(
      Mailer,
      Mailer.of({
        send: () => Effect.fail(new MailError({ cause })),
      })
    );

  static readonly layerLog = (from: string) =>
    Layer.succeed(
      Mailer,
      Mailer.of({
        send: (message) => Effect.logInfo(formatMessage(from, message)),
      })
    );

  static readonly layerSmtp = (url: Redacted.Redacted, from: string) =>
    Layer.effect(
      Mailer,
      Effect.acquireRelease(
        Effect.sync(() => nodemailer.createTransport(Redacted.value(url))),
        (transport) =>
          Effect.sync(() => {
            transport.close();
          })
      ).pipe(
        Effect.map((transport) =>
          Mailer.of({
            send: (message) =>
              Effect.tryPromise({
                catch: (cause) => new MailError({ cause }),
                try: () =>
                  transport.sendMail({
                    from,
                    html: message.html,
                    subject: message.subject,
                    text: message.text,
                    to: message.to,
                  }),
              }).pipe(Effect.asVoid),
          })
        )
      )
    );

  static readonly layer = Layer.unwrap(
    Effect.gen(function* buildMailer() {
      const transport = yield* Config.String("MAIL_TRANSPORT").pipe(
        Config.withDefault("")
      );

      if (transport === "log") {
        const from = yield* Config.String("MAIL_FROM").pipe(
          Config.withDefault("noreply@localhost")
        );

        return Mailer.layerLog(from);
      }

      if (transport === "smtp") {
        const url = yield* Config.Redacted("SMTP_URL").pipe(
          Config.withDefault(Redacted.make(""))
        );

        const from = yield* Config.String("MAIL_FROM").pipe(
          Config.withDefault("")
        );

        if (Redacted.value(url) === "" || from === "") {
          return yield* Effect.die(
            new Error(
              "SMTP_URL and MAIL_FROM are required when MAIL_TRANSPORT=smtp"
            )
          );
        }

        return Mailer.layerSmtp(url, from);
      }

      return yield* Effect.die(
        new Error(
          `MAIL_TRANSPORT must be "log" or "smtp", got "${transport}". Refusing to start so mail is never silently dropped or logged in production.`
        )
      );
    })
  );
}
