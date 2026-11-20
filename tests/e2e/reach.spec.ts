/**
 * The reaching arm: its hand follows the mouse (hover), a finger on a phone,
 * or the arrow keys. Mouse and touch input are real pointer events on the
 * canvas; test hooks only read state.
 */
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
type V3 = [number, number, number];
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function openReach(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto("./?scene=reach");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
  expect(await page.evaluate(() => window.__paiSim.scene())).toBe("reach");
  return errors;
}

const target = (page: Page) => page.evaluate(() => window.__paiSim.reachTarget()!);
const hand = (page: Page) => page.evaluate(() => window.__paiSim.bodyPos("hand"));

/** Wait for the hand to arrive at the target (sim time, so slow machines just take longer). */
async function handArrives(page: Page): Promise<void> {
  await expect
    .poll(async () => dist(await hand(page), await target(page)), { timeout: 15_000 })
    .toBeLessThan(0.02);
}

/** Viewport-relative point as a fraction of the canvas. */
async function at(page: Page, fx: number, fy: number): Promise<{ x: number; y: number }> {
  const box = (await page.locator("#viewport canvas").boundingBox())!;
  return { x: box.x + fx * box.width, y: box.y + fy * box.height };
}

test("the scene is in the picker and explains itself", async ({ page }) => {
  const errors = await openReach(page);
  await expect(page.locator("#scene-picker")).toHaveValue("reach");
  await expect(page.locator("#scene-picker option[value=reach]")).toHaveText("Reaching arm");
  await expect(page.locator("#hint")).toContainText("Point (or use arrow keys) to move the arm's hand");
  await expect(page.getByRole("slider", { name: "Lift" })).toBeVisible();
  await expect(page.locator("#drive-pad")).toBeHidden();
  // Other scenes have no reach target, and no Lift.
  await page.locator("#scene-picker").selectOption("arm");
  expect(await page.evaluate(() => window.__paiSim.reachTarget())).toBeNull();
  await expect(page.getByRole("slider", { name: "Lift" })).toBeHidden();
  await expect(page.locator("#reach-tag")).toBeHidden();
  expect(errors).toEqual([]);
});

test("keeps real time while the hand chases the mouse", async ({ page }) => {
  const errors = await openReach(page);
  await page.waitForTimeout(3500); // adaptive quality settles ~2.5 s after load
  const samples: number[] = [];
  for (let i = 0; i < 5; i++) {
    const p = await at(page, 0.3 + 0.1 * i, i % 2 ? 0.55 : 0.7);
    await page.mouse.move(p.x, p.y, { steps: 3 });
    await page.waitForTimeout(600);
    samples.push(await page.evaluate(() => window.__paiSim.stats().realtimeFactor));
  }
  const median = [...samples].sort((a, b) => a - b)[2]!;
  expect(median, `samples: ${samples.map((s) => s.toFixed(2)).join(", ")}`).toBeGreaterThan(0.8);
  expect(errors).toEqual([]);
});

test("the hand follows the mouse", async ({ page }) => {
  const errors = await openReach(page);
  await handArrives(page);
  const start = await target(page);

  let p = await at(page, 0.35, 0.65);
  await page.mouse.move(p.x, p.y, { steps: 5 });
  await expect.poll(async () => dist(await target(page), start)).toBeGreaterThan(0.1);
  const first = await target(page);
  await handArrives(page);
  await page.screenshot({ path: `${SHOTS}/reach-mouse-1.png` });

  p = await at(page, 0.65, 0.6);
  await page.mouse.move(p.x, p.y, { steps: 5 });
  await expect.poll(async () => dist(await target(page), first)).toBeGreaterThan(0.1);
  await handArrives(page);
  await page.screenshot({ path: `${SHOTS}/reach-mouse-2.png` });

  // Pointing at the sky leaves the hand where it was.
  const before = await target(page);
  p = await at(page, 0.5, 0.02);
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(200);
  const sky = await target(page);
  // Either it missed the floor (unchanged) or hit it far away (clamped to the arm's reach).
  expect(dist(sky, before) === 0 || Math.hypot(sky[0], sky[1]) > 0.5).toBe(true);
  expect(errors).toEqual([]);
});

test("dragging with the mouse turns the camera, not the arm", async ({ page }) => {
  await openReach(page);
  const p = await at(page, 0.4, 0.6);
  await page.mouse.move(p.x, p.y);
  await expect.poll(async () => (await target(page))[0]).not.toBe(0.45);
  const aimed = await target(page);
  const cam0 = await page.evaluate(() => window.__paiSim.cameraPos());
  await page.mouse.down();
  await page.mouse.move(p.x + 200, p.y, { steps: 10 });
  await page.mouse.up();
  expect(await target(page)).toEqual(aimed);
  await expect.poll(async () => dist(await page.evaluate(() => window.__paiSim.cameraPos()) as V3, cam0 as V3)).toBeGreaterThan(0.1);
});

