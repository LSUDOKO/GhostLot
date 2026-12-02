import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Real Census Geocoder, sheet index and EPA. Nothing is mocked.
test("F10: the Caretaker's captions narrate only facts on screen", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("US street address").fill("1 S High St, Columbus, OH 43215");
  await page.getByRole("button", { name: "Travel back" }).click();
  const panel = page.getByRole("region", { name: "The Caretaker" });
  await expect(panel).toBeVisible({ timeout: 45_000 });
  const captions = panel.getByRole("list", { name: "Captions" });

  // Editions narrated are exactly the editions listed on screen.
  const years = await page
    .getByRole("list", { name: "Edition years" })
    .getByRole("listitem")
    .allTextContents();
  const first = await captions.getByRole("listitem").first().textContent();
  for (const y of years) expect(first).toContain(y);

  // Without Bedrock the tour says so and claims no historic use.
  await expect(captions).toContainText("will not guess");
  await expect(captions).not.toContainText("the map shows");
  await expect(captions).toContainText("not proof of contamination");

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
