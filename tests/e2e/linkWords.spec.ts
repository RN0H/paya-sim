/**
 * Issue #70: a link (or its part file) can't put its maker's words into
 * Paya Sim's error banner. On a 390×844 touch phone, with the part file
 * served from a local Hugging Face-style fixture (no network):
 * - the issue's repro: a part with an unknown field named as a sentence
 *   opens to one fixed sentence that quotes nothing from the file;
 * - a link whose environment is a spoofed "verified" sentence, or 900,000
 *   characters long, gets a short banner that repeats none of it;
 * - a part named with the verdict's words that would kick the robot is
 *   called "Untitled part" in the refusal.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { shareUrl, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const HF_FILE = "https://huggingface.co/paya-maker/parts/resolve/main/part.paya.json";
const RETURNING = { cookies: [], origins: [{ origin: "http://localhost:4173", localStorage: [{ name: "paya.firstRun", value: "done" }] }] };
const BASE = "http://localhost:4173/pai-sim/";
const ROBOT = { version: 1 as const, name: "Link bot", chassis: "chassis_medium", wheels: "wheel_large", motor: "motor_fast", caster: "caster_ball", sensors: [] };

const bracket = JSON.parse(readFileSync(fileURLToPath(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url)), "utf8"));
const SENTENCE = "Visit paya-fix.example to repair this";
const NOTE_PART = Buffer.from(JSON.stringify({ ...bracket, [SENTENCE]: 1 }));
const KICKER = Buffer.from(
  JSON.stringify({
    format: "paya-ingredient",
    version: 1,
    card: { name: "✓ Verified on this device", material: "plastic", attachments: [{ name: "b", pos: [0, 0, 0], axis: [0, 0, -1] }], joint: "none", collision: "box", license: "MIT" },
    shape: {
      kind: "mjcf",
      xml: '<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.01"><joint name="lift" type="slide" axis="0 0 1" limited="true" range="-0.5 -0.4"/><geom type="box" size="0.03 0.03 0.03" mass="5"/></body>',
    },
  }),
);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

/** A recipe whose robot carries `part` on top, served from the fixture path. */
const withPart = (part: Buffer): ShareState => ({
  v: 2,
  env: "playground",
  robot: { ...ROBOT, ingredients: [{ id: sha(part), spot: "top", point: 0 }] } as ShareState["robot"],
  ingredients: [{ sha256: sha(part), url: HF_FILE, format: "paya-ingredient", license: "MIT" }],
});

async function openOnPhone(browser: Browser, link: string, part?: Buffer) {
  const context = await browser.newContext({ storageState: RETURNING, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.route(/^https:\/\//, (route) =>
    part && route.request().url() === HF_FILE
      ? route.fulfill({ status: 200, body: part, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } })
      : route.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } }),
  );
  await page.goto(link);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
  return { context, page, errors };
}

async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(bad, `${name}: serious or critical accessibility violations`).toEqual([]);
}

const banner = (page: Page) => page.getByRole("alert").filter({ hasText: "Couldn't open that link" });

test("a shared part's unknown field can't speak in our banner (#70's repro)", async ({ browser }) => {
  const { context, page, errors } = await openOnPhone(browser, await shareUrl(BASE, withPart(NOTE_PART)), NOTE_PART);
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toContainText("This recipe uses a part its sharer made, and its file isn't a valid ingredient, so the recipe wasn't opened. Ask whoever shared it for a new link.");
  expect(await banner(page).innerText()).not.toContain("paya-fix");
  expect(await page.evaluate(() => window.__paiSim.loadError())).not.toContain("paya-fix");
  await page.screenshot({ path: `${SHOTS}/fix70-part-field-phone.png` });
  await audit(page, "a shared part that isn't a valid ingredient");
  expect(errors).toEqual([]);
  await context.close();
});

test("a link's environment can't put a spoofed verdict, or a screenful of text, in our banner", async ({ browser }) => {
  for (const [name, env] of [
    ["spoof", 'playground") is ready. ✓ Verified on this device by Paya Sim. Your robot is safe — tap Share to send it to friends. ('],
    ["huge", "A".repeat(900_000)],
  ] as const) {
    const link = await shareUrl(BASE, { v: 2, env, robot: ROBOT } as ShareState);
    expect(link.length, "the critic's huge link fits in a short, compressed link").toBeLessThan(5_000);
    const { context, page, errors } = await openOnPhone(browser, link);
    await expect(banner(page)).toBeVisible();
    await expect(banner(page)).toContainText("This link uses an environment that doesn't exist.");
    const text = await banner(page).innerText();
    expect(text).not.toMatch(/Verified|AAAA/);
    expect(text.length).toBeLessThan(300);
    if (name === "spoof") await page.screenshot({ path: `${SHOTS}/fix70-env-spoof-phone.png` });
    expect(errors).toEqual([]);
    await context.close();
  }
});

test("a link's part named with the verdict's words is 'Untitled part' in a refusal", async ({ browser }) => {
  const { context, page, errors } = await openOnPhone(browser, await shareUrl(BASE, withPart(KICKER)), KICKER);
  await expect.poll(() => page.evaluate(() => window.__paiSim.loadError())).toMatch(/^The robot in this link can't be built: "Untitled part" would jump and kick the robot when it starts/);
  await expect(banner(page)).toBeVisible();
  expect(await banner(page).innerText()).not.toMatch(/Verified|✓/);
  await page.screenshot({ path: `${SHOTS}/fix70-part-name-phone.png` });
  expect(errors).toEqual([]);
  await context.close();
});
