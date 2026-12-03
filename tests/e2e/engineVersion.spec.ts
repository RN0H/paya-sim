/**
 * A3 browser checks: engine version handling. Recipes whose claimed result
 * was made with another MuJoCo build or policy runner (fixtures in
 * tests/share/engine-links.json) still open and run on a 390×844 touch
 * phone, and Details says in plain words that results may differ.
 * Test hooks only read state.
 */
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import { engineNote, type EngineMatch } from "../../src/share/version";

const SHOTS = "test-results/screenshots";
const LINKS = (JSON.parse(readFileSync(new URL("../share/engine-links.json", import.meta.url), "utf8")) as { links: { name: string; expect: EngineMatch; compressed: string }[] }).links;

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

for (const [i, link] of LINKS.entries()) {
  test(`${link.name}: opens, runs, and says results may differ`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`./#s=${link.compressed}`);
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
    expect(await page.evaluate(() => window.__paiSim.loadError())).toBeNull();
    expect(await page.evaluate(() => window.__paiSim.scene())).toBe("build");

    const bar = page.getByRole("region", { name: "Remix" });
    await expect(bar).toContainText("Remixed from “Sensor bot”");
    const note = engineNote(link.expect)!;
    // Behind Details, not on the first screen.
    await expect(bar.getByText(note)).toBeHidden();
    await bar.getByText("Details", { exact: true }).tap();
    await expect(bar.getByText(note)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if (i === 0) {
      await page.screenshot({ path: `${SHOTS}/engine-version-phone-details.png` });
      await settled(page);
      const axe = await new AxeBuilder({ page }).analyze();
      expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
    }

    // The recipe still runs.
    await bar.getByRole("button", { name: "Run its program" }).tap();
    await expect.poll(() => page.evaluate(() => window.__paiSim.program().state)).toBe("running");
    await expect.poll(() => page.evaluate(() => window.__paiSim.programTrace().length), { timeout: 30_000 }).toBeGreaterThan(50);
    expect((await page.evaluate(() => window.__paiSim.program())).state).toBe("running");
    expect(errors).toEqual([]);
  });
}

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });
  test("the version note behind Details", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`./#s=${LINKS[1]!.compressed}`);
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    const bar = page.getByRole("region", { name: "Remix" });
    await bar.getByText("Details", { exact: true }).click();
    await expect(bar.getByText(engineNote(LINKS[1]!.expect)!)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/engine-version-desktop-details.png` });
    expect(errors).toEqual([]);
  });
});
