/**
 * Issue #133: a part whose joint starts outside its allowed range used to
 * pass the ground check, then snap through the floor on the first step and
 * lift the rover onto a 40 cm stilt. On a 390×844 touch phone, in the
 * playground: upload the issue's "Jack" and put it on the robot. The
 * builder refuses it in plain words, nothing is put on the robot, and the
 * rover stays where it was.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const JACK = JSON.stringify({
  format: "paya-ingredient",
  version: 1,
  card: { name: "Jack", material: "plastic", attachments: [{ name: "b", pos: [0, 0, 0], axis: [0, 0, -1] }], joint: "none", collision: "box", license: "MIT" },
  shape: {
    kind: "mjcf",
    xml: '<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.01"><joint type="slide" axis="0 0 1" limited="true" range="-0.5 -0.4"/><geom type="box" size="0.03 0.03 0.03" mass="5"/></body>',
  },
});

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const mine = (page: Page) => builder(page).getByRole("region", { name: "My ingredients" });
const spec = (page: Page) => page.evaluate(() => window.__paiSim.builderSpec());
const rover = (page: Page) => page.evaluate(() => window.__paiSim.bodyPos("rover"));

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("a part whose joint would jump into the floor is refused, and the rover stays put", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto("./?env=playground");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();

  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
  await mine(page).locator('input[type="file"]').setInputFiles({ name: "jack.json", mimeType: "application/json", buffer: Buffer.from(JACK) });
  await expect(mine(page).getByRole("list")).toContainText("Jack");
  await expect(page.locator(".ui-toast")).toHaveCount(0, { timeout: 8_000 });

  const before = await rover(page);
  const put = mine(page).getByRole("button", { name: "Put on robot: Jack" });
  await put.scrollIntoViewIfNeeded();
  await put.tap();

  const alert = builder(page).getByRole("alert").filter({ hasText: "would kick the robot" });
  await expect(alert).toContainText('"Jack" would kick the robot as soon as it starts');
  await expect(alert).toContainText("Change that joint's range in the file so it includes 0, or pick another part.");
  // Nothing was put on: the robot that worked is kept.
  expect((await spec(page)).ingredients ?? []).toEqual([]);
  expect(await page.evaluate(() => window.__paiSim.loadError())).toBeNull();

  // The rover isn't kicked: a second later it's within 2 cm of where it was.
  await page.waitForTimeout(1000);
  const after = await rover(page);
  expect(Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2])).toBeLessThan(0.02);

  await alert.scrollIntoViewIfNeeded();
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);
  expect(bad).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/fix133-kick-refused-phone.png` });
  expect(errors).toEqual([]);
});
