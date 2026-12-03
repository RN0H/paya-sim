/**
 * A7 part 1: a brain that reads a steering command (`command` in its
 * contract, the input walking policies use) is steered with the drive pad
 * while it drives. At 390×844 touch, network fully mocked: the brain file
 * is served at a Hugging Face-style address from bytes made here.
 *
 * - "Watch it drive itself" → the brain drives, the pad stays visible and
 *   the hint says how to steer;
 * - with the pad untouched the robot stays put (this brain only moves when
 *   steered); holding forward drives it forward; letting go stops it;
 * - a brain that doesn't read a command still hides the pad (watchPolicy.spec.ts);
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

const SHOTS = "test-results/screenshots";
const HF = "https://huggingface.co/paya/steer-rover/resolve/0123456789abcdef0123456789abcdef01234567";

/** Steering command (3) + gait clock (2) → wheels: forward drives both, turning (left positive) speeds up the right one; the clock is read but ignored. */
const MLP: Mlp = {
  layers: [
    {
      inSize: 5,
      outSize: 2,
      weight: Float64Array.from([8, 0, -3, 0, 0, 8, 0, 3, 0, 0]),
      bias: new Float64Array(2),
      activation: "linear",
    },
  ],
};
const weights = Buffer.from(writeSafetensors(MLP));

function recipe(): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "playground",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io: {
        observation: [
          { source: "command", size: 3 },
          { source: "phase:0.8", size: 2 },
        ],
        action: { actuators: ["left", "right"], scale: [1, 1] },
        controlHz: 50,
        command: { max: [1, 0.5, 1] },
      },
      license: "MIT",
      deterministic: true,
    },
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

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, name).toEqual([]);
}

const remixBar = (page: Page) => page.getByRole("region", { name: "Remix" });
const pos = (page: Page) => page.evaluate(() => window.__paiSim.bodyPos("rover"));
const time = (page: Page) => page.evaluate(() => window.__paiSim.time());

async function startWatching(page: Page): Promise<void> {
  await mockHub(page);
  await page.goto(`./#s=${await encodeShare(recipe())}`);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
  await remixBar(page).getByRole("button", { name: "Watch it drive itself" }).click();
  await expect.poll(async () => (await page.evaluate(() => window.__paiSim.policy())).state, { timeout: 30_000 }).toBe("running");
}

/** Wait until at least `seconds` of simulated time have passed. */
async function simWait(page: Page, seconds: number): Promise<void> {
  const t0 = await time(page);
  await expect.poll(() => time(page), { timeout: 60_000 }).toBeGreaterThan(t0 + seconds);
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the drive pad steers a brain that reads a steering command", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await startWatching(page);
    const pad = page.locator("#drive-pad");
    await expect(pad).toBeVisible();
    await expect(page.locator("#hint")).toContainText("The shared brain is driving (not checked on this device yet) · steer it with the arrow pad");
    await expect(page.locator(".ui-toast")).toHaveText("Its brain is driving. Steer it with the arrows; left alone, this is the shared run. It hasn't been checked on this device yet.");

    // Not steered: this brain sits still.
    const start = await pos(page);
    await simWait(page, 1);
    const still = await pos(page);
    expect(Math.hypot(still[0] - start[0], still[1] - start[1])).toBeLessThan(0.02);

    // Hold forward on the pad: it drives forward (+x, the way it faces).
    const up = pad.locator('[data-key="arrowup"]');
    expect((await up.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);
    await up.dispatchEvent("pointerdown");
    await simWait(page, 1);
    await page.screenshot({ path: `${SHOTS}/steer-brain-phone.png` });
    await up.dispatchEvent("pointerup");
    const moved = await pos(page);
    expect(moved[0] - still[0]).toBeGreaterThan(0.1);
    expect((await page.evaluate(() => window.__paiSim.policy())).state).toBe("running");

    // Let go: it stops again.
    await simWait(page, 0.5);
    const a = await pos(page);
    await simWait(page, 1);
    const b = await pos(page);
    expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThan(0.02);

    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await audit(page, `steerable brain driving, ${scheme}`);
    }
    await page.screenshot({ path: `${SHOTS}/steer-brain-phone-dark.png` });
    // Stop watching: the pad goes back to driving the rover by hand.
    await remixBar(page).getByRole("button", { name: "Stop watching" }).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.policy())).state).not.toBe("running");
    await expect(pad).toBeVisible();
    await expect(page.locator("#hint")).not.toContainText("steer it");
    expect(errors).toEqual([]);
  });
});

test.describe("on a desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("arrow keys steer it, and the hint says so", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await startWatching(page);
    await expect(page.locator("#hint")).toContainText("steer it with the arrow keys");
    const start = await pos(page);
    await page.locator("canvas").first().focus().catch(() => undefined);
    await page.keyboard.down("ArrowUp");
    await simWait(page, 1);
    await page.keyboard.up("ArrowUp");
    expect((await pos(page))[0] - start[0]).toBeGreaterThan(0.1);
    await page.screenshot({ path: `${SHOTS}/steer-brain-desktop.png` });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await audit(page, `desktop steerable brain, ${scheme}`);
    }
    expect(errors).toEqual([]);
  });
});
