/**
 * A9: putting your own ingredient on a robot.
 *
 * The acceptance run, on a 390×844 touch phone with taps only: upload an
 * STL, fill the card (including a point tapped on the 3D preview), put it
 * on the rover, use the tapped point, drive it with the on-screen pad,
 * reload and find it under "My ingredients". (Native menus are set with
 * `selectOption` and the pad is held with touch pointer events, as in the
 * other phone tests: Playwright can't tap inside an OS menu or hold a tap.) While the part is on the robot, "Share recipe"
 * says to share the ingredient first instead of making a link that would
 * break. On desktop, with the keyboard only: an MJCF part moved to another
 * spot and attachment point, taken off again, and removing a part from My
 * ingredients takes it off the robot too. Every state passes axe and is
 * screenshotted.
 */
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const ingredient = (name: string) => fileURLToPath(new URL(`../fixtures/ingredients/${name}`, import.meta.url));
const pkg = (name: string) => JSON.parse(readFileSync(ingredient(name), "utf8")) as { shape: { data?: string } };
/** The wheel fixture's mesh (60 × 20 × 60 mm) as a plain .stl file. */
const wheelStl = () => ({ name: "chunky_wheel.stl", mimeType: "model/stl", buffer: Buffer.from(pkg("wheel-stl.json").shape.data!, "base64") });

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function open(page: Page): Promise<void> {
  await page.goto("./");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
}

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, `${name}: serious or critical accessibility violations`).toEqual([]);
}

