/**
 * A8 Offerings: the curated gallery, as someone with no link meets it.
 *
 * - On a 390×844 touch phone and on desktop: a first visit's start screen
 *   leads to Offerings; it lists every entry of offerings.json that isn't a
 *   draft (picture, title, sentence, badges), and every entry opens its
 *   recipe with no console errors (drafts are opened by their link).
 * - It has its own address (?offerings); Escape / Close go back to the start
 *   screen when it was opened from there.
 * - Keyboard only on desktop: Tab reaches the cards, Enter opens one.
 * - axe: zero serious/critical in light and dark, phone and desktop.
 * - #79: an opened entry's bar names what was picked (its title and
 *   sentence, not "Remixed from"), takes keyboard focus, and its "Run its
 *   program" becomes "Stop the program" while it runs. A hand-made address
 *   naming one entry on another's recipe gets the ordinary bar.
 *
 * Nothing touches the network: every off-site request is refused.
 */
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import type { OfferingsFile } from "../../src/ui/offeringsModel";
import { decodeShare, payloadFromHash } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const FILE = JSON.parse(readFileSync(new URL("../../src/ui/offerings.json", import.meta.url), "utf8")) as OfferingsFile;
const LISTED = FILE.entries.filter((e) => !e.draft);
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Refuse every off-site request (ground rule 4); returns what was asked for. */
async function offline(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  return asked;
}

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
}

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map((n) => n.target.join(" ")).join("\n    ")}`);
  expect(bad, `${name}: serious or critical accessibility violations`).toEqual([]);
}

const welcome = (page: Page) => page.getByRole("dialog", { name: "What do you want to try?" });
const gallery = (page: Page) => page.getByRole("dialog", { name: "Offerings" });

/** What a recipe should open: the scene picker's value and (for a robot) the environment. */
async function expected(link: string): Promise<{ scene: string; env: string | null }> {
  const read = await decodeShare(payloadFromHash(link)!);
  if (!read.ok) throw new Error(read.error);
  return read.state.robot ? { scene: "__build", env: read.state.env ?? null } : { scene: read.state.scene!, env: null };
}

/** The page shows the recipe `link` opened. */
async function showsRecipe(page: Page, link: string): Promise<void> {
  await ready(page);
  expect(new URL(page.url()).hash).toBe(link);
  await expect(page.getByRole("region", { name: "Remix" })).toBeVisible();
  const want = await expected(link);
  await expect(page.locator("#scene-picker")).toHaveValue(want.scene);
  if (want.env) await expect(page.locator("#env-picker")).toHaveValue(want.env);
  await expect(gallery(page)).toBeHidden();
  await expect(welcome(page)).toBeHidden();
}

for (const [size, device] of [["phone", PHONE], ["desktop", {}]] as const) {
  test.describe(size, () => {
    test.use({ ...device, storageState: { cookies: [], origins: [] } });

    test(`a first visit finds Offerings on the start screen and every entry opens (${size})`, async ({ page }) => {
      test.setTimeout(240_000);
      const errors = watchErrors(page);
      const asked = await offline(page);
      await page.goto("./");
      await ready(page);
      await expect(welcome(page)).toBeVisible();
      // Reachable from the first screen (A2), without adding a fifth big choice.
      const link = welcome(page).getByRole("link", { name: /^Offerings/ });
      await expect(link).toBeVisible();
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      await link.click();
      await expect(gallery(page)).toBeVisible();
      await expect(welcome(page)).toBeHidden();
      const cards = gallery(page).getByRole("link");
      await expect(cards).toHaveCount(LISTED.length);
      // Each card: its title is the link's name, with its picture (loaded), sentence and badges.
      const items = gallery(page).getByRole("listitem");
      for (const [i, e] of LISTED.entries()) {
        await expect(cards.nth(i)).toHaveAccessibleName(e.title);
        await expect(cards.nth(i)).toHaveAccessibleDescription(e.text);
        await expect(items.nth(i).getByRole("img", { name: e.alt })).toBeVisible();
        await expect(items.nth(i).locator(".off-badge")).toHaveCount(e.badges.length);
      }
      await expect.poll(() => gallery(page).locator("img").evaluateAll((imgs) => imgs.filter((i) => !(i as HTMLImageElement).naturalWidth).length), { timeout: 10_000 }).toBe(0);
      await audit(page, `Offerings (${size})`);
      await page.screenshot({ path: `${SHOTS}/offerings-${size}.png` });
      await page.screenshot({ path: `${SHOTS}/offerings-${size}-full.png`, fullPage: true });

      // Every entry opens its recipe. (Back to the gallery by its address each time.)
      for (const [i, e] of LISTED.entries()) {
        if (i > 0) {
          await page.goto("./?offerings");
          await ready(page);
          await expect(gallery(page)).toBeVisible();
        }
        const card = gallery(page).getByRole("link", { name: e.title, exact: true });
        await card.scrollIntoViewIfNeeded();
        // Opening a recipe loads it as a fresh page.
        await Promise.all([page.waitForEvent("load"), card.click()]);
        await showsRecipe(page, e.link);
        if (i === 0) await page.screenshot({ path: `${SHOTS}/offerings-opened-${size}.png` });
      }
      // Drafts aren't listed, but their links open too (they will be listed once published).
      for (const e of FILE.entries.filter((x) => x.draft)) {
        await page.goto(`./${e.link}`);
        await showsRecipe(page, e.link);
      }
      // Opening one counts as having started: the start screen doesn't come back on its own.
      await page.goto("./");
      await ready(page);
      await expect(welcome(page)).toBeHidden();
      expect(errors).toEqual([]);
      expect(asked, "nothing is fetched from another site").toEqual([]);
    });
  });
}

test.describe("phone, the maze entry (#78)", () => {
  test.use({ ...PHONE, storageState: { cookies: [], origins: [] } });

  test("tapping \"Run its program\" on the maze entry drives the robot out of the maze", async ({ page }) => {
    // About 22 s of robot time; a software-rendered browser runs at ≥ 80% real time.
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const asked = await offline(page);
    await page.goto("./?offerings");
    await ready(page);
    const e = LISTED.find((x) => x.id === "maze")!;
    await Promise.all([page.waitForEvent("load"), gallery(page).getByRole("link", { name: e.title, exact: true }).tap()]);
    await showsRecipe(page, e.link);
    await page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Run its program" }).tap();
    await expect.poll(() => page.evaluate(() => window.__paiSim.goal()?.state), { timeout: 100_000, intervals: [1000] }).toBe("success");
    await expect(page.locator("#goal")).toContainText("You escaped the maze!");
    await page.screenshot({ path: `${SHOTS}/offerings-maze-escaped-phone.png` });
    expect(errors).toEqual([]);
    expect(asked).toEqual([]);
  });
});

test.describe("desktop, keyboard only", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("Tab reaches the cards, Escape goes back to the start screen, Enter opens a recipe", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await offline(page);
    await page.goto("./");
    await ready(page);
    await expect(welcome(page)).toBeVisible();
    // Tab from the first choice to the Offerings link.
    for (let i = 0; i < 12 && !(await page.evaluate(() => document.activeElement?.classList.contains("fr-offerings"))); i++) await page.keyboard.press("Tab");
    await expect(welcome(page).getByRole("link", { name: /^Offerings/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(gallery(page)).toBeVisible();
    await expect(gallery(page).getByRole("heading", { name: "Offerings" })).toBeFocused();
    // Escape: back to the start screen.
    await page.keyboard.press("Escape");
    await expect(gallery(page)).toBeHidden();
    await expect(welcome(page)).toBeVisible();
    // Again, then Tab: Close, then the first card. Tab stays inside the gallery.
    await welcome(page).getByRole("link", { name: /^Offerings/ }).focus();
    await page.keyboard.press("Enter");
    await expect(gallery(page).getByRole("link")).toHaveCount(LISTED.length);
    await page.keyboard.press("Tab");
    await expect(gallery(page).getByRole("button", { name: "Close Offerings" })).toBeFocused();
    await page.keyboard.press("Tab");
    const first = gallery(page).getByRole("link").first();
    await expect(first).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(gallery(page).getByRole("link").last()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(gallery(page).getByRole("button", { name: "Close Offerings" })).toBeFocused();
    await page.keyboard.press("Tab");
    await Promise.all([page.waitForEvent("load"), page.keyboard.press("Enter")]);
    await showsRecipe(page, LISTED[0]!.link);
    expect(errors).toEqual([]);
  });
});

test.describe("its own address", () => {
  test("?offerings opens the gallery for a returning visitor; closing it leaves the sim and the address", async ({ page }) => {
    await offline(page);
    await page.goto("./?offerings");
    await ready(page);
    await expect(gallery(page)).toBeVisible();
    await gallery(page).getByRole("button", { name: "Close Offerings" }).click();
    await expect(gallery(page)).toBeHidden();
    await expect(welcome(page)).toBeHidden();
    expect(new URL(page.url()).search).toBe("");
    // The page behind is usable again.
    await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
    await expect(page.getByRole("complementary", { name: "Build your robot" })).toBeVisible();
  });

  test.describe("first visit", () => {
    test.use({ storageState: { cookies: [], origins: [] } });
    test("closing ?offerings on a first visit shows the start screen", async ({ page }) => {
      await offline(page);
      await page.goto("./?offerings");
      await ready(page);
      await expect(gallery(page)).toBeVisible();
      await expect(welcome(page)).toBeHidden();
      await page.keyboard.press("Escape");
      await expect(gallery(page)).toBeHidden();
      await expect(welcome(page)).toBeVisible();
    });
  });

  test("Back from an opened entry comes back to the gallery", async ({ page }) => {
    await offline(page);
    await page.goto("./?offerings");
    await ready(page);
    const e = LISTED[1]!;
    await Promise.all([page.waitForEvent("load"), gallery(page).getByRole("link", { name: e.title, exact: true }).click()]);
    await showsRecipe(page, e.link);
    await page.goBack();
    await ready(page);
    await expect(gallery(page)).toBeVisible();
    await expect(gallery(page).getByRole("link")).toHaveCount(LISTED.length);
  });

  test("a click on plain text keeps the keys with the gallery (Escape closes it, arrows don't drive)", async ({ page }) => {
    await offline(page);
    await page.goto("./");
    await ready(page);
    // The builder open behind, then Offerings from the start screen.
    await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).click();
    await page.getByRole("banner").getByRole("button", { name: /Paya Sim/ }).click();
    await welcome(page).getByRole("link", { name: /^Offerings/ }).click();
    await expect(gallery(page).getByRole("link")).toHaveCount(LISTED.length);
    await gallery(page).locator(".off-lede").click();
    const [x0] = await page.evaluate(() => window.__paiSim.bodyPos("rover"));
    await page.keyboard.down("ArrowUp");
    await page.waitForTimeout(1200);
    await page.keyboard.up("ArrowUp");
    const [x1] = await page.evaluate(() => window.__paiSim.bodyPos("rover"));
    expect(Math.abs(x1 - x0), "the robot behind the gallery didn't drive").toBeLessThan(0.05);
    await page.keyboard.press("Escape");
    await expect(gallery(page)).toBeHidden();
    await expect(welcome(page)).toBeVisible();
    // Escape went to the gallery, not to the builder that was open behind it.
    await expect(page.locator("#builder")).toBeVisible();
  });
});

for (const scheme of ["light", "dark"] as const) {
  for (const [size, device] of [["phone", PHONE], ["desktop", {}]] as const) {
    test.describe(`accessibility, ${size}, ${scheme}`, () => {
      test.use({ ...device, colorScheme: scheme });
      test(`Offerings passes the accessibility check (${size}, ${scheme})`, async ({ page }) => {
        const errors = watchErrors(page);
        await offline(page);
        await page.goto("./?offerings");
        await ready(page);
        await expect(gallery(page).getByRole("link")).toHaveCount(LISTED.length);
        await expect.poll(() => gallery(page).locator("img").evaluateAll((imgs) => imgs.filter((i) => !(i as HTMLImageElement).naturalWidth).length), { timeout: 10_000 }).toBe(0);
        await audit(page, `Offerings (${size}, ${scheme})`);
        await page.screenshot({ path: `${SHOTS}/offerings-${size}-${scheme}.png` });
        // Cards (the title link covers its whole card) and Close are big enough to tap.
        const small = await gallery(page).locator(".off-card, button").evaluateAll((els) =>
          els.map((e) => e.getBoundingClientRect()).filter((b) => b.width < 43.5 || b.height < 43.5).length,
        );
        expect(small).toBe(0);
        // Scrolled to the end, Close is still on screen.
        await gallery(page).getByRole("link").last().scrollIntoViewIfNeeded();
        await expect(gallery(page).getByRole("button", { name: "Close Offerings" })).toBeInViewport();
        await page.screenshot({ path: `${SHOTS}/offerings-${size}-${scheme}-scrolled.png` });
        expect(errors).toEqual([]);
      });
    });
  }
}

/** The Remix bar. */
const bar = (page: Page) => page.getByRole("region", { name: "Remix" });

test.describe("phone, an opened entry says what was picked (#79)", () => {
  test.use({ ...PHONE, storageState: { cookies: [], origins: [] } });

  test("the bar shows the card's title and sentence, and Run becomes Stop while it runs", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const asked = await offline(page);
    await page.goto("./?offerings");
    await ready(page);
    const e = LISTED.find((x) => x.id === "line-program")!;
    await Promise.all([page.waitForEvent("load"), gallery(page).getByRole("link", { name: e.title, exact: true }).tap()]);
    await showsRecipe(page, e.link);
    expect(new URL(page.url()).searchParams.get("offering")).toBe(e.id);
    // What the visitor picked, in the card's own words, and what to do next. No "Remixed from".
    await expect(bar(page)).toContainText(e.title);
    await expect(bar(page)).toContainText(e.text);
    await expect(bar(page)).toContainText("share button at the top");
    await expect(bar(page)).not.toContainText("Remixed from");
    // Focus is on the bar's text (read out by screen readers), not lost on the page.
    await expect(bar(page).locator(".remix-text")).toBeFocused();
    // The bar doesn't push the robot off a phone screen.
    expect((await bar(page).boundingBox())!.height).toBeLessThan(844 / 3);
    await page.screenshot({ path: `${SHOTS}/offerings-opened-bar-phone.png` });
    // Run its program → Stop the program → Run its program.
    await bar(page).getByRole("button", { name: "Run its program" }).tap();
    await expect.poll(() => page.evaluate(() => window.__paiSim.program().state)).toBe("running");
    const stop = bar(page).getByRole("button", { name: "Stop the program" });
    await expect(stop).toBeVisible();
    expect((await stop.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await page.screenshot({ path: `${SHOTS}/offerings-opened-running-phone.png` });
    await stop.tap();
    await expect.poll(() => page.evaluate(() => window.__paiSim.program().state)).toBe("none");
    await expect(bar(page).getByRole("button", { name: "Run its program" })).toBeVisible();
    expect(errors).toEqual([]);
    expect(asked).toEqual([]);
  });

  test("a hand-made address can't put an entry's title on another recipe", async ({ page }) => {
    await offline(page);
    const [a, b] = [LISTED.find((x) => x.id === "line-program")!, LISTED.find((x) => x.id === "sumo")!];
    await page.goto(`./?offering=${a.id}${b.link}`);
    await showsRecipe(page, b.link);
    await expect(bar(page)).toContainText("Remixed from");
    await expect(bar(page)).not.toContainText(a.title);
    await expect(bar(page).locator(".remix-text")).not.toBeFocused();
  });

  test("a link someone sent still says \"Remixed from\"", async ({ page }) => {
    await offline(page);
    const e = LISTED.find((x) => x.id === "line-program")!;
    await page.goto(`./${e.link}`);
    await showsRecipe(page, e.link);
    await expect(bar(page)).toContainText("Remixed from");
    await expect(bar(page)).not.toContainText(e.title);
  });
});

test.describe("desktop, keyboard only, an opened entry keeps focus (#79)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("after Enter opens a card, focus is on the bar and the next Tab reaches its first button", async ({ page }) => {
    const errors = watchErrors(page);
    await offline(page);
    await page.goto("./?offerings");
    await ready(page);
    await expect(gallery(page).getByRole("link")).toHaveCount(LISTED.length);
    const e = LISTED.find((x) => x.id === "line-program")!;
    await gallery(page).getByRole("link", { name: e.title, exact: true }).focus();
    await Promise.all([page.waitForEvent("load"), page.keyboard.press("Enter")]);
    await showsRecipe(page, e.link);
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
    await expect(bar(page).locator(".remix-text")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(bar(page).getByRole("button", { name: "Run its program" })).toBeFocused();
    await page.screenshot({ path: `${SHOTS}/offerings-opened-bar-desktop.png` });
    expect(errors).toEqual([]);
  });
});
