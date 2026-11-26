/**
 * #45: a screen-reader user can find out where the robot is and what a
 * drive did. The 3D view is a labelled image, "Describe the scene" (shown
 * when focused) speaks a summary into a polite live region, and letting go
 * of the drive controls says, once, how far the robot moved.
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

const live = (page: Page) => page.locator("#scene-live");
/** Visually hidden (a 1 px clipped box): there for screen readers, nothing on screen. */
async function expectOffScreen(page: Page): Promise<void> {
  const box = (await page.locator("#describe").boundingBox())!;
  expect(box.width * box.height, "Describe the scene takes no room on screen").toBeLessThanOrEqual(1);
}
const view = (page: Page) => page.locator("#viewport canvas");

test("keyboard only: describe the scene, drive, and hear how far the robot went", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = await openSim(page);
  await expect(page.getByRole("img", { name: /^3D view: Hello rover, at its starting spot/ })).toBeVisible();

  // Reach "Describe the scene" with Tab, like a keyboard or screen-reader user.
  const describe = page.getByRole("button", { name: "Describe the scene" });
  await expectOffScreen(page); // nothing extra on screen until it's reached
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(() => document.activeElement?.id === "describe")) break;
  }
  await expect(describe).toBeFocused();
  await expect(describe).toBeVisible();
  const box = (await describe.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44 - 0.5);
  await page.screenshot({ path: `${SHOTS}/describe-focused-desktop.png` });
  await page.keyboard.press("Enter");
  await expect(live(page)).toHaveText(
    "Hello rover is at its starting spot, facing the way it started. Drive it with the arrow keys or the drive buttons.",
  );

  // Drive forward with the arrow key for about a second, then let go.
  await page.keyboard.down("ArrowUp");
  const t0 = await page.evaluate(() => window.__paiSim.time());
  await expect.poll(() => page.evaluate(() => window.__paiSim.time()), { timeout: 20_000 }).toBeGreaterThan(t0 + 1);
  await page.keyboard.up("ArrowUp");
  await expect(live(page)).toHaveText(/^Stopped\. Moved \d+(\.\d)? c?m forward\.$/, { timeout: 20_000 });
  const said = (await live(page).textContent())!;

  // The view's label catches up (at most once a second), and Describe says the same place.
  await expect(view(page)).toHaveAttribute("aria-label", /^3D view: Hello rover, .* ahead of where it started/, { timeout: 5_000 });
  await page.keyboard.press("Enter");
  await expect(live(page)).toHaveText(/^Hello rover is .* ahead of where it started/);

  // Said once: it doesn't repeat while the robot sits still.
  await page.locator("#describe").blur();
  await live(page).evaluate((el) => (el.textContent = ""));
  await page.waitForTimeout(1500);
  await expect(live(page)).toHaveText("");
  expect(said).toMatch(/forward/);
  expect(errors).toEqual([]);
});

test("Reset starts over: the robot is back at its starting spot", async ({ page }) => {
  const errors = await openSim(page);
  await page.evaluate(() => window.__paiSim.setDrive(1, 1));
  const t0 = await page.evaluate(() => window.__paiSim.time());
  await expect.poll(() => page.evaluate(() => window.__paiSim.time()), { timeout: 20_000 }).toBeGreaterThan(t0 + 1);
  await page.evaluate(() => window.__paiSim.setDrive(0, 0));
  await expect(live(page)).toHaveText(/^Stopped\. Moved/, { timeout: 20_000 });
  await page.getByRole("button", { name: "Reset" }).click();
  await page.locator("#describe").focus();
  await page.keyboard.press("Enter");
  await expect(live(page)).toHaveText(/^Hello rover is at its starting spot/);
  expect(errors).toEqual([]);
});

test("while a program drives, arrow keys don't trigger a false \"Stopped\"", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = await openSim(page, "./?env=line");
  await page.getByRole("button", { name: "Code", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Program your robot" });
  await panel.getByRole("button", { name: "Run" }).click();
  await expect.poll(() => page.evaluate(() => window.__paiSim.program().state)).toBe("running");
  await page.getByRole("button", { name: "Close the code panel" }).click();
  // Someone presses the arrow keys anyway; the program keeps the robot moving.
  await page.evaluate(() => window.__paiSim.setDrive(1, 1));
  const t0 = await page.evaluate(() => window.__paiSim.time());
  await expect.poll(() => page.evaluate(() => window.__paiSim.time()), { timeout: 20_000 }).toBeGreaterThan(t0 + 0.5);
  await page.evaluate(() => window.__paiSim.setDrive(0, 0));
  const t1 = await page.evaluate(() => window.__paiSim.time());
  await expect.poll(() => page.evaluate(() => window.__paiSim.time()), { timeout: 30_000 }).toBeGreaterThan(t1 + 4);
  await expect(live(page)).toHaveText("");
  await page.locator("#describe").focus();
  await page.keyboard.press("Enter");
  await expect(live(page)).toHaveText(/A program is driving it\.$/);
  expect(errors).toEqual([]);
});

test("a challenge is named in the description", async ({ page }) => {
  const errors = await openSim(page, "./?env=line");
  await page.locator("#describe").focus();
  await page.keyboard.press("Enter");
  await expect(live(page)).toHaveText(/ is at its starting spot, facing the way it started\. Challenge: /);
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  const iPhone = devices["iPhone 13"];
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: iPhone.userAgent });

  test("holding and letting go of Forward says how far the robot went", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await openSim(page);
    // Nothing new on a sighted phone user's screen.
    await expectOffScreen(page);
    const forward = '#drive-pad [data-key="arrowup"]';
    const box = (await page.locator(forward).boundingBox())!;
    const init = { pointerType: "touch", pointerId: 7, isPrimary: true, bubbles: true, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
    const t0 = await page.evaluate(() => window.__paiSim.time());
    await page.dispatchEvent(forward, "pointerdown", init);
    await expect.poll(() => page.evaluate(() => window.__paiSim.time()), { timeout: 20_000 }).toBeGreaterThan(t0 + 1);
    await page.dispatchEvent(forward, "pointerup", init);
    await expect(live(page)).toHaveText(/^Stopped\. Moved \d+(\.\d)? c?m forward\.$/, { timeout: 20_000 });
    // A screen reader activates the button by double-tap (a click).
    await page.locator("#describe").dispatchEvent("click");
    await expect(live(page)).toHaveText(/^Hello rover is .* ahead of where it started/);
    await page.screenshot({ path: `${SHOTS}/describe-phone.png` });
    expect(errors).toEqual([]);
  });
});
