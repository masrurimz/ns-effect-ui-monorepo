import type { Page } from "playwright-core";

export const waitDashboard = async (page: Page): Promise<void> => {
  await page.locator("#new-task-btn").waitFor({ timeout: 15_000 });
  await page.locator("#telemetry-status").waitFor({ timeout: 15_000 });
  await page.waitForTimeout(400);
};
