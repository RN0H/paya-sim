/**
 * Issue #144: a wound-up spring with a heavy damping moved the rover too
 * slowly for the #133 check (a fixed 0.5 s) to see, then lifted it 25 cm
 * within 6 s, in the builder and through a shared link. On a 390×844 touch
 * phone, in the playground: upload the critic's slow jack and put it on the
 * robot. The builder refuses it in plain words, nothing is put on, and the
 * rover isn't moved. A shared recipe with it, served from a local Hugging
 * Face-style fixture, opens to a plain refusal instead of a lifted robot.
 */
import { createHash } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { shareUrl, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const SLOW_JACK = JSON.stringify({
  format: "paya-ingredient",
  version: 1,
  card: { name: "Slow jack", material: "plastic", attachments: [{ name: "b", pos: [0, 0, 0], axis: [0, 0, -1] }], joint: "none", collision: "box", license: "MIT" },
  shape: {
    kind: "mjcf",
    xml: '<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.01"><joint name="lift" type="slide" axis="0 0 1" stiffness="2000" damping="8000" springref="-0.4"/><geom type="box" size="0.03 0.03 0.03" mass="5"/></body>',
  },
});
const HF_FILE = "https://huggingface.co/paya-maker/parts/resolve/main/slow-jack.paya.json";
const RETURNING = { cookies: [], origins: [{ origin: "http://localhost:4173", localStorage: [{ name: "paya.firstRun", value: "done" }] }] };
const WORDS = '"Slow jack" has a wound-up spring: left alone for a while, it would push the robot over or off the ground. Its joint "lift" doesn\'t start where its spring rests.';

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const mine = (page: Page) => builder(page).getByRole("region", { name: "My ingredients" });
const spec = (page: Page) => page.evaluate(() => window.__paiSim.builderSpec());
const rover = (page: Page) => page.evaluate(() => window.__paiSim.bodyPos("rover"));

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("a part with a slow, wound-up spring is refused, and the rover stays put", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto("./?env=playground");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();

  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
  await mine(page).locator('input[type="file"]').setInputFiles({ name: "slow-jack.json", mimeType: "application/json", buffer: Buffer.from(SLOW_JACK) });
  await expect(mine(page).getByRole("list")).toContainText("Slow jack");
  await expect(page.locator(".ui-toast")).toHaveCount(0, { timeout: 8_000 });

  const before = await rover(page);
  const put = mine(page).getByRole("button", { name: "Put on robot: Slow jack" });
  await put.scrollIntoViewIfNeeded();
  await put.tap();

  const alert = builder(page).getByRole("alert").filter({ hasText: "wound-up spring" });
  await expect(alert).toContainText(WORDS);
  await expect(alert).toContainText("Set the spring's rest position (springref) to 0, or pick another part.");
  // Nothing was put on: the robot that worked is kept, and the check didn't move the rover.
  expect((await spec(page)).ingredients ?? []).toEqual([]);
  expect(await page.evaluate(() => window.__paiSim.loadError())).toBeNull();
  await page.waitForTimeout(1_000);
  const after = await rover(page);
  expect(Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2])).toBeLessThan(0.02);

  await alert.scrollIntoViewIfNeeded();
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);
  expect(bad).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/fix144-slow-spring-refused-phone.png` });
  expect(errors).toEqual([]);
});

test("a shared recipe with a slow, wound-up spring opens to a plain refusal", async ({ browser }) => {
  const body = Buffer.from(SLOW_JACK);
  const sha256 = createHash("sha256").update(body).digest("hex");
  const state: ShareState = {
    v: 2,
    env: "playground",
    robot: { version: 1, name: "Slow jack bot", chassis: "chassis_medium", wheels: "wheel_large", motor: "motor_fast", caster: "caster_ball", sensors: [], ingredients: [{ id: sha256, spot: "top", point: 0 }] },
    ingredients: [{ sha256, url: HF_FILE, format: "paya-ingredient", license: "MIT" }],
  };
  const context = await browser.newContext({ storageState: RETURNING, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.route(/^https:\/\//, (route) =>
    route.request().url() === HF_FILE
      ? route.fulfill({ status: 200, body, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } })
      : route.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } }),
  );
  await page.goto(await shareUrl("http://localhost:4173/pai-sim/", state));
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
  await expect.poll(() => page.evaluate(() => window.__paiSim.loadError())).toContain(`The robot in this link can't be built: ${WORDS}`);
  await page.screenshot({ path: `${SHOTS}/fix144-link-refused-phone.png` });
  expect(errors).toEqual([]);
  await context.close();
});
