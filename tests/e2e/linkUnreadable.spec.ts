/**
 * Issue #209: a link that arrives whole but holds something this page can't
 * read doesn't tell the person to check their copying. On a 390×844 touch
 * phone (no network):
 * - the critic's repro (a program in a language called "js") names its
 *   program and says reloading may help, or to ask for a new link;
 * - a link cut short on the way still says to check the whole link was copied;
 * - the page still opens the default scene, and axe passes.
 */
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { encodeShare, toBase64Url, type ShareState } from "../../src/share/link";

const SHOTS = "test-results/screenshots";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const RETURNING = { cookies: [], origins: [{ origin: "http://localhost:4173", localStorage: [{ name: "paya.firstRun", value: "done" }] }] };
const BASE = "http://localhost:4173/pai-sim/";
const ROBOT = { version: 1, name: "Bot", chassis: "chassis_small", wheels: "wheel_large", motor: "motor_fast", caster: "caster_ball", sensors: [] };
const plain = (x: unknown) => "0" + toBase64Url(new TextEncoder().encode(JSON.stringify(x)));
const COPYING = "check the whole link was copied";

async function openOnPhone(browser: Browser, payload: string) {
  const context = await browser.newContext({ storageState: RETURNING, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.route(/^https:\/\//, (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto(`${BASE}#s=${payload}`);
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

test("a whole link with a program we can't read names its program, not copying (#209's repro)", async ({ browser }) => {
  const { context, page, errors } = await openOnPhone(browser, plain({ v: 2, robot: ROBOT, env: "playground", program: { language: "js", code: "function loop(){robot.setWheels(1,1)}" } }));
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toContainText("This link is broken: it came through whole, but this version of Paya Sim can't read its program. If this page is out of date, reloading may help; otherwise ask whoever sent it for a new link.");
  expect(await banner(page).innerText()).not.toContain(COPYING);
  expect(await page.evaluate(() => window.__paiSim.loadError())).not.toContain(COPYING);
  // The page still works: the default scene is up behind the message.
  expect(await page.evaluate(() => window.__paiSim.ready)).toBe(true);
  await page.screenshot({ path: `${SHOTS}/link-unreadable-phone.png` });
  await audit(page, "unreadable link, phone");
  expect(errors).toEqual([]);
  await context.close();
});

test("a whole link with a brain format we can't read names its brain (#209)", async ({ browser }) => {
  const state = {
    v: 2,
    robot: ROBOT,
    env: "playground",
    policy: { weights: { sha256: "a".repeat(64), url: "https://huggingface.co/a/b/resolve/main/p.gguf", format: "gguf" }, robot: "b".repeat(64), io: {}, license: "MIT", deterministic: true },
  };
  const { context, page } = await openOnPhone(browser, await encodeShare(state as unknown as ShareState));
  await expect(banner(page)).toContainText("can't read its brain.");
  expect(await banner(page).innerText()).not.toContain(COPYING);
  await context.close();
});

test("a link cut short on the way still says to check the copy (#209)", async ({ browser }) => {
  const whole = await encodeShare({ v: 2, robot: ROBOT, env: "playground" } as ShareState);
  const { context, page } = await openOnPhone(browser, whole.slice(0, whole.length - 9));
  await expect(banner(page)).toContainText(`This link is broken or incomplete. If it was copied from a message, ${COPYING}.`);
  await context.close();
});
