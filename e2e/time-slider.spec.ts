import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Real US Census Geocoder and real OldInsuranceMaps tiles. Nothing is mocked.
test("F2: the old map loads, the slider moves through editions, swipe compare works", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  const tileRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().startsWith("https://tiles.oldinsurancemaps.net/"))
      tileRequests.push(r.url());
  });

  await page.goto("/");
  await page.getByLabel("US street address").fill("1 S High St, Columbus, OH 43215");
  await page.getByRole("button", { name: "Travel back" }).click();
  await expect(page.getByRole("heading", { name: "Old map", exact: true })).toBeVisible({
    timeout: 20_000,
  });

  const years = (
    await page
      .getByRole("list", { name: "Edition years" })
      .getByRole("listitem")
      .allTextContents()
  ).map(Number);
  const status = page.getByRole("status").filter({ hasText: "Showing the" });
  await expect(status).toContainText(`Showing the ${years.at(-1)} map`);
  await expect.poll(() => tileRequests.length, { timeout: 20_000 }).toBeGreaterThan(0);

  const slider = page.getByRole("slider", { name: "Edition year" });
  if (years.length > 1) {
    await slider.focus();
    await page.keyboard.press("Home");
    await expect(status).toContainText(`Showing the ${years[0]} map`, { timeout: 1_000 });
    await expect(slider).toHaveAttribute("aria-valuetext", String(years[0]));
  }

  await expect(page.getByText(/alignment error/i)).toBeVisible();

  await page.getByLabel("Swipe compare").check();
  const divider = page.getByRole("slider", { name: /Swipe divider/ });
  await expect(divider).toBeVisible();
  await divider.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(divider).toHaveAttribute("aria-valuenow", "48");

  // MapLibre's worker must load (Turbopack does not bundle it; see maplibre.ts).
  expect(consoleErrors.filter((e) => /worker/i.test(e))).toEqual([]);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
