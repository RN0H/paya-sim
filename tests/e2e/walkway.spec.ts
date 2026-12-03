/**
 * A7 part 2: the walkway, a world with a walking score (time to the finish
 * line), and its own steering for claims. At 390×844 touch first, network
 * fully mocked: the brain file is served at a Hugging Face-style address
 * from bytes made here.
 *
 * - `?env=walk` opens it; driving over the finish line succeeds;
 * - a shared brain that reads a steering command goes forward on its own
 *   here (the world's command), so the run you watch is the shared run;
 * - "Check it on this device" verifies a walkway claim (the claim measured
 *   in Node by tests/unit/walkway.test.ts, so the page and Node agree);
 * - axe passes, light and dark, phone and desktop.
 */
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import type { Mlp } from "../../src/policy/mlp";
import { writeSafetensors } from "../../src/policy/safetensors";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ShareState } from "../../src/share/link";
import { currentEngine } from "../../src/share/version";

const SHOTS = "test-results/screenshots";
const HF = "https://huggingface.co/paya/walk-rover/resolve/0123456789abcdef0123456789abcdef01234567";

/** The forward command drives both wheels; nothing else moves it (tests/unit/walkway.test.ts's COMMAND_MLP). */
const MLP: Mlp = { layers: [{ inSize: 1, outSize: 2, weight: Float64Array.from([10, 10]), bias: new Float64Array(2), activation: "linear" }] };
const weights = Buffer.from(writeSafetensors(MLP));

/** Its walkway claim on Scout over the standard starts, as measured in Node (GOLDEN_WALK_CLAIM). */
const CLAIM = { traceHash: "b39734c02b0e49b0818e255b268abcceeb3a224f921569017ce70838c35a78c2", score: 5.728249999999591 };

function recipe(): ShareState {
  const robot = templateSpec("scout");
  return {
    v: 2,
    robot,
    env: "walk",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io: { observation: [{ source: "command", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 },
      license: "MIT",
      deterministic: true,
    },
    result: { ...CLAIM, seeds: [0, 1, 2, 3, 4, 5, 6, 7], engine: currentEngine() },
  };
}

async function mockHub(page: Page): Promise<void> {
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const cors = { "access-control-allow-origin": "*" };
    if (route.request().url() === `${HF}/model.safetensors`) await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", ...cors } });
    else await route.fulfill({ status: 404, body: "", headers: cors });
  });
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

async function audit(page: Page, name: string): Promise<void> {
  // Colours fade between light and dark (--motion-fast); audit the settled page, not mid-fade (#116).
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, name).toEqual([]);
}

const banner = (page: Page) => page.locator("#goal");
const bar = (page: Page) => page.getByRole("region", { name: "Remix" });
const pos = (page: Page) => page.evaluate(() => window.__paiSim.bodyPos("rover"));
const time = (page: Page) => page.evaluate(() => window.__paiSim.time());

async function simWait(page: Page, seconds: number): Promise<void> {
  const t0 = await time(page);
  await expect.poll(() => time(page), { timeout: 60_000 }).toBeGreaterThan(t0 + seconds);
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the walkway: drive over the finish line", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await open(page, "./?env=walk");
    expect(await page.evaluate(() => window.__paiSim.env())).toBe("walk");
    await expect(page.getByRole("combobox", { name: "Environment" })).toHaveValue("walk");
    await expect(banner(page)).toContainText("Walkway:");
    await expect(banner(page)).toContainText("Get to the finish line, 3 m ahead, without falling over or leaving the walkway.");
    await page.screenshot({ path: `${SHOTS}/walkway-phone.png` });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await audit(page, `walkway, ${scheme}`);
    }
    await page.emulateMedia({ colorScheme: "light" });

    const up = page.locator("#drive-pad [data-key='arrowup']");
    await up.dispatchEvent("pointerdown");
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.goal()))?.state, { timeout: 90_000 }).toBe("success");
    await up.dispatchEvent("pointerup");
    await expect(banner(page)).toContainText("Over the finish line!");
    expect((await pos(page))[0]).toBeGreaterThanOrEqual(3);
    await page.screenshot({ path: `${SHOTS}/walkway-phone-finished.png` });
    await audit(page, "walkway finished");
    expect(errors).toEqual([]);
  });

  test("a shared brain that reads a steering command walks forward on its own, and its claim verifies here", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await mockHub(page);
    await open(page, `./#s=${await encodeShare(recipe())}`);
    expect(await page.evaluate(() => window.__paiSim.env())).toBe("walk");
    await expect(bar(page)).toContainText("Average time to the finish line: 5.73 s over 8 runs");

    // Watch: nobody touches the pad, and it goes forward (the world's command, as in the claim).
    await bar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.policy())).state, { timeout: 30_000 }).toBe("running");
    const start = await pos(page);
    await simWait(page, 1.5);
    const later = await pos(page);
    expect(later[0] - start[0]).toBeGreaterThan(0.3);
    await page.screenshot({ path: `${SHOTS}/walkway-phone-watch.png` });
    // Once the person steers, the pad is theirs: tap back, let go, and it stops (no snapping to full speed).
    const down = page.locator("#drive-pad [data-key='arrowdown']");
    await down.dispatchEvent("pointerdown");
    await simWait(page, 0.3);
    await down.dispatchEvent("pointerup");
    await simWait(page, 0.5);
    const a = await pos(page);
    await simWait(page, 1);
    const b = await pos(page);
    expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThan(0.02);
    await bar(page).getByRole("button", { name: "Stop watching" }).tap();

    // Check it on this device: the page measures exactly what Node measured.
    await bar(page).getByRole("button", { name: "Check it on this device" }).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).verdict, { timeout: 180_000 }).not.toBeNull();
    expect((await page.evaluate(() => window.__paiSim.check())).verdict?.kind).toBe("verified");
    await expect(bar(page).locator(".remix-check")).toHaveText("Verified on this device: average time to the finish line 5.73 s over 8 runs, exactly as claimed.");
    await page.screenshot({ path: `${SHOTS}/walkway-phone-verified.png` });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await audit(page, `walkway claim verified, ${scheme}`);
    }
    expect(errors).toEqual([]);
  });
});

test.describe("on a desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the walkway with the keyboard", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await open(page, "./?env=walk");
    await expect(banner(page)).toContainText("Walkway:");
    await page.locator("canvas").first().focus().catch(() => undefined);
    await page.keyboard.down("ArrowUp");
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.goal()))?.state, { timeout: 90_000 }).toBe("success");
    await page.keyboard.up("ArrowUp");
    await page.screenshot({ path: `${SHOTS}/walkway-desktop.png` });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await audit(page, `desktop walkway, ${scheme}`);
    }
    expect(errors).toEqual([]);
  });
});
