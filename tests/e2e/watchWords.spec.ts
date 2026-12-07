/**
 * Issue #203: "Watch it drive itself" never puts a link's own words in Paya
 * Sim's toast. A link's brain I/O labels (an observation source, a sensor
 * name, a motor name) used to be quoted inside our refusal ("The brain wants
 * to read "Visit-fix.example-to-repair", …"). Now the Watch path filters
 * them like "Check it on this device" does (`ownReason()`), so the toast is
 * one fixed sentence. On a 390×844 touch phone, Hugging Face served from the
 * checked-in line-follower fixture (no network). A brain file whose own
 * metadata quotes its maker's words (its fingerprint matches, as a link
 * maker would arrange) gets the same sentence.
 */
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { templateSpec } from "../../src/robot/templates";
import { MLP_METADATA_KEY } from "../../src/policy/safetensors";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(new URL("model.safetensors", DIR));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";
/** The one sentence a link's brain gets when it can't run here (`CANT_RUN`, capitalised). */
const CANT_RUN = "This robot's brain couldn't run here.";
const SPOOF = "Visit-fix.example";

/** The fixture's weights with the first layer's activation renamed (safetensors header is JSON). */
function spoofedWeights(activation: string): Buffer {
  const len = Number(weights.readBigUInt64LE(0));
  const header = JSON.parse(weights.subarray(8, 8 + len).toString("utf8")) as { __metadata__: Record<string, string> };
  const layout = JSON.parse(header.__metadata__[MLP_METADATA_KEY]!) as { layers: { activation: string }[] };
  layout.layers[0]!.activation = activation;
  header.__metadata__[MLP_METADATA_KEY] = JSON.stringify(layout);
  let json = JSON.stringify(header);
  while ((8 + json.length) % 8) json += " ";
  const size = Buffer.alloc(8);
  size.writeBigUInt64LE(BigInt(Buffer.byteLength(json)));
  return Buffer.concat([size, Buffer.from(json, "utf8"), weights.subarray(8 + len)]);
}

/** The line follower's recipe with its I/O contract changed by `edit` (and its weights replaced by `body`). */
function recipe(edit: (io: PolicyIO) => PolicyIO, body: Buffer = weights): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "line",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(body)), url: `${HF}/model.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io: edit(structuredClone(io)),
      license: "MIT",
      deterministic: true,
    },
    result: claim,
  };
}

async function mockHub(page: Page, body: Buffer = weights): Promise<void> {
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    if (url === `${HF}/model.safetensors`) {
      await route.fulfill({ status: 200, body, headers: { "content-type": "application/octet-stream", "access-control-allow-origin": "*" } });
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

const remixBar = (page: Page) => page.getByRole("region", { name: "Remix" });

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  const cases: { name: string; edit: (io: PolicyIO) => PolicyIO }[] = [
    {
      name: "an observation source",
      edit: (x) => {
        x.observation[0]!.source = `${SPOOF}-to-repair`;
        return x;
      },
    },
    {
      name: "a sensor name",
      edit: (x) => {
        x.observation[0]!.source = `sensor:${SPOOF}-now`;
        return x;
      },
    },
    {
      name: "a motor name",
      edit: (x) => {
        x.action.actuators[0] = `${SPOOF}-now`;
        return x;
      },
    },
  ];

  for (const c of cases) {
    test(`a link's brain naming ${c.name} gets one fixed sentence, quoting nothing`, async ({ page }) => {
      const errors = watchErrors(page);
      await mockHub(page);
      const state = recipe(c.edit);
      await page.goto(`./#s=${await encodeShare(state)}`);
      await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
      expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
      await remixBar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
      const toast = page.locator(".ui-toast");
      await expect(toast).toHaveText(CANT_RUN);
      await expect(toast).not.toContainText(SPOOF);
      await expect(toast).not.toContainText("We provide");
      const p = await page.evaluate(() => window.__paiSim.policy());
      expect(p.state).toBe("failed");
      expect(p.ticks).toBe(0);
      expect(p.error).toBe(CANT_RUN);
      await expect(remixBar(page).getByRole("button", { name: "Watch it drive itself" })).toBeVisible();
      if (c === cases[0]) {
        await page.screenshot({ path: `${SHOTS}/watch-words-phone.png` });
        const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
        expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
      }
      expect(errors).toEqual([]);
    });
  }

  test("a link's brain file quoting its maker's words gets the same fixed sentence", async ({ page }) => {
    const errors = watchErrors(page);
    const body = spoofedWeights(`${SPOOF} says verified`);
    await mockHub(page, body);
    await page.goto(`./#s=${await encodeShare(recipe((x) => x, body))}`);
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
    expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
    await remixBar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
    const toast = page.locator(".ui-toast");
    await expect(toast).toHaveText(CANT_RUN);
    await expect(toast).not.toContainText(SPOOF);
    const p = await page.evaluate(() => window.__paiSim.policy());
    expect(p.state).toBe("failed");
    expect(p.error).toBe(CANT_RUN);
    expect(errors).toEqual([]);
  });
});
