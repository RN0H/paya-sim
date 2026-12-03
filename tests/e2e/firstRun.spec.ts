/**
 * A2: the first-run experience, as a newcomer meets it.
 *
 * - On a 390×844 touch phone, the whole guided tour (pick a robot → watch it
 *   go → change one thing → see the difference → share it) using only taps,
 *   ending with the share link on the clipboard. Light and dark.
 * - On desktop, the same tour with the keyboard only.
 * - The welcome and the tour never come back after finishing or skipping.
 * - The other first-screen choices: build your own, a challenge, a pasted link.
 *
 * The run is driven through the UI only; the `__paiSim` hooks are read for
 * assertions, never to drive. axe checks every step (zero serious/critical).
 *
 * These tests start with empty storage (a first visit); every other e2e
 * file starts as a returning visitor (see playwright.config.ts).
 */
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Locator, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const FIRST_VISIT = { cookies: [], origins: [] };

test.use({ storageState: FIRST_VISIT });

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function open(page: Page, url = "./"): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
}

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map((n) => n.target.join(" ")).join("\n    ")}`);
  expect(bad, `${name}: serious or critical accessibility violations`).toEqual([]);
}

const welcome = (page: Page) => page.getByRole("dialog", { name: "What do you want to try?" });
const guide = (page: Page) => page.locator("#guide");
const guideHeading = (page: Page) => guide(page).getByRole("heading", { level: 2 });
const guideStatus = (page: Page) => guide(page).getByRole("status");
const shareDialog = (page: Page) => page.getByRole("dialog", { name: "Share recipe" });

/** The demo drive takes 3 s of sim time; software-rendered browsers run slower than real time. */
const DRIVE_TIMEOUT = 30_000;

/** Every visible control in `scope` is at least 44×44 px. */
async function touchTargets(scope: Locator): Promise<string[]> {
  return scope.evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>("button, input:not([type=checkbox]), .ui-toggle")]
      .filter((e) => e.getClientRects().length > 0)
      .map((e) => ({ what: e.id || e.getAttribute("aria-label") || e.textContent?.trim().slice(0, 30), box: e.getBoundingClientRect() }))
      .filter(({ box }) => box.width < 44 - 0.5 || box.height < 44 - 0.5)
      .map(({ what, box }) => `${what}: ${Math.round(box.width)}×${Math.round(box.height)}`),
  );
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`phone, ${scheme}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme, permissions: ["clipboard-read", "clipboard-write"] });

    test(`a newcomer finishes the tour with taps only and gets a share link (${scheme})`, async ({ page }) => {
      test.setTimeout(150_000);
      const errors = watchErrors(page);
      const shot = (name: string) => page.screenshot({ path: `${SHOTS}/first-run-${name}-phone-${scheme}.png` });
      await open(page);

      // The first screen: one question, four big choices.
      await expect(welcome(page)).toBeVisible();
      await expect(welcome(page).getByRole("button")).toHaveCount(5); // four choices + skip
      expect(await touchTargets(welcome(page))).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await audit(page, "welcome");
      await shot("welcome");
      await welcome(page).getByRole("button", { name: /^Drive a robot/ }).tap();
      await expect(welcome(page)).toBeHidden();

      // 1. Pick a robot.
      await expect(guideHeading(page)).toHaveText("Pick a robot");
      await expect(guide(page)).toContainText("Step 1 of 5");
      expect(await touchTargets(guide(page))).toEqual([]);
      await audit(page, "tour: pick");
      await shot("1-pick");
      await guide(page).getByRole("button", { name: /^Hauler/ }).tap();

      // 2. Watch it go: it drives, then says how far.
      await expect(guideHeading(page)).toHaveText("Watch it go");
      await expect(guideStatus(page)).toContainText("Hauler is driving");
      await expect(guideStatus(page)).toContainText(/Hauler went \d+\.\d m in 3 seconds/, { timeout: DRIVE_TIMEOUT });
      const before = await page.evaluate(() => window.__paiSim.firstRun().distance);
      expect(before).toBeGreaterThan(0.3);
      expect(await page.evaluate(() => window.__paiSim.builderSpec().name)).toBe("Hauler");
      expect(await touchTargets(guide(page))).toEqual([]);
      await audit(page, "tour: move");
      await shot("2-move");
      await guide(page).getByRole("button", { name: "Next" }).tap();

      // 3. Change one thing.
      await expect(guideHeading(page)).toHaveText("Change one thing");
      const wheels = guide(page).getByRole("checkbox", { name: "Big wheels" });
      await expect(wheels).not.toBeChecked(); // the Hauler has small wheels
      expect(await touchTargets(guide(page))).toEqual([]);
      await audit(page, "tour: change");
      await guide(page).locator("label[for=guide-wheels]").tap();
      await expect(wheels).toBeChecked();
      await shot("3-change");
      await guide(page).getByRole("button", { name: "Try it" }).tap();

      // 4. See the difference.
      await expect(guideHeading(page)).toHaveText("See the difference");
      await expect(guideStatus(page)).toContainText(/Before: \d+\.\d m in 3 seconds\. Now: \d+\.\d m\. Further than before! Bigger wheels/, { timeout: DRIVE_TIMEOUT });
      expect(await page.evaluate(() => window.__paiSim.builderSpec().wheels)).toBe("wheel_large");
      const after = await page.evaluate(() => window.__paiSim.firstRun().distance);
      expect(after).toBeGreaterThan(before!);
      await audit(page, "tour: compare");
      await shot("4-compare");
      await guide(page).getByRole("button", { name: "Next" }).tap();

      // 5. Share it: the link is copied.
      await expect(guideHeading(page)).toHaveText("Share it");
      await audit(page, "tour: share");
      await shot("5-share");
      await guide(page).getByRole("button", { name: "Share it" }).tap();
      await expect(guide(page)).toBeHidden();
      await expect(shareDialog(page)).toBeVisible();
      await expect(shareDialog(page).getByRole("status")).toHaveText(/Link copied/);
      const link = await shareDialog(page).getByRole("textbox", { name: "Link" }).inputValue();
      expect(link).toMatch(/#s=/);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
      await audit(page, "tour: shared");
      await shot("6-shared");

      // Finished: it doesn't come back.
      await open(page);
      await page.waitForTimeout(300);
      await expect(welcome(page)).toBeHidden();
      await expect(guide(page)).toBeHidden();

      // The link holds the robot as changed in the tour.
      await open(page, link.replace(/^https?:\/\/[^/]+\/pai-sim\//, "./"));
      const spec = await page.evaluate(() => window.__paiSim.builderSpec());
      expect(spec.name).toBe("Hauler");
      expect(spec.wheels).toBe("wheel_large");
      expect(errors).toEqual([]);
    });
  });
}