async function bigEnough(scope: ReturnType<Page["locator"]>): Promise<void> {
  for (const c of [...(await scope.getByRole("button").all()), ...(await scope.getByRole("combobox").all())]) {
    if (!(await c.isVisible())) continue;
    const box = (await c.boundingBox())!;
    expect(Math.min(box.width, box.height), (await c.getAttribute("aria-label")) ?? (await c.innerText())).toBeGreaterThanOrEqual(44);
  }
}

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const mine = (page: Page) => builder(page).getByRole("region", { name: "My ingredients" });
const onRobot = (page: Page) => builder(page).getByRole("region", { name: "On your robot" });
const editor = (page: Page) => page.getByRole("dialog", { name: "Make an ingredient" });
const spec = (page: Page) => page.evaluate(() => window.__paiSim.builderSpec());
const roverX = (page: Page) => page.evaluate(() => window.__paiSim.bodyPos("rover")[0]);

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("upload an STL, fill the card, put it on the rover, drive it, reload and find it (taps only)", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
    const add = mine(page).getByRole("button", { name: "Add an ingredient" });
    await add.scrollIntoViewIfNeeded();
    const chooser = page.waitForEvent("filechooser");
    await add.tap();
    await (await chooser).setFiles(wheelStl());

    // The card: rubber, and it spins where it's attached.
    const ed = editor(page);
    await expect(ed).toBeVisible();
    await ed.getByLabel("Made of").selectOption("rubber");
    await ed.getByLabel("When it's on a robot").selectOption("hinge");
    // A second attachment point, tapped on the part in the 3D preview.
    const canvas = ed.locator("canvas");
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(ed.locator(".ce-points > li")).toHaveCount(2);
    await ed.getByRole("button", { name: "Add to My ingredients" }).tap();
    await expect(ed).toBeHidden();
    await expect(mine(page).getByRole("list")).toContainText("Chunky wheel");
    await expect(onRobot(page)).toBeHidden();

    // Put it on the robot: it goes on top, and the robot is rebuilt with it.
    const put = mine(page).getByRole("button", { name: "Put on robot: Chunky wheel" });
    await put.scrollIntoViewIfNeeded();
    await put.tap();
    await expect(onRobot(page)).toBeVisible();
    const row = onRobot(page).getByRole("listitem");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Chunky wheel");
    await expect(row).toContainText("It spins freely where it's attached, like a turntable on that spot.");
    await expect(row.getByRole("combobox", { name: "Where Chunky wheel goes" })).toHaveValue("top");
    await expect.poll(async () => (await spec(page)).ingredients?.map((m) => m.spot)).toEqual(["top"]);
    expect(await page.evaluate(() => window.__paiSim.scene())).toBe("build");
    // The part is in the physics, on top of the chassis.
    const [, , partZ] = await page.evaluate(() => window.__paiSim.bodyPos("ing0_part"));
    const [, , roverZ] = await page.evaluate(() => window.__paiSim.bodyPos("rover"));
    expect(partZ).toBeGreaterThan(roverZ);
    await bigEnough(mine(page));
    await bigEnough(onRobot(page));
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), "no horizontal scroll").toBe(false);
    await onRobot(page).scrollIntoViewIfNeeded();
    await audit(page, "a part on the robot, phone");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/a9-attach-phone.png` });

    // The tapped point touches the robot instead of the bottom one, then back again.
    const touches = row.getByRole("combobox", { name: "Touches at: which point of Chunky wheel touches the robot" });
    await touches.selectOption({ label: "point1" });
    await expect.poll(async () => (await spec(page)).ingredients?.[0]?.point).toBe(1);
    await expect(builder(page).locator(".b-errors").first()).toBeHidden();
    await page.screenshot({ path: `${SHOTS}/a9-attach-point1-phone.png` });
    await touches.selectOption({ label: "bottom" });
    await expect.poll(async () => (await spec(page)).ingredients?.[0]?.point).toBe(0);

    // Move it to the back.
    await row.getByRole("combobox", { name: "Where Chunky wheel goes" }).selectOption("back");
    await expect.poll(async () => (await spec(page)).ingredients?.map((m) => m.spot)).toEqual(["back"]);
    await expect(builder(page).locator(".b-errors").first()).toBeHidden();

    // Drive it with the on-screen pad.
    const x0 = await roverX(page);
    const fwd = page.getByRole("button", { name: "Forward" });
    await fwd.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true });
    await page.waitForTimeout(1500);
    await fwd.dispatchEvent("pointerup", { pointerType: "touch", isPrimary: true });
    expect((await roverX(page)) - x0).toBeGreaterThan(0.3);
    expect(await page.evaluate(() => window.__paiSim.loadError())).toBeNull();
    await page.screenshot({ path: `${SHOTS}/a9-attach-driven-phone.png` });

    // Sharing: the part is only in this browser, so the dialog says to share it first instead of making a link.
    await builder(page).getByRole("button", { name: "Close the builder" }).tap();
    await page.getByRole("banner").getByRole("button", { name: "Share recipe" }).tap();
    const share = page.getByRole("dialog", { name: "Share recipe" });
    await expect(share).toContainText("Share the ingredient first.");
    await expect(share).toContainText("“Chunky wheel”");
    await expect(share.getByRole("textbox", { name: "Link" })).toBeHidden();
    await audit(page, "share with a private ingredient, phone");
    await page.screenshot({ path: `${SHOTS}/a9-share-ingredient-first-phone.png` });
    await share.getByRole("button", { name: "Close sharing" }).tap();

    // Kept: after a reload, it's still under My ingredients, ready to put on again.
    await open(page);
    await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
    await expect(mine(page).getByRole("list")).toContainText("Chunky wheel");
    await mine(page).getByRole("button", { name: "Put on robot: Chunky wheel" }).tap();
    await expect(onRobot(page).getByRole("listitem")).toHaveCount(1);
    await expect.poll(async () => (await spec(page)).ingredients?.length).toBe(1);
    expect(errors).toEqual([]);
  });
});

test("desktop, keyboard only: move a part, pick its attachment point, take it off, and removing it takes it off too", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
  // The L bracket (an MJCF part with two attachment points: "base" and "face").
  await mine(page).locator('input[type="file"]').setInputFiles(ingredient("bracket-mjcf.json"));
  await expect(mine(page).getByRole("list")).toContainText("L bracket");
  await expect(page.locator(".ui-toast")).toHaveCount(0, { timeout: 8_000 });

  const put = mine(page).getByRole("button", { name: "Put on robot: L bracket" });
  await put.focus();
  await page.keyboard.press("Enter");
  const row = onRobot(page).getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("It's fixed in place.");

  // Where: to the front, with the keyboard.
  const where = row.getByRole("combobox", { name: "Where L bracket goes" });
  await where.focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(async () => (await spec(page)).ingredients?.[0]?.spot).toBe("front");
  await expect(where).toBeFocused(); // focus stays on the control after the robot is rebuilt

  // Touches at: its upright face instead of its base.
  const point = row.getByRole("combobox", { name: "Touches at: which point of L bracket touches the robot" });
  await expect(point).toHaveValue("0");
  await point.focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(async () => (await spec(page)).ingredients?.[0]?.point).toBe(1);
  await expect(point).toBeFocused();

  // With the distance sensor on, a part at the front gets a plain note.
  await builder(page).getByRole("checkbox", { name: /Distance sensor/ }).check();
  await expect(onRobot(page)).toContainText("may block the distance sensor");
  await onRobot(page).scrollIntoViewIfNeeded();
  await audit(page, "a part on the robot, desktop");
  await page.screenshot({ path: `${SHOTS}/a9-attach-desktop.png` });

  // Take it off: focus goes back to "Put on robot".
  await row.getByRole("button", { name: "Take off: L bracket" }).focus();
  await page.keyboard.press("Enter");
  await expect(onRobot(page)).toBeHidden();
  await expect(put).toBeFocused();
  expect((await spec(page)).ingredients).toBeUndefined();

  // Put it on again, then remove it from My ingredients: the robot drops it too.
  await page.keyboard.press("Enter");
  await expect(row).toHaveCount(1);
  await mine(page).getByRole("button", { name: "Remove L bracket" }).focus();
  await page.keyboard.press("Enter");
  await expect(onRobot(page)).toBeHidden();
  await expect.poll(async () => (await spec(page)).ingredients).toBeUndefined();
  expect(await page.evaluate(() => window.__paiSim.loadError())).toBeNull();
  expect(errors).toEqual([]);
});

test("desktop: every spot is taken, and the builder says so", async ({ page }) => {
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
  await mine(page).locator('input[type="file"]').setInputFiles(ingredient("bracket-mjcf.json"));
  const put = mine(page).getByRole("button", { name: "Put on robot: L bracket" });
  for (let i = 0; i < 3; i++) await put.click();
  await expect(onRobot(page).getByRole("listitem")).toHaveCount(3);
  await expect.poll(async () => (await spec(page)).ingredients?.map((m) => m.spot)).toEqual(["top", "front", "back"]);
  await put.click();
  await expect(builder(page).getByRole("alert").filter({ hasText: "Take one off" })).toContainText("Your robot has a part on top, at the front and at the back.");
  // Swapping spots: moving the top part to the back swaps it with the part that was there.
  await onRobot(page).getByRole("listitem").first().getByRole("combobox", { name: "Where L bracket goes" }).selectOption("back");
  await expect.poll(async () => (await spec(page)).ingredients?.map((m) => m.spot)).toEqual(["back", "front", "top"]);
});
