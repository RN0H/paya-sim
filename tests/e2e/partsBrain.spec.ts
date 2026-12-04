/**
 * Critic #69 at 390×844 touch, network fully mocked: a robot's own parts
 * are part of the body a brain is made for.
 *
 * - The issue's repro: the A5 line follower and its claim (made for the
 *   bare Sensor bot) on a Sensor bot carrying a part is "made for a
 *   different body": Watch and Check aren't offered, and the brain file is
 *   never fetched.
 * - A brain made for the robot *with* the part, with a claim measured on it
 *   (in Node, the same code the check worker runs): Watch drives it exactly
 *   as the headless runner does (same trace hash, so the part is on the
 *   robot that drives), and "Check it on this device" re-runs the claim with
 *   the part the page downloaded and gated → "verified on this device".
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settle";
import { findEnv } from "../../src/envs";
import { loadEngine } from "../../src/physics/engine";
import { checkClaim } from "../../src/policy/verify";
import { loadPolicyWeights } from "../../src/policy/load";
import { OWN_CLAIM_SEEDS } from "../../src/policy/ownClaim";
import { rollout } from "../../src/policy/rollout";
import { validateIngredient } from "../../src/robot/ingredient";
import type { RobotSpec } from "../../src/robot/spec";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";
import { currentEngine } from "../../src/share/version";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, `${name}: serious or critical accessibility violations`).toEqual([]);
}
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(new URL("model.safetensors", DIR));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const a5Claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const partFile = readFileSync(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url));
const partId = sha256Hex(new Uint8Array(partFile));
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const HF = `https://huggingface.co/paya/line-rover/resolve/${COMMIT}`;
const PART_URL = `https://huggingface.co/paya/parts/resolve/${COMMIT}/bracket.paya.json`;
const TRACE_STEPS = 5000;

const bare = templateSpec("sensor-bot");
const withPart: RobotSpec = { ...bare, ingredients: [{ id: partId, spot: "back", point: 0 }] };

function recipe(brainBody: RobotSpec, result: ClaimedResult): ShareState {
  return {
    v: 2,
    robot: withPart,
    env: "line",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(brainBody),
      io,
      license: "MIT",
      deterministic: true,
    },
    result,
    ingredients: [{ sha256: partId, url: PART_URL, format: "paya-ingredient", license: "MIT" }],
  };
}

/**
 * The A5 weights with the body they name taken out of the file's card, so
 * they can be given to any robot ("Give it a brain" binds them to the robot
 * they go on). The header keeps its length (padded with spaces, as
 * safetensors allows), so the weights themselves are byte for byte A5's.
 */
function withoutBody(file: Buffer): Buffer {
  const n = Number(file.readBigUInt64LE(0));
  const header = JSON.parse(file.subarray(8, 8 + n).toString("utf8")) as { __metadata__: Record<string, string> };
  delete header.__metadata__["paya.robot"];
  const text = JSON.stringify(header);
  const out = Buffer.from(file);
  out.write(text.padEnd(n, " "), 8, "utf8");
  return out;
}
const anyBody = withoutBody(weights);

/** What Node measures for `spec` (carrying the L bracket): the claim over the standard seeds, and seed 0's first 10 s. */
async function measured(spec: RobotSpec = withPart): Promise<{ claim: ClaimedResult; seed0: string }> {
  const mj = await loadEngine();
  const loaded = loadPolicyWeights(new Uint8Array(weights), "safetensors", "model.safetensors");
  const part = validateIngredient(mj, new Uint8Array(partFile));
  if (!loaded.ok || !part.ok) throw new Error("fixtures should load");
  const parts: [string, typeof part.value.prepared][] = [[partId, part.value.prepared]];
  const seeds = [...OWN_CLAIM_SEEDS];
  const run = checkClaim(mj, { spec, parts, env: "line", io, mlp: loaded.mlp, policyRobot: hashRobotSpec(spec), seeds });
  if (!run.ok || run.score === null) throw new Error(`the robot with its part should lap: ${JSON.stringify(run)}`);
  const r0 = rollout(mj, { spec, parts: (id) => (id === partId ? part.value.prepared : undefined), env: findEnv("line"), mlp: loaded.mlp, io, seed: 0, seconds: TRACE_STEPS * 0.002 });
  if (!r0.ok) throw new Error(r0.errors.join(" "));
  return { claim: { score: run.score, traceHash: run.traceHash, seeds, engine: currentEngine() }, seed0: r0.result.traceHash };
}

