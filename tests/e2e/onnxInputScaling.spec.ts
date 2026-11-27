/**
 * A7: an ONNX brain with an exported input normaliser (Sub / Div before the
 * first layer) is read by the page's policy worker, and the network runs to
 * exactly the same bits in the browser as in Node. WebKit runs when
 * Playwright's WebKit is installed, otherwise that case is skipped and stays
 * an owner check. Test hooks only; nothing touches the network.
 */
import { readFileSync } from "node:fs";
import { expect, test, webkit, type Page } from "@playwright/test";
import { readOnnx } from "../../src/policy/onnx";
import { forward } from "../../src/policy/mlp";

const FIX = new URL("../fixtures/policies/", import.meta.url);
const raw = readFileSync(new URL("reference-normalized.onnx", FIX));
const PROBES = [[0, 0, 0, 0], [0.5, -1, 2, -0.25], [-3, 3, 1.5, 0.75], [1e-7, -123.456, 9, 0.1]];

function nodeOutputs(): number[][] {
  const r = readOnnx(new Uint8Array(raw));
  if (!r.ok) throw new Error(r.error);
  return PROBES.map((x) => Array.from(forward(r.mlp, x)));
}

async function check(page: Page): Promise<void> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto("./");
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error)).toBeNull();
  const want = nodeOutputs();
  for (const [i, probe] of PROBES.entries()) {
    const reply = await page.evaluate(([b, p]) => window.__paiSim.policyParse(b, "onnx", "walker.onnx", 0, p), [Array.from(raw), probe] as const);
    expect(reply.error).toBeNull();
    expect(reply.layers).toEqual([[4, 5, "relu"], [5, 2, "linear"]]);
    expect(reply.input).toEqual(["sub", "div", "div"]);
    // Bit for bit: toEqual on doubles compares exact values (Object.is).
    expect(reply.output, `probe ${i}`).toEqual(want[i]);
  }
  expect(errors).toEqual([]);
}

test("Chromium: a normalised ONNX brain parses in the worker and runs to Node's exact bits", async ({ page }) => {
  await check(page);
});

test("WebKit: a normalised ONNX brain parses in the worker and runs to Node's exact bits", async ({ baseURL }) => {
  let browser;
  try {
    browser = await webkit.launch();
  } catch {
    test.skip(true, "Playwright's WebKit isn't installed here (npx playwright install webkit): owner check");
    return;
  }
  try {
    const page = await browser.newPage({ baseURL: baseURL!, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await check(page);
  } finally {
    await browser.close();
  }
});
