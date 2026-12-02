import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Network edge mocked: /api/v1/history answers with one test reading (this
// server has no Bedrock). The footprint is a test input around the geocoded
// lot, not a real map reading. Geocoder, sheets and tiles are real.
const P: [number, number] = [-83.000704785988, 39.96216079065];
const d = 0.00012;
const testReading = {
  point: P,
  aiConfigured: true,
  sheets: [],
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

test("F6 (history API mocked with a test reading): 3D ghosts render, click opens the evidence card", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 850 });
  await page.route("**/api/v1/history?**", (r) =>
    r.fulfill({ contentType: "application/json", body: JSON.stringify(testReading) }),
  );
  await page.goto("/");
  await page.getByLabel("US street address").fill("1 S High St, Columbus, OH 43215");
  await page.getByRole("button", { name: "Travel back" }).click();
  await expect(page.getByRole("heading", { name: "Old map", exact: true })).toBeVisible({
    timeout: 20_000,
  });
  const toggle = page.getByLabel("Show the 1921 buildings in 3D");
  await expect(toggle).toBeEnabled();
  await toggle.check();
  await expect(page.getByText("1 buildings read from the 1921 map")).toBeVisible();

  // Frame rate while the hazard pulse animates (headless software GL: a floor, not the laptop target).
  await page.waitForTimeout(2500);
  const fps = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        let n = 0;
        const t0 = performance.now();
        const step = () => {
          n++;
          if (performance.now() - t0 < 2000) requestAnimationFrame(step);
          else done(n / 2);
        };
        requestAnimationFrame(step);
      }),
  );
  console.log(`F6 fps (headless): ${fps.toFixed(1)}`);
  // The 30 fps target is for a mid-range laptop GPU. Headless software GL under parallel
  // load measured 6.5-35.5 fps, so this only checks that the render loop is alive.
  expect(fps).toBeGreaterThan(1);

  const box = (await page.getByTestId("map").boundingBox())!;
  const card = page.getByRole("dialog", { name: /TEST GARAGE/ });
  // Under parallel load the extrusion can render after the first click; click until it opens.
  await expect(async () => {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(card).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect(card.getByRole("img")).toHaveAttribute("src", /tile\.loc\.gov/);
  await expect(card).toContainText("Historically used for: garage or auto repair");

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
});
