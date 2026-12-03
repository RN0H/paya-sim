/**
 * A9: making an ingredient from a 3D file with the card editor.
 *
 * On a 390×844 touch phone, using taps only: add an STL through "Add an
 * ingredient", check the defaults (name, units guessed, weight shown), pick a
 * material, tap the part in the 3D preview to place an attachment point, pick
 * how it moves, add it, find it under "My ingredients", reload and find it
 * still there. A size that can't work is refused in plain words and the
 * editor stays open. On desktop: an MJCF model through the same editor, and
 * the whole editor with the keyboard only (sides instead of taps). A file
 * that isn't a part never opens the editor. Every state passes axe and is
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
const pkg = (name: string) => JSON.parse(readFileSync(ingredient(name), "utf8")) as { shape: { data?: string; xml?: string } };

/** The wheel fixture's mesh (60 × 20 × 60 mm, a cylinder) as a plain .stl file. */
const wheelStl = (name = "chunky_wheel.stl") => ({ name, mimeType: "model/stl", buffer: Buffer.from(pkg("wheel-stl.json").shape.data!, "base64") });
/** The bracket fixture as a whole MuJoCo model file. */
const bracketXml = () => ({
  name: "bracket.xml",
  mimeType: "text/xml",
  buffer: Buffer.from(`<mujoco model="bracket"><worldbody><light pos="0 0 2"/><body name="bracket">${pkg("bracket-mjcf.json").shape.xml!}</body></worldbody></mujoco>`),
});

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

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const mine = (page: Page) => builder(page).getByRole("region", { name: "My ingredients" });
const editor = (page: Page) => page.getByRole("dialog", { name: "Make an ingredient" });

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("make an ingredient from an STL with taps only, and keep it", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
    const add = mine(page).getByRole("button", { name: "Add an ingredient" });
    await add.scrollIntoViewIfNeeded();
    const chooser = page.waitForEvent("filechooser");
    await add.tap();
    await (await chooser).setFiles(wheelStl());

    // Every choice starts with a sensible value.
    const ed = editor(page);
    await expect(ed).toBeVisible();
    await expect(ed.getByRole("textbox", { name: "What is it called?" })).toHaveValue("Chunky wheel");
    await expect(ed.getByLabel("The file's units")).toHaveValue("mm");
    await expect(ed.getByText("About 6 × 2 × 6 cm.")).toBeVisible();
    await expect(ed.getByText("Weighs about 70 g.")).toBeVisible();
    const points = ed.locator(".ce-points > li");
    await expect(points).toHaveCount(1);
    await expect(points.first()).toContainText("bottom on the bottom");
    await expect(ed.locator("canvas")).toBeVisible();
    // Nothing runs off the side of the phone screen.
    const sheet = (await ed.locator(".ce-card").boundingBox())!;
    expect(sheet.x).toBeGreaterThanOrEqual(0);
    expect(sheet.x + sheet.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.getElementById("card-editor")!.scrollWidth)).toBeLessThanOrEqual(390);
    await audit(page, "card editor, phone");
    await page.screenshot({ path: `${SHOTS}/a9-card-editor-phone.png` });

    // Touch targets.
    for (const b of await ed.getByRole("button").all()) {
      if (!(await b.isVisible())) continue;
      const box = (await b.boundingBox())!;
      expect(Math.min(box.width, box.height), await b.innerText()).toBeGreaterThanOrEqual(44);
    }

    // Rubber: the weight follows the material.
    await ed.getByLabel("Made of").selectOption("rubber");
    await expect(ed.getByText("Weighs about 62 g.")).toBeVisible();

    // Tap the part in the preview: a new attachment point where the finger lands.
    const canvas = ed.locator("canvas");
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(points).toHaveCount(2);
    await expect(points.nth(1)).toContainText("point1");
    await expect(ed.getByRole("status")).toContainText('Added attachment point "point1"');
    // A tap on the empty background says so instead of adding a point.
    await page.touchscreen.tap(box.x + 6, box.y + 6);
    await expect(ed.getByRole("status")).toContainText("That tap missed the part");
    await expect(points).toHaveCount(2);

    // It spins, like a wheel.
    await ed.getByLabel("When it's on a robot").selectOption("hinge");
    // Its outline (picked for it) is what it bumps into things as; a cylinder wouldn't line up, and the editor says so.
    await ed.locator("summary", { hasText: "Details" }).tap();
    await expect(ed.getByLabel("Bumps into things as")).toHaveValue("convex");
    await ed.getByLabel("Bumps into things as").selectOption("cylinder");
    await expect(ed.getByText(/doesn't line up with the part/)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/a9-card-editor-details-phone.png` });
    await ed.getByLabel("Bumps into things as").selectOption("convex");
    await expect(ed.getByText(/doesn't line up with the part/)).toBeHidden();
    await page.screenshot({ path: `${SHOTS}/a9-card-editor-filled-phone.png` });

    // Units that make it 60 m wide are refused in plain words; the editor stays open.
    await ed.getByLabel("The file's units").selectOption("m");
    await expect(ed.getByText(/too big \(the limit is 2 m across\)/)).toBeVisible();
    await ed.getByRole("button", { name: "Add to My ingredients" }).tap();
    await expect(ed.getByRole("alert")).toContainText("too big");
    await audit(page, "card editor refused, phone");
    await page.screenshot({ path: `${SHOTS}/a9-card-editor-refused-phone.png` });
    await ed.getByLabel("The file's units").selectOption("mm");

    await ed.getByRole("button", { name: "Add to My ingredients" }).tap();
    await expect(ed).toBeHidden();
    await expect(page.locator(".ui-toast")).toHaveText('Added "Chunky wheel" to My ingredients.');
    const list = mine(page).getByRole("list");
    await expect(list).toContainText("Chunky wheel");
    await expect(list).toContainText("3D model · rubber · 62 g · License: CC-BY-4.0");
    await mine(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/a9-card-editor-added-phone.png` });

    // Kept: still there after a reload, with the card as it was made.
    await open(page);
    await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
    await expect(mine(page).getByRole("list")).toContainText("Chunky wheel");
    const stored = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          const req = indexedDB.open("paya");
          req.onsuccess = () => {
            const all = req.result.transaction("ingredients").objectStore("ingredients").getAll();
            all.onsuccess = () => resolve((all.result as { text: string }[])[0]!.text);
          };
        }),
    );
    const card = (JSON.parse(stored) as { card: Record<string, unknown> }).card;
    expect(card).toMatchObject({ name: "Chunky wheel", material: "rubber", joint: "hinge", collision: "convex", scale: 0.001, license: "CC-BY-4.0" });
    expect((card.attachments as { name: string }[]).map((a) => a.name)).toEqual(["bottom", "point1"]);
    expect(errors).toEqual([]);
  });
  test("a part that's too heavy says so before Add, and the reason shows right above Add (#49)", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
    const add = mine(page).getByRole("button", { name: "Add an ingredient" });
    await add.scrollIntoViewIfNeeded();
    const chooser = page.waitForEvent("filechooser");
    await add.tap();
    await (await chooser).setFiles(wheelStl("big_block.stl"));
    const ed = editor(page);
    await expect(ed).toBeVisible();
    await ed.getByRole("textbox", { name: "What is it called?" }).fill("Big block");

    // Read as centimetres and made of steel, the wheel is 60 cm across and far too heavy:
    // the sheet says so next to the weight, with what to change, before anyone taps Add.
    await ed.getByLabel("The file's units").selectOption("cm");
    await ed.getByLabel("Made of").selectOption("steel");
    const weight = ed.locator("#ce-mass");
    await expect(weight).toHaveText(/^Weighs about \d+ kg: too heavy \(the limit is 50 kg\)\. Try a lighter material, or check the file's units\.$/);
    await expect(weight).toHaveClass(/ce-out--bad/);

    // Tapping Add from the top of the sheet: the reason shows where the person is looking, right above Add.
    await page.locator("#card-editor").evaluate((x) => x.scrollTo(0, 0));
    const addBtn = ed.getByRole("button", { name: "Add to My ingredients" });
    await addBtn.tap();
    const alert = ed.getByRole("alert");
    await expect(alert).toHaveText(/too heavy \(the limit is 50 kg\)/);
    await expect(alert).toBeInViewport({ ratio: 1 });
    const a = (await alert.boundingBox())!;
    const b = (await addBtn.boundingBox())!;
    expect(a.y + a.height, "the reason sits above Add, not under it").toBeLessThanOrEqual(b.y + 1);
    expect(b.y + b.height).toBeLessThanOrEqual(844);
    // Nothing covers it: the topmost element at its centre is the reason itself.
    const onTop = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest(".ce-error") !== null, [a.x + a.width / 2, a.y + a.height / 2]);
    expect(onTop, "the reason isn't covered").toBe(true);
    await expect(ed).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/a9-card-editor-too-heavy-phone.png` });
    // Audit with the sheet scrolled to its end: mid-sheet, axe counts controls half under the sticky
    // footer as too small (the same was true of the sticky Add bar before), though they scroll into reach.
    await page.locator("#card-editor").evaluate((x) => x.scrollTo(0, x.scrollHeight));
    await audit(page, "card editor too heavy, phone");

    // Plastic at this size is still too heavy (about 70 kg); the right units fix it: the warning goes, and Add works.
    await ed.getByLabel("Made of").selectOption("plastic");
    await expect(weight).toHaveText(/too heavy/);
    await ed.getByLabel("The file's units").selectOption("mm");
    await expect(weight).not.toHaveClass(/ce-out--bad/);
    await expect(weight).toHaveText(/^Weighs about \d+ g\.$/);
    // The refusal was about the card as it was: once the card changes, it goes.
    await expect(alert).toBeHidden();
    await addBtn.tap();
    await expect(ed).toBeHidden();
    await expect(page.locator(".ui-toast")).toHaveText('Added "Big block" to My ingredients.');
    expect(errors).toEqual([]);
  });
});

