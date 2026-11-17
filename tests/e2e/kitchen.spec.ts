/**
 * A1: the Paya kitchen words, and a header that always fits.
 *
 * - The builder groups the parts under "Ingredients (parts)" (kitchen word
 *   with the plain word beside it).
 * - Share is "Share recipe": the visible label on wide screens, the icon's
 *   accessible name on phones, and the dialog's title. The dialog says what a
 *   recipe is in one plain sentence.
 * - QA #15: at every common width (phones in portrait and landscape, small
 *   tablets, laptops) every header control is fully on screen.
 */
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";

async function open(page: Page): Promise<void> {
  await page.goto("./");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
}

const header = (page: Page) => page.getByRole("banner");
const shareButton = (page: Page) => header(page).getByRole("button", { name: "Share recipe", exact: true });

test("the builder lists its parts as Ingredients (parts)", async ({ page }) => {
  await open(page);
  await header(page).getByRole("button", { name: "Build", exact: true }).click();
  const builder = page.getByRole("complementary", { name: "Build your robot" });
  const ingredients = builder.getByRole("region", { name: "Ingredients (parts)" });
  await expect(ingredients).toBeVisible();
  // Every part choice and the sensors live inside it.
  for (const legend of ["Chassis", "Wheels", "Motors", "Sensors"]) {
    await expect(ingredients.getByRole("group", { name: legend })).toBeVisible();
  }
  await ingredients.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/kitchen-ingredients-desktop.png` });
});

test("Share is called Share recipe and says what a recipe is", async ({ page }) => {
  await open(page);
  await expect(shareButton(page)).toHaveText("Share recipe");
  await shareButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Share recipe" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/A recipe is a link to this robot/)).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/kitchen-share-desktop.png` });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Share stays an icon whose name is Share recipe", async ({ page }) => {
    await open(page);
    const share = shareButton(page);
    await expect(share).toBeVisible();
    const box = (await share.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    // The label is visually hidden: the button stays icon-sized.
    expect(box.width).toBeLessThan(60);
    await share.tap();
    await expect(page.getByRole("dialog", { name: "Share recipe" })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/kitchen-share-phone.png` });
  });

  test("the builder shows Ingredients (parts)", async ({ page }) => {
    await open(page);
    await header(page).getByRole("button", { name: "Build", exact: true }).tap();
    const ingredients = page.getByRole("region", { name: "Ingredients (parts)" });
    await ingredients.scrollIntoViewIfNeeded();
    await expect(ingredients).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/kitchen-ingredients-phone.png` });
  });
});

const SIZES: { name: string; width: number; height: number; touch: boolean }[] = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "phone-landscape", width: 844, height: 390, touch: true },
  { name: "601", width: 601, height: 900, touch: true },
  { name: "640", width: 640, height: 900, touch: true },
  { name: "tablet-768", width: 768, height: 1024, touch: true },
  { name: "tablet-820", width: 820, height: 1180, touch: true },
  { name: "laptop-1024", width: 1024, height: 768, touch: false },
  { name: "laptop-1100", width: 1100, height: 800, touch: false },
  { name: "desktop", width: 1280, height: 800, touch: false },
];

/** Sizes where the header must stay one row (it's tall enough on a phone in portrait to wrap). */
const ONE_ROW = new Set(["phone-landscape", "laptop-1024", "laptop-1100", "desktop"]);

for (const size of SIZES) {
  test(`every header control is on screen at ${size.width}×${size.height}`, async ({ browser }) => {
    const page = await browser.newPage({
      viewport: { width: size.width, height: size.height },
      hasTouch: size.touch,
      isMobile: size.touch,
    });
    await open(page);
    const out = await page.evaluate(() => {
      const bar = document.querySelector<HTMLElement>("header.bar")!;
      const controls = [...bar.querySelectorAll<HTMLElement>("button, select, label.file-button")].filter((c) => c.offsetParent !== null);
      const off = controls
        .map((c) => ({ name: c.textContent?.trim() || c.id, r: c.getBoundingClientRect() }))
        .filter(({ r }) => r.left < 0 || r.right > innerWidth + 0.5 || r.top < 0)
        .map(({ name, r }) => `${name}: ${Math.round(r.left)}–${Math.round(r.right)}`);
      const tops = new Set(controls.map((c) => Math.round(c.getBoundingClientRect().top / 20)));
      return { off, count: controls.length, overflow: bar.scrollWidth - bar.clientWidth, rows: tops.size, height: bar.getBoundingClientRect().height };
    });
    expect(out.count, "header controls found").toBeGreaterThanOrEqual(7);
    expect(out.off, "header controls off screen").toEqual([]);
    expect(out.overflow, "header scrolls sideways").toBeLessThanOrEqual(0);
    if (ONE_ROW.has(size.name)) {
      expect(out.rows, "header controls on one row").toBe(1);
      expect(out.height, "header height").toBeLessThanOrEqual(size.touch ? 64 : 60);
    }
    // Pause and Reset (the last two) are tappable where they are.
    await header(page).getByRole("button", { name: "Pause" }).click({ trial: true });
    await header(page).getByRole("button", { name: "Reset" }).click({ trial: true });
    await page.screenshot({ path: `${SHOTS}/kitchen-header-${size.name}.png` });
    await page.close();
  });
}
