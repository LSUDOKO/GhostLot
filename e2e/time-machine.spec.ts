import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Real sheet index and OldInsuranceMaps tiles. "Columbus" resolves from the
// local index, so no geocoder call. Meta's IWER emulator stands in for a Quest 3.

// Software WebGL plus real tile fetches: a rebuild can take most of a minute.
test.setTimeout(150_000);

test("time machine rebuilds 1921 Columbus and labels it as a reconstruction", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/vr?q=Columbus");
  await expect(page.getByRole("status")).toContainText(/\d+ buildings rebuilt/, {
    timeout: 120_000,
  });
  await expect(page.getByTestId("city-scene")).toHaveAttribute("data-ready", "true");
  await expect(page.getByRole("note")).toContainText("Not a photograph");
  await page.getByRole("button", { name: "Street level" }).click();
  await expect(page.getByRole("button", { name: "Bird's-eye view" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const results = await new AxeBuilder({ page })
    .exclude("[data-testid=city-scene]")
    .analyze();
  expect(results.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test("a place with no old maps says so and lists the covered ones", async ({ page }) => {
  await page.goto("/vr?q=Columbus");
  await expect(page.getByRole("status")).toContainText(/buildings rebuilt/, {
    timeout: 120_000,
  });
  await page.getByLabel("City or US street address").fill("Atlantis");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page.getByRole("status")).toContainText('"Atlantis" is not mapped yet');
  await expect(page.getByRole("status")).toContainText("Columbus");
});

test("enters immersive VR in Meta's Quest 3 emulator", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/vr?q=Columbus&emulate=quest3");
  await expect(page.getByText("Headset ready.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("city-scene")).toHaveAttribute("data-ready", "true", {
    timeout: 120_000,
  });
  await page.getByRole("button", { name: "Enter VR" }).click();
  await expect(page.getByTestId("city-scene")).toHaveAttribute("data-xr", "presenting");
  expect(errors).toEqual([]);
});

test("a point in an unmapped city (Anchorage) is not swapped for a block hundreds of km away", async ({
  page,
}) => {
  await page.goto("/vr?q=61.2176, -149.8936");
  await expect(page.getByRole("status")).toContainText("No old maps cover", {
    timeout: 60_000,
  });
  await expect(page.getByRole("status")).not.toContainText("buildings rebuilt");
});
