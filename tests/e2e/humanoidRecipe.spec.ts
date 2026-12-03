/**
 * A7 part 5: a humanoid recipe opens on a 390×844 touch phone. The link
 * names the G1 on the walkway; the page builds it there, standing, with the
 * recipe's name. With a brain (served from a Hugging Face-style address
 * from a fixture, nothing touches the network), "Watch it drive itself"
 * fetches and fingerprint-checks it and drives the humanoid on the live
 * control tick, with the pad for steering. Sharing keeps the humanoid and
 * its brain. A brain made for a rover is never run on it.
 *
 * The brain is a fixed test network (`testBrain()`), not a walking policy:
 * the humanoid falls with it. "It walks" waits for a real G1 brain (owner).
 */
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import { standardSeeds } from "../../src/policy/score";
import { testBrain } from "../../src/policy/humanoidTrial";
import { writeSafetensors } from "../../src/policy/safetensors";
import { ROBOT_BODY } from "../../src/robot/compile";
import { G1_MJLAB_IO } from "../../src/robot/humanoid";
import type { HumanoidSpec } from "../../src/robot/humanoidSpec";
import { templateSpec } from "../../src/robot/templates";
import { hashHumanoidSpec, hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { decodeShare, encodeShare, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const HF = "https://huggingface.co/someone/g1-test/resolve/0123456789abcdef0123456789abcdef01234567";
const weights = Buffer.from(writeSafetensors(testBrain()));
const G1: HumanoidSpec = { kind: "humanoid", version: 1, body: "g1", name: "Walker" };

function recipe(robotHash = hashHumanoidSpec(G1)): ShareState {
  return {
    v: 2,
    humanoid: G1,
    env: "walk",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: robotHash,
      io: G1_MJLAB_IO,
      license: "Apache-2.0",
      deterministic: true,
    },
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

/** axe on the page as it is now: zero serious or critical violations. */
async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.help}`);
  expect(bad, name).toEqual([]);
}

const bar = (page: Page) => page.getByRole("region", { name: "Remix" });
const policy = (page: Page) => page.evaluate(() => window.__paiSim.policy());

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a humanoid recipe opens standing on the walkway, with its name, and no brain means nothing to watch", async ({ page }) => {
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await open(page, { v: 2, humanoid: G1, env: "walk" });
    expect(await page.evaluate(() => window.__paiSim.scene())).toBe("humanoid");
    expect(await page.evaluate(() => window.__paiSim.env())).toBe("walk");
    expect(await page.evaluate(() => window.__paiSim.modelName())).toBe("Walker");
    await expect(page.locator("#scene-picker")).toHaveValue("__humanoid");
    await expect(page.locator("#scene-picker option:checked")).toHaveText("Humanoid: Walker");
    await expect(bar(page)).toContainText("Walker");
    await expect(page.locator("#goal")).toContainText("finish line");
    await expect(bar(page).getByRole("button", { name: "Watch it drive itself" })).toHaveCount(0);
    // It stands at the start (pelvis about 0.76 m up), and stays standing with no brain (#147).
    const start = await page.evaluate((body) => {
      window.__paiSim.reset();
      return window.__paiSim.bodyPos(body);
    }, ROBOT_BODY);
    expect(Math.abs(start[0])).toBeLessThan(0.05);
    expect(start[2]).toBeGreaterThan(0.6);
    // With no brain and nothing to drive, there's no pad.
    await expect(page.locator("#drive-pad")).toBeHidden();
    await page.screenshot({ path: `${SHOTS}/humanoid-recipe-phone.png` });
    // Sharing it gives a humanoid link back (no program: humanoids can't carry one).
    await page.getByRole("button", { name: "Share recipe", exact: true }).tap();
    const field = page.getByRole("dialog", { name: "Share recipe" }).getByRole("textbox", { name: "Link" });
    await expect(field).toHaveValue(/#s=1[A-Za-z0-9_-]+$/);
    const url = await field.inputValue();
    const back = await decodeShare(url.slice(url.indexOf("#s=") + 3));
    expect(back).toEqual({ ok: true, state: { v: 2, humanoid: G1, env: "walk" } });
    expect(fetched).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("its brain is fetched, fingerprint-checked and drives the humanoid on the live tick, steerable with the pad; sharing keeps it", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await open(page, recipe());
    expect(fetched).toEqual([]);
    const watch = bar(page).getByRole("button", { name: "Watch it drive itself" });
    await expect(watch).toBeVisible();
    expect((await watch.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);
    await watch.tap();
    await expect.poll(async () => (await policy(page)).state, { timeout: 30_000 }).toBe("running");
    expect(fetched).toEqual([`${HF}/model.safetensors`]);
    await expect(page.locator("#hint")).toContainText("The shared brain is driving");
    // G1 brains read a steering command, so the pad steers it.
    await expect(page.locator("#drive-pad")).toBeVisible();
    await expect.poll(async () => (await policy(page)).ticks, { timeout: 30_000 }).toBeGreaterThan(20);
    expect((await policy(page)).error).toBeNull();
    await page.screenshot({ path: `${SHOTS}/humanoid-recipe-phone-brain.png` });
    await audit(page, "a humanoid's brain driving, with the pad");

    // Shared again unchanged: the same recipe, brain and all.
    await page.getByRole("button", { name: "Share recipe", exact: true }).tap();
    const field = page.getByRole("dialog", { name: "Share recipe" }).getByRole("textbox", { name: "Link" });
    await expect(field).toHaveValue(/#s=1[A-Za-z0-9_-]+$/);
    const url = await field.inputValue();
    expect(await decodeShare(url.slice(url.indexOf("#s=") + 3))).toEqual({ ok: true, state: recipe() });
    // The new link opens in a fresh page with the brain intact.
    const fresh = await page.context().newPage();
    await mockHub(fresh);
    await fresh.goto(url.replace(/^https?:\/\/[^/]+\/pai-sim\//, "./"));
    await fresh.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    expect(await fresh.evaluate(() => window.__paiSim.scene())).toBe("humanoid");
    await expect(bar(fresh).getByRole("button", { name: "Watch it drive itself" })).toBeVisible();
    await fresh.close();
    expect(errors).toEqual([]);
  });

  test("#147: left alone it keeps standing, says what to do, and Reset doesn't make it fall; its brain still makes it move", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    const pelvis = () => page.evaluate((body) => window.__paiSim.bodyPos(body), ROBOT_BODY);
    const goalState = async () => (await page.evaluate(() => window.__paiSim.goal()))?.state;

    // No brain: nothing to watch, and it says so (it doesn't fall and blame the person).
    await open(page, { v: 2, humanoid: G1, env: "walk" });
    await page.waitForTimeout(3000);
    expect((await pelvis())[2]).toBeGreaterThan(0.6);
    expect(await goalState()).not.toBe("fail");
    await expect(page.locator("#goal")).not.toContainText("fell");
    await expect(page.locator("#hint")).toContainText("This humanoid needs a brain (a trained program) to walk");
    await page.screenshot({ path: `${SHOTS}/humanoid-recipe-phone-3s.png` });
    await audit(page, "a humanoid recipe with no brain, seconds after opening");
    await page.locator("#reset").tap();
    await page.waitForTimeout(2000);
    expect((await pelvis())[2]).toBeGreaterThan(0.6);
    expect(await goalState()).not.toBe("fail");

    // With a brain: still standing until it's tapped, and the words point at the button.
    await page.goto("about:blank"); // a fresh page load, not just a new hash
    await open(page, recipe());
    await page.waitForTimeout(3000);
    const before = await pelvis();
    expect(before[2]).toBeGreaterThan(0.6);
    expect(await goalState()).not.toBe("fail");
    await expect(page.locator("#hint")).toContainText("Tap “Watch it drive itself” to see its brain walk it");
    await audit(page, "a humanoid recipe waiting for its brain");
    await page.screenshot({ path: `${SHOTS}/humanoid-recipe-phone-brain-waiting.png` });
    // Once its brain drives, physics runs (the test brain doesn't walk, so it moves and falls).
    await bar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect.poll(async () => (await policy(page)).state, { timeout: 30_000 }).toBe("running");
    await expect.poll(async () => (await pelvis())[2], { timeout: 30_000 }).toBeLessThan(before[2] - 0.05);
    // Stopped: it goes back to standing at the start, not frozen mid-fall.
    await bar(page).getByRole("button", { name: "Stop watching" }).tap();
    await expect.poll(async () => (await policy(page)).state).toBe("none");
    await expect.poll(async () => (await pelvis())[2]).toBeGreaterThan(0.6);
    await page.waitForTimeout(1500);
    expect((await pelvis())[2]).toBeGreaterThan(0.6);
    expect(Math.abs((await pelvis())[0] - before[0])).toBeLessThan(0.01);
    expect(await goalState()).not.toBe("fail");
    expect(fetched).toEqual([`${HF}/model.safetensors`]);
    expect(errors).toEqual([]);
  });

  test("a brain made for a rover is never run on the humanoid: it says so, with nothing to watch", async ({ page }) => {
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await open(page, recipe(hashRobotSpec(templateSpec("scout"))));
    await expect(bar(page).locator(".remix-fit")).toHaveText("This recipe's brain was made for a different body, so it won't drive this one.");
    await expect(bar(page).getByRole("button", { name: "Watch it drive itself" })).toBeHidden();
    await audit(page, "a humanoid recipe whose brain was made for another body");
    expect(fetched).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("Check it on this device runs the claim on the humanoid in the worker and says honestly that it didn't match", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await mockHub(page);
    // A made-up claim over the walkway's standard starts: this brain lets the G1 fall, so nothing can match it.
    const seeds = [...standardSeeds("walk")!];
    await open(page, { ...recipe(), result: { score: 5.5, traceHash: "c".repeat(64), seeds, engine: { mujoco: "3.17.0", runner: "paya-mlp/1" } } });
    await bar(page).getByRole("button", { name: "Check it on this device" }).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).verdict, { timeout: 150_000 }).not.toBeNull();
    expect((await page.evaluate(() => window.__paiSim.check())).verdict).toEqual({
      kind: "couldnt-verify",
      reason: "different-result",
      message: "Couldn't verify on this device: it ran differently from what was claimed.",
    });
    await page.screenshot({ path: `${SHOTS}/humanoid-recipe-phone-checked.png` });
    await audit(page, "a humanoid recipe's check verdict");
    expect(errors).toEqual([]);
  });

  test("after looking at another scene, the picker brings the recipe's humanoid back on the walkway", async ({ page }) => {
    const errors = watchErrors(page);
    await mockHub(page);
    await open(page, { v: 2, humanoid: G1, env: "walk" });
    await page.locator("#scene-picker").selectOption("hello");
    await expect.poll(() => page.evaluate(() => window.__paiSim.scene())).toBe("hello");
    await page.locator("#scene-picker").selectOption("__humanoid");
    await expect.poll(() => page.evaluate(() => window.__paiSim.scene())).toBe("humanoid");
    expect(await page.evaluate(() => window.__paiSim.env())).toBe("walk");
    expect(await page.evaluate(() => window.__paiSim.modelName())).toBe("Walker");
    expect(errors).toEqual([]);
  });

  test("a humanoid link that puts it somewhere it can't go says so in plain words", async ({ page }) => {
    await page.goto(`./#s=${await encodeShare({ v: 2, humanoid: G1, env: "maze" })}`);
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    expect(await page.evaluate(() => window.__paiSim.loadError())).toBe(
      "This link puts a humanoid somewhere it can't go yet: humanoids only go on the walkway for now.",
    );
  });
});
