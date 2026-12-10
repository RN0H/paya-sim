/**
 * #233: one request (`<base>tools/..`) used to end `npm run dev -- --host`
 * for every phone on the Wi-Fi: the name passed the check, the folder
 * "existed", and reading a folder threw an unhandled stream error. The dev
 * server's file routes (scripts/dev-serve-lib.ts) now refuse such names,
 * only stream regular files, and never let a read error escape.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TOOLS_NOT_FOUND, devFileName, lanExposureWarning, pyodideDevMiddleware, toolsDevMiddleware } from "../../scripts/dev-serve-lib";

describe("devFileName", () => {
  const prefix = "/pai-sim/tools/";
  it.each([
    ["/pai-sim/tools/paya-ingredient.mjs", "paya-ingredient.mjs"],
    ["/pai-sim/tools/SKILL.md?v=2", "SKILL.md"],
    ["/pai-sim/tools/a_b-c.1.json#x", "a_b-c.1.json"],
  ])("%s → %s", (url, want) => {
    expect(devFileName(url, prefix)).toBe(want);
  });

  it.each([
    "/pai-sim/tools/",
    "/pai-sim/tools/.",
    "/pai-sim/tools/..",
    "/pai-sim/tools/...",
    "/pai-sim/tools/.env",
    "/pai-sim/tools/%2e%2e",
    "/pai-sim/tools/..%2fpackage.json",
    "/pai-sim/tools/../package.json",
    "/pai-sim/tools/sub/file.js",
    "/pai-sim/tools//etc/passwd",
    "/pai-sim/tools/a%00.js",
    "/pai-sim/tools/a b.js",
    `/pai-sim/tools/${"a".repeat(200)}`,
    "/pai-sim/other/x.js",
  ])("refuses %s", (url) => {
    expect(devFileName(url, prefix)).toBeNull();
  });
});

describe("lanExposureWarning", () => {
  it("is quiet when the dev server only listens on this computer", () => {
    for (const host of [undefined, false, "localhost", "127.0.0.1", "::1", "[::1]", " LOCALHOST "]) expect(lanExposureWarning(host)).toBeNull();
  });
  it("says the source is served to the network, and how to host instead, for --host", () => {
    for (const host of [true, "0.0.0.0", "192.168.1.20", "::"]) {
      const text = lanExposureWarning(host);
      expect(text).toContain("source files");
      expect(text).toContain("npm run build && npm run preview -- --host");
    }
  });
});

describe("dev server file routes", () => {
  let root: string;
  let tools: string;
  let pyodide: string;
  let server: Server;
  let port: number;

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), "paya-devserve-"));
    tools = join(root, "dist", "tools");
    pyodide = join(root, "pyodide");
    mkdirSync(join(tools, "sub.js"), { recursive: true }); // a folder whose name looks like a file
    mkdirSync(pyodide);
    writeFileSync(join(tools, "paya-ingredient.mjs"), "export const checker = 1;\n");
    writeFileSync(join(tools, "SKILL.md"), "# Skill\n");
    writeFileSync(join(tools, ".hidden"), "secret");
    writeFileSync(join(root, "dist", "index.html"), "<!doctype html>");
    writeFileSync(join(tools, "big.wasm"), Buffer.alloc(8_000_000, 7));
    symlinkSync(join(root, "dist", "index.html"), join(tools, "link.js")); // points outside tools/
    writeFileSync(join(pyodide, "pyodide.mjs"), "export {};\n");
    mkdirSync(join(pyodide, "pyodide-lock.json")); // listed, but a folder: must not crash either
    const toolsMw = toolsDevMiddleware(tools, "/pai-sim/");
    const pyMw = pyodideDevMiddleware(pyodide, "/pai-sim/", ["pyodide.mjs", "pyodide.asm.wasm", "pyodide-lock.json"]);
    server = createServer((req, res) =>
      pyMw(req, res, () =>
        toolsMw(req, res, () => {
          res.statusCode = 299; // "fell through to the rest of the dev server"
          res.end("next");
        }),
      ),
    );
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(() => {
    server?.close();
    rmSync(root, { recursive: true, force: true });
  });

  type Got = { status: number; type: string | undefined; body: string };
  // Node's http client sends the path as given (no `..` normalising), like `curl --path-as-is`.
  const get = (path: string) =>
    new Promise<Got>((ok, fail) => {
      const req = request({ host: "127.0.0.1", port, path }, (res) => {
        const parts: Buffer[] = [];
        res.on("data", (c: Buffer) => parts.push(c));
        res.on("end", () => ok({ status: res.statusCode ?? 0, type: res.headers["content-type"], body: Buffer.concat(parts).toString() }));
      });
      req.on("error", fail);
      req.end();
    });

  it("serves the checker and its guide from tools/", async () => {
    const js = await get("/pai-sim/tools/paya-ingredient.mjs");
    expect(js).toEqual({ status: 200, type: "text/javascript", body: "export const checker = 1;\n" });
    const md = await get("/pai-sim/tools/SKILL.md?x=1");
    expect(md.status).toBe(200);
    expect(md.type).toBe("text/markdown; charset=utf-8");
  });

  it.each([
    "/pai-sim/tools/..", // the issue's one-request crash
    "/pai-sim/tools/.",
    "/pai-sim/tools/sub.js", // a folder
    "/pai-sim/tools/.hidden",
    "/pai-sim/tools/../index.html",
    "/pai-sim/tools/%2e%2e",
    "/pai-sim/tools/missing.js",
    "/pai-sim/tools/link.js", // a symlink, even to a real file
    "/pai-sim/tools/",
  ])("answers %s with the plain 404, and keeps serving", async (path) => {
    const got = await get(path);
    expect(got.status).toBe(404);
    expect(got.body).toBe(TOOLS_NOT_FOUND);
    expect((await get("/pai-sim/tools/SKILL.md")).status).toBe(200);
  });

  it("survives many bad requests in a row", async () => {
    await Promise.all(Array.from({ length: 50 }, (_, i) => get(i % 2 ? "/pai-sim/tools/.." : "/pai-sim/tools/sub.js")));
    expect((await get("/pai-sim/tools/paya-ingredient.mjs")).status).toBe(200);
  });

  it("keeps serving when phones walk away halfway through a download", async () => {
    await Promise.all(
      Array.from(
        { length: 10 },
        () =>
          new Promise<void>((done) => {
            const req = request({ host: "127.0.0.1", port, path: "/pai-sim/tools/big.wasm" }, (res) => {
              res.once("data", () => req.destroy());
              res.on("close", () => done());
            });
            req.on("error", () => done());
            req.end();
          }),
      ),
    );
    const got = await get("/pai-sim/tools/big.wasm");
    expect(got.status).toBe(200);
    expect(got.type).toBe("application/wasm");
    expect(got.body.length).toBe(8_000_000);
  });

  it("serves only the listed Pyodide files, and a listed one that can't be read is a 404, not a crash", async () => {
    expect((await get("/pai-sim/pyodide/pyodide.mjs")).status).toBe(200);
    expect((await get("/pai-sim/pyodide/pyodide-lock.json")).status).toBe(404); // a folder here
    expect((await get("/pai-sim/pyodide/pyodide.asm.wasm")).status).toBe(404); // missing here
    expect((await get("/pai-sim/pyodide/..")).status).toBe(299);
    expect((await get("/pai-sim/pyodide/other.js")).status).toBe(299);
    expect((await get("/pai-sim/pyodide/pyodide.mjs")).status).toBe(200);
  });

  it("leaves every other path to the rest of the dev server", async () => {
    expect((await get("/pai-sim/")).status).toBe(299);
    expect((await get("/pai-sim/toolsx/a.js")).status).toBe(299);
  });
});
