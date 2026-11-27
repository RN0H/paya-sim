/**
 * #109: small phones (320×568, 360×640, 375×667 and a 360×740 Android). With
 * Build or Code open, or a shared link just opened, the robot stays on the
 * 3D view (not under the drive pad, the hint, the goal or a sheet), the world
 * keeps a strip you can see, no overlay spills over the header or sits on
 * another, and the header keeps two rows. A 390×844 phone with Build open
 * keeps its pad, with the hint beside it. On a phone on its side, the goal
 * never covers the drive pad.
 * PROTECTED: see CLAUDE.md.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
const BLOCKLY_LOAD_MS = 30_000;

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

/** What a finger would touch at the robot's middle: the 3D view, or what covers it. */
async function whatIsOverRobot(page: Page): Promise<string> {
  return page.evaluate(() => {
    const [x, y, z] = window.__paiSim.bodyPos("rover");
    const p = window.__paiSim.screenPoint(x, y, z);
    if (!p) return "behind the camera";
    // Overlays let touches through (pointer-events: none), so hit-test them as drawn.
    const quiet = [...document.querySelectorAll<HTMLElement>("#viewport > *")].filter((e) => getComputedStyle(e).pointerEvents === "none");
    for (const e of quiet) e.style.pointerEvents = "auto";
    const el = document.elementFromPoint(p.x, p.y);
    for (const e of quiet) e.style.pointerEvents = "";
    if (!el) return "off screen";
    return el.tagName === "CANVAS" ? "canvas" : `${el.tagName.toLowerCase()}#${el.id || ""}.${(el as HTMLElement).className}`;
  });
}

/** Overlays of the 3D view drawn outside it (over the header or remix bar). */
async function spills(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const vp = document.querySelector("#viewport")!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>("#viewport > *")]
      .filter((e) => e.tagName !== "CANVAS" && getComputedStyle(e).display !== "none" && !e.classList.contains("visually-hidden"))
      .map((e) => ({ e, b: e.getBoundingClientRect() }))
      .filter(({ b }) => b.width > 1 && b.height > 1 && b.top < vp.top - 0.5)
      .map(({ e, b }) => `${e.id || e.className} at ${Math.round(b.top)} (view starts at ${Math.round(vp.top)})`);
  });
}

/** Pairs of visible overlays that are drawn over each other. */
async function overlaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const items = ["#goal", "#hint", "#drive-pad", "#find-robot"]
      .map((s) => document.querySelector<HTMLElement>(s)!)
      .filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).display !== "none")
      .map((e) => ({ id: e.id, b: e.getBoundingClientRect() }))
      .filter(({ b }) => b.width > 1 && b.height > 1);
    const out: string[] = [];
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i]!.b;
        const c = items[j]!.b;
        if (a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) out.push(`${items[i]!.id} × ${items[j]!.id}`);
      }
    return out;
  });
}

const header = (page: Page) => page.locator("header.bar");
const codePanel = (page: Page) => page.getByRole("complementary", { name: "Program your robot" });
const worldHeight = (page: Page) => page.locator("#viewport").evaluate((v) => v.clientHeight);
/** The robot ends up on the view once the camera has glided to it. */
const robotInSight = (page: Page) => expect.poll(() => whatIsOverRobot(page), { timeout: 5_000 }).toBe("canvas");

function lineProgramLink(): string {
  const offerings = JSON.parse(readFileSync(new URL("../../src/ui/offerings.json", import.meta.url), "utf8")) as { entries: { id: string; link: string }[] };
  return offerings.entries.find((x) => x.id === "line-program")!.link;
}

