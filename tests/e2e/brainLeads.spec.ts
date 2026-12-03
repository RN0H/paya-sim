/**
 * #89: when a shared link has a brain, the brain is the star. At 390×844
 * touch with the network fully mocked (the A5 brain served from the
 * checked-in fixture at a Hugging Face-style address):
 *
 * - Give your robot a brain without touching Code → share → the link has no
 *   program (the editor's starter isn't yours) → a fresh page leads with
 *   "Watch it drive itself" and offers no "Run its program".
 * - An older link that carries the starter code: no "Run its program" either.
 * - A link with a brain, a lap-time claim and a real program: "Check it on
 *   this device" leads, then Watch, then "Run its program instead", which
 *   still runs it.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import { STARTER_CODE } from "../../src/control/starters";
import { decodeShare, shareUrl, type ClaimedResult, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(fileURLToPath(new URL("model.safetensors", DIR)));
const ioText = readFileSync(fileURLToPath(new URL("io.json", DIR)), "utf8");
const a5Claim = JSON.parse(readFileSync(fileURLToPath(new URL("claim.json", DIR)), "utf8")) as ClaimedResult;
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const HF = `https://huggingface.co/paya/line-rover/resolve/${COMMIT}`;
const PROGRAM = "function loop() {\n  robot.setWheels(0.3, 0.3);\n}\n";

async function mockHub(page: Page): Promise<void> {
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    const cors = { "access-control-allow-origin": "*" };
    if (url === `${HF}/model.safetensors`) await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", ...cors } });
    else if (url === `${HF}/io.json`) await route.fulfill({ status: 200, body: ioText, headers: { "content-type": "application/json", ...cors } });
    else await route.fulfill({ status: 404, body: "", headers: cors });
  });
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function openUrl(page: Page, url: string): Promise<void> {
  // From a blank page, so a new link is a new document (not just a hash change on the old one).
  await page.goto("about:blank");
  await page.goto(url);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, name).toEqual([]);
}

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const brainPanel = (page: Page) => builder(page).locator(".brain-panel");
const bar = (page: Page) => page.getByRole("region", { name: "Remix" });

/** The bar's visible action buttons, in order, with "*" marking the primary one. */
async function actions(page: Page): Promise<string[]> {
  return bar(page)
    .locator(".remix-buttons .ui-btn:visible")
    .evaluateAll((bs) => bs.map((b) => (b.classList.contains("ui-btn--primary") ? "*" : "") + (b.textContent ?? "")));
}

async function attachAndShare(page: Page): Promise<ShareState & { link: string }> {
  await page.getByRole("button", { name: "Build", exact: true }).tap();
  await expect(builder(page)).toBeVisible();
  const summary = brainPanel(page).getByText("Give it a brain (trained policy)");
  await summary.scrollIntoViewIfNeeded();
  await summary.tap();
  await brainPanel(page).getByRole("textbox", { name: "Brain file address" }).fill(`${HF}/model.safetensors`);
  await brainPanel(page).getByRole("button", { name: "Add brain" }).tap();
  await expect(brainPanel(page).getByRole("status")).toHaveText("Brain added.");
  await page.getByRole("button", { name: "Close the builder" }).tap();
  return shareLink(page);
}