/** Press Tab until the focused element's name matches, as a keyboard user would. */
async function tabTo(page: Page, name: RegExp): Promise<void> {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      if (!a) return "";
      const labelled = a instanceof HTMLInputElement ? [...(a.labels ?? [])].map((l) => l.textContent).join(" ") : "";
      return `${a.getAttribute("aria-label") ?? ""} ${labelled} ${a.textContent ?? ""}`.trim();
    });
    if (name.test(focused)) return;
  }
  throw new Error(`Tab never reached ${name}`);
}

test.describe("desktop, keyboard only", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("the whole tour works with the keyboard alone", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const shot = (name: string) => page.screenshot({ path: `${SHOTS}/first-run-${name}-desktop.png` });
    await open(page);
    await expect(welcome(page)).toBeVisible();
    // Focus starts on the first choice.
    await expect(welcome(page).getByRole("button", { name: /^Drive a robot/ })).toBeFocused();
    await audit(page, "welcome (desktop)");
    await shot("welcome");
    // Tab stays inside the welcome.
    for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
    expect(await welcome(page).evaluate((w) => w.contains(document.activeElement))).toBe(true);
    await tabTo(page, /^Drive a robot/);
    await page.keyboard.press("Enter");

    await expect(guideHeading(page)).toHaveText("Pick a robot");
    await expect(guideHeading(page)).toBeFocused();
    await audit(page, "tour: pick (desktop)");
    await shot("1-pick");
    await tabTo(page, /^Scout/);
    await page.keyboard.press("Enter");

    await expect(guideHeading(page)).toHaveText("Watch it go");
    await expect(guideStatus(page)).toContainText(/Scout went \d+\.\d m/, { timeout: DRIVE_TIMEOUT });
    await audit(page, "tour: move (desktop)");
    await shot("2-move");
    await tabTo(page, /^Next$/);
    await page.keyboard.press("Enter");

    await expect(guideHeading(page)).toHaveText("Change one thing");
    await expect(guideHeading(page)).toBeFocused();
    await tabTo(page, /Fast motors/);
    await expect(guide(page).getByRole("checkbox", { name: "Fast motors" })).toBeChecked(); // the Scout has fast motors
    await page.keyboard.press("Space");
    await expect(guide(page).getByRole("checkbox", { name: "Fast motors" })).not.toBeChecked();
    await audit(page, "tour: change (desktop)");
    await shot("3-change");
    await tabTo(page, /^Try it$/);
    await page.keyboard.press("Enter");

    await expect(guideHeading(page)).toHaveText("See the difference");
    await expect(guideStatus(page)).toContainText(/Before: .* Not as far as before\. Strong motors/, { timeout: DRIVE_TIMEOUT });
    expect(await page.evaluate(() => window.__paiSim.builderSpec().motor)).toBe("motor_strong");
    await audit(page, "tour: compare (desktop)");
    await shot("4-compare");
    await tabTo(page, /^Next$/);
    await page.keyboard.press("Enter");

    await expect(guideHeading(page)).toHaveText("Share it");
    await audit(page, "tour: share (desktop)");
    await shot("5-share");
    await tabTo(page, /^Share it$/);
    await page.keyboard.press("Enter");
    await expect(shareDialog(page).getByRole("status")).toHaveText(/Link copied/);
    await audit(page, "tour: shared (desktop)");
    const link = await shareDialog(page).getByRole("textbox", { name: "Link" }).inputValue();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
    await shot("6-shared");

    await open(page);
    await page.waitForTimeout(300);
    await expect(welcome(page)).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe("skipping", () => {
  test("skipping the welcome: it doesn't come back, and the full editor is right there", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await welcome(page).getByRole("button", { name: "Skip, let me look around" }).click();
    await expect(welcome(page)).toBeHidden();
    await page.getByRole("button", { name: "Build", exact: true }).click();
    await expect(page.getByRole("complementary", { name: "Build your robot" })).toBeVisible();
    await open(page);
    await page.waitForTimeout(300);
    await expect(welcome(page)).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("Escape skips the welcome too", async ({ page }) => {
    await open(page);
    await expect(welcome(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(welcome(page)).toBeHidden();
    await open(page);
    await page.waitForTimeout(300);
    await expect(welcome(page)).toBeHidden();
  });

  test("skipping the tour partway: it stops, says where things are, and doesn't come back", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await welcome(page).getByRole("button", { name: /^Drive a robot/ }).click();
    await guide(page).getByRole("button", { name: /^Scout/ }).click();
    await expect(guideHeading(page)).toHaveText("Watch it go");
    await guide(page).getByRole("button", { name: "Skip the tour" }).click();
    await expect(guide(page)).toBeHidden();
    await expect(page.locator(".ui-toast")).toContainText("Tour skipped");
    // The demo drive stopped with it: the robot is the user's to drive.
    await expect.poll(() => page.evaluate(() => window.__paiSim.program().state)).toBe("none");
    await expect(page.locator("#drive-pad")).toBeVisible();
    await open(page);
    await page.waitForTimeout(300);
    await expect(welcome(page)).toBeHidden();
    await expect(guide(page)).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("a returning visitor gets the start screen back from the Paya Sim name", async ({ page }) => {
    await open(page);
    await page.keyboard.press("Escape");
    await expect(welcome(page)).toBeHidden();
    await page.getByRole("button", { name: /Paya Sim/ }).click();
    await expect(welcome(page)).toBeVisible();
    await expect(welcome(page).getByRole("button", { name: /^Drive a robot/ })).toBeFocused();
  });
});

test.describe("interruptions", () => {
  test("Reset during the drive starts the tour's drive over; it still finishes", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await welcome(page).getByRole("button", { name: /^Drive a robot/ }).click();
    await guide(page).getByRole("button", { name: /^Hauler/ }).click();
    await expect(guideStatus(page)).toContainText("is driving");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(guideStatus(page)).toContainText(/Hauler went \d+\.\d m/, { timeout: DRIVE_TIMEOUT });
    // Same robot, same drive: the same distance as an uninterrupted run (see firstRun.test.ts).
    await expect.poll(() => page.evaluate(() => window.__paiSim.program().state)).toBe("none");
    expect(errors).toEqual([]);
  });

  test("picking another scene mid-drive: the tour says so and can drive again", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await welcome(page).getByRole("button", { name: /^Drive a robot/ }).click();
    await guide(page).getByRole("button", { name: /^Scout/ }).click();
    await expect(guideStatus(page)).toContainText("is driving");
    await page.locator("#scene-picker").selectOption("arm");
    await expect(guideStatus(page)).toHaveText("The drive stopped before it finished.");
    await audit(page, "tour: interrupted");
    await guide(page).getByRole("button", { name: "Drive again" }).click();
    await expect(guideStatus(page)).toContainText(/Scout went \d+\.\d m/, { timeout: DRIVE_TIMEOUT });
    expect(await page.evaluate(() => window.__paiSim.scene())).toBe("build");
    expect(errors).toEqual([]);
  });

  test("Escape in the tour card doesn't end the tour", async ({ page }) => {
    await open(page);
    await welcome(page).getByRole("button", { name: /^Drive a robot/ }).click();
    await expect(guideHeading(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(guideHeading(page)).toHaveText("Pick a robot");
  });
});

test.describe("the other choices", () => {
  test("Build your own opens the builder on a robot", async ({ page }) => {
    await open(page);
    await welcome(page).getByRole("button", { name: /^Build your own/ }).click();
    await expect(page.getByRole("complementary", { name: "Build your robot" })).toBeVisible();
    expect(await page.evaluate(() => window.__paiSim.scene())).toBe("build");
  });

  test("Take on a challenge puts a suitable robot on the line track", async ({ page }) => {
    await open(page);
    await welcome(page).getByRole("button", { name: /^Take on a challenge/ }).click();
    await expect.poll(() => page.evaluate(() => window.__paiSim.env())).toBe("line");
    await expect(page.locator("#goal")).toBeVisible();
    expect(await page.evaluate(() => window.__paiSim.builderSpec().sensors)).toContain("line");
  });

  test("Open something shared: a pasted link opens on this site; anything else says why not", async ({ page, browser }) => {
    // Make a link the way a friend would.
    const friend = await browser.newContext({ baseURL: "http://localhost:4173/pai-sim/" });
    const fp = await friend.newPage();
    await open(fp, "./?env=maze");
    await fp.getByRole("button", { name: "Share recipe", exact: true }).click();
    const link = await shareDialog(fp).getByRole("textbox", { name: "Link" }).inputValue();
    await friend.close();
    // As if it came from another site.
    const pasted = link.replace(/^https?:\/\/[^/]+\//, "https://friend.example/");

    const errors = watchErrors(page);
    await open(page);
    await welcome(page).getByRole("button", { name: /^Open something shared/ }).click();
    const field = welcome(page).getByRole("textbox", { name: "Shared link" });
    await expect(field).toBeFocused();
    await field.fill("not a link");
    await welcome(page).getByRole("button", { name: "Open", exact: true }).click();
    await expect(welcome(page).getByRole("alert")).toContainText("doesn't look like a Paya Sim link");
    await audit(page, "welcome: link error");
    await page.screenshot({ path: `${SHOTS}/first-run-link-error-desktop.png` });
    await field.fill(pasted);
    await field.press("Enter");
    await expect(page.getByRole("region", { name: "Remix" })).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(() => window.__paiSim?.ready);
    expect(await page.evaluate(() => window.__paiSim.env())).toBe("maze");
    expect(new URL(page.url()).host).toBe("localhost:4173");
    expect(errors).toEqual([]);
  });

  test("the welcome stays away when the address says what to show", async ({ page }) => {
    await open(page, "./?scene=arm");
    await page.waitForTimeout(300);
    await expect(welcome(page)).toBeHidden();
  });
});