async function mockHub(page: Page): Promise<string[]> {
  const fetched: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    fetched.push(url);
    const cors = { "access-control-allow-origin": "*" };
    if (url === `${HF}/model.safetensors`) await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", ...cors } });
    else if (url === `${HF}/any-body.safetensors`) await route.fulfill({ status: 200, body: anyBody, headers: { "content-type": "application/octet-stream", ...cors } });
    else if (url === `${HF}/io.json`) await route.fulfill({ status: 200, body: JSON.stringify(io), headers: { "content-type": "application/json", ...cors } });
    else if (url === PART_URL) await route.fulfill({ status: 200, body: partFile, headers: { "content-type": "application/json", ...cors } });
    else await route.fulfill({ status: 404, body: "", headers: cors });
  });
  return fetched;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function open(page: Page, state: ShareState): Promise<void> {
  await page.goto(`./#s=${await encodeShare(state)}`);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

const bar = (page: Page) => page.getByRole("region", { name: "Remix" });
const policy = (page: Page) => page.evaluate(() => window.__paiSim.policy());

test.describe("a robot's own parts are part of its body (#69), on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the bare robot's brain and claim on a robot carrying a part: made for a different body, never fetched", async ({ page }) => {
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await open(page, recipe(bare, a5Claim));
    expect((await page.evaluate(() => window.__paiSim.builderSpec())).ingredients).toEqual(withPart.ingredients);
    await expect(bar(page)).toContainText("This recipe's brain was made for a different body, so it won't drive this one.");
    await expect(bar(page).getByRole("button", { name: "Watch it drive itself" })).toHaveCount(0);
    await expect(bar(page).getByRole("button", { name: "Check it on this device" })).toHaveCount(0);
    expect(fetched).toEqual([PART_URL]);
    await page.screenshot({ path: `${SHOTS}/parts-brain-phone-other-body.png` });
    await audit(page, "a brain made for another body, robot with a part");
    expect(errors).toEqual([]);
  });

  test("a brain made with the part on: Watch drives that robot, and its claim is verified on this device", async ({ page }) => {
    test.setTimeout(240_000);
    const { claim, seed0 } = await measured();
    expect(claim.traceHash).not.toBe(a5Claim.traceHash);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await open(page, recipe(withPart, claim));
    expect(fetched).toEqual([PART_URL]);
    await expect(bar(page).getByRole("status")).toContainText("as the sharer says. Not checked on this device yet.");

    // Watch: the live run is the headless run of the robot with its part (seed 0's first 10 s, bit for bit).
    const start = await page.evaluate(() => window.__paiSim.bodyPos("rover"));
    await bar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect.poll(async () => (await policy(page)).state, { timeout: 30_000 }).toBe("running");
    await expect
      .poll(async () => {
        const p = await page.evaluate(() => window.__paiSim.bodyPos("rover"));
        return Math.hypot(p[0] - start[0], p[1] - start[1]);
      }, { timeout: 30_000 })
      .toBeGreaterThan(0.5);
    await page.screenshot({ path: `${SHOTS}/parts-brain-phone-driving.png` });
    await expect.poll(async () => (await policy(page)).trace.hash, { timeout: 60_000 }).not.toBeNull();
    expect((await policy(page)).trace.hash).toBe(seed0);
    await bar(page).getByRole("button", { name: "Stop watching" }).tap();

    // Check: the worker builds the same robot, with the part this page downloaded and gated.
    await bar(page).getByRole("button", { name: "Check it on this device" }).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).verdict, { timeout: 150_000 }).not.toBeNull();
    expect((await page.evaluate(() => window.__paiSim.check())).verdict).toEqual({
      kind: "verified",
      message: "Verified on this device: it did exactly what was claimed.",
    });
    expect(new Set(fetched)).toEqual(new Set([PART_URL, `${HF}/model.safetensors`]));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/parts-brain-phone-verified.png` });
    await audit(page, "verified, robot with a part");
    expect(errors).toEqual([]);
  });

  test("your own robot with a part: give it a brain, time its laps, and the lap time is the robot with the part's", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await mockHub(page);
    await page.goto("./?env=line");
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    const builder = page.getByRole("complementary", { name: "Build your robot" });
    await page.getByRole("button", { name: "Build", exact: true }).tap();
    await expect(builder).toBeVisible();
    // The L bracket goes on top (the first free spot).
    const mine = builder.getByRole("region", { name: "My ingredients" });
    await mine.locator('input[type="file"]').setInputFiles(fileURLToPath(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url)));
    const put = mine.getByRole("button", { name: "Put on robot: L bracket" });
    await put.scrollIntoViewIfNeeded();
    await put.tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.builderSpec())).ingredients).toEqual([{ id: partId, spot: "top", point: 0 }]);
    const spec = await page.evaluate(() => window.__paiSim.builderSpec());

    // A brain goes on it (it used to be refused: "Brains can't drive robots with your own parts yet").
    const panel = builder.locator(".brain-panel");
    const summary = panel.getByText("Give it a brain (trained policy)");
    await summary.scrollIntoViewIfNeeded();
    await summary.tap();
    await panel.getByRole("textbox", { name: "Brain file address" }).fill(`${HF}/any-body.safetensors`);
    await panel.getByRole("button", { name: "Add brain" }).tap();
    await expect(panel.getByRole("status")).toHaveText("Brain added.");
    expect((await page.evaluate(() => window.__paiSim.ownBrain()))?.robot).toBe(hashRobotSpec(spec));

    // Timing runs in the worker with the part on, and gives exactly what Node measures for this robot.
    const time = panel.getByRole("button", { name: "Time its laps" });
    await time.scrollIntoViewIfNeeded();
    await time.tap();
    await expect(panel.locator(".brain-timed")).toContainText("measured on this device", { timeout: 150_000 });
    const { claim } = await measured(spec);
    expect((await page.evaluate(() => window.__paiSim.ownBrain()))?.claim).toEqual(claim);
    expect(claim.traceHash).not.toBe(a5Claim.traceHash);
    await page.screenshot({ path: `${SHOTS}/parts-brain-phone-timed.png` });
    await audit(page, "timed, robot with a part");

    // Taking the part off is a different body: the brain is marked, and the lap time is dropped.
    await builder.getByRole("region", { name: "On your robot" }).getByRole("button", { name: /Take off/ }).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.builderSpec())).ingredients).toBeUndefined();
    await expect(panel.locator(".brain-timed")).toContainText("Time it again to share one.");
    await expect(panel).toContainText("This brain was made for the body you gave it to, so it won't drive this one.");
    expect((await page.evaluate(() => window.__paiSim.ownBrain()))?.claim).toBeNull();
    await page.screenshot({ path: `${SHOTS}/parts-brain-phone-part-off.png` });
    expect(errors).toEqual([]);
  });

  test("a part in My ingredients edited by hand isn't the part its id names, so it can't go on a robot", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("./?env=line");
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    const builder = page.getByRole("complementary", { name: "Build your robot" });
    await page.getByRole("button", { name: "Build", exact: true }).tap();
    const mine = builder.getByRole("region", { name: "My ingredients" });
    await mine.locator('input[type="file"]').setInputFiles(fileURLToPath(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url)));
    await expect(mine.getByRole("list")).toContainText("L bracket");
    // Someone edits the stored file (a heavier material), keeping its id.
    await page.evaluate(
      (id) =>
        new Promise<void>((resolve, reject) => {
          const r = indexedDB.open("paya", 1);
          r.onerror = () => reject(r.error);
          r.onsuccess = () => {
            const store = r.result.transaction("ingredients", "readwrite").objectStore("ingredients");
            const get = store.get(id);
            get.onsuccess = () => {
              const row = get.result as { text: string };
              const put = store.put({ ...row, text: row.text.replace('"aluminium"', '"steel"') });
              put.onsuccess = () => resolve();
              put.onerror = () => reject(put.error);
            };
          };
        }),
      partId,
    );
    await page.reload();
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    await page.getByRole("button", { name: "Build", exact: true }).tap();
    const put = mine.getByRole("button", { name: "Put on robot: L bracket" });
    await put.scrollIntoViewIfNeeded();
    await put.tap();
    await expect(page.getByText('Couldn\'t use "L bracket": it changed after it was added. Add it again from its file.')).toBeVisible();
    expect((await page.evaluate(() => window.__paiSim.builderSpec())).ingredients).toBeUndefined();
    await page.screenshot({ path: `${SHOTS}/parts-brain-phone-edited-part.png` });
    expect(errors).toEqual([]);
  });
});
