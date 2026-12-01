import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// These tests call the real US Census Geocoder through our API. Nothing is mocked.

test("F1: a covered Columbus address lists its pre-1931 editions", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("US street address").fill("1 S High St, Columbus, OH 43215");
  await page.getByRole("button", { name: "Travel back" }).click();
  await expect(page.getByRole("heading", { name: "Historic maps found" })).toBeVisible({
    timeout: 20_000,
  });
  const years = page.getByRole("list", { name: "Edition years" }).getByRole("listitem");
  await expect(years.first()).toBeVisible();
  for (const t of await years.allTextContents())
    expect(Number(t)).toBeLessThanOrEqual(1930);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("F1: an address outside coverage shows the no-ghosts state with a nearest link", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByLabel("US street address")
    .fill("601 Lakeside Ave E, Cleveland, OH 44114");
  await page.getByRole("button", { name: "Travel back" }).click();
  await expect(
    page.getByRole("heading", { name: "No ghosts on record here (yet)" }),
  ).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /nearest covered area/ }).click();
  await expect(page.getByRole("heading", { name: "Historic maps found" })).toBeVisible({
    timeout: 20_000,
  });
});
