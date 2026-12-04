/**
 * Meta's Immersive Web Emulation Runtime (IWER): an emulated Quest 3 headset
 * and controllers in a normal desktop browser, with Meta's DevUI overlay. Only
 * loaded when the page is opened with `?emulate=quest3`, so a real headset
 * browser keeps its native WebXR.
 */
let installing: Promise<boolean> | null = null;

export function maybeInstallQuestEmulator(): Promise<boolean> {
  // Once per page: React dev mode runs effects twice.
  installing ??= install();
  return installing;
}

async function install(): Promise<boolean> {
  if (new URLSearchParams(window.location.search).get("emulate") !== "quest3")
    return false;
  const { XRDevice, metaQuest3 } = await import("iwer");
  const device = new XRDevice(metaQuest3);
  // Desktop Chrome exposes a native navigator.xr with no headset; the user asked
  // for the emulator, so replace it.
  device.installRuntime({ forceInstall: true });
  // Tests drive the emulated controllers through this handle.
  (window as unknown as { __iwer?: unknown }).__iwer = device;
  if (!navigator.webdriver) {
    const { DevUI } = await import("@iwer/devui");
    new DevUI(device);
  }
  return true;
}
