/**
 * A6 box 4 and the A6 acceptance flow, at 390×844 touch with the network
 * fully mocked (the brain file comes from the checked-in A5 fixture at a
 * Hugging Face-style address):
 *
 * - open a shared recipe → its brain plays → "Check it on this device" →
 *   "verified on this device" → remix (rename the robot) → share → the new
 *   link opens in a fresh page with the policy intact, and its brain drives
 *   the robot there.
 * - changing the robot's body marks the brain "made for a different body"
 *   (Watch is hidden, nothing runs) and changing it back offers it again; a
 *   remix with a new body keeps the brain's reference, and opening it says
 *   plainly that its brain was made for a different body.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { decodeShare, encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(new URL("model.safetensors", DIR));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";
const OTHER_BODY_LINK = "This recipe's brain was made for a different body, so it won't drive this one.";

function recipe(): ShareState {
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
    result: claim,
  };
}

/** Serve Hugging Face from the fixture; every other off-site request gets a 404. */
async function mockHub(page: Page): Promise<string[]> {
  const fetched: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    fetched.push(url);
    if (url === `${HF}/model.safetensors`) {
      await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", "access-control-allow-origin": "*" } });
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

async function openUrl(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
}

const bar = (page: Page) => page.getByRole("region", { name: "Remix" });
const watchButton = (page: Page) => bar(page).getByRole("button", { name: "Watch it drive itself" });
const checkButton = (page: Page) => bar(page).getByRole("button", { name: "Check it on this device" });
const fitNote = (page: Page) => bar(page).locator(".remix-fit");
const policyState = async (page: Page) => (await page.evaluate(() => window.__paiSim.policy())).state;
const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });

async function share(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Share recipe", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Share recipe" });
  const field = dialog.getByRole("textbox", { name: "Link" });
  await expect(field).toHaveValue(/#s=1[A-Za-z0-9_-]+$/);
  const url = await field.inputValue();
  await dialog.getByRole("button", { name: "Close sharing" }).tap();
  return url;
}