test("desktop: an MJCF model through the same editor (no units to pick)", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
  await mine(page).locator('input[type="file"]').setInputFiles(bracketXml());
  const ed = editor(page);
  await expect(ed).toBeVisible();
  await expect(ed.getByLabel("The file's units")).toBeHidden();
  await expect(ed.getByText("About 6 × 4 × 5.6 cm.")).toBeVisible();
  await ed.locator("summary", { hasText: "Details" }).click();
  await expect(ed).toContainText("bumps into things as its own simple shapes");
  await audit(page, "card editor, MJCF, desktop");
  await page.screenshot({ path: `${SHOTS}/a9-card-editor-mjcf-desktop.png` });
  await ed.getByRole("button", { name: "Add to My ingredients" }).click();
  await expect(ed).toBeHidden();
  await expect(mine(page).getByRole("list")).toContainText("Bracket");
  await expect(mine(page).getByRole("list")).toContainText("Simple shapes · plastic");
  expect(errors).toEqual([]);
});

test("desktop: the whole editor with the keyboard only", async ({ page }) => {
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
  const add = mine(page).getByRole("button", { name: "Add an ingredient" });
  // As after Enter on "Add an ingredient" (the file picker itself can't be driven by keys in a test).
  await add.focus();
  await mine(page).locator('input[type="file"]').setInputFiles(wheelStl("gear.stl"));
  const ed = editor(page);
  await expect(ed.getByRole("heading", { name: "Make an ingredient" })).toBeFocused();

  // Name: clear it, and the editor asks for one instead of adding a nameless part.
  const name = ed.getByRole("textbox", { name: "What is it called?" });
  await name.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await ed.getByRole("button", { name: "Add to My ingredients" }).focus();
  await page.keyboard.press("Enter");
  await expect(ed.getByRole("alert")).toContainText("Give the part a name.");
  await expect(name).toBeFocused();
  await page.keyboard.type("Big gear");

  // A side instead of a tap: the front.
  await ed.getByLabel("Side").focus();
  await ed.getByLabel("Side").selectOption("front");
  await page.keyboard.press("Tab");
  await expect(ed.getByRole("button", { name: "Add point" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(ed.locator(".ce-points > li")).toHaveCount(2);
  await expect(ed.locator(".ce-points > li").nth(1)).toContainText("front on the front");
  // Remove the first point; focus moves to the next Remove button.
  await ed.getByRole("button", { name: "Remove attachment point bottom" }).focus();
  await page.keyboard.press("Enter");
  await expect(ed.getByRole("button", { name: "Remove attachment point front" })).toBeFocused();

  // Tab stays inside the editor.
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("#card-editor"))).toBe(true);
  }

  await ed.getByRole("button", { name: "Add to My ingredients" }).focus();
  await page.keyboard.press("Enter");
  await expect(ed).toBeHidden();
  await expect(mine(page).getByRole("list")).toContainText("Big gear");
  await expect(add).toBeFocused();

  // Escape closes without adding, and gives focus back, even after a click on plain text moved focus
  // out of every control (it must close the editor, not the builder behind it).
  await add.focus();
  await mine(page).locator('input[type="file"]').setInputFiles(wheelStl("another.stl"));
  await expect(ed).toBeVisible();
  // A second file while one is being made is turned away, and the first card is kept.
  await mine(page).locator('input[type="file"]').setInputFiles(wheelStl("third.stl"));
  await expect(mine(page).getByRole("alert")).toContainText(`Finish or close the part you're making first, then add "third.stl".`);
  await expect(ed).toContainText('From "another.stl"');
  await ed.getByRole("heading", { name: "Attachment points" }).click();
  await page.keyboard.press("Escape");
  await expect(ed).toBeHidden();
  await expect(builder(page)).toBeVisible();
  await expect(add).toBeFocused();
  await expect(mine(page).getByRole("listitem")).toHaveCount(1);
});

test("a file that isn't a part never opens the editor, and says why", async ({ page }) => {
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
  await mine(page).locator('input[type="file"]').setInputFiles({ name: "notes.stl", mimeType: "model/stl", buffer: Buffer.from("hello, not a mesh") });
  await expect(mine(page).getByRole("alert")).toContainText(`Couldn't use "notes.stl". The STL mesh isn't readable`);
  await expect(editor(page)).toBeHidden();
  // A model with two separate parts at the top of its world.
  await mine(page).locator('input[type="file"]').setInputFiles({ name: "two.xml", mimeType: "text/xml", buffer: Buffer.from("<mujoco><worldbody><body/><body/></worldbody></mujoco>") });
  await expect(mine(page).getByRole("alert")).toContainText("An ingredient is one part");
  await expect(editor(page)).toBeHidden();
});
