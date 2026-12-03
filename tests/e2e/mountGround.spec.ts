/**
 * Issue #54: a part that would reach into the ground is refused in plain
 * words, and the robot isn't kicked. On a 390×844 touch phone, in the
 * playground: put the issue's 30 cm ruler on the rover, move it to the
 * front, then ask for it to touch at its flat base (which would stand it
 * 15 cm down into the floor). The builder says why, keeps the last robot
 * that worked, and the rover stays where it was.
 */
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const RULER = JSON.stringify({
  format: "paya-ingredient",
  version: 1,
  card: {
    name: "Ruler",
    material: "plastic",
    attachments: [
      { name: "end", pos: [-0.15, 0, 0], axis: [-1, 0, 0] },
      { name: "base", pos: [0, 0, -0.003], axis: [0, 0, -1] },
    ],
    joint: "none",
    collision: "box",
    license: "MIT",
  },
  shape: { kind: "mjcf", xml: '<geom name="bar" type="box" size="0.15 0.015 0.003"/>' },
});

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const mine = (page: Page) => builder(page).getByRole("region", { name: "My ingredients" });
const onRobot = (page: Page) => builder(page).getByRole("region", { name: "On your robot" });
const spec = (page: Page) => page.evaluate(() => window.__paiSim.builderSpec());
const rover = (page: Page) => page.evaluate(() => window.__paiSim.bodyPos("rover"));

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("a part that would reach into the ground is refused, and the rover stays put", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto("./?env=playground");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();

  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
  await mine(page).locator('input[type="file"]').setInputFiles({ name: "ruler.json", mimeType: "application/json", buffer: Buffer.from(RULER) });
  await expect(mine(page).getByRole("list")).toContainText("Ruler");
  await expect(page.locator(".ui-toast")).toHaveCount(0, { timeout: 8_000 });

  const put = mine(page).getByRole("button", { name: "Put on robot: Ruler" });
  await put.scrollIntoViewIfNeeded();
  await put.tap();
  const row = onRobot(page).getByRole("listitem");
  await expect(row).toHaveCount(1);

  // At the front, touching at its end: it sticks straight out ahead, clear of the ground.
  await row.getByRole("combobox", { name: "Where Ruler goes" }).selectOption("front");
  await expect.poll(async () => (await spec(page)).ingredients?.[0]?.spot).toBe("front");
  const errorsBox = builder(page).locator(".b-errors").first();
  await expect(errorsBox).toBeHidden();
  // Fitted there, the rover settles where it is: no kick.
  const fitted = await rover(page);
  await page.waitForTimeout(800);
  const before = await rover(page);
  expect(Math.hypot(before[0] - fitted[0], before[1] - fitted[1], before[2] - fitted[2])).toBeLessThan(0.02);

  // Touching at its flat base, it would stand 15 cm down into the floor: refused, in plain words.
  const touches = row.getByRole("combobox", { name: "Touches at: which point of Ruler touches the robot" });
  await touches.selectOption({ label: "base" });
  const alert = builder(page).getByRole("alert").filter({ hasText: "would touch the ground" });
  await expect(alert).toContainText('"Ruler" would touch the ground at the front. Try it on top, or pick another attachment point.');
  // The robot that worked is kept, and the menu shows what's really on it.
  expect((await spec(page)).ingredients?.[0]).toMatchObject({ spot: "front", point: 0 });
  await expect(touches).toHaveValue("0");
  expect(await page.evaluate(() => window.__paiSim.loadError())).toBeNull();

  // The rover isn't kicked: a second later it's within 2 cm of where it was.
  await page.waitForTimeout(1000);
  const after = await rover(page);
  expect(Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2])).toBeLessThan(0.02);

  await alert.scrollIntoViewIfNeeded();
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);
  expect(bad).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/fix54-ground-refused-phone.png` });
  expect(errors).toEqual([]);
});
