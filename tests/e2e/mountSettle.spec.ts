/**
 * Issue #133: a part whose joint starts outside its allowed range used to
 * pass the ground check, then snap through the floor on the first step and
 * lift the rover onto a 40 cm stilt. On a 390×844 touch phone, in the
 * playground: upload the issue's "Jack" and put it on the robot. The
 * builder refuses it in plain words and nothing is put on the robot. A
 * harmless part whose joint also starts outside its range (a small knee
 * swinging in the air) still goes on, and the rover isn't kicked. A shared
 * recipe with the jack, served from a local Hugging Face-style fixture,
 * opens to a plain refusal instead of a launched robot.
 */
import { createHash } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import { shareUrl, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const JACK = JSON.stringify({
  format: "paya-ingredient",
  version: 1,
  card: { name: "Jack", material: "plastic", attachments: [{ name: "b", pos: [0, 0, 0], axis: [0, 0, -1] }], joint: "none", collision: "box", license: "MIT" },
  shape: {
    kind: "mjcf",
    xml: '<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.01"><joint name="lift" type="slide" axis="0 0 1" limited="true" range="-0.5 -0.4"/><geom type="box" size="0.03 0.03 0.03" mass="5"/></body>',
  },
});

const KNEE = JSON.stringify({
  format: "paya-ingredient",
  version: 1,
  card: { name: "Knee", material: "plastic", attachments: [{ name: "b", pos: [0, 0, 0], axis: [0, 0, -1] }], joint: "none", collision: "box", license: "MIT" },
  shape: {
    kind: "mjcf",
    xml: '<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.02"><joint type="hinge" axis="0 0 1" limited="true" range="0.3 0.5"/><geom type="capsule" size="0.005" fromto="0 0 0 0.03 0 0" mass="0.01"/></body>',
  },
});
const HF_FILE = "https://huggingface.co/paya-maker/parts/resolve/main/jack.paya.json";
const RETURNING = { cookies: [], origins: [{ origin: "http://localhost:4173", localStorage: [{ name: "paya.firstRun", value: "done" }] }] };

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

  const alert = builder(page).getByRole("alert").filter({ hasText: "would jump and kick the robot" });
  await expect(alert).toContainText('"Jack" would jump and kick the robot when it starts');
  await expect(alert).toContainText('its joint "lift" starts outside the range the file allows. Change the range to include 0, or pick another part.');
  // Nothing was put on: the robot that worked is kept, and the rover wasn't moved by the check.
  expect((await spec(page)).ingredients ?? []).toEqual([]);
  expect(await page.evaluate(() => window.__paiSim.loadError())).toBeNull();
  const after = await rover(page);
  expect(Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2])).toBeLessThan(0.02);

  await alert.scrollIntoViewIfNeeded();
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);
  expect(bad).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/fix133-kick-refused-phone.png` });
  expect(errors).toEqual([]);
});

test("a harmless part whose joint starts outside its range still goes on, and the rover isn't kicked", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto("./?env=playground");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
  await mine(page).locator('input[type="file"]').setInputFiles({ name: "knee.json", mimeType: "application/json", buffer: Buffer.from(KNEE) });
  await expect(mine(page).getByRole("list")).toContainText("Knee");
  const put = mine(page).getByRole("button", { name: "Put on robot: Knee" });
  await put.scrollIntoViewIfNeeded();
  await put.tap();
  await expect(builder(page).getByRole("region", { name: "On your robot" }).getByRole("listitem")).toHaveCount(1);
  await expect(builder(page).getByRole("alert").filter({ hasText: "kick the robot" })).toHaveCount(0);
  const fitted = await rover(page);
  await page.waitForTimeout(800);
  const later = await rover(page);
  expect(Math.hypot(later[0] - fitted[0], later[1] - fitted[1], later[2] - fitted[2])).toBeLessThan(0.02);
  expect(errors).toEqual([]);
});

test("a shared recipe with a part that kicks the robot opens to a plain refusal", async ({ browser }) => {
  const body = Buffer.from(JACK);
  const sha256 = createHash("sha256").update(body).digest("hex");
  const state: ShareState = {
    v: 2,
    env: "playground",
    robot: { version: 1, name: "Jack bot", chassis: "chassis_medium", wheels: "wheel_large", motor: "motor_fast", caster: "caster_ball", sensors: [], ingredients: [{ id: sha256, spot: "top", point: 0 }] },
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
  await expect.poll(() => page.evaluate(() => window.__paiSim.loadError())).toMatch(/^The robot in this link can't be built: "Jack" would jump and kick the robot when it starts/);
  await page.screenshot({ path: `${SHOTS}/fix133-link-refused-phone.png` });
  expect(errors).toEqual([]);
  await context.close();
});
