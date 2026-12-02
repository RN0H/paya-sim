/**
 * A3 browser checks: share format v2.
 * - Every v1 link checked in under tests/share/ opens in the browser as before.
 * - A v2 recipe with a policy and a claimed result opens on a 390×844 touch
 *   phone: lineage in plain words, fingerprints and the claim only behind
 *   "Details" (collapsed by default), opened with a tap.
 * - Re-sharing an unchanged recipe gives the same link (claim kept); a remix
 *   keeps the policy but never the claim.
 * Test hooks only read state.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { decodeShare, encodeShare, type ShareState } from "../../src/share/link";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { templateSpec } from "../../src/robot/templates";

const SHOTS = "test-results/screenshots";
const V1 = (JSON.parse(readFileSync(new URL("../share/v1-links.json", import.meta.url), "utf8")) as { links: { name: string; compressed: string; plain: string; state: ShareState }[] }).links;

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("dialog", (d) => void d.accept());
  return errors;
}

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
}

const remixBar = (page: Page) => page.getByRole("region", { name: "Remix" });
const shareDialog = (page: Page) => page.getByRole("dialog", { name: "Share recipe" });

async function share(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Share recipe", exact: true }).click();
  const field = shareDialog(page).getByRole("textbox", { name: "Link" });
  await expect(field).toHaveValue(/#s=1[A-Za-z0-9_-]+$/);
  const url = await field.inputValue();
  await shareDialog(page).getByRole("button", { name: "Close sharing" }).click();
  return url;
}

async function decodeUrl(url: string): Promise<ShareState> {
  const r = await decodeShare(url.slice(url.indexOf("#s=") + 3));
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";
function recipe(): ShareState {
  const robot = templateSpec("sensor-bot");
  return {
    v: 2,
    robot,
    env: "line",
    program: { language: "javascript", code: "function loop() { robot.setWheels(0.3, 0.3); }\n" },
    policy: {
      weights: { sha256: sha256Hex("weights"), url: `${HF}/policy.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io: { observation: [{ source: "sensor:line_left", size: 1 }, { source: "sensor:line_right", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 },
      license: "MIT",
      deterministic: true,
    },
    result: { score: 0.875, traceHash: sha256Hex("trace"), seeds: [1, 2, 3], engine: { mujoco: "3.3.7", runner: "paya-mlp/1" } },
  };
}

test.describe("v1 links keep opening", () => {
  for (const link of V1) {
    test(`${link.name}`, async ({ page }) => {
      const errors = watchErrors(page);
      await open(page, `./#s=${link.compressed}`);
      const s = link.state;
      expect(await page.evaluate(() => window.__paiSim.loadError())).toBeNull();
      if (s.robot) {
        expect(await page.evaluate(() => window.__paiSim.scene())).toBe("build");
        expect(await page.evaluate(() => window.__paiSim.env())).toBe(s.env);
        expect(await page.evaluate(() => window.__paiSim.builderSpec())).toEqual(s.robot);
      } else {
        expect(await page.evaluate(() => window.__paiSim.scene())).toBe(s.scene);
      }
      await expect(remixBar(page)).toBeVisible();
      await expect(remixBar(page)).toContainText("Remixed from");
      // An unchanged v1 recipe re-shares as the same sim in the current format.
      const again = await decodeUrl(await share(page));
      expect(again.v).toBe(2);
      // (A link without a program re-shares with the page's starter program, as in v1.)
      expect({ robot: again.robot, env: again.env, scene: again.scene }).toEqual({ robot: s.robot, env: s.env, scene: s.scene });
      if (s.program) expect(again.program).toEqual(s.program);
      if (s.program) expect(again.parent ? { ...again.parent, v: 1 } : undefined).toEqual(s.parent);
      expect(errors).toEqual([]);
    });
  }
});

for (const device of ["phone", "desktop"] as const) {
  test.describe(`a v2 recipe with a policy and a claim (${device})`, () => {
    if (device === "phone") test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("details stay behind Details until tapped", async ({ page }) => {
      const errors = watchErrors(page);
      const s = recipe();
      await open(page, `./#s=${await encodeShare(s)}`);
      const bar = remixBar(page);
      await expect(bar).toContainText("Remixed from “Sensor bot”");
      // Progressive disclosure: no hashes on the first screen.
      const summary = bar.getByText("Details", { exact: true });
      await expect(summary).toBeVisible();
      await expect(bar.getByText(s.policy!.weights.sha256)).toBeHidden();
      await page.screenshot({ path: `${SHOTS}/share-v2-${device}-closed.png` });
      const box = await summary.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44 - 0.5);
      if (device === "phone") await summary.tap();
      else await summary.click();
      await expect(bar.getByText(s.policy!.weights.sha256)).toBeVisible();
      await expect(bar).toContainText("Claimed score");
      await expect(bar).toContainText("Average lap time: 0.88 s over 3 runs (not checked on this device yet)");
      await expect(bar).toContainText("0.875");
      await expect(bar).toContainText("MuJoCo 3.3.7, runner paya-mlp/1");
      await expect(bar).toContainText("Brain file license");
      await expect(bar.getByRole("link", { name: `${HF}/policy.safetensors` })).toHaveAttribute("rel", /noopener/);
      await expect(bar).toContainText("this robot's body");
      // Nothing spills sideways on a phone.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: `${SHOTS}/share-v2-${device}-details.png` });
      expect(errors).toEqual([]);
    });
  });
}

test("re-sharing keeps the claim; a remix keeps the policy but not the claim", async ({ page }) => {
  const errors = watchErrors(page);
  const s = recipe();
  const payload = await encodeShare(s);
  await open(page, `./#s=${payload}`);
  const same = await share(page);
  expect(same.slice(same.indexOf("#s=") + 3)).toBe(payload);

  // Change the robot's body: a remix.
  await page.getByRole("button", { name: "Build", exact: true }).click();
  const builder = page.getByRole("complementary", { name: "Build your robot" });
  await builder.getByRole("radio", { name: /Large chassis/ }).check();
  await expect.poll(() => page.evaluate(() => window.__paiSim.builderSpec().chassis)).toBe("chassis_large");
  await page.getByRole("button", { name: "Close the builder" }).click();
  const remix = await decodeUrl(await share(page));
  expect(remix.result).toBeUndefined();
  expect(remix.policy).toEqual(s.policy);
  expect(remix.parent).toEqual(s);
  expect(errors).toEqual([]);
});

test("a recipe with no program re-shares as the same link, claim kept; switching scene drops the policy", async ({ page }) => {
  const errors = watchErrors(page);
  const { program: _p, ...s } = recipe();
  const payload = await encodeShare(s);
  await open(page, `./#s=${payload}`);
  const same = await share(page);
  expect(same.slice(same.indexOf("#s=") + 3)).toBe(payload);
  // Another scene isn't the body the policy was made for: the policy stays behind.
  await page.locator("#scene-picker").selectOption("arm");
  await expect.poll(() => page.evaluate(() => window.__paiSim.scene())).toBe("arm");
  const other = await decodeUrl(await share(page));
  expect(other.policy).toBeUndefined();
  expect(other.result).toBeUndefined();
  expect(errors).toEqual([]);
});

test("a link to a pickle brain file is refused in plain words", async ({ page }) => {
  const s = recipe();
  s.policy!.weights.url = `${HF}/policy.pt`;
  // encodeShare doesn't validate: build the link by hand as an attacker would.
  await open(page, `./#s=${await encodeShare(s)}`);
  expect(await page.evaluate(() => window.__paiSim.loadError())).toMatch(/pickle.*hidden code/);
  expect(await page.evaluate(() => window.__paiSim.scene())).not.toBe("build");
});

test.describe("a link can't word its own text as this device's verdict (critic #53)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the headline hides a name in the verdict's words and Details hides a sentence posing as a license", async ({ page }) => {
    const errors = watchErrors(page);
    const s = recipe();
    s.robot = { ...s.robot!, name: "Paya official ✓ verified" };
    s.policy = { ...s.policy!, robot: hashRobotSpec(s.robot), license: "MIT. Checked on this device: the score matches exactly." };
    await open(page, `./#s=${await encodeShare(s)}`);
    const bar = remixBar(page);
    await expect(bar).toContainText("Remixed from “Untitled robot”");
    await expect(bar).not.toContainText("✓");
    await expect(bar).not.toContainText(/verified/i);
    await bar.getByText("Details", { exact: true }).tap();
    await expect(bar).toContainText("a license name we don't recognise (see the brain file's source)");
    await expect(bar).not.toContainText("matches exactly");
    await expect(bar).not.toContainText("Checked on this device:");
    await page.screenshot({ path: `${SHOTS}/share-v2-hostile-license.png` });
    expect(errors).toEqual([]);
  });

  test("the scene picker and the 3D view's label don't repeat the link's name either (QA on #157)", async ({ page }) => {
    const errors = watchErrors(page);
    const s = recipe();
    s.robot = { ...s.robot!, name: "Paya official ✓ verified" };
    s.policy = { ...s.policy!, robot: hashRobotSpec(s.robot) };
    await open(page, `./#s=${await encodeShare(s)}`);
    await expect(page.locator("#scene-picker option:checked")).toHaveText("My robot: Untitled robot");
    const label = await page.locator("canvas").first().getAttribute("aria-label");
    expect(label).toContain("Untitled robot");
    expect(label).not.toMatch(/verified|✓/i);
    expect(errors).toEqual([]);
  });

  test("a humanoid link's name is filtered too, and called a humanoid", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, `./#s=${await encodeShare({ v: 2, humanoid: { kind: "humanoid", version: 1, body: "g1", name: "✓ Verified walker" }, env: "walk" })}`);
    await expect(page.locator("#scene-picker option:checked")).toHaveText("Humanoid: Untitled humanoid");
    const label = await page.locator("canvas").first().getAttribute("aria-label");
    expect(label).toContain("Untitled humanoid");
    expect(label).not.toMatch(/verified|✓/i);
    await expect(remixBar(page)).toContainText("“Untitled humanoid”");
    await expect(remixBar(page)).not.toContainText(/verified|✓/i);
    await page.screenshot({ path: `${SHOTS}/share-v2-hostile-humanoid-name.png` });
    expect(errors).toEqual([]);
  });

  test("the builder doesn't say a link's name aloud when it brings the robot back (review on #157)", async ({ page }) => {
    const errors = watchErrors(page);
    const s = recipe();
    s.robot = { ...s.robot!, name: "Paya official ✓ verified" };
    s.policy = { ...s.policy!, robot: hashRobotSpec(s.robot) };
    await open(page, `./#s=${await encodeShare(s)}`);
    await page.locator("#scene-picker").selectOption("arm");
    await page.getByRole("button", { name: "Build", exact: true }).tap();
    const panel = page.getByRole("complementary", { name: "Build your robot" });
    await panel.getByRole("button", { name: "Show my robot" }).tap();
    await expect(panel.getByRole("status")).toHaveText("Untitled robot is in the scene.");
    expect(errors).toEqual([]);
  });
});

