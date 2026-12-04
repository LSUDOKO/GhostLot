#!/usr/bin/env node
// Records the README demo media from a running GhostLot: real pages, real maps, nothing mocked.
// Writes WebM videos and PNG screenshots to docs/media/; scripts/demo-gifs.sh turns them into the GIFs and JPEGs the README shows.
//
// Usage: node scripts/record-demo.mjs [baseUrl] [session,...]
//   baseUrl defaults to http://localhost:3000; sessions: website, mobile, vr-quest3, vr-desktop (default all).
import fs from "node:fs/promises";
import path from "node:path";
import { chromium, devices } from "@playwright/test";

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const ONLY = process.argv[3]?.split(",");
const OUT = path.resolve("docs/media");
const RAW = path.join(OUT, "raw");
await fs.mkdir(RAW, { recursive: true });

const browser = await chromium.launch({
  // Software WebGL so the 3D city renders headless; without the automation flag
  // the Quest emulator shows Meta's DevUI overlay.
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--disable-blink-features=AutomationControlled",
  ],
});

/** One recorded session; the video is saved as raw/<name>.webm. */
async function record(name, contextOptions, run) {
  if (ONLY && !ONLY.includes(name)) return;
  const size = contextOptions.viewport;
  const ctx = await browser.newContext({
    ...contextOptions,
    recordVideo: { dir: RAW, size },
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(150_000);
  try {
    await run(page);
  } finally {
    const video = page.video();
    await ctx.close();
    await fs.rename(await video.path(), path.join(RAW, `${name}.webm`));
  }
  console.error(`recorded ${name}`);
}

const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });
const pause = (page, ms) => page.waitForTimeout(ms);

async function searchAddress(page, address) {
  await page.goto(`${BASE}/`);
  await pause(page, 2000);
  await page.getByLabel("US street address").pressSequentially(address, { delay: 40 });
  await page.getByRole("button", { name: "Travel back" }).click();
  await page.getByRole("heading", { name: "Old map", exact: true }).waitFor();
  await pause(page, 6000); // tiles and EPA records load
}

// 1. Website, desktop: address search, old map, edition slider.
await record("website", { viewport: { width: 1280, height: 800 } }, async (page) => {
  await page.goto(`${BASE}/`);
  await pause(page, 1500);
  await shot(page, "website-landing");
  await searchAddress(page, "1 S High St, Columbus, OH 43215");
  await shot(page, "website-results");
  const slider = page.getByRole("slider", { name: "Edition year" });
  await slider.focus();
  await page.keyboard.press("Home");
  await pause(page, 3000);
  await page.keyboard.press("End");
  await pause(page, 3000);
  await shot(page, "website-old-map");
});

// 2. Phone: the same search on an iPhone-sized screen, then the VR page.
await record(
  "mobile",
  { ...devices["iPhone 14"], viewport: { width: 390, height: 844 } },
  async (page) => {
    await searchAddress(page, "1 S High St, Columbus, OH 43215");
    await shot(page, "mobile-results");
    await page.mouse.wheel(0, 900);
    await pause(page, 2500);
    await page.goto(`${BASE}/vr?q=${encodeURIComponent("New Orleans")}`);
    await page
      .getByRole("status")
      .filter({ hasText: /buildings rebuilt/ })
      .waitFor();
    await pause(page, 4000);
    await shot(page, "mobile-vr");
  },
);

// 3. VR in Meta's Quest 3 emulator (IWER): enter VR, look around, walk, snap-turn.
await record("vr-quest3", { viewport: { width: 1280, height: 720 } }, async (page) => {
  await page.goto(`${BASE}/vr?q=${encodeURIComponent("New Orleans")}&emulate=quest3`);
  await page.getByText("Headset ready.").waitFor();
  const scene = page.getByTestId("city-scene");
  await scene.and(page.locator('[data-ready="true"]')).waitFor();
  await pause(page, 2000);
  await shot(page, "vr-desktop-new-orleans");
  await page.getByRole("button", { name: "Enter VR" }).click();
  await page.locator('[data-xr="presenting"]').waitFor();
  await pause(page, 2500);
  await shot(page, "vr-quest3-headset");
  // The viewer starts on a street facing the nearest building. Look around with
  // the headset, step back with the left stick, snap-turn with the right stick
  // and walk down the street.
  await page.evaluate(async () => {
    const d = window.__iwer;
    const c = d.controllers;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const stick = async (hand, x, y, ms) => {
      c[hand].updateAxes("thumbstick", x, y);
      await sleep(ms);
      c[hand].updateAxes("thumbstick", 0, 0);
    };
    for (let i = 0; i <= 50; i++) {
      const yaw = Math.sin((i / 50) * Math.PI * 2) * 0.6;
      d.quaternion.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
      await sleep(80);
    }
    await stick("left", 0, 1, 2500); // step back from the house
    await sleep(500);
    for (let i = 0; i < 3; i++) {
      await stick("right", 1, 0, 300); // 3 x 30 degrees: face along the street
      await sleep(600);
    }
    await stick("left", 0, -1, 4000); // walk the street
    await sleep(500);
    for (let i = 0; i < 6; i++) {
      await stick("right", -1, 0, 300); // turn around
      await sleep(500);
    }
    await stick("left", 0, -1, 3000);
  });
  await pause(page, 1000);
  await shot(page, "vr-quest3-street");
});

// 4. VR page on desktop, street level in a second city.
await record("vr-desktop", { viewport: { width: 1280, height: 800 } }, async (page) => {
  await page.goto(`${BASE}/vr?q=Washington`);
  await page
    .getByRole("status")
    .filter({ hasText: /buildings rebuilt/ })
    .waitFor();
  await pause(page, 2500);
  await shot(page, "vr-desktop-washington");
  await page.getByRole("button", { name: "Street level" }).click();
  await pause(page, 3000);
  await shot(page, "vr-street-level");
  const box = await page.getByTestId("city-scene").boundingBox();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2, { steps: 40 });
  await page.mouse.up();
  await pause(page, 2000);
});

await browser.close();
