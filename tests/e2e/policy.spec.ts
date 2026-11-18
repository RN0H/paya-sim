/**
 * A4 cross-engine check: the fixture policy's rollout gives the same trace
 * hash in the browser as in Node (tests/policy/golden.json), from both the
 * safetensors and the ONNX file, parsed in the policy worker. Runs in
 * Chromium always, and in WebKit when Playwright's WebKit is installed
 * (`npx playwright install webkit`); otherwise that case is skipped and
 * stays an owner check. Also: pickles and oversized files are refused by
 * the worker path with a message. Test hooks only; nothing touches the
 * network (the fixture bytes come from the repo).
 */
import { readFileSync } from "node:fs";
import { expect, test, webkit, type Page } from "@playwright/test";
import { POLICY_LIMITS, TOO_BIG } from "../../src/policy/limits";
import { PICKLE_REFUSED } from "../../src/policy/load";
import { ROLLOUT } from "../policy/golden";

const FIX = new URL("../fixtures/policies/", import.meta.url);
const bytes = (name: string) => Array.from(readFileSync(new URL(name, FIX)));
const IO = JSON.parse(readFileSync(new URL("fixture.io.json", FIX), "utf8"));
const GOLDEN = (JSON.parse(readFileSync(new URL("../policy/golden.json", import.meta.url), "utf8")) as { rollouts: { seed: number; traceHash: string; steps: number }[] }).rollouts;

async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto("./");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
  return errors;
}

async function sameAsNode(page: Page): Promise<void> {
  for (const [file, format] of [["fixture.safetensors", "safetensors"], ["fixture.onnx", "onnx"]] as const) {
    const reply = await page.evaluate(
      (req) => window.__paiSim.policyRollout(req),
      { bytes: bytes(file), format, io: IO, template: ROLLOUT.template, env: ROLLOUT.env, seeds: GOLDEN.map((g) => g.seed), seconds: ROLLOUT.seconds },
    );
    expect(reply.error, file).toBeNull();
    expect(reply.runs.map((r) => r.instabilities)).toEqual(GOLDEN.map(() => 0));
    expect(reply.runs.map((r) => [r.seed, r.steps, r.traceHash]), file).toEqual(GOLDEN.map((g) => [g.seed, g.steps, g.traceHash]));
  }
}

test("Chromium: the fixture rollout gives Node's trace hash, from both file formats", async ({ page }) => {
  const errors = await open(page);
  await sameAsNode(page);
  expect(errors).toEqual([]);
});

test("WebKit: the fixture rollout gives Node's trace hash, from both file formats", async ({ baseURL }) => {
  let browser;
  try {
    browser = await webkit.launch();
  } catch {
    test.skip(true, "Playwright's WebKit isn't installed here (npx playwright install webkit): owner check");
    return;
  }
  try {
    const page = await browser.newPage({ baseURL: baseURL!, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = await open(page);
    await sameAsNode(page);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
});

test("the worker refuses a pickle and an oversized file with a message, and reads the fixture", async ({ page }) => {
  await open(page);
  const pickle = [0x80, 0x04, 0x95, 0x14, 0, 0, 0, 0, 0, 0, 0, 0x7d, 0x94, 0x2e];
  expect(await page.evaluate((b) => window.__paiSim.policyParse(b, "safetensors", "brain.safetensors"), pickle)).toEqual({ error: PICKLE_REFUSED, layers: [] });
  expect(await page.evaluate((b) => window.__paiSim.policyParse(b, "onnx", "policy.pt"), bytes("fixture.onnx"))).toEqual({ error: PICKLE_REFUSED, layers: [] });
  const big = await page.evaluate(([b, n]) => window.__paiSim.policyParse(b, "safetensors", "", n), [bytes("fixture.safetensors"), POLICY_LIMITS.maxFileBytes + 1] as const);
  expect(big).toEqual({ error: TOO_BIG, layers: [] });
  const ok = await page.evaluate((b) => window.__paiSim.policyParse(b, "onnx", "fixture.onnx"), bytes("fixture.onnx"));
  expect(ok).toEqual({ error: null, layers: [[5, 16, "tanh"], [16, 12, "elu"], [12, 8, "relu"], [8, 6, "sigmoid"], [6, 2, "linear"]] });
});
