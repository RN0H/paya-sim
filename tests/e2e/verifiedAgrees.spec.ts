/**
 * #64 (critic): after "Verified on this device", every place agrees and the
 * next step is sharing. At 390×844 touch (and desktop, where the hint sits
 * beside the bar), network fully mocked: open the A5 recipe, check it on
 * this device, and then
 * - the bar's line keeps the verified number ("✓ Verified on this device:
 *   average lap time 12.26 s over 8 runs, exactly as claimed.");
 * - Details no longer says "not checked on this device yet" under the claim;
 * - the hint and the toast, while the brain drives, say "verified on this
 *   device";
 * - "Share your copy" leads and opens Share recipe; "Check it on this
 *   device" steps back to a secondary button.
 * A check that couldn't verify gets no "Share your copy" and no number.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(new URL("model.safetensors", DIR));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";
const VERIFIED = "Verified on this device: average lap time 12.26 s over 8 runs, exactly as claimed.";

function recipe(result: ClaimedResult = claim): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "line",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io,
      license: "MIT",
      deterministic: true,
    },
    result,
  };
}

/** Serve Hugging Face from the fixture; every other off-site request gets a 404. */
async function mockHub(page: Page): Promise<void> {
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    if (route.request().url() === `${HF}/model.safetensors`) {
      await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", "access-control-allow-origin": "*" } });
    } else await route.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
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

async function open(page: Page, state: ShareState): Promise<void> {
  await page.goto(`./#s=${await encodeShare(state)}`);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

const bar = (page: Page) => page.getByRole("region", { name: "Remix" });
const status = (page: Page) => bar(page).getByRole("status");
const checkButton = (page: Page) => bar(page).getByRole("button", { name: "Check it on this device" });
const shareCopy = (page: Page) => bar(page).getByRole("button", { name: "Share your copy" });
const isPrimary = (page: Page, name: string) =>
  bar(page).getByRole("button", { name }).evaluate((b) => b.classList.contains("ui-btn--primary"));
/** The bar's buttons in order, visible ones only, the primary one marked with "*". */
const actions = (page: Page) =>
  bar(page)
    .locator(".remix-buttons button:not([hidden])")
    .evaluateAll((bs) => bs.map((b) => (b.classList.contains("ui-btn--primary") ? "*" : "") + (b.textContent ?? "")));

async function checkAndWait(page: Page): Promise<string> {
  await checkButton(page).click();
  await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).verdict, { timeout: 120_000 }).not.toBeNull();
  return (await page.evaluate(() => window.__paiSim.check())).verdict!.kind;
}

