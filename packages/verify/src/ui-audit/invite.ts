import type { Page } from "playwright-core";

import { recordCheck } from "./shared.ts";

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
