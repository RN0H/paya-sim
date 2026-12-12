/**
 * #30: a part the physics engine won't build is refused in plain words. The
 * issue's repro (a box 1e-9 m across) used to show MuJoCo's own message
 * ("mjMINVAL … Element name 'ingredient', id 1, line 7") in My ingredients.
 * Phone (390×844 touch) and desktop, light and dark; axe on the refused state.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settle";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const JARGON = /mjMINVAL|Element name|Element '|\bid \d|line \d|XML Error|in geom\b/;

function tinyGeom(): Buffer {
  const b = JSON.parse(readFileSync(fileURLToPath(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url)), "utf8")) as Record<string, unknown>;
  b.shape = { kind: "mjcf", xml: '<geom type="box" size="1e-9 1e-9 1e-9"/><site name="mount" pos="0 0 0" size="0.004"/>' };
  return Buffer.from(JSON.stringify(b));
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const mine = (page: Page) => builder(page).getByRole("region", { name: "My ingredients" });

async function refuseTinyPart(page: Page, touch: boolean): Promise<void> {
  await page.goto("./");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
  const build = page.getByRole("banner").getByRole("button", { name: "Build", exact: true });
  await (touch ? build.tap() : build.click());
  await expect(builder(page)).toBeVisible();
  const add = mine(page).getByRole("button", { name: "Add an ingredient" });
  await add.scrollIntoViewIfNeeded();
  const chooser = page.waitForEvent("filechooser");
  await (touch ? add.tap() : add.click());
  await (await chooser).setFiles({ name: "tiny-geom.json", mimeType: "application/json", buffer: tinyGeom() });
  const alert = mine(page).getByRole("alert");
  await expect(alert).toHaveText('Couldn\'t add "tiny-geom.json". The part is too small or too light to simulate. Make it bigger or give it a mass.');
  await expect(alert).not.toHaveText(JARGON);
  await expect(mine(page)).toContainText("None yet.");
  await alert.scrollIntoViewIfNeeded();
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, "serious or critical accessibility violations").toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`on a phone, ${colorScheme}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme });
    test("a part too small to simulate is refused in plain words", async ({ page }) => {
      const errors = watchErrors(page);
      await refuseTinyPart(page, true);
      await page.screenshot({ path: `${SHOTS}/fix30-plain-refusal-phone-${colorScheme}.png` });
      expect(errors).toEqual([]);
    });
  });
}

test("desktop: the same part is refused in the same plain words", async ({ page }) => {
  const errors = watchErrors(page);
  await refuseTinyPart(page, false);
  await page.screenshot({ path: `${SHOTS}/fix30-plain-refusal-desktop.png` });
  expect(errors).toEqual([]);
});