for (const size of [
  { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
] as const) {
  test.describe(`after a verified check (${size.name})`, () => {
    test.use(size.use);

    test("the bar, Details and the hint agree, the number stays, and sharing leads", async ({ page }) => {
      test.setTimeout(180_000);
      const errors = watchErrors(page);
      await mockHub(page);
      await open(page, recipe());
      expect(await actions(page)).toEqual(["*Check it on this device", "Watch it drive itself", "Hide"]);
      await expect(shareCopy(page)).toBeHidden();

      expect(await checkAndWait(page)).toBe("verified");
      // 1. The verdict keeps the number it verified.
      await expect(status(page)).toHaveText(VERIFIED);
      // 4. The next step leads; checking again steps back.
      expect(await actions(page)).toEqual(["*Share your copy", "Check it on this device", "Watch it drive itself", "Hide"]);
      expect(await isPrimary(page, "Check it on this device")).toBe(false);
      if (size.name === "phone") expect((await shareCopy(page).boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);

      // 2. Details: nothing says "not checked" any more; the claim points at what this device found.
      await bar(page).getByText("Details", { exact: true }).click();
      await expect(bar(page).getByRole("heading", { name: "Checked on this device" })).toBeVisible();
      await expect(bar(page)).not.toContainText("not checked on this device yet");
      await expect(bar(page)).toContainText("Average lap time: 12.26 s over 8 runs; what this device found is under “Checked on this device”");
      await bar(page).getByText("Details", { exact: true }).click();

      // 3. The hint agrees while the brain drives.
      await bar(page).getByRole("button", { name: "Watch it drive itself" }).click();
      await expect.poll(async () => (await page.evaluate(() => window.__paiSim.policy())).state, { timeout: 30_000 }).toBe("running");
      await expect(page.locator("#hint")).toContainText("The shared brain is driving · verified on this device");
      await expect(page.locator("#hint")).not.toContainText("not checked");
      await expect(page.locator(".ui-toast")).toHaveText("Its brain is driving. This is the shared run. It was verified on this device.");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: `${SHOTS}/verified-agrees-${size.name}.png` });
      await bar(page).getByRole("button", { name: "Stop watching" }).click();

      // The bar's sentence says where Share recipe is (QA on #128).
      await expect(bar(page).locator(".remix-text")).toContainText("To get a link to your copy, use Share recipe (the share button at the top).");

      // Changing the body hides the brain, and the share prompt goes with it; changing it back brings it back.
      const builder = page.getByRole("complementary", { name: "Build your robot" });
      await page.getByRole("button", { name: "Build", exact: true }).click();
      await builder.getByRole("radio", { name: /Large chassis/ }).check();
      await expect.poll(() => page.evaluate(() => window.__paiSim.builderSpec().chassis)).toBe("chassis_large");
      await expect(bar(page).locator(".remix-fit")).toContainText("made for the body you opened");
      await expect(shareCopy(page)).toBeHidden();
      await builder.getByRole("radio", { name: /Medium chassis/ }).check();
      await expect.poll(() => page.evaluate(() => window.__paiSim.builderSpec().chassis)).toBe("chassis_medium");
      await page.getByRole("button", { name: "Close the builder" }).click();
      await expect(bar(page).locator(".remix-fit")).toHaveText("");
      await expect(shareCopy(page)).toBeVisible();

      // QA on #128: in another world the check says nothing about this copy, so no share prompt; back again, it returns.
      const world = page.getByRole("combobox", { name: "Environment" });
      const checkedIn = await world.inputValue();
      await world.selectOption({ label: "Maze" });
      await expect(shareCopy(page)).toBeHidden();
      expect(await actions(page)).not.toContain("*Share your copy");
      await world.selectOption(checkedIn);
      await expect(shareCopy(page)).toBeVisible();
      expect(await isPrimary(page, "Share your copy")).toBe(true);

      // "Share your copy" opens Share recipe, and closing it returns focus to that button.
      await shareCopy(page).click();
      const dialog = page.getByRole("dialog", { name: "Share recipe" });
      await expect(dialog).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/verified-share-${size.name}.png` });
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(shareCopy(page)).toBeFocused();
      // Closed from the header's toggle instead, focus stays on the toggle.
      await shareCopy(page).click();
      await expect(dialog).toBeVisible();
      await page.locator("#share-toggle").click();
      await expect(dialog).toBeHidden();
      await expect(page.locator("#share-toggle")).toBeFocused();
      // A scene that isn't a world wasn't checked either: no share prompt there.
      await page.getByRole("combobox", { name: "Scene" }).selectOption({ label: "Robot arm" });
      await expect(shareCopy(page)).toBeHidden();
      expect(errors).toEqual([]);
    });
  });
}

test.describe("hiding the bar after a verified check (#129, phone)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("folds it to one line that keeps the verdict, and Show brings everything back", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await mockHub(page);
    await open(page, recipe());
    const openHeight = (await bar(page).boundingBox())!.height;
    // Hidden while the check runs: its Stop stays in the folded line, and the verdict arrives there.
    // The brain's file is held back until the bar is folded, so the check is surely still running.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route(`${HF}/model.safetensors`, async (route) => {
      await held;
      await route.fallback();
    });
    await checkButton(page).tap();
    const hide = bar(page).getByRole("button", { name: "Hide" });
    await expect(hide).toHaveAttribute("aria-expanded", "true");
    expect((await hide.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);
    await hide.tap();
    await expect(bar(page).getByRole("button", { name: "Stop checking" })).toBeVisible();
    release();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).verdict?.kind ?? null, { timeout: 120_000 }).toBe("verified");

    // Folded: one line, the verdict still on screen (and in the status line), the rest out of the way.
    const show = bar(page).getByRole("button", { name: "Show" });
    await expect(show).toHaveAttribute("aria-expanded", "false");
    await expect(status(page)).toBeVisible();
    await expect(status(page)).toHaveText(VERIFIED);
    await expect(checkButton(page)).toBeHidden();
    await expect(bar(page).getByRole("button", { name: "Stop checking" })).toBeHidden();
    await expect(shareCopy(page)).toBeHidden();
    // The number stays in sight (never cut after "average la…").
    expect(await status(page).evaluate((e) => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
    await expect(bar(page).locator(".remix-text")).toBeHidden();
    await expect(bar(page).getByText("Details", { exact: true })).toBeHidden();
    const folded = (await bar(page).boundingBox())!.height;
    expect(folded).toBeLessThan(80);
    expect(folded).toBeLessThan(openHeight / 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/verified-hidden-phone.png` });
    // The check's result is kept, not forgotten.
    expect((await page.evaluate(() => window.__paiSim.check())).verdict!.kind).toBe("verified");

    // Show: the same verdict, and sharing still leads.
    await show.tap();
    await expect(bar(page).getByRole("button", { name: "Hide" })).toHaveAttribute("aria-expanded", "true");
    await expect(status(page)).toHaveText(VERIFIED);
    expect(await actions(page)).toEqual(["*Share your copy", "Check it on this device", "Watch it drive itself", "Hide"]);
    await expect(bar(page).locator(".remix-text")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a recipe with no claim folds to its name", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, { v: 2, robot: templateSpec("sensor-bot"), env: "line" });
    await bar(page).getByRole("button", { name: "Hide" }).tap();
    await expect(bar(page).locator(".remix-mini")).toBeVisible();
    const name = (await bar(page).locator(".remix-text a").first().textContent())!;
    expect(name.length).toBeGreaterThan(2);
    await expect(bar(page).locator(".remix-mini")).toHaveText(name);
    await expect(bar(page).getByRole("button", { name: "Show" })).toBeVisible();
    expect((await bar(page).boundingBox())!.height).toBeLessThan(80);
    await page.screenshot({ path: `${SHOTS}/remix-hidden-name-phone.png` });
    expect(errors).toEqual([]);
  });
});

