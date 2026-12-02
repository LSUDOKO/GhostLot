import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Network edge mocked: /api/v1/history answers with one test reading (this
// server has no Bedrock). Desktop Chromium has no WebXR AR/VR, so this covers
// the fallbacks. Geocoder, sheets and tiles are real.
const P: [number, number] = [-83.000704785988, 39.96216079065];
const d = 0.00012;
const testReading = {
  point: P,
  aiConfigured: true,
  sheets: [
    {
      sheetId: "oim-layer-6155",
      year: 1921,
      title: "t",
      sourceUrl: "https://oldinsurancemaps.net/layer/6155",
      locItemUrl: "https://loc.gov/item/sanborn06656_006",
      cropUrl: "https://tile.loc.gov/x",
      status: "read",
    },
  ],
  uses: [
    {
      sheetId: "oim-layer-6155",
      year: 1921,
      label: "TEST GARAGE",
      category: "auto_repair",
      material: "brick",
      stories: 2,
      confidence: 0.9,
      uncertain: false,
      footprint: [
        [P[0] - d, P[1] - d],
        [P[0] + d, P[1] - d],
        [P[0] + d, P[1] + d],
        [P[0] - d, P[1] + d],
        [P[0] - d, P[1] - d],
      ],
      distanceMeters: 0,
      evidenceCropUrl:
        "https://tile.loc.gov/image-services/iiif/service:gmd:gmd408m:g4084m:g4084cm:g4084cm_g06656192101:06656_01_1921-0021/5339,1098,800,800/!600,600/0/default.jpg",
    },
  ],
};

test("F8/F9 (history API mocked with a test reading): AR and VR fall back without errors; nudge works", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/v1/history?**", (r) =>
    r.fulfill({ contentType: "application/json", body: JSON.stringify(testReading) }),
  );
  await page.goto("/");
  await page.getByLabel("US street address").fill("1 S High St, Columbus, OH 43215");
  await page.getByRole("button", { name: "Travel back" }).click();
  const panel = page.getByRole("region", { name: "Ghost Lens and VR" });
  await expect(panel).toBeVisible({ timeout: 20_000 });

  // F8: no WebXR AR here, so it falls back to the F6 3D view.
  await panel.getByRole("button", { name: "Ghost Lens (AR)" }).click();
  await expect(panel.getByRole("status")).toContainText(
    "Showing the 3D map view instead",
  );
  await expect(page.getByLabel("Show the 1921 buildings in 3D")).toBeChecked();

  // F9: no WebXR VR here, so it opens the 3D preview of the same scene.
  await panel.getByRole("button", { name: "Walk the 1921 block (VR)" }).click();
  const dialog = page.getByRole("dialog", { name: "The 1921 block in 3D" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId("ghost-scene").locator("canvas")).toHaveCount(1, {
    timeout: 10_000,
  });

  // Manual alignment (rotate / offset).
  await dialog.getByRole("button", { name: "Rotate right 5°" }).click();
  await dialog.getByRole("button", { name: "Move north 1 m" }).click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Rotation 5°, offset 0 m east, 1 m north",
  );
  await dialog.getByRole("button", { name: "Reset" }).click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Rotation 0°, offset 0 m east, 0 m north",
  );

  // Ambient sound is captioned.
  await dialog.getByLabel("Ambient sound").check();
  await expect(
    dialog.getByText("Caption: ambient sound, soft wind (no speech)."),
  ).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});
