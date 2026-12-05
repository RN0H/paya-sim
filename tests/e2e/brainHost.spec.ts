/**
 * Critic #60: a recipe's brain file is never downloaded from a website the
 * person hasn't seen named. At 390×844 touch with the network mocked:
 * - Hugging Face: no question, and the progress line names huggingface.co.
 * - Any other website the link chose: "Watch it drive itself" and "Check it
 *   on this device" first ask, naming it. "No" sends nothing at all; "Yes"
 *   downloads, and isn't asked again for that website on this visit.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Dialog, type Page } from "@playwright/test";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(new URL("model.safetensors", DIR));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const HF_FILE = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567/model.safetensors";
const OTHER_FILE = "https://tracker.example/p/recipient-42/model.safetensors";

function recipe(url: string, withClaim = false): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "line",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io,
      license: "MIT",
      deterministic: true,
    },
    ...(withClaim ? { result: claim } : {}),
  };
}

/** Serve the fixture at both addresses; record every off-site request. */
async function mockNetwork(page: Page, hold?: Promise<void>): Promise<string[]> {
  const fetched: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    fetched.push(url);
    if (url === HF_FILE || url === OTHER_FILE) {
      await hold;
      await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", "access-control-allow-origin": "*" } });
    } else await route.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
  });
  return fetched;
}

/** Answer every question with the next answer in `answers` (true = OK), recording what was asked. */
function answerDialogs(page: Page, answers: boolean[]): string[] {
  const asked: string[] = [];
  page.on("dialog", (d: Dialog) => {
    asked.push(d.message());
    void (answers.shift() ? d.accept() : d.dismiss());
  });
  return asked;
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
const watchButton = (page: Page) => bar(page).getByRole("button", { name: "Watch it drive itself" });
const stopButton = (page: Page) => bar(page).getByRole("button", { name: "Stop watching" });
const checkButton = (page: Page) => bar(page).getByRole("button", { name: "Check it on this device" });
const policyState = (page: Page) => page.evaluate(() => window.__paiSim.policy().state);

test.describe("where a brain file comes from (phone)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Hugging Face: no question, and the progress line names it", async ({ page }) => {
    const errors = watchErrors(page);
    const asked = answerDialogs(page, []);
    let release = () => {};
    const fetched = await mockNetwork(page, new Promise<void>((r) => (release = r)));
    await open(page, recipe(HF_FILE));
    await watchButton(page).tap();
    // Held mid-download: the progress line says where from.
    await expect(page.locator(".ui-toast").filter({ hasText: "Getting the robot's brain file from huggingface.co" })).toBeVisible();
    release();
    await expect(stopButton(page)).toBeVisible({ timeout: 30_000 });
    expect(asked).toEqual([]);
    expect(fetched).toEqual([HF_FILE]);
    expect(errors).toEqual([]);
  });

  test("another website: Watch asks first, naming it; No sends nothing, Yes downloads once", async ({ page }) => {
    const errors = watchErrors(page);
    const asked = answerDialogs(page, [false, true]);
    const fetched = await mockNetwork(page);
    await open(page, recipe(OTHER_FILE));
    expect(fetched).toEqual([]);

    // No: nothing is sent, and the page says so.
    await watchButton(page).tap();
    await expect(page.locator(".ui-toast").filter({ hasText: "nothing was sent to tracker.example" })).toBeVisible();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("tracker.example");
    expect(asked[0]).toContain("opened this recipe");
    expect(fetched).toEqual([]);
    expect(await policyState(page)).not.toBe("running");
    await expect(watchButton(page)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/brain-host-declined-phone.png` });

    // Yes: the brain is downloaded from there and drives.
    await watchButton(page).tap();
    await expect(stopButton(page)).toBeVisible({ timeout: 30_000 });
    expect(asked).toHaveLength(2);
    expect(fetched).toEqual([OTHER_FILE]);
    expect(await policyState(page)).toBe("running");

    // Not asked again for the same website on this visit.
    await stopButton(page).tap();
    await watchButton(page).tap();
    await expect(stopButton(page)).toBeVisible({ timeout: 30_000 });
    expect(asked).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  test("another website: Check asks first; No leaves no verdict and sends nothing", async ({ page }) => {
    const errors = watchErrors(page);
    const asked = answerDialogs(page, [false, true]);
    const fetched = await mockNetwork(page);
    await open(page, recipe(OTHER_FILE, true));

    await checkButton(page).tap();
    await expect(bar(page).getByRole("status")).toHaveText("Didn't download the brain file, so nothing was sent to tracker.example.");
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("tracker.example");
    expect(fetched).toEqual([]);
    expect((await page.evaluate(() => window.__paiSim.check())).verdict).toBeNull();
    await expect(checkButton(page)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/brain-host-check-declined-phone.png` });

    // Yes: it downloads from there and runs; stopped here, so it isn't a verdict either way.
    await checkButton(page).tap();
    await expect.poll(() => fetched).toEqual([OTHER_FILE]);
    await expect(bar(page).getByRole("button", { name: "Stop checking" })).toBeVisible();
    await bar(page).getByRole("button", { name: "Stop checking" }).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).running).toBe(false);
    expect((await page.evaluate(() => window.__paiSim.check())).verdict?.kind).not.toBe("verified");
    expect(asked).toHaveLength(2);
    expect(errors).toEqual([]);
  });
});
