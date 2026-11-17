/**
 * A3 browser check: MuJoCo Live interop. In the share dialog, "Use it in
 * other MuJoCo apps" (collapsed by default) downloads the recipe's robot and
 * environment as a `.mjz`. The downloaded archive opens with MuJoCo 3.17.0's
 * own archive reader (in Node) and is the same model as the shared link's
 * sim. Phone (390×844 touch, taps only) and desktop (keyboard only).
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { decodeShare } from "../../src/share/link";
import { MJZ_ROOT, recipeModelXml } from "../../src/share/mjz";
import { readZip } from "../../src/share/zip";
import { loadEngine } from "../../src/physics/engine";

const SHOTS = "test-results/screenshots";

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
}

/** Check a downloaded .mjz: our reader and MuJoCo's both open it, and it's the link's model. */
async function checkArchive(path: string, link: string): Promise<void> {
  const bytes = new Uint8Array(readFileSync(path));
  const files = await readZip(bytes);
  expect(files.ok).toBe(true);
  if (!files.ok) return;
  expect(files.value.map((f) => f.name)).toEqual([MJZ_ROOT]);
  const state = await decodeShare(link.slice(link.indexOf("#s=") + 3));
  if (!state.ok) throw new Error(state.error);
  const expected = recipeModelXml(state.state);
  if (!expected.ok) throw new Error(expected.reason);
  expect(new TextDecoder().decode(files.value[0]!.data)).toContain(expected.xml);
  const mj = await loadEngine();
  const vfs = new mj.MjVFS();
  vfs.addBuffer("download.mjz", bytes);
  const model = mj.MjModel.from_xml_path(`download.mjz/${MJZ_ROOT}`, vfs);
  const reference = mj.MjModel.from_xml_string(expected.xml);
  try {
    expect(model.nbody).toBe(reference.nbody);
    expect(model.ngeom).toBe(reference.ngeom);
    expect(model.nu).toBe(reference.nu);
  } finally {
    model.delete();
    reference.delete();
    vfs.delete();
  }
}

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("download a recipe as .mjz with taps only", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "./?env=line");
    await page.getByRole("button", { name: "Share recipe", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: "Share recipe" });
    const field = dialog.getByRole("textbox", { name: "Link" });
    await expect(field).toHaveValue(/#s=/);
    const link = await field.inputValue();
    // Collapsed by default: the first thing is the link, not the file.
    const download = dialog.getByRole("button", { name: "Download model (.mjz)" });
    await expect(download).toBeHidden();
    const summary = dialog.getByText("Use it in other MuJoCo apps");
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);
    await summary.tap();
    await expect(download).toBeVisible();
    await expect(dialog).toContainText("MuJoCo Live");
    expect((await download.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);
    await page.screenshot({ path: `${SHOTS}/share-mjz-phone.png` });
    const [file] = await Promise.all([page.waitForEvent("download"), download.tap()]);
    expect(file.suggestedFilename()).toBe("sensor-bot.mjz");
    await expect(dialog.getByRole("status")).toHaveText("Downloaded sensor-bot.mjz.");
    await checkArchive((await file.path())!, link);
    expect(errors).toEqual([]);
  });
});

test.describe("desktop", () => {
  test("a bundled scene downloads as .mjz with the keyboard only", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "./?scene=arm");
    const shareBtn = page.getByRole("button", { name: "Share recipe", exact: true });
    await shareBtn.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Share recipe" });
    const field = dialog.getByRole("textbox", { name: "Link" });
    await expect(field).toHaveValue(/#s=/);
    const link = await field.inputValue();
    const summary = dialog.locator("summary", { hasText: "Use it in other MuJoCo apps" });
    await summary.focus();
    await page.keyboard.press("Enter");
    const download = dialog.getByRole("button", { name: "Download model (.mjz)" });
    await expect(download).toBeVisible();
    await download.focus();
    await page.screenshot({ path: `${SHOTS}/share-mjz-desktop.png` });
    const [file] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
    expect(file.suggestedFilename()).toBe("robot-arm.mjz");
    await checkArchive((await file.path())!, link);
    expect(errors).toEqual([]);
  });
});
