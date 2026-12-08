/**
 * #104 at 390×844 touch, network fully mocked: a link whose claim no check
 * could ever match, because its world has no score (the maze) or its score
 * is impossible (a lap time of -1 s), never headlines that number, offers
 * no "Check it on this device", downloads nothing, and says why in plain
 * words. Details say it can't be checked. Watching the brain still works.
 * The verdict logic is in tests/unit/uncheckableClaim.test.ts.
 */
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = readFileSync(new URL("model.safetensors", DIR));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const a5 = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";

function recipe(env: string, result: ClaimedResult): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env,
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

/** Serve Hugging Face from the fixture; record every off-site request. */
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

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, name).toEqual([]);
}

const bar = (page: Page) => page.getByRole("region", { name: "Remix" });
const status = (page: Page) => bar(page).getByRole("status");

const CASES = [
  {
    name: "a score in a world that has no score (the maze)",
    slug: "no-score",
    state: recipe("maze", { ...a5, seeds: [0], score: 3.2 }),
    headline: "This recipe claims a score, but this world has no score that can be checked yet.",
    hidden: /3\.20/,
    details: "no, this world has no score that can be checked yet",
  },
  {
    name: "an impossible lap time (-1 s)",
    slug: "impossible",
    state: recipe("line", { ...a5, score: -1 }),
    headline: "This recipe claims a score that isn't possible in this world, so it can't be checked.",
    hidden: /-1\.00/,
    details: "no, this score isn't possible in this world",
  },
] as const;

test.describe("claims no check could match (phone)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const c of CASES) {
    test(`${c.name} isn't headlined, offered a check or downloaded`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
      page.on("dialog", (d) => void d.accept());
      const fetched = await mockHub(page);
      await page.goto(`./#s=${await encodeShare(c.state)}`);
      await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
      expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();

      // The bar says why, in plain words; the number isn't on the first screen.
      await expect(status(page)).toHaveText(c.headline);
      await expect(bar(page).getByText(c.hidden)).toBeHidden();
      await expect(bar(page)).not.toContainText("Verified");
      await expect(bar(page).getByRole("button", { name: "Check it on this device" })).toHaveCount(0);
      expect((await page.evaluate(() => window.__paiSim.check())).verdict).toBeNull();
      expect(fetched).toEqual([]);

      // Details: the sharer's number, and that it can't be checked.
      await bar(page).getByText("Details", { exact: true }).tap();
      await expect(bar(page)).toContainText("(can't be checked on this device)");
      await expect(bar(page)).toContainText(c.details);
      await expect(bar(page)).not.toContainText("not checked on this device yet");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: `${SHOTS}/uncheckable-claim-phone-${c.slug}.png` });
      await audit(page, c.name);

      // Watching the brain still works (it's only the claim that can't be checked).
      await bar(page).getByRole("button", { name: "Watch it drive itself" }).tap();
      await expect.poll(async () => (await page.evaluate(() => window.__paiSim.policy())).state, { timeout: 30_000 }).toBe("running");
      expect(errors).toEqual([]);
    });
  }
});
