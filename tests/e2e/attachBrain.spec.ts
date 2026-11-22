/**
 * A6 box 1: "Give it a brain" in the builder, at 390×844 touch, with the
 * network fully mocked (the A5 brain and its io.json are served from the
 * checked-in fixture at a Hugging Face-style address).
 *
 * - by address: paste the brain's Hugging Face address (a fixed version) →
 *   it's attached (name, license, "links include it") → it drives the robot →
 *   share → the link carries it, pinned by its SHA-256 → the link opens in a
 *   fresh page and its brain drives the robot there (fingerprint checked).
 * - refusals in plain words: an address that follows the newest version, a
 *   pickle, a brain with no io.json next to it.
 * - from files on this device: it can be tried (it drives), and the panel
 *   says links won't include it; the shared link has no brain.
 * - Reset starts your brain over.
 * - changing the body marks the brain; Watch is hidden and links leave it
 *   out until the body is changed back.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { decodeShare, type PolicyIO, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weightsPath = fileURLToPath(new URL("model.safetensors", DIR));
const ioPath = fileURLToPath(new URL("io.json", DIR));
const weights = readFileSync(weightsPath);
const ioText = readFileSync(ioPath, "utf8");
const io = JSON.parse(ioText) as PolicyIO;
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const HF = `https://huggingface.co/paya/line-rover/resolve/${COMMIT}`;
const NO_IO = `https://huggingface.co/paya/no-io/resolve/${COMMIT}`;

/** Serve the brain (and its io.json) from the fixture; every other off-site request gets a 404. */
async function mockHub(page: Page): Promise<string[]> {
  const fetched: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    fetched.push(url);
    const cors = { "access-control-allow-origin": "*" };
    if (url === `${HF}/model.safetensors` || url === `${NO_IO}/model.safetensors`) {
      await route.fulfill({ status: 200, body: weights, headers: { "content-type": "application/octet-stream", ...cors } });
    } else if (url === `${HF}/io.json`) await route.fulfill({ status: 200, body: ioText, headers: { "content-type": "application/json", ...cors } });
    else await route.fulfill({ status: 404, body: "", headers: cors });
  });
  return fetched;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    // The mocked 404 for a missing io.json is expected in one case below.
    if (m.type() === "error" && !/404/.test(m.text())) errors.push(`console: ${m.text()}`);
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
const policyState = async (page: Page) => (await page.evaluate(() => window.__paiSim.policy())).state;

async function openBrainPanel(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Build", exact: true }).tap();
  await expect(builder(page)).toBeVisible();
  const summary = brainPanel(page).getByText("Give it a brain (trained policy)");
  await summary.scrollIntoViewIfNeeded();
  await summary.tap();
  await expect(brainPanel(page).getByRole("textbox", { name: "Brain file address" })).toBeVisible();
}

async function addAddress(page: Page, address: string): Promise<void> {
  await brainPanel(page).getByRole("textbox", { name: "Brain file address" }).fill(address);
  await brainPanel(page).getByRole("button", { name: "Add brain" }).tap();
}

