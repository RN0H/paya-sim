/**
 * #25: the camera keeps the rover in view while it drives, and "Find my
 * robot" brings it back after the person pans away.
 * PROTECTED: see CLAUDE.md.
 */
import { devices, expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";

async function openSim(page: Page, path = "./"): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto(path);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
  return errors;
}

/** The rover's middle, in page pixels (null if behind the camera). */
async function roverOnScreen(page: Page): Promise<{ x: number; y: number } | null> {
  return page.evaluate(() => {
    const [x, y, z] = window.__paiSim.bodyPos("rover");
    return window.__paiSim.screenPoint(x, y, z);
  });
}

async function expectInView(page: Page): Promise<void> {
  const box = (await page.locator("#viewport canvas").boundingBox())!;
  const p = await roverOnScreen(page);
  expect(p, "rover is behind the camera").not.toBeNull();
  expect(p!.x).toBeGreaterThan(box.x);
  expect(p!.x).toBeLessThan(box.x + box.width);
  expect(p!.y).toBeGreaterThan(box.y);
  expect(p!.y).toBeLessThan(box.y + box.height);
}

const roverDistance = (page: Page) =>
  page.evaluate(() => {
    const [x, y] = window.__paiSim.bodyPos("rover");
    return Math.hypot(x, y);
  });

test.describe("on a phone", () => {
  const iPhone = devices["iPhone 13"];
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: iPhone.userAgent });

  test("holding Forward for 20 s keeps the rover on screen", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await openSim(page);
    expect(await page.evaluate(() => window.__paiSim.cameraFollow())).toBe(true);
    const start = await page.evaluate(() => window.__paiSim.time());

    // Hold ▲ the way a finger does (touch pointer events), for 20 s of sim time.
    const forward = '#drive-pad [data-key="arrowup"]';
    const box = (await page.locator(forward).boundingBox())!;
    const init = { pointerType: "touch", pointerId: 7, isPrimary: true, bubbles: true, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
    await page.dispatchEvent(forward, "pointerdown", init);
    for (let i = 0; i < 200; i++) {
      if ((await page.evaluate(() => window.__paiSim.time())) - start >= 20) break;
      await page.waitForTimeout(500);
      // Checked along the way, not just at the end.
      if (i % 4 === 3) await expectInView(page);
    }
    await page.dispatchEvent(forward, "pointerup", init);
    // The issue's repro: ~2.5 m was already off screen, 8.6 m after 20 s.
    expect(await roverDistance(page)).toBeGreaterThan(4);
    await expectInView(page);
    await expect(page.getByRole("button", { name: "Find my robot" })).toBeHidden();
    await page.screenshot({ path: `${SHOTS}/follow-phone.png` });
    expect(errors).toEqual([]);
  });
});

/** Pan the view (Shift + drag) far from the rover. */
async function panAway(page: Page): Promise<void> {
  const box = (await page.locator("#viewport canvas").boundingBox())!;
  await page.keyboard.down("Shift");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 500, box.y + box.height / 2 - 250, { steps: 10 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
}

test("panning away stops following; Find my robot brings the rover back", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openSim(page);
  const find = page.getByRole("button", { name: "Find my robot" });
  await expect(find).toBeHidden();

  await panAway(page);
  await expect.poll(() => page.evaluate(() => window.__paiSim.cameraFollow())).toBe(false);
  await expect(find).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/follow-find-desktop.png` });

  // Drive a while: the camera stays where the person put it.
  await page.evaluate(() => window.__paiSim.setDrive(1, 0));
  await expect.poll(() => roverDistance(page), { timeout: 60_000 }).toBeGreaterThan(1.5);
  expect(await page.evaluate(() => window.__paiSim.cameraFollow())).toBe(false);

  // One tap (here: the keyboard) centres the rover and follows it again.
  await find.focus();
  await page.keyboard.press("Enter");
  await expect(find).toBeHidden();
  // Keyboard users keep their place: focus moves to the drive pad, not the page.
  await expect(page.getByRole("button", { name: "Forward" })).toBeFocused();
  expect(await page.evaluate(() => window.__paiSim.cameraFollow())).toBe(true);
  const canvas = (await page.locator("#viewport canvas").boundingBox())!;
  const p = (await roverOnScreen(page))!;
  expect(Math.abs(p.x - (canvas.x + canvas.width / 2))).toBeLessThan(canvas.width * 0.3);
  expect(Math.abs(p.y - (canvas.y + canvas.height / 2))).toBeLessThan(canvas.height * 0.3);
  await expectInView(page);
  expect(errors).toEqual([]);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("panning still stops following (no gliding to catch it in)", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await openSim(page);
    expect(await page.evaluate(() => window.__paiSim.cameraDamping())).toBe(false);
    await panAway(page);
    await expect.poll(() => page.evaluate(() => window.__paiSim.cameraFollow())).toBe(false);
    const find = page.getByRole("button", { name: "Find my robot" });
    await expect(find).toBeVisible();
    // The view stays where the person put it while the rover drives off.
    const cam0 = await page.evaluate(() => window.__paiSim.cameraPos());
    await page.evaluate(() => window.__paiSim.setDrive(1, 0));
    await expect.poll(() => roverDistance(page), { timeout: 60_000 }).toBeGreaterThan(1.5);
    const cam1 = await page.evaluate(() => window.__paiSim.cameraPos());
    for (let i = 0; i < 3; i++) expect(cam1[i]!).toBeCloseTo(cam0[i]!, 6);
    await find.click();
    await expect(find).toBeHidden();
    await expectInView(page);
    expect(errors).toEqual([]);
  });
});

test("a scene without a rover keeps a still camera and no Find button", async ({ page }) => {
  const errors = await openSim(page, "./?scene=reach");
  const cam0 = await page.evaluate(() => window.__paiSim.cameraPos());
  await page.waitForTimeout(1000);
  const cam1 = await page.evaluate(() => window.__paiSim.cameraPos());
  for (let i = 0; i < 3; i++) expect(cam1[i]!).toBeCloseTo(cam0[i]!, 6);
  await expect(page.getByRole("button", { name: "Find my robot" })).toBeHidden();
  expect(errors).toEqual([]);
});
