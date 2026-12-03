/**
 * A9 box 4: sharing your own ingredient.
 *
 * On a 390×844 touch phone, with taps: put your own part on the rover,
 * "Share" it (the dialog says it will be published, by you, on Hugging Face,
 * and shows the license), download the file, paste the link where you
 * published it, and the recipe can be shared. The link opens in a fresh
 * browser with the part intact: downloaded from a local fixture served at a
 * Hugging Face-style path (tests never touch the network) and its
 * fingerprint checked. A tampered file is refused. On desktop with the
 * keyboard: a link to a different file, or one that isn't https, is refused
 * with the reason in view, and Escape closes the dialog. Every state passes
 * axe and is screenshotted.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { decodeShare, payloadFromHash } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/ingredients/${name}`, import.meta.url));
const WHEEL = readFileSync(fixture("wheel-stl.json"));
const BRACKET = readFileSync(fixture("bracket-mjcf.json"));
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
/** Where the maker "published" it: a Hugging Face-style path, served from the fixture. */
const HF_PAGE = "https://huggingface.co/paya-maker/parts/blob/main/chunky-wheel.paya.json";
const HF_FILE = "https://huggingface.co/paya-maker/parts/resolve/main/chunky-wheel.paya.json";
const RETURNING = { cookies: [], origins: [{ origin: "http://localhost:4173", localStorage: [{ name: "paya.firstRun", value: "done" }] }] };

async function linkState(link: string) {
  const read = await decodeShare(payloadFromHash(new URL(link).hash)!);
  if (!read.ok) throw new Error(read.error);
  return read.state;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Serve `body` at the fixture's Hugging Face path; anything else off-site fails (no network in tests). */
async function hostFile(page: Page, body: Buffer): Promise<string[]> {
  const asked: string[] = [];
  await page.route(/^https:\/\//, async (route) => {
    const url = route.request().url();
    asked.push(url);
    if (url === HF_FILE) await route.fulfill({ status: 200, body, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });
    else await route.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
  });
  return asked;
}

async function open(page: Page, url = "./"): Promise<void> {
  await page.goto(url);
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
  for (const c of [...(await scope.getByRole("button").all()), ...(await scope.getByRole("textbox").all())]) {
    if (!(await c.isVisible())) continue;
    const box = (await c.boundingBox())!;
    expect(Math.min(box.width, box.height), (await c.getAttribute("aria-label")) ?? (await c.innerText())).toBeGreaterThanOrEqual(44);
  }
}

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const mine = (page: Page) => builder(page).getByRole("region", { name: "My ingredients" });
const onRobot = (page: Page) => builder(page).getByRole("region", { name: "On your robot" });
const dialog = (page: Page, name = "Chunky wheel") => page.getByRole("dialog", { name: `Share “${name}”` });

