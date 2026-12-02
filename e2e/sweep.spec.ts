import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";

// Real Census Geocoder, OpenStreetMap Overpass and EPA. Nothing is mocked.
test("F7: sweep the area in view, rank places with sources, export CSV", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1400, height: 850 });
  await page.goto("/");
  await page.getByLabel("US street address").fill("1 S High St, Columbus, OH 43215");
  await page.getByRole("button", { name: "Travel back" }).click();
  await expect(page.getByRole("heading", { name: "Historic maps found" })).toBeVisible({
    timeout: 20_000,
  });
  // Let the fly-to finish so the sweep uses the lot's neighbourhood.
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Sweep the area in view" }).click();
  const section = page.getByRole("region", { name: "Haunted schools and playgrounds" });
  // Overpass (public instance) can take ~40 s to answer.
  const found = section.getByText(/places? found/);
  const busy = section.getByText(/busy right now/);
  await expect(found.or(busy)).toBeVisible({ timeout: 100_000 });
  // The public Overpass instance has outages (HTTP 502 in CI on 2026-12-02). Then the
  // outage message is the behaviour under test and the rest is skipped, not passed.
  test.skip(
    await busy.isVisible(),
    "OpenStreetMap Overpass was unavailable; the app showed its busy message.",
  );

  const items = section
    .getByRole("list", { name: "Sweep results" })
    .getByRole("listitem");
  const n = await items.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < Math.min(n, 5); i++) {
    const link = items.nth(i).getByRole("link", { name: "OpenStreetMap source" });
    await expect(link).toHaveAttribute(
      "href",
      /^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/\d+$/,
    );
  }

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    section.getByRole("button", { name: "Export CSV" }).click(),
  ]);
  const csv = await readFile((await download.path())!, "utf8");
  expect(csv.split("\n")[0]).toContain("haunting_score");
  expect(csv).toContain("openstreetmap.org");
  expect(csv).toContain("Screening tool, not a Phase I ESA or legal advice.");

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
