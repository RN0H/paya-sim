/**
 * Critic #95 at 390×844 touch, network fully mocked: a link whose claim
 * repeats one lucky start ([7×8]) or lists only the starts that worked
 * ([6, 7]) is never "Verified on this device". The claims are honest
 * measurements of the A5 brain over those seeds (made in this page with the
 * test hook), so they'd reproduce exactly. The score isn't headlined, there's
 * no "Check it on this device" to tap, the bar says plainly why, and
 * nothing is downloaded. (The verdict logic itself, including a claim that
 * also names another version, is in tests/unit/standardSeeds.test.ts.)
 * The honest A5 claim over the standard starts is in checkOnDevice.spec.ts.
 */
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(new URL("model.safetensors", DIR));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const a5 = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";
const HEADLINE = "This recipe claims a score, but it wasn't measured from the world's standard starting spots, so it can't be checked.";

function recipe(result: ClaimedResult): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "line",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io,
      license: "MIT",
      deterministic: true,
    },
    result,
  };
}

/** Serve Hugging Face from the fixture; record every off-site request. */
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

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

/** Measure the A5 brain over `seeds` in this page, exactly as a sharer could. */
async function honestClaim(page: Page, seeds: number[]): Promise<ClaimedResult> {
  const reply = await page.evaluate((req) => window.__paiSim.policyClaim(req), {
    bytes: Array.from(weights),
    format: "safetensors" as const,
    io,
    template: "sensor-bot",
    env: "line",
    seeds,
  });
  expect(reply.error).toBeNull();
  expect(reply.score).not.toBeNull();
  return { score: reply.score!, traceHash: reply.traceHash, seeds, engine: a5.engine };
}

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, name).toEqual([]);
}

const bar = (page: Page) => page.getByRole("region", { name: "Remix" });
const status = (page: Page) => bar(page).getByRole("status");
const check = (page: Page) => page.evaluate(() => window.__paiSim.check());

test.describe("claims not from the standard starts (phone)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const [name, seeds] of [
    ["one lucky start repeated eight times", [7, 7, 7, 7, 7, 7, 7, 7]],
    ["only the starts that worked", [6, 7]],
  ] as const) {
    test(`${name} is never verified`, async ({ page }) => {
      test.setTimeout(150_000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
      const fetched = await mockHub(page);
      await page.goto("./");
      await ready(page);
      const claim = await honestClaim(page, [...seeds]);

      await page.goto("about:blank");
      await page.goto(`./#s=${await encodeShare(recipe(claim))}`);
      await ready(page);
      // The lucky score isn't headlined, and there's nothing to check: the bar says why, in plain words.
      await expect(status(page)).toHaveText(HEADLINE);
      await expect(bar(page)).not.toContainText("Verified");
      // (The sharer's own numbers stay behind Details, under "The sharer says".)
      await expect(bar(page).getByText(/over \d+ runs?/)).toBeHidden();
      await expect(bar(page).getByRole("button", { name: "Check it on this device" })).toHaveCount(0);
      expect((await check(page)).verdict).toBeNull();
      // Watching still works (it plays the standard start everyone sees).
      await expect(bar(page).getByRole("button", { name: "Watch it drive itself" })).toBeVisible();
      // Nothing was downloaded or run for it.
      expect(fetched).toEqual([]);

      await bar(page).getByText("Details", { exact: true }).tap();
      await expect(bar(page)).toContainText("no, so this score can't be checked on this device");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: `${SHOTS}/check-phone-not-standard-${seeds.length}.png` });
      await audit(page, `not-standard claim ${seeds.join(",")}`);
      expect(errors).toEqual([]);
    });
  }
});
