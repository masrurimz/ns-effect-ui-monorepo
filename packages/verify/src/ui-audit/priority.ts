import type { Page } from "playwright-core";

export const pickPriority = async (
  page: Page,
  label: string
): Promise<void> => {
  await page.getByLabel("Priority", { exact: true }).click();
  await page
    .getByLabel(`Priority ${label}`, { exact: true })
    .waitFor({ timeout: 15_000 });
  await page.getByLabel(`Priority ${label}`, { exact: true }).click();
  await page
    .getByLabel(`Priority ${label}`, { exact: true })
    .waitFor({ state: "hidden", timeout: 15_000 });
};