for (const [w, h] of [[320, 568], [360, 640], [375, 667], [360, 740]] as const) {
  test.describe(`a ${w}×${h} phone`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });

    test(`the header is two rows: the name's place and the five buttons share one (${w}×${h})`, async ({ page }) => {
      const errors = watchErrors(page);
      await open(page, "./?env=line");
      const home = (await page.getByRole("button", { name: /start screen/ }).boundingBox())!;
      const build = (await header(page).getByRole("button", { name: "Build", exact: true }).boundingBox())!;
      const reset = (await header(page).getByRole("button", { name: "Reset", exact: true }).boundingBox())!;
      expect(Math.abs(home.y + home.height / 2 - (build.y + build.height / 2))).toBeLessThan(4);
      expect(reset.x + reset.width).toBeLessThanOrEqual(w);
      for (const b of [home, build, reset]) {
        expect(b.width).toBeGreaterThanOrEqual(44);
        expect(b.height).toBeGreaterThanOrEqual(44);
      }
      // The start-screen button keeps its name for screen readers.
      await expect(page.getByRole("button", { name: /^Paya\s+Sim\s*: start screen$/ })).toBeVisible();
      expect((await header(page).boundingBox())!.height).toBeLessThan(130);
      expect(errors).toEqual([]);
    });

    test(`with Build open, the robot is on the view, not under the pad or the hint (${w}×${h})`, async ({ page }) => {
      const errors = watchErrors(page);
      await open(page, "./?env=line");
      await header(page).getByRole("button", { name: "Build", exact: true }).tap();
      const builder = page.getByRole("complementary", { name: "Build your robot" });
      await builder.getByRole("radio", { name: /Large wheels/ }).tap();
      await expect(builder.getByRole("radio", { name: /Large wheels/ })).toBeChecked();
      await robotInSight(page);
      expect(await worldHeight(page)).toBeGreaterThanOrEqual(150);
      expect(await spills(page)).toEqual([]);
      expect(await overlaps(page)).toEqual([]);
      // The pad stepped aside; the hint (for screen readers now) says how to get it back.
      await expect(page.locator("#drive-pad")).toBeHidden();
      await expect(page.locator("#hint")).toHaveText(/^Close Build to drive with the arrow pad/);
      await page.screenshot({ path: `${SHOTS}/small-phone-build-${w}x${h}.png` });
      // Closing Build brings the pad back for driving.
      await page.getByRole("button", { name: "Close the builder" }).tap();
      await expect(page.locator("#drive-pad")).toBeVisible();
      await expect(page.locator("#hint")).toHaveText(/^Drive with the arrow pad/);
      expect(await spills(page)).toEqual([]);
      expect(await overlaps(page)).toEqual([]);
      expect(errors).toEqual([]);
    });

    test(`a blocks program running: the robot stays in sight every time we look (${w}×${h})`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = watchErrors(page);
      await open(page, "./?env=line");
      await header(page).getByRole("button", { name: "Code", exact: true }).tap();
      await codePanel(page).getByRole("button", { name: "Blocks", exact: true }).tap();
      await expect(codePanel(page).locator(".c-blocks .blocklySvg").first()).toBeVisible({ timeout: BLOCKLY_LOAD_MS });
      await codePanel(page).getByLabel("Examples").selectOption({ label: "Follow a line" });
      await expect(codePanel(page).locator(".c-status")).toContainText("Follow a line");
      // Blocks still get room to work with, and so does the world.
      expect((await codePanel(page).locator(".c-blocks").boundingBox())!.height).toBeGreaterThanOrEqual(140);
      expect(await worldHeight(page)).toBeGreaterThanOrEqual(120);
      await codePanel(page).getByRole("button", { name: "Run" }).tap();
      const run = (await codePanel(page).getByRole("button", { name: /Restart|Run/ }).boundingBox())!;
      expect(run.y + run.height).toBeLessThanOrEqual(h);
      await robotInSight(page);
      // Over about a third of a lap.
      const seen: string[] = [];
      for (let i = 0; i < 10; i++) {
        await page.waitForTimeout(1000);
        seen.push(await whatIsOverRobot(page));
      }
      expect(seen).toEqual(Array(10).fill("canvas"));
      expect(await spills(page)).toEqual([]);
      expect(await overlaps(page)).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/small-phone-blocks-running-${w}x${h}.png` });
      expect(errors).toEqual([]);
    });

    test(`a shared recipe just opened: the robot isn't under the hint or the pad, and the hint still shows (${w}×${h})`, async ({ page }) => {
      const errors = watchErrors(page);
      await open(page, `./${lineProgramLink()}`);
      await expect(page.getByRole("region", { name: "Remix" })).toBeVisible();
      await robotInSight(page);
      await expect(page.locator("#hint")).toBeVisible();
      await expect(page.locator("#hint")).toHaveText(/^Drive with the arrow pad/);
      expect(await spills(page)).toEqual([]);
      expect(await overlaps(page)).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/small-phone-recipe-${w}x${h}.png` });
      // Running its program: still in sight.
      await page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Run its program" }).tap();
      await expect(page.locator("#hint")).toHaveText(/^Your program is driving/);
      await robotInSight(page);
      expect(await overlaps(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe("a 390×844 phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("with Build open the pad stays for driving, and the hint sits beside it, off the robot", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "./?env=line");
    await header(page).getByRole("button", { name: "Build", exact: true }).tap();
    await expect(page.getByRole("complementary", { name: "Build your robot" })).toBeVisible();
    await expect(page.locator("#drive-pad")).toBeVisible();
    await expect(page.locator("#hint")).toBeVisible();
    await expect(page.locator("#hint")).toHaveText(/^Drive with the arrow pad/);
    await robotInSight(page);
    expect(await overlaps(page)).toEqual([]);
    expect(await spills(page)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/small-phone-build-390x844.png` });
    expect(errors).toEqual([]);
  });
});

test.describe("a phone on its side (640×360)", () => {
  test.use({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });

  test("the goal doesn't cover the drive pad", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, `./${lineProgramLink()}`);
    await expect(page.locator("#goal")).toBeVisible();
    await expect(page.locator("#drive-pad")).toBeVisible();
    expect(await overlaps(page)).toEqual([]);
    expect(await spills(page)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/small-phone-landscape-recipe.png` });
    expect(errors).toEqual([]);
  });
});
