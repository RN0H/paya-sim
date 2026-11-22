/**
 * A6 box 5: a brain given to your own robot follows the same rules as a
 * shared one, at 390×844 touch with the network fully mocked (the A5 brain
 * and its io.json are served from the checked-in fixture at a Hugging
 * Face-style address).
 *
 * - "Time its laps" measures its lap time here (progress, then the time) →
 *   share → the link carries the claim → a fresh page opens it → "Check it
 *   on this device" → "verified on this device".
 * - Changing the world after timing drops the claim from links, and says so.
 * - Outside the line track it says, in plain words, where laps can be timed.
 * - "Stop timing" stops it; no claim.
 * - A brain from files on this device can't be timed for a link (no button).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { decodeShare, type ClaimedResult, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weightsPath = fileURLToPath(new URL("model.safetensors", DIR));
const ioPath = fileURLToPath(new URL("io.json", DIR));
const weights = readFileSync(weightsPath);
const ioText = readFileSync(ioPath, "utf8");
const a5Claim = JSON.parse(readFileSync(fileURLToPath(new URL("claim.json", DIR)), "utf8")) as ClaimedResult;
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const HF = `https://huggingface.co/paya/line-rover/resolve/${COMMIT}`;
const TIMED =
  "Average lap time: 12.26 s over 8 runs, measured on this device. Links you share include it, and whoever opens one can check it on their own device.";

async function mockHub(page: Page): Promise<string[]> {
  const fetched: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    fetched.push(url);
    const cors = { "access-control-allow-origin": "*" };
    if (url === `${HF}/model.safetensors`) await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", ...cors } });
    else if (url === `${HF}/io.json`) await route.fulfill({ status: 200, body: ioText, headers: { "content-type": "application/json", ...cors } });
    else await route.fulfill({ status: 404, body: "", headers: cors });
  });
  return fetched;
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
  await page.goto(url);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const brainPanel = (page: Page) => builder(page).locator(".brain-panel");
const timed = (page: Page) => brainPanel(page).locator(".brain-timed");
const own = (page: Page) => page.evaluate(() => window.__paiSim.ownBrain());

async function attachByAddress(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Build", exact: true }).tap();
  await expect(builder(page)).toBeVisible();
  const summary = brainPanel(page).getByText("Give it a brain (trained policy)");
  await summary.scrollIntoViewIfNeeded();
  await summary.tap();
  await brainPanel(page).getByRole("textbox", { name: "Brain file address" }).fill(`${HF}/model.safetensors`);
  await brainPanel(page).getByRole("button", { name: "Add brain" }).tap();
  await expect(brainPanel(page).getByRole("status")).toHaveText("Brain added.");
}

async function share(page: Page): Promise<ShareState & { link: string }> {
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

test.describe("A6 box 5 on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("time your brain's laps → share → a fresh page checks it → verified on this device", async ({ page, context }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await mockHub(page);
    await openUrl(page, "./?env=line");
    await attachByAddress(page);
    const time = brainPanel(page).getByRole("button", { name: "Time its laps" });
    await time.scrollIntoViewIfNeeded();
    await expect(time).toBeVisible();
    expect((await time.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);
    // Nothing timed yet: links carry the brain, but no claim.
    expect((await own(page))?.claim).toBeNull();

    await time.tap();
    // Progress (or, on a fast machine, already the lap time).
    await expect(timed(page)).toContainText(/Timing it here: \d of 8 runs done|measured on this device/);
    await page.screenshot({ path: `${SHOTS}/own-claim-phone-timing.png` });
    await expect(timed(page)).toHaveText(TIMED, { timeout: 150_000 });
    await expect(time).toBeVisible();
    expect((await own(page))?.claim).toEqual(a5Claim);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/own-claim-phone-timed.png` });

    await page.getByRole("button", { name: "Close the builder" }).tap();
    const linked = await share(page);
    expect(linked.policy?.weights.url).toBe(`${HF}/model.safetensors`);
    expect(linked.result).toEqual(a5Claim);
    expect(errors).toEqual([]);

    // Whoever opens it checks it on their own device: the same three outcomes as any shared brain.
    const fresh = await context.newPage();
    const freshErrors = watchErrors(fresh);
    await mockHub(fresh);
    await openUrl(fresh, `./${linked.link.slice(linked.link.indexOf("#s="))}`);
    const bar = fresh.getByRole("region", { name: "Remix" });
    await expect(bar.getByRole("status")).toHaveText("Average lap time: 12.26 s over 8 runs, as the sharer says. Not checked on this device yet.");
    await bar.getByRole("button", { name: "Check it on this device" }).tap();
    await expect.poll(async () => (await fresh.evaluate(() => window.__paiSim.check())).verdict, { timeout: 150_000 }).not.toBeNull();
    expect((await fresh.evaluate(() => window.__paiSim.check())).verdict).toEqual({
      kind: "verified",
      message: "Verified on this device: it did exactly what was claimed.",
    });
    await fresh.screenshot({ path: `${SHOTS}/own-claim-phone-verified.png` });
    expect(freshErrors).toEqual([]);

    // Changing the world after timing drops the claim from links, and says so.
    await page.getByRole("button", { name: "Build", exact: true }).tap();
    await page.locator("#env-picker").selectOption("maze");
    await expect.poll(() => page.evaluate(() => window.__paiSim.env())).toBe("maze");
    await expect(timed(page)).toContainText("Time it again to share one.");
    expect((await own(page))?.claim).toBeNull();
    await page.getByRole("button", { name: "Close the builder" }).tap();
    const moved = await share(page);
    expect(moved.policy?.weights.url).toBe(`${HF}/model.safetensors`);
    expect(moved.result).toBeUndefined();

    // Outside the line track, laps can't be timed: it says where they can.
    await page.getByRole("button", { name: "Build", exact: true }).tap();
    await brainPanel(page).getByRole("button", { name: "Time its laps" }).tap();
    await expect(timed(page)).toHaveText("Lap times can only be measured on the line track for now. Pick “Line track” as the world first.");
    expect((await own(page))?.timing).toBe(false);
    expect(errors).toEqual([]);
  });

  test("stop timing: no claim, and links carry none", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await mockHub(page);
    await openUrl(page, "./?env=line");
    await attachByAddress(page);
    // Hold the timing worker's engine download, so the timing is still running when Stop is tapped.
    await page.route(/\.wasm$/, async (route) => {
      await new Promise((r) => setTimeout(r, 20_000));
      await route.continue().catch(() => {});
    });
    await brainPanel(page).getByRole("button", { name: "Time its laps" }).tap();
    await expect(timed(page)).toHaveText("Timing it here: 0 of 8 runs done…");
    expect((await own(page))?.timing).toBe(true);
    await brainPanel(page).getByRole("button", { name: "Stop timing" }).tap();
    await expect(timed(page)).toHaveText("Timing stopped. Links won't claim a lap time.");
    expect(await own(page)).toMatchObject({ timing: false, claim: null });
    await page.getByRole("button", { name: "Close the builder" }).tap();
    expect((await share(page)).result).toBeUndefined();
    expect(errors).toEqual([]);
  });

  test("a brain from files on this device isn't offered for timing (links won't include it)", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await mockHub(page);
    await openUrl(page, "./?env=line");
    await page.getByRole("button", { name: "Build", exact: true }).tap();
    const summary = brainPanel(page).getByText("Give it a brain (trained policy)");
    await summary.scrollIntoViewIfNeeded();
    await summary.tap();
    await brainPanel(page).locator(".brain-file-input").setInputFiles([weightsPath, ioPath]);
    await expect(brainPanel(page).locator(".brain-name")).toContainText("(from this device)");
    await expect(brainPanel(page).getByRole("button", { name: "Time its laps" })).toBeHidden();
    expect(errors).toEqual([]);
  });
});
