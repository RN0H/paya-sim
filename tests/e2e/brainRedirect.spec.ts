/**
 * Critic #205: a brain file whose address redirects (not on Hugging Face).
 * At 390×844 touch, network mocked: `files.example` answers 302 to
 * `cdn.files.example`, which would serve the A5 brain.
 * - "Give it a brain": refused at "Add brain" with a reason that says links
 *   can't include the address; nothing is attached and the redirect isn't
 *   followed.
 * - A link naming that address: Watch and Check say the website tried to
 *   send us elsewhere (not "check your connection"), and nothing is sent to
 *   the place the redirect points.
 * - Each state passes the accessibility check, light and dark.
 */
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ADDRESS_REDIRECTS, REDIRECT_REFUSED } from "../../src/policy/fetch";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";
import { settled } from "./settle";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(new URL("model.safetensors", DIR));
const ioText = readFileSync(new URL("io.json", DIR), "utf8");
const io = JSON.parse(ioText) as PolicyIO;
const claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const FILE = "https://files.example/brains/model.safetensors";
const IO = "https://files.example/brains/io.json";
const CDN = "https://cdn.files.example/brains/model.safetensors";

/** files.example redirects the brain to its CDN; io.json is served directly. Records every off-site request. */
async function mockRedirectingHost(page: Page): Promise<string[]> {
  const fetched: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    fetched.push(url);
    const cors = { "access-control-allow-origin": "*" };
    if (url === FILE) await route.fulfill({ status: 302, headers: { location: CDN, ...cors } });
    else if (url === CDN) await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", ...cors } });
    else if (url === IO) await route.fulfill({ status: 200, body: ioText, headers: { "content-type": "application/json", ...cors } });
    else await route.fulfill({ status: 404, body: "", headers: cors });
  });
  return fetched;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    // The browser logs the refused redirect itself (a failed fetch); that's the point of the test.
    if (m.type() === "error" && !/files\.example|Failed to load resource|redirect/i.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.help}`);
  expect(bad, `${name}: serious or critical accessibility violations`).toEqual([]);
}

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

function recipe(withClaim: boolean): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "line",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: FILE, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io,
      license: "MIT",
      deterministic: true,
    },
    ...(withClaim ? { result: claim } : {}),
  };
}

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const brainPanel = (page: Page) => builder(page).locator(".brain-panel");
const bar = (page: Page) => page.getByRole("region", { name: "Remix" });

for (const scheme of ["light", "dark"] as const) {
  test.describe(`a brain address that redirects (phone, ${scheme})`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme });

    test(`"Add brain" refuses it and says links can't include it (${scheme})`, async ({ page }) => {
      const errors = watchErrors(page);
      const fetched = await mockRedirectingHost(page);
      await open(page, "./?env=line");
      await page.getByRole("button", { name: "Build", exact: true }).tap();
      const summary = brainPanel(page).getByText("Give it a brain (trained policy)");
      await summary.scrollIntoViewIfNeeded();
      await summary.tap();
      await brainPanel(page).getByRole("textbox", { name: "Brain file address" }).fill(FILE);
      await brainPanel(page).getByRole("button", { name: "Add brain" }).tap();
      await expect(brainPanel(page).getByRole("alert")).toHaveText(ADDRESS_REDIRECTS, { timeout: 30_000 });
      expect(await page.evaluate(() => window.__paiSim.ownBrain())).toBeNull();
      await expect(brainPanel(page).getByText("Links you share include this brain")).toHaveCount(0);
      // The redirect was never followed.
      expect(fetched).not.toContain(CDN);
      expect(fetched).toContain(FILE);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await audit(page, "Add brain refused for a redirect");
      await brainPanel(page).getByRole("alert").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}/brain-redirect-attach-phone-${scheme}.png` });
      expect(errors).toEqual([]);
    });

    test(`a link naming it: Watch and Check name the real cause, not the connection (${scheme})`, async ({ page }) => {
      const errors = watchErrors(page);
      page.on("dialog", (d) => void d.accept());
      const fetched = await mockRedirectingHost(page);
      await open(page, `./#s=${await encodeShare(recipe(true))}`);

      await bar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
      await expect(page.locator(".ui-toast").filter({ hasText: REDIRECT_REFUSED })).toBeVisible({ timeout: 30_000 });
      await expect(page.locator(".ui-toast").filter({ hasText: "Check your connection" })).toHaveCount(0);
      expect(await page.evaluate(() => window.__paiSim.policy().state)).not.toBe("running");
      await audit(page, "Watch refused for a redirect");
      await page.screenshot({ path: `${SHOTS}/brain-redirect-watch-phone-${scheme}.png` });

      await bar(page).getByRole("button", { name: "Check it on this device" }).tap();
      await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).verdict?.kind, { timeout: 60_000 }).toBe("couldnt-verify");
      await expect(bar(page).getByRole("status")).toContainText(REDIRECT_REFUSED);
      await audit(page, "Check refused for a redirect");
      await page.screenshot({ path: `${SHOTS}/brain-redirect-check-phone-${scheme}.png` });

      // Only the address the person agreed to was ever asked; never where it points.
      expect(fetched.length).toBeGreaterThan(0);
      expect(fetched.every((u) => u === FILE)).toBe(true);
      expect(errors).toEqual([]);
    });
  });
}
