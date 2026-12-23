import { Exit, Schema } from "effect";
import type { Page } from "playwright-core";

import { recordCheck } from "./shared.ts";

const MailListSchema = Schema.Struct({
  messages: Schema.optional(Schema.Array(Schema.Struct({ ID: Schema.String }))),
});

const MailDetailSchema = Schema.Struct({
  HTML: Schema.String,
  Text: Schema.String,
});

type MailDetail = typeof MailDetailSchema.Type;

const inviteLinkPattern = /https?:\/\/[^\s"'<]+\/invite\?token=[^\s"'<]*/u;

const linkFromMessage = (detail: MailDetail): string | undefined => {
  const haystack = `${detail.Text}\n${detail.HTML}`;
  const match = inviteLinkPattern.exec(haystack);

  if (match === null) {
    return undefined;
  }

  const url = new URL(match[0]);

  return `${url.pathname}${url.search}`;
};

const fetchMessageText = async (
  mailPort: number,
  id: string
): Promise<string> => {
  const detailResponse = await fetch(
    `http://127.0.0.1:${mailPort}/api/v1/message/${id}`
  ).catch(() => null);

  if (detailResponse === null) {
    return "";
  }

  const raw: unknown = await detailResponse.json().catch(() => null);
  const detailExit = Schema.decodeUnknownExit(MailDetailSchema)(raw);

  if (!Exit.isSuccess(detailExit)) {
    return "";
  }

  const link = linkFromMessage(detailExit.value);

  return link === undefined ? "" : `${JSON.stringify(raw)} ${link}`;
};

export const inviteLinkFor = async (
  mailPort: number,
  recipient: string,
  attempts = 0
): Promise<string> => {
  const listResponse = await fetch(
    `http://127.0.0.1:${mailPort}/api/v1/messages`
  ).catch(() => null);

  if (listResponse !== null) {
    const listExit = Schema.decodeUnknownExit(MailListSchema)(
      await listResponse.json().catch(() => ({}))
    );

    if (Exit.isSuccess(listExit)) {
      const entries = listExit.value.messages ?? [];

      const texts = await Promise.all(
        entries.map((entry) => fetchMessageText(mailPort, entry.ID))
      );

      for (const text of texts) {
        if (!text.includes(recipient)) {
          continue;
        }

        const match = inviteLinkPattern.exec(text);

        if (match !== null) {
          const url = new URL(match[0]);

          return `${url.pathname}${url.search}`;
        }
      }
    }
  }

  if (attempts >= 30) {
    throw new Error(`no invite mail for ${recipient} within 15s`);
  }

  await Bun.sleep(500);

  return await inviteLinkFor(mailPort, recipient, attempts + 1);
};

export const checkMembersForm = async (
  page: Page,
  token: string,
  width: number
): Promise<void> => {
  const result = await page.evaluate(() => {
    const input = document.querySelector<HTMLElement>("#invite-email-input");
    const button = document.querySelector<HTMLElement>("#send-invite-btn");

    if (input === null || button === null) {
      return {
        detail: "invite email input or send button missing",
        pass: false,
      };
    }

    const inputHeight = input.getBoundingClientRect().height;
    const buttonHeight = button.getBoundingClientRect().height;
    const pass = inputHeight >= 44 && buttonHeight >= 44;

    return {
      detail: `invite input ${inputHeight.toFixed(1)}px, send button ${buttonHeight.toFixed(1)}px`,
      pass,
    };
  });

  recordCheck(
    `members-form-${token}`,
    width > 430 || result.pass,
    result.pass
      ? "invite form controls meet the 44px tap target"
      : result.detail
  );
};
