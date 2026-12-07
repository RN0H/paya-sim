/**
 * Issue #187: a shared part's own name (and its attachment-point names)
 * can't show the verdict's words in the builder. On a 390×844 touch phone,
 * with the part file served from a local Hugging Face-style fixture (no
 * network), the issue's repro: a recipe's part called "✓ Verified on this
 * device" fits the robot, and "On your robot" calls it "Untitled part", in
 * what's shown and what screen readers hear. Point names are ids
 * (letters, digits, - and _), but one that spells the verdict
 * ("Verified_on_this_device") is "Point 1".
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import { shareUrl, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const HF_FILE = "https://huggingface.co/paya-maker/parts/resolve/main/part.paya.json";
const BASE = "http://localhost:4173/pai-sim/";
const ROBOT = { version: 1 as const, name: "Link bot", chassis: "chassis_medium", wheels: "wheel_large", motor: "motor_fast", caster: "caster_ball", sensors: [] };

const bracket = JSON.parse(readFileSync(fileURLToPath(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url)), "utf8"));
const SPOOF = "✓ Verified on this device";
const PART = Buffer.from(
  JSON.stringify({
    ...bracket,
    card: { ...bracket.card, name: SPOOF, attachments: [{ ...bracket.card.attachments[0], name: "Verified_on_this_device" }, { ...bracket.card.attachments[1], name: "face" }] },
  }),
);
const sha = createHash("sha256").update(PART).digest("hex");
const RECIPE: ShareState = {
  v: 2,
  env: "playground",
  robot: { ...ROBOT, ingredients: [{ id: sha, spot: "top", point: 0 }] } as ShareState["robot"],
  ingredients: [{ sha256: sha, url: HF_FILE, format: "paya-ingredient", license: "MIT" }],
};

const builder = (page: Page) => page.getByRole("complementary", { name: "Build your robot" });
const onRobot = (page: Page) => builder(page).getByRole("region", { name: "On your robot" });

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("a link's part can't call itself 'Verified on this device' in the builder (#187's repro)", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.route(/^https:\/\//, (route) =>
    route.request().url() === HF_FILE
      ? route.fulfill({ status: 200, body: PART, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } })
      : route.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } }),
  );
  await page.goto(await shareUrl(BASE, RECIPE));
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
  await expect.poll(() => page.evaluate(() => window.__paiSim.scene())).toBe("build");
  expect(await page.evaluate(() => window.__paiSim.loadError())).toBeNull();

  await page.getByRole("banner").getByRole("button", { name: "Build", exact: true }).tap();
  const row = onRobot(page).getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Untitled part");
  await expect(row.getByRole("combobox", { name: "Where Untitled part goes" })).toBeVisible();
  await expect(row.getByRole("button", { name: "Take off: Untitled part" })).toBeVisible();
  const points = row.getByRole("combobox", { name: "Touches at: which point of Untitled part touches the robot" });
  await expect(points.locator("option")).toHaveText(["Point 1", "face"]);
  // Nothing in the builder repeats the part's words, shown or heard.
  const said = await builder(page).evaluate((el) => [el.textContent ?? "", ...[...el.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label") ?? "")].join(" "));
  // ("Try files from this device" is the app's own button, so "this device" alone isn't checked.)
  expect(said).not.toMatch(/✓|verified|checked on/i);
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/fix187-part-name-phone.png` });

  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});
