/**
 * A7 part 4: the G1 humanoid's physics, and a brain driving it, give the
 * same bits in the browser as in Node (ground rule 5), so a humanoid claim
 * can be checked on a phone once there's a brain for it. WebKit runs when
 * Playwright's WebKit is installed, otherwise that case is skipped and stays
 * an owner check. Test hooks only; nothing touches the network.
 */
import { expect, test, webkit, type Page } from "@playwright/test";
import { loadEngine } from "../../src/physics/engine";
import { humanoidCheck } from "../../src/policy/humanoidTrial";

const SECONDS = 2;

async function check(page: Page): Promise<void> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto("./");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
  const want = humanoidCheck(await loadEngine(), SECONDS);
  expect(want.instabilities).toBe(0);
  expect(want.trial?.fellAt).not.toBeNull(); // a brain that only holds the pose falls: the run has real motion in it
  const got = await page.evaluate((s) => window.__paiSim.humanoidCheck(s), SECONDS);
  // Bit for bit: the hash covers every number of the state; toEqual on doubles compares exact values.
  expect(got).toEqual(want);
  expect(errors).toEqual([]);
}

test("Chromium: the G1 humanoid's physics and brain path match Node bit for bit", async ({ page }) => {
  await check(page);
});

test("WebKit: the G1 humanoid's physics and brain path match Node bit for bit", async ({ baseURL }) => {
  let browser;
  try {
    browser = await webkit.launch();
  } catch {
    test.skip(true, "Playwright's WebKit isn't installed here (npx playwright install webkit): owner check");
    return;
  }
  try {
    const page = await browser.newPage({ baseURL: baseURL!, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await check(page);
  } finally {
    await browser.close();
  }
});
