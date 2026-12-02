import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const ADDRESS = "1 S High St, Columbus, OH 43215";

async function lookUp(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByLabel("US street address").fill(ADDRESS);
  await page.getByRole("button", { name: "Travel back" }).click();
  await expect(page.getByRole("heading", { name: "EPA records nearby" })).toBeVisible({
    timeout: 20_000,
  });
}

// Real Census Geocoder and live EPA services. Nothing is mocked.
test("F4: EPA records near the lot show their source links and the UST snapshot date", async ({
  page,
}) => {
  await lookUp(page);
  const section = page.getByRole("region", { name: "EPA records nearby" });
  await expect(section.getByText(/2018-2021 snapshot/)).toBeVisible({ timeout: 45_000 });
  const records = section
    .getByRole("list", { name: "EPA records" })
    .getByRole("listitem");
  const n = await records.count();
  for (let i = 0; i < n; i++) {
    const link = records.nth(i).getByRole("link", { name: "Official EPA source" });
    expect(await link.getAttribute("href")).toMatch(/^https:\/\//);
  }
  // No resident names (data-ethics rule).
  await expect(section).not.toContainText(/\(\w+ RESIDENCE\)/);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

// Network edge mocked: our /api/v1/epa answers 503, as when EPA is down.
test("F4 (EPA API mocked as down): historic results stay, EPA is labelled unavailable", async ({
  page,
}) => {
  await page.route("**/api/v1/epa?**", (r) =>
    r.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"epa_unavailable"}',
    }),
  );
  await lookUp(page);
  await expect(page.getByText(/EPA records: unavailable right now/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Historic maps found" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What the old maps show" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Haunting Score" })).toContainText(
    "Screening tool, not a Phase I ESA or legal advice.",
  );
});