test("arrow keys move the hand", async ({ page }) => {
  const errors = await openReach(page);
  await handArrives(page);
  const start = await target(page);
  await page.locator("#viewport canvas").focus();
  await page.keyboard.down("ArrowLeft");
  await expect.poll(async () => dist(await target(page), start), { timeout: 15_000 }).toBeGreaterThan(0.1);
  await page.keyboard.up("ArrowLeft");
  const moved = await target(page);
  await page.waitForTimeout(200);
  expect(await target(page)).toEqual(moved); // stops when the key is let go
  await handArrives(page);
  // Reset puts the target back.
  await page.getByRole("button", { name: "Reset" }).click();
  await expect.poll(async () => dist(await target(page), start)).toBeLessThan(1e-9);
  expect(errors).toEqual([]);
});

const reach = (page: Page) => page.evaluate(() => window.__paiSim.reach()!);
const HOVER = 0.045; // REACH_ARM.hover: the hand's centre stays this far off what it's over

test("the Lift slider raises the hand, and says how high", async ({ page }) => {
  const errors = await openReach(page);
  const lift = page.getByRole("slider", { name: "Lift" });
  await lift.fill("30");
  await expect.poll(async () => (await reach(page)).lift).toBeCloseTo(0.3, 6);
  expect((await target(page))[2]).toBeCloseTo(HOVER + 0.3, 6);
  await expect(lift).toHaveAttribute("aria-valuetext", "30 cm");
  await expect(page.locator("#lift-value")).toHaveText("30 cm");
  await expect(page.locator("#reach-tag")).toHaveText("30 cm up");
  await handArrives(page);
  await page.screenshot({ path: `${SHOTS}/reach-lifted.png` });
  // From the keyboard: arrow keys on the focused slider.
  await lift.focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(async () => (await reach(page)).lift).toBeCloseTo(0.29, 6);
  // Reset brings it back down.
  await page.getByRole("button", { name: "Reset" }).click();
  await expect.poll(async () => (await reach(page)).lift).toBe(0);
  await expect(lift).toHaveValue("0");
  await expect(page.locator("#reach-tag")).toBeHidden();
  expect(errors).toEqual([]);
});

test("Q and E lift the hand, and Shift + scroll lifts instead of zooming", async ({ page }) => {
  const errors = await openReach(page);
  await page.locator("#viewport canvas").focus();
  await page.keyboard.down("e");
  await expect.poll(async () => (await reach(page)).lift, { timeout: 15_000 }).toBeGreaterThan(0.1);
  await page.keyboard.up("e");
  const up = (await reach(page)).lift;
  await page.keyboard.down("q");
  await expect.poll(async () => (await reach(page)).lift, { timeout: 15_000 }).toBeLessThan(up - 0.05);
  await page.keyboard.up("q");

  const p = await at(page, 0.6, 0.7);
  await page.mouse.move(p.x, p.y);
  const before = (await reach(page)).lift;
  const cam0 = (await page.evaluate(() => window.__paiSim.cameraPos())) as V3;
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, -500);
  await page.keyboard.up("Shift");
  await expect.poll(async () => (await reach(page)).lift).toBeGreaterThan(before + 0.05);
  await page.waitForTimeout(300);
  expect(dist((await page.evaluate(() => window.__paiSim.cameraPos())) as V3, cam0)).toBeLessThan(1e-6);
  // Without Shift the wheel still zooms, and leaves the lift alone.
  const lifted = (await reach(page)).lift;
  await page.mouse.wheel(0, -300);
  await expect.poll(async () => dist((await page.evaluate(() => window.__paiSim.cameraPos())) as V3, cam0)).toBeGreaterThan(0.05);
  expect((await reach(page)).lift).toBe(lifted);
  expect(errors).toEqual([]);
});

