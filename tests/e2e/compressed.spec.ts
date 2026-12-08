/**
 * #27: a first visit downloads the site compressed. Before this, `vite
 * preview` sent the 10.9 MB MuJoCo engine raw: about a minute on a slow
 * phone connection before the first screen worked.
 *
 * Budget: what a first visit to the page transfers, as the browser counts
 * it (encoded body bytes), stays under 3.5 MB, and the engine arrives as
 * brotli. Python's runtime (fetched only when a Python program runs) comes
 * compressed too and decodes to the same bytes as the built file.
 */
import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Response } from "@playwright/test";

const SHOTS = "test-results/screenshots";
const DIST = fileURLToPath(new URL("../../dist/", import.meta.url));

/** First-visit budget, in bytes on the wire. Today: ~2.3 MB engine + ~0.4 MB scripts. */
const FIRST_VISIT_BUDGET = 3_500_000;

test.describe("on a phone, first visit", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the engine and scripts arrive compressed, and the page works", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`console: ${m.text()}`);
    });
    const responses: Response[] = [];
    page.on("response", (r) => responses.push(r));

    await page.goto("./");
    await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 60_000 });
    expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
    // Let any late requests from the first screen finish before counting.
    await page.waitForLoadState("networkidle");

    let wire = 0;
    const lines: string[] = [];
    let engine: { encoding: string | undefined; bytes: number } | null = null;
    for (const r of responses) {
      const sizes = await r.request().sizes();
      wire += sizes.responseBodySize;
      const path = new URL(r.url()).pathname;
      lines.push(`${sizes.responseBodySize}\t${r.headers()["content-encoding"] ?? "-"}\t${path}`);
      if (/\/assets\/mujoco-[\w-]+\.wasm$/.test(path)) engine = { encoding: r.headers()["content-encoding"], bytes: sizes.responseBodySize };
    }
    test.info().annotations.push({ type: "first visit, bytes on the wire", description: `${wire}\n${lines.join("\n")}` });

    expect(engine, "the engine was downloaded").not.toBeNull();
    expect(engine!.encoding).toBe("br");
    expect(engine!.bytes).toBeLessThan(3_000_000);
    expect(wire).toBeLessThan(FIRST_VISIT_BUDGET);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/compressed-first-visit-phone.png` });
  });

  test("Python's runtime comes compressed and decodes to the built file", async ({ page }) => {
    await page.goto("./");
    await page.waitForFunction(() => window.__paiSim?.ready, null, { timeout: 60_000 });
    const [response, decoded] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/pyodide/pyodide.asm.wasm")),
      page.evaluate(async () => {
        const buf = await (await fetch("pyodide/pyodide.asm.wasm")).arrayBuffer();
        return { length: buf.byteLength, valid: WebAssembly.validate(buf) };
      }),
    ]);
    const sizes = await response.request().sizes();
    expect(response.headers()["content-encoding"]).toBe("br");
    expect(decoded.length).toBe(statSync(DIST + "pyodide/pyodide.asm.wasm").size);
    expect(decoded.valid).toBe(true);
    expect(sizes.responseBodySize).toBeLessThan(decoded.length / 2);
  });
});
