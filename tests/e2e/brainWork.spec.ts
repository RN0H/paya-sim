/**
 * #158 at 390×844 touch, network fully mocked: a shared brain inside every
 * single limit, but too costly for a phone (it thinks on every physics
 * step), is refused before it runs. "Check it on this device" answers in
 * seconds with the reason in plain words (it used to burn a core for 5
 * minutes, then blame the phone with "Didn't finish"), and "Watch it drive
 * itself" says the same instead of dropping the page to a few fps. The cost
 * rule itself is in tests/unit/brainWork.test.ts.
 */
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { TOO_MUCH_WORK } from "../../src/policy/cost";
import type { DenseLayer, Mlp } from "../../src/policy/mlp";
import { writeSafetensors } from "../../src/policy/safetensors";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";
import { settled } from "./settle";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const a5 = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const HF = "https://huggingface.co/paya/heavy-rover/resolve/0123456789abcdef0123456789abcdef01234567";

/** 4 → 256 → 256 → 2 zeros: 67k multiply-adds a thought, fine at 50 Hz, too much 500 times a second. */
function heavyBrain(): Uint8Array {
  const widths = [4, 256, 256, 2];
  const layers: DenseLayer[] = [];
  for (let i = 0; i + 1 < widths.length; i++) {
    const inSize = widths[i]!;
    const outSize = widths[i + 1]!;
    layers.push({ inSize, outSize, weight: new Float64Array(inSize * outSize), bias: new Float64Array(outSize), activation: i + 2 < widths.length ? "tanh" : "linear" });
  }
  const mlp: Mlp = { layers };
  return writeSafetensors(mlp);
}
const weights = Buffer.from(heavyBrain());

function recipe(): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "line",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      // Thinks as often as a link allows: on every physics step (500 times a second on a rover).
      io: { ...io, controlHz: 1000 },
      license: "MIT",
      deterministic: true,
    },
    result: a5,
  };
}

async function mockHub(page: Page): Promise<string[]> {
  const fetched: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    fetched.push(url);
    if (url === `${HF}/model.safetensors`) {
      await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", "access-control-allow-origin": "*" } });
    } else await route.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
  });
  return fetched;
}

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, name).toEqual([]);
}

const bar = (page: Page) => page.getByRole("region", { name: "Remix" });
const status = (page: Page) => bar(page).getByRole("status");

for (const scheme of ["light", "dark"] as const) {
  test.describe(`a brain too costly for a phone (phone, ${scheme})`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme });

    test("is refused at once with the reason, when checked and when watched", async ({ page }) => {
      test.setTimeout(90_000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
      const fetched = await mockHub(page);
      await page.goto(`./#s=${await encodeShare(recipe())}`);
      await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
      expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();

      // Check: an answer in seconds that names the brain, not a 5-minute "didn't finish".
      const t0 = Date.now();
      await bar(page).getByRole("button", { name: "Check it on this device" }).tap();
      await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).verdict, { timeout: 30_000 }).not.toBeNull();
      expect(Date.now() - t0).toBeLessThan(30_000);
      expect((await page.evaluate(() => window.__paiSim.check())).verdict).toMatchObject({ kind: "couldnt-verify", reason: "cant-run" });
      await expect(status(page)).toHaveText(`Couldn't verify on this device: ${TOO_MUCH_WORK}`);
      await expect(bar(page)).not.toContainText("Verified");
      await expect(bar(page)).not.toContainText("Didn't finish");
      expect(fetched).toEqual([`${HF}/model.safetensors`]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: `${SHOTS}/brain-work-phone-check-${scheme}.png` });
      await audit(page, `check verdict, ${scheme}`);

      // Watch: refused before a single thought, with the same words.
      await bar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
      await expect(page.locator(".ui-toast")).toHaveText(TOO_MUCH_WORK);
      const p = await page.evaluate(() => window.__paiSim.policy());
      expect(p.state).toBe("failed");
      expect(p.ticks).toBe(0);
      expect(p.error).toBe(TOO_MUCH_WORK);
      await page.screenshot({ path: `${SHOTS}/brain-work-phone-watch-${scheme}.png` });
      await audit(page, `watch refused, ${scheme}`);
      expect(errors).toEqual([]);
    });
  });
}

test.describe("giving your robot a brain too costly for a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("is refused in the builder, so it never goes into a link", async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
    await page.goto("./?env=line");
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
    const builder = page.getByRole("complementary", { name: "Build your robot" });
    const brain = builder.locator(".brain-panel");
    await page.getByRole("button", { name: "Build", exact: true }).tap();
    const summary = brain.getByText("Give it a brain (trained policy)");
    await summary.scrollIntoViewIfNeeded();
    await summary.tap();
    await brain.locator(".brain-file-input").setInputFiles([
      { name: "heavy.safetensors", mimeType: "application/octet-stream", buffer: weights },
      { name: "io.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...io, controlHz: 1000 })) },
    ]);
    await expect(brain.getByRole("alert")).toHaveText(TOO_MUCH_WORK);
    expect(await page.evaluate(() => window.__paiSim.ownBrain())).toBeNull();
    await page.screenshot({ path: `${SHOTS}/brain-work-phone-attach.png` });
    await audit(page, "attach refused");
    expect(errors).toEqual([]);
  });
});
