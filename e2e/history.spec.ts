import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Real Census Geocoder and real Library of Congress IIIF crops. Nothing is mocked.
// This server has no Bedrock configuration, so the panel must make no claims.
test("F3: without Bedrock the panel shows the real map crops and no claims", async ({
  page,
}) => {
  test.skip(
    !!process.env.BEDROCK_MODEL_ID,
    "Bedrock is configured; this covers the unconfigured path",
  );
  await page.goto("/");
  await page.getByLabel("US street address").fill("1 S High St, Columbus, OH 43215");
  await page.getByRole("button", { name: "Travel back" }).click();
  await expect(page.getByRole("heading", { name: "What the old maps show" })).toBeVisible(
    {
      timeout: 20_000,
    },
  );
  await expect(page.getByText(/not set up on this server/)).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole("list", { name: "Historic uses" })).toHaveCount(0);

  const crops = page.getByRole("list", { name: "Map crops" }).getByRole("img");
  await expect(crops.first()).toBeVisible();
  for (const img of await crops.all()) {
    expect(await img.getAttribute("src")).toMatch(
      /^https:\/\/tile\.loc\.gov\/image-services\/iiif\//,
    );
    await expect
      .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth), {
        timeout: 30_000,
      })
      .toBeGreaterThan(0);
  }

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