async function decodeUrl(url: string): Promise<ShareState> {
  const r = await decodeShare(url.slice(url.indexOf("#s=") + 3));
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

async function openBuilder(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Build", exact: true }).tap();
  await expect(builder(page)).toBeVisible();
}

async function closeBuilder(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Close the builder" }).tap();
}

/** Pick a chassis in the builder and wait for the robot to be rebuilt with it. */
async function pickChassis(page: Page, label: RegExp, id: string): Promise<void> {
  await builder(page).getByRole("radio", { name: label }).check();
  await expect.poll(() => page.evaluate(() => window.__paiSim.builderSpec().chassis)).toBe(id);
}

test.describe("A6 on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("open → watch → check → verified → remix → share → the new link opens with the policy intact", async ({ page, context }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    const s = recipe();
    await openUrl(page, `./#s=${await encodeShare(s)}`);
    expect(fetched).toEqual([]);
    await expect(fitNote(page)).toHaveText("");

    // The replay plays.
    await watchButton(page).tap();
    await expect.poll(() => policyState(page), { timeout: 30_000 }).toBe("running");
    await bar(page).getByRole("button", { name: "Stop watching" }).tap();

    // Check it on this device → verified.
    await checkButton(page).tap();
    await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).verdict, { timeout: 120_000 }).not.toBeNull();
    expect((await page.evaluate(() => window.__paiSim.check())).verdict?.kind).toBe("verified");
    await expect(bar(page).locator(".remix-check")).toHaveText("Verified on this device: average lap time 12.26 s over 8 runs, exactly as claimed.");
    await page.screenshot({ path: `${SHOTS}/policy-remix-phone-verified.png` });

    // Remix: rename the robot (same body, so the brain still fits it).
    await openBuilder(page);
    const name = builder(page).getByRole("textbox", { name: "Name" });
    await name.fill("My line rover");
    await name.press("Enter");
    await name.blur();
    await expect.poll(() => page.evaluate(() => window.__paiSim.builderSpec().name)).toBe("My line rover");
    await closeBuilder(page);
    await expect(fitNote(page)).toHaveText("");
    await expect(watchButton(page)).toBeVisible();

    const url = await share(page);
    const remix = await decodeUrl(url);
    expect(remix.robot?.name).toBe("My line rover");
    expect(remix.policy).toEqual(s.policy);
    expect(remix.result).toBeUndefined(); // a remix never inherits the claim
    expect(remix.parent).toEqual(s);
    expect(errors).toEqual([]);

    // The new link, in a fresh page: the policy is intact and its brain drives this robot.
    const fresh = await context.newPage();
    const freshErrors = watchErrors(fresh);
    await mockHub(fresh);
    await openUrl(fresh, url.slice(url.indexOf("#s=")).replace(/^/, "./"));
    await expect(bar(fresh)).toContainText("My line rover");
    await expect(fitNote(fresh)).toHaveText("");
    await expect(checkButton(fresh)).toHaveCount(0); // nothing claimed, nothing to check
    await watchButton(fresh).tap();
    await expect.poll(() => policyState(fresh), { timeout: 30_000 }).toBe("running");
    await fresh.screenshot({ path: `${SHOTS}/policy-remix-phone-reopened.png` });
    expect(freshErrors).toEqual([]);
  });

  test("changing the body marks the brain as made for a different body; changing it back offers it again", async ({ page, context }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    const s = recipe();
    await openUrl(page, `./#s=${await encodeShare(s)}`);
    await watchButton(page).tap();
    await expect.poll(() => policyState(page), { timeout: 30_000 }).toBe("running");

    // A new chassis is a different body: the brain stops and isn't offered.
    await openBuilder(page);
    await pickChassis(page, /Large chassis/, "chassis_large");
    await closeBuilder(page);
    await expect.poll(() => policyState(page)).toBe("none");
    await expect(fitNote(page)).toBeVisible();
    await expect(fitNote(page)).toHaveText("This recipe's brain was made for the body you opened, so it won't drive this one. Change the body back to watch it.");
    await expect(fitNote(page)).toHaveAttribute("aria-live", "polite");
    await expect(watchButton(page)).toBeHidden();
    // Neither is offered for a body the brain wasn't made for (the bar doesn't contradict itself).
    await expect(checkButton(page)).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/policy-remix-phone-other-body.png` });

    // Back to the body it was made for: offered again.
    await openBuilder(page);
    await pickChassis(page, /Medium chassis/, "chassis_medium");
    await closeBuilder(page);
    await expect(fitNote(page)).toHaveText("");
    await expect(watchButton(page)).toBeVisible();
    await expect(checkButton(page)).toBeVisible();

    // Share a remix with the new body: the brain's reference travels with it.
    await openBuilder(page);
    await pickChassis(page, /Large chassis/, "chassis_large");
    await closeBuilder(page);
    const url = await share(page);
    const remix = await decodeUrl(url);
    expect(remix.robot?.chassis).toBe("chassis_large");
    expect(remix.policy).toEqual(s.policy);
    expect(remix.result).toBeUndefined();
    expect(fetched.every((u) => u === `${HF}/model.safetensors`)).toBe(true);
    expect(errors).toEqual([]);

    // Opening it: marked, never run; it points at the recipe it was remixed from.
    const fresh = await context.newPage();
    const freshErrors = watchErrors(fresh);
    const freshFetched = await mockHub(fresh);
    await openUrl(fresh, url.slice(url.indexOf("#s=")).replace(/^/, "./"));
    await expect(fitNote(fresh)).toHaveText(`${OTHER_BODY_LINK} Open the recipe it was remixed from to watch it drive.`);
    await expect(watchButton(fresh)).toBeHidden();
    await expect(checkButton(fresh)).toHaveCount(0);
    // Details still has the brain, honestly labelled.
    await bar(fresh).getByText("Details", { exact: true }).tap();
    await expect(bar(fresh)).toContainText("a different body (it won't drive this one)");
    expect(await fresh.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await fresh.screenshot({ path: `${SHOTS}/policy-remix-phone-opened-other-body.png` });
    expect(freshFetched).toEqual([]);
    expect(await policyState(fresh)).toBe("none");

    // Changing the body back to the one the brain was made for offers it again.
    await bar(fresh).getByText("Details", { exact: true }).tap();
    await openBuilder(fresh);
    await pickChassis(fresh, /Medium chassis/, "chassis_medium");
    await closeBuilder(fresh);
    await expect(fitNote(fresh)).toHaveText("");
    await watchButton(fresh).tap();
    await expect.poll(() => policyState(fresh), { timeout: 30_000 }).toBe("running");
    expect(freshErrors).toEqual([]);
  });
});