/** A fresh browser (no My ingredients) opening `link`. */
async function receiver(browser: Browser, link: string, body: Buffer, phone = true) {
  const context = await browser.newContext({
    storageState: RETURNING,
    ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {}),
  });
  const page = await context.newPage();
  const errors = watchErrors(page);
  const asked = await hostFile(page, body);
  await open(page, link);
  return { context, page, errors, asked };
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("share your own part, then the recipe; it opens elsewhere with the part, and a tampered file is refused", async ({ page, browser }) => {
    const errors = watchErrors(page);
    const asked = await hostFile(page, WHEEL);
    await open(page);
    await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
    await mine(page).locator('input[type="file"]').setInputFiles(fixture("wheel-stl.json"));
    await expect(mine(page).getByRole("list")).toContainText("Chunky wheel");
    await expect(mine(page).getByRole("list")).toContainText("Only in this browser.");
    const put = mine(page).getByRole("button", { name: "Put on robot: Chunky wheel" });
    await put.scrollIntoViewIfNeeded();
    await put.tap();
    await expect(onRobot(page).getByRole("listitem")).toHaveCount(1);

    // "Share": what will happen, the license, and the three steps.
    const shareBtn = mine(page).getByRole("button", { name: "Share Chunky wheel" });
    await shareBtn.scrollIntoViewIfNeeded();
    await shareBtn.tap();
    const d = dialog(page);
    await expect(d).toBeVisible();
    await expect(d).toContainText("Sharing publishes this part");
    await expect(d).toContainText("Hugging Face");
    await expect(d).toContainText("License: CC0-1.0.");
    await expect(d).toContainText("Not shared yet: it's only in this browser.");
    await bigEnough(d);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), "no horizontal scroll").toBe(false);
    await audit(page, "share an ingredient, phone");
    await page.screenshot({ path: `${SHOTS}/a9-share-ingredient-phone.png` });

    // 1. Download: exactly the file in My ingredients (its fingerprint is what recipes check).
    const download = page.waitForEvent("download");
    await d.getByRole("button", { name: "Download “chunky-wheel.paya.json”" }).tap();
    const file = await download;
    expect(file.suggestedFilename()).toBe("chunky-wheel.paya.json");
    expect(sha(readFileSync((await file.path())!))).toBe(sha(WHEEL));

    // 2–3. Paste the file page's link (as copied from Hugging Face), check it, done.
    await d.locator("summary", { hasText: "How" }).tap();
    await expect(d).toContainText("Make a new model repository and set it to public.");
    await d.getByRole("textbox", { name: "Paste the file's link" }).fill(HF_PAGE);
    await d.getByRole("button", { name: "Check and share" }).tap();
    await expect(d).toBeHidden();
    await expect(page.locator(".ui-toast")).toContainText("“Chunky wheel” is shared.");
    await expect(mine(page).getByRole("list")).toContainText("Shared: recipes that use it can be shared.");
    // Focus lands back on this part's (now "Shared") button.
    await expect(mine(page).getByRole("button", { name: "Shared: Chunky wheel. Change its link" })).toBeFocused();
    expect(asked).toEqual([HF_FILE]);
    await page.screenshot({ path: `${SHOTS}/a9-ingredient-shared-phone.png` });

    // The recipe now makes a link that carries the part's fingerprint and address.
    await builder(page).getByRole("button", { name: "Close the builder" }).tap();
    await page.getByRole("banner").getByRole("button", { name: "Share recipe" }).tap();
    const share = page.getByRole("dialog", { name: "Share recipe" });
    const field = share.getByRole("textbox", { name: "Link" });
    await expect(field).toBeVisible();
    await expect(share).not.toContainText("Share the ingredient first");
    const link = await field.inputValue();
    expect(link).toContain("#s=");
    const state = await linkState(link);
    expect(state.ingredients).toEqual([{ sha256: sha(WHEEL), url: HF_FILE, format: "paya-ingredient", license: "CC0-1.0" }]);
    await audit(page, "share a recipe with a shared ingredient, phone");
    await page.screenshot({ path: `${SHOTS}/a9-share-recipe-with-ingredient-phone.png` });

    // Kept: after a reload the part is still shared.
    await open(page);
    await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
    await expect(mine(page).getByRole("list")).toContainText("Shared: recipes that use it can be shared.");
    expect(errors).toEqual([]);

    // Someone else opens it: the part is downloaded, checked, and on the robot.
    const other = await receiver(browser, link, WHEEL);
    expect(await other.page.evaluate(() => window.__paiSim.loadError())).toBeNull();
    expect(await other.page.evaluate(() => window.__paiSim.scene())).toBe("build");
    expect((await other.page.evaluate(() => window.__paiSim.builderSpec())).ingredients).toEqual([{ id: sha(WHEEL), spot: "top", point: 0 }]);
    const [, , partZ] = await other.page.evaluate(() => window.__paiSim.bodyPos("ing0_part"));
    const [, , roverZ] = await other.page.evaluate(() => window.__paiSim.bodyPos("rover"));
    expect(partZ).toBeGreaterThan(roverZ);
    expect(other.asked).toEqual([HF_FILE]);
    // Its builder names the part (it isn't in their My ingredients), and they can share it on.
    await other.page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
    await expect(onRobot(other.page).getByRole("listitem")).toContainText("Chunky wheel");
    await other.page.getByRole("button", { name: "Close the builder" }).tap();
    await other.page.getByRole("banner").getByRole("button", { name: "Share recipe" }).tap();
    const reshared = await other.page.getByRole("dialog", { name: "Share recipe" }).getByRole("textbox", { name: "Link" }).inputValue();
    const again = await linkState(reshared);
    expect(again.ingredients).toEqual(state.ingredients);
    await other.page.screenshot({ path: `${SHOTS}/a9-recipe-with-ingredient-opened-phone.png` });
    expect(other.errors).toEqual([]);
    await other.context.close();

    // A tampered file at the same address: refused, and the recipe isn't opened with it.
    const tampered = Buffer.from(WHEEL.toString("utf8").replace('"Chunky wheel"', '"Chunky whee1"'));
    expect(sha(tampered)).not.toBe(sha(WHEEL));
    const bad = await receiver(browser, link, tampered);
    await expect.poll(() => bad.page.evaluate(() => window.__paiSim.loadError())).toMatch(/has changed since it was shared/);
    expect(await bad.page.evaluate(() => window.__paiSim.scene())).not.toBe("build");
    await expect(bad.page.getByRole("alert").filter({ hasText: "has changed since it was shared" })).toBeVisible();
    await audit(bad.page, "a recipe whose part was tampered with, phone");
    await bad.page.screenshot({ path: `${SHOTS}/a9-recipe-ingredient-tampered-phone.png` });
    await bad.context.close();

    // The part's host is gone: the page still loads, says why in plain words, and shows the default scene.
    const ctx = await browser.newContext({ storageState: RETURNING, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const missing = await ctx.newPage();
    await missing.route(/^https:\/\//, (route) => route.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } }));
    await open(missing, link);
    await expect.poll(() => missing.evaluate(() => window.__paiSim.loadError())).toMatch(/wouldn't send it/);
    expect(await missing.evaluate(() => window.__paiSim.scene())).not.toBe("build");
    await ctx.close();
  });
});

