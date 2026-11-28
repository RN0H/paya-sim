/**
 * A6 "Check it on this device", at 390×844 touch with the network fully
 * mocked: a shared recipe carrying the A5 line follower and its claim shows
 * the claim in plain words; nothing is fetched until "Check it on this
 * device" is tapped; then the brain file comes from a Hugging Face-style
 * address (the checked-in fixture), its fingerprint is checked, the claim's
 * eight runs re-run in a worker with progress, and the page says "Verified
 * on this device", with what this device measured under "Checked on this
 * device" in Details. Separate cases: a changed file, a changed claim, a
 * claim from an older engine, a pickle address and a cancelled check each
 * give their honest outcome, never "verified".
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

function recipe(over: { result?: ClaimedResult; file?: string; sha?: string } = {}): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "line",
    policy: {
      weights: { sha256: over.sha ?? sha256Hex(new Uint8Array(weights)), url: `${HF}/${over.file ?? "model.safetensors"}`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io,
      license: "MIT",
      deterministic: true,
    },
    result: over.result ?? claim,
  };
}

/** Serve Hugging Face from the fixture (or `body`, after `hold` resolves); every other off-site request gets a 404. */
async function mockHub(page: Page, body?: Buffer, hold?: Promise<void>): Promise<string[]> {
  const fetched: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    fetched.push(url);
    if (url === `${HF}/model.safetensors`) {
      await hold;
      await route.fulfill({ status: 200, body: body ?? weights, headers: { "content-type": "application/octet-stream", "access-control-allow-origin": "*" } });
    } else await route.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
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

async function open(page: Page, state: ShareState): Promise<void> {
  await page.goto(`./#s=${await encodeShare(state)}`);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

const bar = (page: Page) => page.getByRole("region", { name: "Remix" });
const status = (page: Page) => bar(page).getByRole("status");
const check = (page: Page) => page.evaluate(() => window.__paiSim.check());
const checkButton = (page: Page) => bar(page).getByRole("button", { name: "Check it on this device" });

/** Tap "Check it on this device" and wait for its verdict. */
async function runCheck(page: Page): Promise<{ kind: string; reason?: string; message: string }> {
  await checkButton(page).tap();
  await expect.poll(async () => (await check(page)).verdict, { timeout: 90_000 }).not.toBeNull();
  return (await check(page)).verdict!;
}

test.describe("check it on this device (phone)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the A5 claim re-runs here and is verified on this device", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await open(page, recipe());
    // The claim in plain words, as the sharer's, before anything is checked or fetched.
    await expect(status(page)).toHaveText("Average lap time: 12.26 s over 8 runs, as the sharer says. Not checked on this device yet.");
    const button = checkButton(page);
    await expect(button).toBeVisible();
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.5);
    expect(fetched).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/check-phone-before.png` });

    await button.tap();
    // Progress, and a way to stop it.
    await expect(bar(page).getByRole("button", { name: "Stop checking" })).toBeVisible();
    await expect(status(page)).toContainText(/Running it here: \d of 8 runs done|brain file/);
    await page.screenshot({ path: `${SHOTS}/check-phone-running.png` });
    await expect.poll(async () => (await check(page)).verdict, { timeout: 120_000 }).not.toBeNull();
    expect((await check(page)).verdict).toEqual({ kind: "verified", message: "Verified on this device: it did exactly what was claimed." });
    expect(fetched).toEqual([`${HF}/model.safetensors`]);
    await expect(status(page)).toHaveText("Verified on this device: average lap time 12.26 s over 8 runs, exactly as claimed.");
    await expect(checkButton(page)).toBeVisible();

    // Details: what this device measured, apart from what the sharer says.
    await bar(page).getByText("Details", { exact: true }).tap();
    await expect(bar(page).getByRole("heading", { name: "Checked on this device" })).toBeVisible();
    await expect(bar(page).getByRole("heading", { name: "The sharer says" })).toBeAttached();
    await expect(bar(page)).toContainText("Average lap time: 12.26 s over 8 runs");
    await expect(bar(page).getByText(claim.traceHash).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/check-phone-verified.png` });

    // Watching still works alongside, and the page stayed responsive throughout.
    await bar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.policy())).state, { timeout: 30_000 }).toBe("running");
    expect(errors).toEqual([]);
  });

  test("a brain file that changed since it was shared is refused, not run", async ({ page }) => {
    const errors = watchErrors(page);
    await mockHub(page, Buffer.concat([weights, Buffer.from([0])]));
    await open(page, recipe());
    const v = await runCheck(page);
    expect(v).toMatchObject({ kind: "couldnt-verify", reason: "cant-run" });
    await expect(status(page)).toHaveText("Couldn't verify on this device: This robot's brain file has changed since it was shared, so we won't run it.");
    await page.screenshot({ path: `${SHOTS}/check-phone-tampered.png` });
    expect(errors).toEqual([]);
  });

  test("a claimed result that doesn't match what ran here says couldn't verify", async ({ page }) => {
    test.setTimeout(120_000);
    await mockHub(page);
    // The real run's fingerprint with a better score: the score is checked too.
    await open(page, recipe({ result: { ...claim, score: 9.5 } }));
    const v = await runCheck(page);
    expect(v).toMatchObject({ kind: "couldnt-verify", reason: "different-result" });
    await expect(status(page)).toHaveText("Couldn't verify on this device: it ran differently from what was claimed.");
    await bar(page).getByText("Details", { exact: true }).tap();
    // What this device measured is shown, so the difference is visible.
    await expect(bar(page)).toContainText("Average lap time: 12.26 s over 8 runs");
    await page.screenshot({ path: `${SHOTS}/check-phone-mismatch.png` });
  });

  test("a claim made with an older engine gives the version message", async ({ page }) => {
    // The A3 fixture's older-engine policy claim, re-pointed at the A5 brain so it can run here.
    const fixtures = JSON.parse(readFileSync(new URL("../share/engine-links.json", import.meta.url), "utf8")) as { links: { expect: string; state: ShareState }[] };
    const older = fixtures.links.find((l) => l.expect === "older" && l.state.policy)!.state.result!;
    await mockHub(page);
    await open(page, recipe({ result: { ...claim, seeds: [0], traceHash: older.traceHash, engine: older.engine } }));
    const v = await runCheck(page);
    expect(v.reason).toBe("version");
    await expect(status(page)).toHaveText(/^Couldn't verify on this device\. Made with an older version of Paya Sim, so results may differ\.$/);
  });

  test("a pickle address is refused before anything is downloaded or run", async ({ page }) => {
    const fetched = await mockHub(page);
    await page.goto(`./#s=${await encodeShare(recipe({ file: "model.pt" }))}`);
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    // The link itself is refused in plain words, so there's nothing to check or run.
    await expect(page.getByRole("alert")).toContainText('Python "pickle" file');
    await expect(checkButton(page)).toHaveCount(0);
    expect(fetched).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/check-phone-pickle.png` });
  });

  test("cancelling says it didn't finish, never verified", async ({ page }) => {
    let release!: () => void;
    const hold = new Promise<void>((r) => (release = r));
    await mockHub(page, undefined, hold);
    await open(page, recipe());
    await checkButton(page).tap();
    await expect(status(page)).toContainText("brain file");
    await bar(page).getByRole("button", { name: "Stop checking" }).tap();
    await expect.poll(async () => (await check(page)).verdict?.kind).toBe("didnt-finish");
    release();
    await expect(status(page)).toHaveText("Didn't finish on this device, so the result wasn't checked.");
    await expect(checkButton(page)).toBeVisible();
    expect((await check(page)).running).toBe(false);
  });
});

test.describe("check it on this device: stopping while it runs (phone)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("stopping while the runs are going stops the worker: didn't finish", async ({ page }) => {
    await mockHub(page);
    await open(page, recipe());
    await checkButton(page).tap();
    await expect(status(page)).toContainText("Running it here", { timeout: 30_000 });
    await bar(page).getByRole("button", { name: "Stop checking" }).tap();
    await expect.poll(async () => (await check(page)).verdict?.kind).toBe("didnt-finish");
    await expect(status(page)).toHaveText("Didn't finish on this device, so the result wasn't checked.");
  });

  test("a check that takes too long stops and says it didn't finish", async ({ page }) => {
    await mockHub(page);
    await open(page, recipe());
    await page.evaluate(() => window.__paiSim.setCheckTimeout(50));
    await checkButton(page).tap();
    await expect.poll(async () => (await check(page)).verdict?.kind, { timeout: 30_000 }).toBe("didnt-finish");
    expect((await check(page)).running).toBe(false);
  });
});

test("desktop: the check's verdict and Details fit the bar", async ({ page }) => {
  test.setTimeout(150_000);
  await mockHub(page);
  await open(page, recipe());
  await checkButton(page).click();
  await expect.poll(async () => (await check(page)).verdict?.kind, { timeout: 120_000 }).toBe("verified");
  await bar(page).getByText("Details", { exact: true }).click();
  await expect(bar(page).getByRole("heading", { name: "Checked on this device" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/check-desktop-verified.png` });
});
