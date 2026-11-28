import { expect, test } from "@playwright/test";

test("historical scenario reassesses after an unverified simulated report", async ({ page }) => {
  await page.goto("/");
  await page.getByText("CriticalLink humanitarian replay").click();
  await page.getByRole("button", { name: "Load Leinster scenario" }).click();
  await expect(page.getByRole("heading", { name: "EMSR860 Leinster humanitarian replay" })).toBeVisible();
  await page.getByRole("button", { name: "Evaluate baseline" }).click();
  await expect(page.getByRole("heading", { name: /conditional.*Kilkenny/ })).toBeVisible();
  await page.getByRole("button", { name: "Submit simulated restriction" }).click();
  await expect(page.getByText("Unverified synthetic report", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Reassess decision" }).click();
  await expect(page.getByRole("heading", { name: /human review.*Carlow/ })).toBeVisible();
  await expect(page.getByText(/UNVERIFIED_RESTRICTION_REPORTED/)).toBeVisible();
  await expect(page.getByText(/Physical accessibility remains unknown/)).toBeVisible();
});