async function shareLink(page: Page): Promise<ShareState & { link: string }> {
  await page.getByRole("button", { name: "Share recipe", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Share recipe" });
  const field = dialog.getByRole("textbox", { name: "Link" });
  await expect(field).toHaveValue(/#s=1[A-Za-z0-9_-]+$/);
  const url = await field.inputValue();
  await dialog.getByRole("button", { name: "Close sharing" }).tap();
  const r = await decodeShare(url.slice(url.indexOf("#s=") + 3));
  if (!r.ok) throw new Error(r.error);
  return { ...r.state, link: url };
}

/** A link like `base`'s with `extra` changed, as a path to open from the site. */
async function variant(base: ShareState & { link: string }, extra: Partial<ShareState>): Promise<string> {
  const { link, ...state } = base;
  const url = await shareUrl(link, { ...state, ...extra } as ShareState);
  return `./${url.slice(url.indexOf("#s="))}`;
}

test.describe("#89 on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a shared brain leads; the editor's starter is never offered as its program", async ({ page, context }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await mockHub(page);
    await openUrl(page, "./?env=line");
    const linked = await attachAndShare(page);
    expect(linked.policy?.weights.url).toBe(`${HF}/model.safetensors`);
    // Code was never opened: the starter program isn't the sharer's, so the link leaves it out.
    expect(linked.program).toBeUndefined();
    expect(errors).toEqual([]);

    // Opened fresh: Watch leads, and there's no "Run its program".
    const fresh = await context.newPage();
    const freshErrors = watchErrors(fresh);
    await mockHub(fresh);
    await openUrl(fresh, `./${linked.link.slice(linked.link.indexOf("#s="))}`);
    expect(await actions(fresh)).toEqual(["*Watch it drive itself", "Hide"]);
    await expect(bar(fresh).getByRole("button", { name: /Run its program/ })).toHaveCount(0);
    await fresh.screenshot({ path: `${SHOTS}/brain-leads-phone-watch.png` });
    await audit(fresh, "brain link, watch leads");

    // An older link that carried the starter code along with a claim: Check leads, still no "Run its program".
    await openUrl(fresh, await variant(linked, { program: { language: "javascript", code: STARTER_CODE }, result: a5Claim }));
    expect(await actions(fresh)).toEqual(["*Check it on this device", "Watch it drive itself", "Hide"]);

    // A real program travels too, offered after the brain as an alternative, and it still runs.
    await openUrl(fresh, await variant(linked, { program: { language: "javascript", code: PROGRAM }, result: a5Claim }));
    expect(await actions(fresh)).toEqual(["*Check it on this device", "Watch it drive itself", "Run its program instead", "Hide"]);
    for (const b of await bar(fresh).locator(".remix-buttons .ui-btn:visible").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);
    expect(await fresh.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await fresh.screenshot({ path: `${SHOTS}/brain-leads-phone-check.png` });
    for (const scheme of ["light", "dark"] as const) {
      await fresh.emulateMedia({ colorScheme: scheme });
      await audit(fresh, `brain + claim + program, ${scheme}`);
    }
    await fresh.emulateMedia({ colorScheme: "dark" });
    await fresh.screenshot({ path: `${SHOTS}/brain-leads-phone-check-dark.png` });
    await fresh.emulateMedia({ colorScheme: "light" });

    // Change the body and the brain no longer fits: it's hidden, so the program leads (without "instead").
    await fresh.getByRole("button", { name: "Build", exact: true }).tap();
    const large = builder(fresh).getByRole("radio", { name: /Large chassis/ });
    await large.scrollIntoViewIfNeeded();
    await large.check();
    await expect(bar(fresh).locator(".remix-fit")).toContainText("won't drive this one");
    await expect.poll(() => actions(fresh)).toEqual(["*Run its program", "Hide"]);
    await fresh.getByRole("button", { name: "Close the builder" }).tap();
    await fresh.screenshot({ path: `${SHOTS}/brain-leads-phone-other-body.png` });
    await audit(fresh, "brain hidden, program leads");
    await bar(fresh).getByRole("button", { name: "Run its program" }).tap();
    await expect.poll(() => fresh.evaluate(() => window.__paiSim.program().state)).toBe("running");
    expect(freshErrors).toEqual([]);
  });
});

test.describe("#89 on a desktop", () => {
  // Touch on, so the same taps work; the layout is the desktop one.
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: false });

  test("brain, claim and program: Check leads, the program follows", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await mockHub(page);
    await openUrl(page, "./?env=line");
    const linked = await attachAndShare(page);
    await openUrl(page, await variant(linked, { program: { language: "javascript", code: PROGRAM }, result: a5Claim }));
    expect(await actions(page)).toEqual(["*Check it on this device", "Watch it drive itself", "Run its program instead", "Hide"]);
    await page.screenshot({ path: `${SHOTS}/brain-leads-desktop-check.png` });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await audit(page, `desktop, ${scheme}`);
    }
    expect(errors).toEqual([]);
  });

  test("the starter blocks, and Code after them, aren't put in links either", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await openUrl(page, "./?env=line");
    const code = page.getByRole("complementary", { name: "Program your robot" });
    const view = (name: "Blocks" | "Code") => code.getByRole("button", { name, exact: true });
    await page.getByRole("button", { name: "Code", exact: true }).tap();
    await view("Blocks").tap();
    await expect(code.locator(".c-blocks .blocklySvg").first()).toBeVisible({ timeout: 60_000 });
    expect((await shareLink(page)).program).toBeUndefined();
    // Back to Code: the editor now shows the blocks' code, still untouched.
    await view("Code").tap();
    await expect(code.getByRole("textbox", { name: "Program" })).toHaveValue(/Made from your blocks/);
    expect((await shareLink(page)).program).toBeUndefined();
    expect(errors).toEqual([]);
  });
});