test.describe("hiding the bar after a verified check (#129, desktop and phone on its side)", () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 844, height: 390 }]) {
    test(`${viewport.width}×${viewport.height}: one short line that keeps the verdict`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize(viewport);
      const errors = watchErrors(page);
      await mockHub(page);
      await open(page, recipe());
      expect(await checkAndWait(page)).toBe("verified");
      await bar(page).getByRole("button", { name: "Hide" }).click();
      await expect(status(page)).toHaveText(VERIFIED);
      expect(await status(page).evaluate((e) => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
      expect((await bar(page).boundingBox())!.height).toBeLessThan(80);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: `${SHOTS}/verified-hidden-${viewport.width}x${viewport.height}.png` });
      expect(errors).toEqual([]);
    });
  }
});

test.describe("a check that couldn't verify (phone)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("gets no number, no 'Share your copy', and checking still leads", async ({ page }) => {
    test.setTimeout(150_000);
    await mockHub(page);
    await open(page, recipe({ ...claim, score: claim.score + 0.01 }));
    expect(await checkAndWait(page)).toBe("couldnt-verify");
    await expect(status(page)).toHaveText("Couldn't verify on this device: it ran differently from what was claimed.");
    await expect(shareCopy(page)).toBeHidden();
    expect(await isPrimary(page, "Check it on this device")).toBe(true);
    await bar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.policy())).state, { timeout: 30_000 }).toBe("running");
    await expect(page.locator("#hint")).toContainText("The shared brain is driving (couldn't verify it on this device)");
  });
});
