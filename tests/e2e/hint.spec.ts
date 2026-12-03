/**
 * #65: the hint over the 3D view shows on phones too.
 *
 * At 390×844 touch the hint used to be hidden, so the reaching arm gave no
 * instruction at all. Now it shows whenever a scene opens, steps aside after
 * the first touch on the view or a control, and comes back with the next
 * scene. It never covers the drive pad or the Lift slider. Desktop keeps it
 * on screen. All input is real taps and touches; test hooks only read state.
 */
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Locator, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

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
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.help}`);
  expect(bad, `${name}: serious or critical accessibility violations`).toEqual([]);
}

/** The element's box is fully inside the window. */
async function onScreen(loc: Locator): Promise<boolean> {
  return loc.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  });
}

/** The two elements' boxes don't overlap. */
async function apart(a: Locator, b: Locator): Promise<boolean> {
  const [ra, rb] = [(await a.boundingBox())!, (await b.boundingBox())!];
  return ra.x + ra.width <= rb.x || rb.x + rb.width <= ra.x || ra.y + ra.height <= rb.y || rb.y + rb.height <= ra.y;
}

/** A one-finger drag as real touch events, through the browser's input pipeline. */
async function fingerDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  const point = (p: { x: number; y: number }) => [{ x: p.x, y: p.y, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from) });
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }),
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test.describe("first visit", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("the reaching arm says what to do, then steps aside after the first touch", async ({ page }) => {
      const errors = watchErrors(page);
      // The issue's path: first visit, skip the start screen, pick the arm.
      await open(page, "./");
      await page.getByRole("button", { name: "Skip, let me look around" }).tap();
      const hint = page.locator("#hint");
      await expect(hint).toBeVisible();
      await expect(hint).toHaveAttribute("aria-live", "polite");

      await page.locator("#scene-picker").selectOption("reach");
      await expect.poll(() => page.evaluate(() => window.__paiSim.scene())).toBe("reach");
      await expect(hint).toHaveText("Drag a finger to move the arm's hand · Lift raises it · two fingers to look around");
      await expect(hint).toBeVisible();
      expect(await onScreen(hint)).toBe(true);
      expect(await apart(hint, page.locator("#lift"))).toBe(true);
      await audit(page, "the reaching arm's hint on a phone");
      await page.screenshot({ path: `${SHOTS}/hint-reach-phone.png` });

      // First drag on the view: got it, the hint goes.
      const box = (await page.locator("#viewport canvas").boundingBox())!;
      await fingerDrag(
          page,
          { x: box.x + 0.5 * box.width, y: box.y + 0.55 * box.height },
          { x: box.x + 0.3 * box.width, y: box.y + 0.6 * box.height },
        );
      await expect(hint).toBeHidden();

      // Another scene brings its own hint back, above the drive pad.
      await page.locator("#scene-picker").selectOption("hello");
      await expect(hint).toHaveText("Drive with the arrow pad · drag to look around · pinch to zoom");
      await expect(hint).toBeVisible();
      const pad = page.getByRole("group", { name: "Drive controls" });
      await expect(pad).toBeVisible();
      expect(await onScreen(hint)).toBe(true);
      expect(await apart(hint, pad)).toBe(true);
      await audit(page, "the drive hint on a phone");
      await page.screenshot({ path: `${SHOTS}/hint-drive-phone.png` });

      // A tap on the pad counts as using it too.
      await pad.getByRole("button", { name: "Forward" }).tap();
      await expect(hint).toBeHidden();
      expect(errors).toEqual([]);
    });
  });

  test("the hint stays put when nothing changes", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "./?scene=reach");
    const hint = page.locator("#hint");
    await expect(hint).toBeVisible();
    // Setting the Lift slider without touching it (as assistive tech does) keeps the hint.
    await page.getByRole("slider", { name: "Lift" }).fill("20");
    await expect(hint).toBeVisible();
    // A tap on the Lift slider is a touch on a control: it goes.
    await page.getByRole("slider", { name: "Lift" }).tap();
    await expect(hint).toBeHidden();
    // Reset keeps the same scene and the same words, so the hint stays away.
    await expect.poll(() => page.evaluate(() => window.__paiSim.time())).toBeGreaterThan(0.5);
    await page.getByRole("button", { name: "Reset" }).tap();
    await expect.poll(() => page.evaluate(() => window.__paiSim.time())).toBeLessThan(0.5);
    await expect(hint).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("beside the Lift slider with the Code sheet open, the hint stops short of the slider", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "./?scene=reach");
    await page.getByRole("button", { name: "Code", exact: true }).tap();
    await expect(page.getByRole("complementary", { name: "Program your robot" })).toBeVisible();
    const hint = page.locator("#hint");
    await expect(hint).toBeVisible();
    expect(await apart(hint, page.locator("#lift"))).toBe(true);
    await page.screenshot({ path: `${SHOTS}/hint-reach-code-phone.png` });
    expect(errors).toEqual([]);
  });

  test("a program's hint, then the drive hint again, clear of Find my robot", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await open(page, "./?scene=sensors");
    const hint = page.locator("#hint");
    const find = page.getByRole("button", { name: "Find my robot" });
    // Two fingers sliding together pan the view, so the camera stops following.
    const box = (await page.locator("#viewport canvas").boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const two = (dx: number) => [
      { x: box.x + box.width / 2 - 40 + dx, y: box.y + box.height / 2, id: 1 },
      { x: box.x + box.width / 2 + 40 + dx, y: box.y + box.height / 2, id: 2 },
    ];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: two(0) });
    for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: two(-15 * i) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
    await expect(find).toBeVisible();
    await expect(hint).toBeHidden();

    // A program drives: its own hint shows.
    const code = page.getByRole("complementary", { name: "Program your robot" });
    await page.getByRole("button", { name: "Code", exact: true }).tap();
    await code.getByLabel("Examples").selectOption({ label: "Drive in a square" });
    await code.getByRole("button", { name: "Run" }).tap();
    await expect(hint).toContainText("Your program is driving");
    await expect(hint).toBeVisible();
    await audit(page, "a program's hint on a phone");
    await page.screenshot({ path: `${SHOTS}/hint-program-phone.png` });

    // Stop: the drive hint is back, above the pad and clear of Find my robot.
    await code.getByRole("button", { name: "Stop" }).tap();
    await code.getByRole("button", { name: "Close the code panel" }).tap();
    await expect(hint).toContainText("Drive with the arrow pad");
    await expect(hint).toBeVisible();
    await expect(find).toBeVisible();
    expect(await onScreen(hint)).toBe(true);
    expect(await apart(hint, find)).toBe(true);
    expect(await apart(hint, page.getByRole("group", { name: "Drive controls" }))).toBe(true);
    await page.screenshot({ path: `${SHOTS}/hint-find-robot-phone.png` });
    expect(errors).toEqual([]);
  });
});

test("desktop keeps the hint on screen after the view is used", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, "./?scene=reach");
  const hint = page.locator("#hint");
  await expect(hint).toContainText("Point (or use arrow keys)");
  const box = (await page.locator("#viewport canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2);
  await page.mouse.up();
  await expect(hint).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/hint-reach-desktop.png` });
  expect(errors).toEqual([]);
});