async function share(page: Page): Promise<ShareState> {
  await page.getByRole("button", { name: "Share recipe", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Share recipe" });
  const field = dialog.getByRole("textbox", { name: "Link" });
  await expect(field).toHaveValue(/#s=1[A-Za-z0-9_-]+$/);
  const url = await field.inputValue();
  await dialog.getByRole("button", { name: "Close sharing" }).tap();
  const r = await decodeShare(url.slice(url.indexOf("#s=") + 3));
  if (!r.ok) throw new Error(r.error);
  return { ...r.state, link: url } as ShareState & { link: string };
}

test.describe("A6 box 1 on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("attach a brain by its Hugging Face address → it drives → share → the link opens with it in a fresh page", async ({ page, context }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await openUrl(page, "./?env=line");
    expect(fetched).toEqual([]);
    await openBrainPanel(page);
    await page.screenshot({ path: `${SHOTS}/attach-brain-phone-form.png` });

    // The page address of the file (…/blob/…) works too: it becomes the file address.
    await addAddress(page, `${HF.replace("/resolve/", "/blob/")}/model.safetensors`);
    await expect(brainPanel(page).locator(".brain-name")).toHaveText("Brain: Sensor bot line follower");
    await expect(brainPanel(page).locator(".brain-license")).toHaveText("License: MIT");
    await expect(brainPanel(page).locator(".brain-share")).toContainText("Links you share include this brain");
    await expect(brainPanel(page).getByRole("status")).toHaveText("Brain added.");
    expect(fetched.sort()).toEqual([`${HF}/io.json`, `${HF}/model.safetensors`]);
    const own = await page.evaluate(() => window.__paiSim.ownBrain());
    expect(own).toMatchObject({ sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, license: "MIT", shareable: true, driving: false });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/attach-brain-phone-attached.png` });

    // It drives the robot.
    await brainPanel(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect.poll(() => policyState(page), { timeout: 30_000 }).toBe("running");
    expect((await page.evaluate(() => window.__paiSim.ownBrain()))?.driving).toBe(true);
    const x0 = (await page.evaluate(() => window.__paiSim.bodyPos("rover")))[0];
    await expect.poll(async () => Math.abs((await page.evaluate(() => window.__paiSim.bodyPos("rover")))[0] - x0), { timeout: 20_000 }).toBeGreaterThan(0.05);
    // Reset starts your brain over (it keeps driving, from the start).
    await page.getByRole("button", { name: "Reset" }).tap();
    expect(await page.evaluate(() => window.__paiSim.time())).toBeLessThan(0.5);
    expect((await page.evaluate(() => window.__paiSim.ownBrain()))?.driving).toBe(true);
    await expect.poll(() => policyState(page)).toBe("running");
    await brainPanel(page).getByRole("button", { name: "Stop watching" }).tap();
    await expect.poll(() => policyState(page)).toBe("none");
    await page.getByRole("button", { name: "Close the builder" }).tap();

    // Share: the link carries the brain, pinned by its fingerprint, for this body.
    const linked = (await share(page)) as ShareState & { link: string };
    expect(linked.policy).toEqual({
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(templateSpec("sensor-bot")),
      io,
      license: "MIT",
      deterministic: true,
    });
    expect(linked.result).toBeUndefined();
    expect(errors).toEqual([]);

    // A fresh page: the receiver's usual path (fingerprint checked before reading) drives it.
    const fresh = await context.newPage();
    const freshErrors = watchErrors(fresh);
    await mockHub(fresh);
    await openUrl(fresh, `./${linked.link.slice(linked.link.indexOf("#s="))}`);
    const bar = fresh.getByRole("region", { name: "Remix" });
    await bar.getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect.poll(() => policyState(fresh), { timeout: 30_000 }).toBe("running");
    await fresh.screenshot({ path: `${SHOTS}/attach-brain-phone-reopened.png` });
    expect(freshErrors).toEqual([]);
  });

  test("refuses, in plain words: an address that can change, a pickle, a brain without its io.json", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await openUrl(page, "./?env=line");
    await openBrainPanel(page);
    const alert = brainPanel(page).getByRole("alert");

    await brainPanel(page).getByRole("button", { name: "Add brain" }).tap();
    await expect(alert).toHaveText("Paste the address of the brain file first.");

    await addAddress(page, "https://huggingface.co/paya/line-rover/resolve/main/model.safetensors");
    await expect(alert).toContainText("always points at the newest version");
    await addAddress(page, `https://huggingface.co/paya/line-rover/resolve/${COMMIT}/model.pt`);
    await expect(alert).toContainText("pickle");
    expect(fetched).toEqual([]); // refused before anything is fetched
    await page.screenshot({ path: `${SHOTS}/attach-brain-phone-refused.png` });

    await addAddress(page, `${NO_IO}/model.safetensors`);
    await expect(alert).toContainText("not its io.json next to it");
    expect(await page.evaluate(() => window.__paiSim.ownBrain())).toBeNull();
    expect(errors).toEqual([]);
  });

  test("files from this device can be tried; links don't include them, and the panel says so", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const fetched = await mockHub(page);
    await openUrl(page, "./?env=line");
    await openBrainPanel(page);
    await brainPanel(page).locator(".brain-file-input").setInputFiles([weightsPath, ioPath]);
    await expect(brainPanel(page).locator(".brain-name")).toHaveText("Brain: Sensor bot line follower (from this device)");
    await expect(brainPanel(page).locator(".brain-share")).toContainText("links you share won't include it");
    await expect(brainPanel(page).locator(".brain-share")).toContainText("Hugging Face");
    await page.screenshot({ path: `${SHOTS}/attach-brain-phone-from-file.png` });

    await brainPanel(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    await expect.poll(() => policyState(page), { timeout: 30_000 }).toBe("running");
    await page.getByRole("button", { name: "Close the builder" }).tap();
    const linked = await share(page);
    expect(linked.policy).toBeUndefined();
    expect(fetched).toEqual([]);

    // Just one file: both are needed. (The brain section stays open while a brain is on.)
    await page.getByRole("button", { name: "Build", exact: true }).tap();
    await brainPanel(page).getByRole("button", { name: "Remove brain" }).tap();
    expect(await page.evaluate(() => window.__paiSim.ownBrain())).toBeNull();
    await expect.poll(() => policyState(page)).toBe("none");
    await brainPanel(page).locator(".brain-file-input").setInputFiles([weightsPath]);
    await expect(brainPanel(page).getByRole("alert")).toHaveText("Pick the brain file (.safetensors or .onnx) and its io.json together.");
    expect(errors).toEqual([]);
  });

  test("changing the body marks the brain, and changing it back offers it again", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await mockHub(page);
    await openUrl(page, "./?env=line");
    await openBrainPanel(page);
    await addAddress(page, `${HF}/model.safetensors`);
    await expect(brainPanel(page).locator(".brain-name")).toBeVisible();
    const watch = brainPanel(page).getByRole("button", { name: "Watch it drive itself" });

    await builder(page).getByRole("radio", { name: /Large chassis/ }).check();
    await expect.poll(() => page.evaluate(() => window.__paiSim.builderSpec().chassis)).toBe("chassis_large");
    await expect(brainPanel(page).locator(".brain-fit")).toHaveText(
      "This brain was made for the body you gave it to, so it won't drive this one. Change the body back to watch it.",
    );
    await expect(watch).toBeHidden();
    // A link of this body leaves out the brain made for the other one.
    await page.getByRole("button", { name: "Close the builder" }).tap();
    expect((await share(page)).policy).toBeUndefined();
    await page.getByRole("button", { name: "Build", exact: true }).tap();

    await builder(page).getByRole("radio", { name: /Medium chassis/ }).check();
    await expect(brainPanel(page).locator(".brain-fit")).toBeHidden();
    await expect(watch).toBeVisible();
    await page.getByRole("button", { name: "Close the builder" }).tap();
    expect((await share(page)).policy?.weights.url).toBe(`${HF}/model.safetensors`);
    expect(errors).toEqual([]);
  });
});
