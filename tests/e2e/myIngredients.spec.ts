/**
 * A9: My ingredients. On a 390×844 touch phone, using taps only: open the
 * builder, add an ingredient file through the file picker, see it under
 * "My ingredients", reload and find it still there, remove it. A file that
 * fails the A3 gate is refused with its plain reason and isn't kept. On
 * desktop, dropping an ingredient file on the page adds it (and opens the
 * builder) instead of trying to open it as a robot model. Every new state
 * passes axe and is screenshotted.
 */
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const ingredient = (name: string) => fileURLToPath(new URL(`../fixtures/ingredients/${name}`, import.meta.url));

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

async function openBuilder(page: Page): Promise<void> {
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
  await expect(builder(page)).toBeVisible();
}

/** Tap "Add an ingredient" and pick `file` in the file chooser it opens. */
async function addByTap(page: Page, file: string): Promise<void> {
  const add = mine(page).getByRole("button", { name: "Add an ingredient" });
  await add.scrollIntoViewIfNeeded();
  const chooser = page.waitForEvent("filechooser");
  await add.tap();
  await (await chooser).setFiles(ingredient(file));
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("add an ingredient with taps, keep it across a reload, remove it", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await openBuilder(page);
    await expect(mine(page)).toContainText("None yet.");
    await mine(page).scrollIntoViewIfNeeded();
    await audit(page, "My ingredients, empty");
    await page.screenshot({ path: `${SHOTS}/a9-mine-empty-phone.png` });

    await addByTap(page, "wheel-stl.json");
    const list = mine(page).getByRole("list");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list).toContainText("Chunky wheel");
    await expect(list).toContainText("3D model · rubber");
    await expect(list).toContainText("License: CC0-1.0");
    await expect(page.locator(".ui-toast")).toHaveText('Added "Chunky wheel" to My ingredients.');
    await expect(mine(page).getByText("None yet.")).toBeHidden();
    // Touch targets.
    const addBox = (await mine(page).getByRole("button", { name: "Add an ingredient" }).boundingBox())!;
    expect(addBox.height).toBeGreaterThanOrEqual(44);
    const remove = list.getByRole("button", { name: "Remove Chunky wheel" });
    const box = (await remove.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await mine(page).scrollIntoViewIfNeeded();
    await audit(page, "My ingredients, one part");
    await page.screenshot({ path: `${SHOTS}/a9-mine-added-phone.png` });

    // Adding the same file again says so instead of duplicating it.
    await addByTap(page, "wheel-stl.json");
    await expect(mine(page).getByRole("alert")).toHaveText('You already have "Chunky wheel" in My ingredients.');
    await expect(list.getByRole("listitem")).toHaveCount(1);

    // Kept in this browser: still there after a reload.
    await open(page);
    await openBuilder(page);
    await expect(mine(page).getByRole("list")).toContainText("Chunky wheel");
    await expect(mine(page).getByRole("alert")).toBeHidden();

    // Removing it.
    await mine(page).getByRole("button", { name: "Remove Chunky wheel" }).tap();
    await expect(mine(page).getByText("None yet.")).toBeVisible();
    await expect(page.locator(".ui-toast")).toHaveText('Removed "Chunky wheel".');
    await open(page);
    await openBuilder(page);
    await expect(mine(page)).toContainText("None yet.");
    expect(errors).toEqual([]);
  });

  test("a part that fails the check is refused with a plain reason and not kept", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await openBuilder(page);
    await addByTap(page, "blows-up.json");
    const alert = mine(page).getByRole("alert");
    await expect(alert).toContainText('Couldn\'t add "blows-up.json". The part blew up in the physics test');
    await expect(mine(page)).toContainText("None yet.");
    await alert.scrollIntoViewIfNeeded();
    await audit(page, "My ingredients, refused");
    await page.screenshot({ path: `${SHOTS}/a9-mine-refused-phone.png` });

    // A good file afterwards clears the message.
    await addByTap(page, "bracket-mjcf.json");
    await expect(mine(page).getByRole("list")).toContainText("Simple shapes");
    await expect(alert).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test("desktop: dropping an ingredient file on the page adds it and opens the builder", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const scene = await page.evaluate(() => window.__paiSim.scene());
  const text = readFileSync(ingredient("bracket-mjcf.json"), "utf8");
  const dt = await page.evaluateHandle((t) => {
    const d = new DataTransfer();
    d.items.add(new File([t], "bracket.json", { type: "application/json" }));
    return d;
  }, text);
  await page.dispatchEvent("body", "dragenter", { dataTransfer: dt });
  await expect(page.locator("#drop-overlay")).toContainText("ingredient file (.json)");
  await page.dispatchEvent("body", "drop", { dataTransfer: dt });
  await expect(builder(page)).toBeVisible();
  await expect(mine(page).getByRole("list")).toContainText("L bracket");
  await expect(page.locator("#drop-overlay")).toBeHidden();
  // It wasn't opened as a robot model: no load error, same scene.
  await expect(page.locator("#load-error")).toBeHidden();
  expect(await page.evaluate(() => window.__paiSim.scene())).toBe(scene);
  await mine(page).scrollIntoViewIfNeeded();
  await audit(page, "My ingredients on desktop");
  await page.screenshot({ path: `${SHOTS}/a9-mine-added-desktop.png` });
  expect(errors).toEqual([]);
});

test("keyboard: Enter opens the picker; focus stays on Add after adding, and returns to it after removing", async ({ page }) => {
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
  const add = mine(page).getByRole("button", { name: "Add an ingredient" });
  const input = mine(page).locator('input[type="file"]');
  // Enter on Add opens the file picker. (Headless Chrome only sometimes shows a picker for
  // synthetic key presses, so this checks the input was asked to open, then sets the file.)
  await input.evaluate((i: HTMLInputElement) => {
    i.click = () => void (i.dataset.opened = "yes");
  });
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(input).toHaveAttribute("data-opened", "yes");
  await input.setInputFiles(ingredient("wheel-stl.json"));
  await expect(mine(page).getByRole("listitem")).toHaveCount(1);
  await expect(add).toBeFocused();
  // The same refusal twice is shown (and read out) both times.
  for (let i = 0; i < 2; i++) {
    await input.setInputFiles(ingredient("wheel-stl.json"));
    await expect(mine(page).getByRole("alert")).toHaveText(/You already have "Chunky wheel"/);
    await expect(add).toBeFocused();
  }
  await mine(page).getByRole("button", { name: "Remove Chunky wheel" }).focus();
  await page.keyboard.press("Enter");
  await expect(mine(page).getByText("None yet.")).toBeVisible();
  await expect(add).toBeFocused();
});

test("a browser that won't keep data still works, and says so", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  const errors = watchErrors(page);
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
  await expect(mine(page)).toContainText("This browser won't keep them after you close the page.");
  await mine(page).locator('input[type="file"]').setInputFiles(ingredient("wheel-stl.json"));
  await expect(mine(page).getByRole("listitem")).toHaveCount(1);
  await mine(page).scrollIntoViewIfNeeded();
  await audit(page, "My ingredients without storage");
  await page.screenshot({ path: `${SHOTS}/a9-mine-no-storage-desktop.png` });
  expect(errors).toEqual([]);
});
