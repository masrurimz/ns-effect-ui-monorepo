import { describe, expect, it } from "@effect/vitest";
import { Mailer } from "@ns-effect-ui/identity";
import type { MailMessage } from "@ns-effect-ui/identity";
import { ConfigProvider, Effect, Exit, Layer } from "effect";

const buildWith = (env: Record<string, string>) =>
  Layer.build(Mailer.layer).pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown(env)
    ),
    Effect.exit
  );

describe("Mailer config", () => {
  it.effect("refuses to start without MAIL_TRANSPORT", () =>
    Effect.gen(function* missingTransport() {
      const exit = yield* buildWith({});

      expect(Exit.isFailure(exit)).toBe(true);

      const rendered = String(exit);

      expect(rendered).toContain("MAIL_TRANSPORT");
      expect(rendered).toContain('"log" or "smtp"');
    })
  );

  it.effect("refuses an unknown MAIL_TRANSPORT", () =>
    Effect.gen(function* unknownTransport() {
      const exit = yield* buildWith({ MAIL_TRANSPORT: "pigeon" });

      expect(Exit.isFailure(exit)).toBe(true);
      expect(String(exit)).toContain("MAIL_TRANSPORT");
    })
  );

  it.effect("refuses smtp without SMTP_URL and MAIL_FROM", () =>
    Effect.gen(function* incompleteSmtp() {
      const exit = yield* buildWith({ MAIL_TRANSPORT: "smtp" });

      expect(Exit.isFailure(exit)).toBe(true);
      expect(String(exit)).toContain("SMTP_URL");
    })
  );

  it.effect("captures mail in the test layer", () =>
    Effect.gen(function* testLayer() {
      const sent: MailMessage[] = [];

      yield* Effect.gen(function* sendOne() {
        const mailer = yield* Mailer;

        yield* mailer.send({
          html: "<p>hi</p>",
          subject: "Hi",
          text: "hi",
          to: "a@example.com",
        });
      }).pipe(Effect.provide(Mailer.layerTest(sent)));

      expect(sent).toEqual([
        {
          html: "<p>hi</p>",
          subject: "Hi",
          text: "hi",
          to: "a@example.com",
        },
      ]);
    })
  );
});