test("pointing at a block puts the hand on top of it", async ({ page }) => {
  const errors = await openReach(page);
  const [bx, by, bz] = await page.evaluate(() => window.__paiSim.bodyPos("block1"));
  // The middle of the block's top face.
  const top = (await page.evaluate(([x, y, z]) => window.__paiSim.screenPoint(x, y, z), [bx, by, bz + 0.035] as const))!;
  await page.mouse.move(top.x, top.y, { steps: 3 });
  await expect.poll(async () => (await target(page))[2]).toBeCloseTo(bz + 0.035 + HOVER, 2);
  const t = await target(page);
  expect(Math.hypot(t[0] - bx, t[1] - by)).toBeLessThan(0.03);
  await handArrives(page);
  await page.screenshot({ path: `${SHOTS}/reach-on-block.png` });
  // Pointing at the arm itself doesn't grab the target.
  const hand = await page.evaluate(() => window.__paiSim.bodyPos("hand"));
  const onHand = (await page.evaluate(([x, y, z]) => window.__paiSim.screenPoint(x, y, z), hand))!;
  await page.mouse.move(onHand.x, onHand.y);
  await page.waitForTimeout(100);
  const now = await target(page);
  expect(now[2]).toBeLessThan(0.5); // didn't jump up onto the hand
  expect(errors).toEqual([]);
});

test("out of reach: the tag says so, and it's announced", async ({ page }) => {
  const errors = await openReach(page);
  const far = (await page.evaluate(() => window.__paiSim.screenPoint(1.2, -0.6, 0)))!;
  await page.mouse.move(far.x, far.y, { steps: 3 });
  await expect.poll(async () => (await reach(page)).outOfReach).toBe(true);
  await expect(page.locator("#reach-tag")).toHaveText("Out of reach");
  await expect(page.locator("#reach-tag")).toHaveAttribute("data-out", "true");
  await expect(page.locator("#reach-live")).toHaveText(/Out of reach/);
  await handArrives(page);
  await page.screenshot({ path: `${SHOTS}/reach-out-of-reach.png` });
  const near = (await page.evaluate(() => window.__paiSim.screenPoint(0.4, -0.1, 0)))!;
  await page.mouse.move(near.x, near.y, { steps: 3 });
  await expect.poll(async () => (await reach(page)).outOfReach).toBe(false);
  await expect(page.locator("#reach-tag")).toBeHidden();
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  /** A one-finger drag as real touch pointer events, through the browser's input pipeline. */
  async function fingerDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    const cdp = await page.context().newCDPSession(page);
    const point = (p: { x: number; y: number }) => [{ x: p.x, y: p.y, id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from) });
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: point({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }),
      });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  }

  test("dragging a finger moves the hand, and doesn't turn the camera", async ({ page }) => {
    const errors = await openReach(page);
    await expect(page.locator("#hint")).toContainText("Drag a finger to move the arm's hand");
    await handArrives(page);
    const start = await target(page);
    const cam0 = (await page.evaluate(() => window.__paiSim.cameraPos())) as V3;
    await fingerDrag(page, await at(page, 0.5, 0.55), await at(page, 0.3, 0.6));
    await expect.poll(async () => dist(await target(page), start)).toBeGreaterThan(0.1);
    await handArrives(page);
    await page.waitForTimeout(300); // let any camera glide finish
    expect(dist((await page.evaluate(() => window.__paiSim.cameraPos())) as V3, cam0)).toBeLessThan(1e-6);
    await page.screenshot({ path: `${SHOTS}/reach-phone.png` });
    expect(errors).toEqual([]);
  });

  test("the Lift slider works by touch, upright on the right edge", async ({ page }) => {
    const errors = await openReach(page);
    const lift = page.getByRole("slider", { name: "Lift" });
    const box = (await lift.boundingBox())!;
    expect(box.height).toBeGreaterThan(box.width); // upright
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeGreaterThan(390 - 80); // by the right edge
    // Tap near its top: a high lift.
    await page.touchscreen.tap(box.x + box.width / 2, box.y + 0.15 * box.height);
    await expect.poll(async () => (await reach(page)).lift).toBeGreaterThan(0.3);
    await handArrives(page);
    // Aim near the right edge: the tag moves to the target's left rather than cover the slider.
    await fingerDrag(page, await at(page, 0.5, 0.55), await at(page, 0.78, 0.6));
    await handArrives(page);
    const tag = (await page.locator("#reach-tag").boundingBox())!;
    expect(tag.x + tag.width).toBeLessThanOrEqual(box.x - 4);
    await page.screenshot({ path: `${SHOTS}/reach-phone-lifted.png` });
    expect(errors).toEqual([]);
  });

  test("leaving the scene gives one-finger camera turning back", async ({ page }) => {
    await openReach(page);
    await page.locator("#scene-picker").selectOption("arm");
    const cam0 = (await page.evaluate(() => window.__paiSim.cameraPos())) as V3;
    await fingerDrag(page, await at(page, 0.5, 0.55), await at(page, 0.2, 0.55));
    await expect.poll(async () => dist((await page.evaluate(() => window.__paiSim.cameraPos())) as V3, cam0)).toBeGreaterThan(0.05);
  });
});