test("desktop, keyboard only: a wrong file or a non-https link is refused with the reason; Escape closes", async ({ page }) => {
  const errors = watchErrors(page);
  await hostFile(page, BRACKET); // the "published" file is a different part
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
  await mine(page).locator('input[type="file"]').setInputFiles(fixture("wheel-stl.json"));
  await expect(mine(page).getByRole("list")).toContainText("Chunky wheel");

  const shareBtn = mine(page).getByRole("button", { name: "Share Chunky wheel" });
  await shareBtn.focus();
  await page.keyboard.press("Enter");
  const d = dialog(page);
  await expect(d).toBeVisible();
  await expect(d.getByRole("heading", { name: "Share “Chunky wheel”" })).toBeFocused();

  // Not https: refused before anything is downloaded.
  const input = d.getByRole("textbox", { name: "Paste the file's link" });
  await input.focus();
  await page.keyboard.type("http://huggingface.co/x/y/resolve/main/a.json");
  await page.keyboard.press("Enter");
  await expect(d.getByRole("alert")).toContainText("isn't a public https:// link");
  await expect(input).toBeFocused();

  // A different file: refused, naming the part.
  await input.fill(HF_FILE);
  await page.keyboard.press("Enter");
  await expect(d.getByRole("alert")).toContainText("The file at that link isn't the same as “Chunky wheel” in My ingredients.");
  await expect(d.getByRole("alert")).toBeInViewport();
  await audit(page, "share an ingredient, refused, desktop");
  await page.screenshot({ path: `${SHOTS}/a9-share-ingredient-refused-desktop.png` });

  // Tab stays inside the dialog; Escape closes it and focus goes back to Share.
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    expect(await d.evaluate((n) => n.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(d).toBeHidden();
  await expect(shareBtn).toBeFocused();
  await expect(mine(page).getByRole("list")).toContainText("Only in this browser.");
  expect(errors.filter((e) => !/404|Failed to load resource/.test(e))).toEqual([]);
});
