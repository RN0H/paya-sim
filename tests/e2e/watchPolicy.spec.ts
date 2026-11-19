/**
 * A3 replay + A4 "same control tick": a shared recipe with a brain (the A5
 * line follower) and a claimed result opens on a 390×844 touch phone, and
 * "Watch it drive itself" plays it before anything is checked: the brain
 * file comes from a Hugging Face-style address (served from the checked-in
 * fixture, nothing touches the network), its fingerprint is checked, and
 * the page's live sim, driven on the program control tick, gives exactly
 * the headless runner's trace hash. A changed file and a brain made for
 * another body are refused in plain words.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(new URL("model.safetensors", DIR));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";
/** Physics steps the page hashes (LIVE_TRACE_STEPS: 10 s). */
const TRACE_STEPS = 5000;

function recipe(over: { robotHash?: string } = {}): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "line",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: over.robotHash ?? hashRobotSpec(robot),
      io,
      license: "MIT",
      deterministic: true,
    },
    result: claim,
  };
}

/** Serve Hugging Face from the fixture folder (or `body` instead); block every other off-site request. */
async function mockHub(page: Page, body?: Buffer): Promise<string[]> {
  const fetched: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    fetched.push(url);
    if (url === `${HF}/model.safetensors`) {
      await route.fulfill({ status: 200, body: body ?? weights, headers: { "content-type": "application/octet-stream", "access-control-allow-origin": "*" } });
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

const remixBar = (page: Page) => page.getByRole("region", { name: "Remix" });
const policy = (page: Page) => page.evaluate(() => window.__paiSim.policy());

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a shared brain plays on the live control tick, exactly as the headless runner runs it", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await open(page, recipe());
    // Nothing is downloaded until asked.
    expect(fetched).toEqual([]);
    expect(await policy(page)).toEqual({ state: "none", error: null, ticks: 0, trace: { steps: 0, hash: null } });
    const watch = remixBar(page).getByRole("button", { name: "Watch it drive itself" });
    await expect(watch).toBeVisible();
    expect((await watch.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);
    await page.screenshot({ path: `${SHOTS}/watch-policy-phone-before.png` });

    const start = await page.evaluate(() => window.__paiSim.bodyPos("rover"));
    await watch.tap();
    await expect.poll(async () => (await policy(page)).state, { timeout: 30_000 }).toBe("running");
    expect(fetched).toEqual([`${HF}/model.safetensors`]);
    await expect(remixBar(page).getByRole("button", { name: "Stop watching" })).toBeVisible();
    await expect(page.locator("#hint")).toContainText("The shared brain is driving (not checked on this device yet)");
    await expect(page.locator("#drive-pad")).toBeHidden();
    await expect(page.locator(".ui-toast")).toHaveText("Its brain is driving. This is the shared run; it hasn't been checked on this device yet.");
    // The Details still say the claim isn't checked: playing it checks nothing.
    await remixBar(page).getByText("Details", { exact: true }).tap();
    await expect(remixBar(page)).toContainText("(not checked on this device yet)");

    // It follows the line.
    await expect
      .poll(async () => {
        const p = await page.evaluate(() => window.__paiSim.bodyPos("rover"));
        return Math.hypot(p[0] - start[0], p[1] - start[1]);
      }, { timeout: 30_000 })
      .toBeGreaterThan(0.5);
    await page.screenshot({ path: `${SHOTS}/watch-policy-phone-driving.png` });

    // Same control tick: the live run's first 10 s hash exactly like a headless rollout of seed 0.
    await expect.poll(async () => (await policy(page)).trace.hash, { timeout: 60_000 }).not.toBeNull();
    const live = await policy(page);
    expect(live.trace.steps).toBe(TRACE_STEPS);
    expect(live.ticks).toBeGreaterThan(400);
    const headless = await page.evaluate(
      (req) => window.__paiSim.policyRollout(req),
      { bytes: Array.from(weights), format: "safetensors" as const, io, template: "sensor-bot", env: "line", seeds: [0], seconds: TRACE_STEPS * 0.002 },
    );
    expect(headless.error).toBeNull();
    expect(headless.runs[0]!.steps).toBe(TRACE_STEPS);
    expect(live.trace.hash).toBe(headless.runs[0]!.traceHash);

    // Reset starts the run over; Stop hands the robot back.
    await page.locator("#reset").tap();
    await expect.poll(async () => (await policy(page)).trace.steps).toBeLessThan(TRACE_STEPS);
    expect((await policy(page)).state).toBe("running");
    await remixBar(page).getByRole("button", { name: "Stop watching" }).tap();
    expect((await policy(page)).state).toBe("none");
    await expect(remixBar(page).getByRole("button", { name: "Watch it drive itself" })).toBeVisible();
    await expect(page.locator("#drive-pad")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a brain file that changed since it was shared is refused", async ({ page }) => {
    const errors = watchErrors(page);
    const tampered = Buffer.from(weights);
    tampered[tampered.length - 1]! ^= 1;
    await mockHub(page, tampered);
    await open(page, recipe());
    await remixBar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect(page.locator(".ui-toast")).toHaveText("This robot's brain file has changed since it was shared, so we won't run it.");
    const p = await policy(page);
    expect(p.state).toBe("failed");
    expect(p.ticks).toBe(0);
    await expect(remixBar(page).getByRole("button", { name: "Watch it drive itself" })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/watch-policy-phone-tampered.png` });
    expect(errors).toEqual([]);
  });

  test("a brain made for a different body doesn't drive this one", async ({ page }) => {
    const errors = watchErrors(page);
    await mockHub(page);
    await open(page, recipe({ robotHash: hashRobotSpec(templateSpec("hauler")) }));
    await remixBar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect(page.locator(".ui-toast")).toContainText("made for a different body");
    expect((await policy(page)).state).toBe("failed");
    expect(errors).toEqual([]);
  });
});

test("desktop: the watch button works with the keyboard; changing the robot stops the brain", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await mockHub(page);
  await open(page, recipe());
  const watch = remixBar(page).getByRole("button", { name: "Watch it drive itself" });
  await watch.focus();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await policy(page)).state, { timeout: 30_000 }).toBe("running");
  await page.screenshot({ path: `${SHOTS}/watch-policy-desktop-driving.png` });
  // Changing the body is a different robot: the brain stops rather than drive it.
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
  await page.locator("[data-template]").first().click();
  await expect.poll(async () => (await policy(page)).state).toBe("none");
  expect(errors).toEqual([]);
});
