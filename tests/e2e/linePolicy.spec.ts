/**
 * A5 cross-engine check: the trained line follower's claim (score and
 * claim trace hash over every claimed seed) measured in the browser is
 * exactly the checked-in one made in Node. Chromium always; WebKit when
 * Playwright's WebKit is installed, otherwise skipped (an owner check).
 * Test hooks only; the weights come from the repo, nothing touches the
 * network.
 */
import { readFileSync } from "node:fs";
import { expect, test, webkit, type Page } from "@playwright/test";

const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = Array.from(readFileSync(new URL("model.safetensors", DIR)));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8"));
const claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as { score: number; traceHash: string; seeds: number[] };

async function sameClaim(page: Page): Promise<void> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto("./");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
  const reply = await page.evaluate((req) => window.__paiSim.policyClaim(req), { bytes: weights, format: "safetensors" as const, io, template: "sensor-bot", env: "line", seeds: claim.seeds });
  expect(reply.error).toBeNull();
  expect(reply.laps).toEqual(claim.seeds.map((seed) => ({ seed, lap: "lap", instabilities: 0 })));
  expect(reply.traceHash).toBe(claim.traceHash);
  expect(reply.score).toBe(claim.score);
  expect(errors).toEqual([]);
}

test("Chromium: the line follower reproduces its claim exactly", async ({ page }) => {
  test.setTimeout(120_000);
  await sameClaim(page);
});

test("WebKit: the line follower reproduces its claim exactly", async ({ baseURL }) => {
  test.setTimeout(120_000);
  let browser;
  try {
    browser = await webkit.launch();
  } catch {
    test.skip(true, "Playwright's WebKit isn't installed here (npx playwright install webkit): owner check");
    return;
  }
  try {
    const page = await browser.newPage({ baseURL: baseURL!, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await sameClaim(page);
  } finally {
    await browser.close();
  }
});
