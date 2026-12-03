/**
 * #116: the accessibility audits wait for colour fades to finish.
 *
 * Switching light/dark starts a short background-colour fade on buttons, and
 * an audit that read a button mid-fade reported contrast problems that
 * weren't there (a flaky red `npm run check`). Every audit now calls
 * `settled()` first; these tests pin down that it really waits.
 */
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settle";

async function open(page: Page): Promise<void> {
  await page.goto("./");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

for (const [from, to] of [
  ["light", "dark"],
  ["dark", "light"],
] as const) {
  test(`after switching ${from} → ${to}, settled() waits until buttons show their final colours`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: from, reducedMotion: "no-preference" });
    await open(page);
    await settled(page);
    const before = await page.locator("#pause").evaluate((el) => getComputedStyle(el).backgroundColor);

    // Stretch the fade to 3 s, so it is certainly still running when we look, even on a slow
    // machine, and so settled() is shown to wait far longer than the old fixed 300 ms sleep.
    await page.addStyleTag({ content: ":root { --motion-fast: 3000ms !important; }" });
    await page.emulateMedia({ colorScheme: to });
    // The switch starts fades (this is what the audits used to catch mid-way).
    const fading = await page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSTransition && a.playState !== "finished").length);
    expect(fading, "switching the colour scheme starts colour fades").toBeGreaterThan(0);

    await settled(page);
    const state = await page.locator("#pause").evaluate((el) => {
      const running = document.getAnimations().filter((a) => a.playState === "running" || a.pending).length;
      const shown = getComputedStyle(el).backgroundColor;
      // The colour with no fade at all: what the scheme's tokens say.
      const off = document.createElement("style");
      off.textContent = "*, *::before, *::after { transition: none !important; animation: none !important; }";
      document.head.append(off);
      const final = getComputedStyle(el).backgroundColor;
      off.remove();
      return { running, shown, final };
    });
    expect(state.running, "nothing is still fading").toBe(0);
    expect(state.shown, "the button shows its final colour").toBe(state.final);
    expect(state.final, "the scheme really changed the button").not.toBe(before);
  });
}

test("settled() says what is still moving instead of letting an audit read it mid-way", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const el = document.createElement("div");
    el.id = "slow-fade";
    document.body.append(el);
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 60_000 });
  });
  await expect(settled(page, 300)).rejects.toThrow(/still running.*slow-fade/);
});
