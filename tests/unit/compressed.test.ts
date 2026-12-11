/**
 * #27: the built site is served compressed (scripts/compressed-lib.ts).
 * Precompressed copies decode to exactly the built bytes, the encoding
 * follows Accept-Encoding, and odd requests fall through untouched.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IMMUTABLE, MIN_COMPRESS_BYTES, compressedMiddleware, fileForPath, parseQValue, pickEncoding, precompressDir, shouldPrecompress } from "../../scripts/compressed-lib";

describe("pickEncoding", () => {
  it.each([
    ["gzip, deflate, br, zstd", "br"],
    ["br", "br"],
    ["gzip", "gzip"],
    ["x-gzip", "gzip"],
    ["GZIP, BR", "br"],
    ["br;q=0.5, gzip", "gzip"],
    ["br;q=0, gzip;q=0.1", "gzip"],
    ["br;q=0, gzip;q=0", null],
    ["*", "br"],
    ["*;q=0", null],
    ["*, br;q=0", "gzip"],
    ["identity", null],
    ["deflate", null],
    ["", null],
    [undefined, null],
    ["br;q=2", null],
    ["br;q=abc, gzip", "gzip"],
  ] as const)("%j → %j", (header, want) => {
    expect(pickEncoding(header)).toBe(want);
  });

  it("joins repeated headers", () => {
    expect(pickEncoding(["deflate", "gzip"])).toBe("gzip");
  });
});

describe("q-values (#234)", () => {
  it.each([
    ["0", 0],
    ["1", 1],
    ["0.5", 0.5],
    ["0.123", 0.123],
    ["1.000", 1],
    [" 0.8 ", 0.8],
    ["\t0.8\t", 0.8],
    ["0.", 0],
    ["1.", 1],
  ] as const)("RFC 9110 qvalue %j → %j", (raw, want) => {
    expect(parseQValue(raw)).toBe(want);
  });

  it.each(["", " ", ".5", "0.1234", "1.001", "2", "01", "00.5", "-0", "1e0", "0x1", "\u00a00.5", "0.5\u2028", "Infinity", "NaN", "0.5x", "1".repeat(20)])(
    "refuses %j as a weight",
    (raw) => {
      expect(parseQValue(raw)).toBe(0);
    },
  );

  it("a refused weight makes that encoding unacceptable", () => {
    expect(pickEncoding("br;q=0.1234, gzip;q=0.5")).toBe("gzip");
    expect(pickEncoding("br;q=.5, gzip")).toBe("gzip");
    expect(pickEncoding(`gzip;q=${"1".repeat(30)}`)).toBe(null);
  });

  // The issue's request: a run of digits filling Node's 16 KB header limit.
  // The old check took ~0.3 s on one of these; a linear one takes well under
  // a millisecond. The bound is loose so a slow CI machine can't flake it.
  it.each([
    ["digits then a letter", `gzip;q=${"1".repeat(15_800)}x`],
    ["digits", `gzip;q=${"1".repeat(15_800)}`],
    ["a dot then digits", `gzip;q=0.${"1".repeat(15_800)}x`],
    ["spaces then a letter", `gzip;q=${" ".repeat(15_800)}x`],
    ["spaces before q", `gzip;${" ".repeat(15_800)}x`],
    ["many short parts", "br;q=0.5,".repeat(1_700)],
  ])("a 16 KB header (%s) is parsed in linear time", (_name, header) => {
    pickEncoding(header); // warm up
    const runs = 20;
    const start = performance.now();
    for (let i = 0; i < runs; i++) pickEncoding(header);
    const perCall = (performance.now() - start) / runs;
    expect(perCall).toBeLessThan(10);
  });
});

describe("shouldPrecompress", () => {
  it("takes the engine, scripts, styles and data, but not images, zips or tiny files", () => {
    expect(shouldPrecompress("assets/mujoco-abc.wasm", 10_000_000)).toBe(true);
    expect(shouldPrecompress("pyodide/pyodide.asm.mjs", 5000)).toBe(true);
    expect(shouldPrecompress("assets/index.CSS", 5000)).toBe(true);
    expect(shouldPrecompress("pyodide/pyodide-lock.json", 5000)).toBe(true);
    expect(shouldPrecompress("offerings/maze.jpg", 9000)).toBe(false);
    expect(shouldPrecompress("pyodide/python_stdlib.zip", 2_500_000)).toBe(false);
    expect(shouldPrecompress("index.html", 8000)).toBe(false);
    expect(shouldPrecompress("assets/x.js.br", 8000)).toBe(false);
    expect(shouldPrecompress("assets/tiny.js", MIN_COMPRESS_BYTES - 1)).toBe(false);
  });
});

describe("fileForPath", () => {
  const root = "/srv/dist";
  it("maps plain paths under the base", () => {
    expect(fileForPath("/pai-sim/assets/a.wasm?v=1", "/pai-sim/", root)).toEqual({ file: "/srv/dist/assets/a.wasm", rel: "assets/a.wasm" });
    expect(fileForPath("/pai-sim/pyodide/pyodide.asm.wasm", "/pai-sim/", root)?.rel).toBe("pyodide/pyodide.asm.wasm");
  });
  it.each([
    "/other/assets/a.wasm",
    "/pai-sim/",
    "/pai-sim/../package.json",
    "/pai-sim/assets/../../package.json",
    "/pai-sim/%2e%2e/package.json",
    "/pai-sim/..%2fpackage.json",
    "/pai-sim/assets/..%5c..%5cpackage.json",
    "/pai-sim/./assets/a.wasm",
    "/pai-sim/a%00.wasm",
    "/pai-sim/%E0%A4%A",
    "/pai-sim/assets%2Fa.wasm",
    "/pai-sim/assets%5ca.wasm",
    "/pai-sim//etc/passwd.js",
    "/pai-sim/assets//a.wasm",
  ])("refuses %s", (path) => {
    expect(fileForPath(path, "/pai-sim/", root)).toBeNull();
  });
});

describe("precompressDir + compressedMiddleware", () => {
  let dir: string;
  let server: Server;
  let port: number;
  const wasm = Buffer.alloc(200_000);
  for (let i = 0; i < wasm.length; i++) wasm[i] = (i * 7919) % 251 < 40 ? i % 256 : 0;
  const js = Buffer.from("export const x = 1;\n".repeat(500));

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "paya-compressed-"));
    mkdirSync(join(dir, "assets"));
    mkdirSync(join(dir, "pyodide"));
    writeFileSync(join(dir, "assets", "mujoco-abc.wasm"), wasm);
    writeFileSync(join(dir, "pyodide", "pyodide.mjs"), js);
    writeFileSync(join(dir, "assets", "tiny.js"), "1");
    writeFileSync(join(dir, "photo.jpg"), Buffer.alloc(5000, 1));
    writeFileSync(join(dir, "assets", "stale.js"), js);
    writeFileSync(join(dir, "assets", "locked.js"), js);
    const done = await precompressDir(dir);
    expect(done.map((d) => d.file.slice(dir.length + 1)).sort()).toEqual(["assets/locked.js", "assets/mujoco-abc.wasm", "assets/stale.js", "pyodide/pyodide.mjs"]);
    // Running it again (a rebuild into the same folder) doesn't compress the copies.
    expect((await precompressDir(dir)).length).toBe(4);
    // A file rebuilt after its copies were made: the copies are stale.
    const later = new Date(Date.now() + 60_000);
    utimesSync(join(dir, "assets", "stale.js"), later, later);
    // A "copy" that isn't a file.
    rmSync(join(dir, "assets", "locked.js.br"));
    mkdirSync(join(dir, "assets", "locked.js.br"));
    const mw = compressedMiddleware(dir, "/pai-sim/", { "X-Test-Header": "from-preview-headers" });
    server = createServer((req, res) =>
      mw(req, res, () => {
        res.statusCode = 299; // "fell through to the plain file server"
        res.end("plain");
      }),
    );
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(() => {
    server?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  type Got = { status: number; headers: Record<string, string | string[] | undefined>; body: Buffer };
  const get = (path: string, headers: Record<string, string> = {}, method = "GET") =>
    new Promise<Got>((ok, fail) => {
      const req = request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
        const parts: Buffer[] = [];
        res.on("data", (c: Buffer) => parts.push(c));
        res.on("end", () => ok({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(parts) }));
      });
      req.on("error", fail);
      req.end();
    });

  it("copies decode to exactly the original bytes", () => {
    const f = join(dir, "assets", "mujoco-abc.wasm");
    expect(brotliDecompressSync(readFileSync(f + ".br")).equals(wasm)).toBe(true);
    expect(gunzipSync(readFileSync(f + ".gz")).equals(wasm)).toBe(true);
    expect(readFileSync(f + ".br").length).toBeLessThan(wasm.length / 2);
  });

  it("sends brotli to a browser that accepts it, with the right type and long caching for hashed assets", async () => {
    const r = await get("/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": "gzip, deflate, br" });
    expect(r.status).toBe(200);
    expect(r.headers["content-encoding"]).toBe("br");
    expect(r.headers["content-type"]).toBe("application/wasm");
    expect(r.headers["vary"]).toBe("Accept-Encoding");
    expect(r.headers["cache-control"]).toBe(IMMUTABLE);
    expect(Number(r.headers["content-length"])).toBe(r.body.length);
    expect(brotliDecompressSync(r.body).equals(wasm)).toBe(true);
  });

  it("sends gzip when brotli isn't accepted; unhashed files are revalidated", async () => {
    const r = await get("/pai-sim/pyodide/pyodide.mjs", { "accept-encoding": "gzip" });
    expect(r.headers["content-encoding"]).toBe("gzip");
    expect(r.headers["content-type"]).toMatch(/^text\/javascript/);
    expect(r.headers["cache-control"]).toBe("no-cache");
    expect(gunzipSync(r.body).equals(js)).toBe(true);
  });

  it("answers the #234 request fast, and a normal visitor right after it", async () => {
    const evil = `gzip;q=${"1".repeat(15_800)}x`;
    const start = performance.now();
    const r = await get("/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": `${evil}, br` });
    expect(performance.now() - start).toBeLessThan(150);
    expect(r.headers["content-encoding"]).toBe("br");
    const normal = await get("/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": "gzip, deflate, br" });
    expect(normal.headers["content-encoding"]).toBe("br");
  });

  it("adds Vite's preview.headers to compressed answers", async () => {
    const r = await get("/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": "br" });
    expect(r.headers["x-test-header"]).toBe("from-preview-headers");
  });

  it("answers an ETag in a list with 304, keeping Vary", async () => {
    const etag = String((await get("/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": "gzip" })).headers["etag"]);
    const r = await get("/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": "gzip", "if-none-match": `W/"other", ${etag}` });
    expect(r.status).toBe(304);
    expect(r.headers["vary"]).toBe("Accept-Encoding");
  });

  it("answers a matching ETag with 304 and HEAD with headers only", async () => {
    const first = await get("/pai-sim/pyodide/pyodide.mjs", { "accept-encoding": "br" });
    const etag = String(first.headers["etag"]);
    expect(etag).toMatch(/^W\/".*-br"$/);
    const again = await get("/pai-sim/pyodide/pyodide.mjs", { "accept-encoding": "br", "if-none-match": etag });
    expect(again.status).toBe(304);
    expect(again.body.length).toBe(0);
    // The gzip copy is a different body, so the brotli ETag doesn't match it.
    expect((await get("/pai-sim/pyodide/pyodide.mjs", { "accept-encoding": "gzip", "if-none-match": etag })).status).toBe(200);
    const head = await get("/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": "br" }, "HEAD");
    expect(head.status).toBe(200);
    expect(head.headers["content-encoding"]).toBe("br");
    expect(head.body.length).toBe(0);
  });

  it.each([
    ["no Accept-Encoding", "/pai-sim/assets/mujoco-abc.wasm", {}],
    ["identity only", "/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": "identity" }],
    ["a byte range", "/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": "br", range: "bytes=0-9" }],
    ["a file without copies", "/pai-sim/assets/tiny.js", { "accept-encoding": "br" }],
    ["an image", "/pai-sim/photo.jpg", { "accept-encoding": "br" }],
    ["a missing file", "/pai-sim/assets/nope.wasm", { "accept-encoding": "br" }],
    ["outside the base", "/assets/mujoco-abc.wasm", { "accept-encoding": "br" }],
    ["a path that climbs out", "/pai-sim/assets/..%2f..%2fetc/passwd.js", { "accept-encoding": "br" }],
    ["copies older than the file (a stale build)", "/pai-sim/assets/stale.js", { "accept-encoding": "br" }],
    ["a copy that isn't a file", "/pai-sim/assets/locked.js", { "accept-encoding": "br" }],
  ] as const)("falls through to the plain server for %s", async (_what, path, headers) => {
    const r = await get(path, headers);
    expect(r.status).toBe(299);
    expect(r.headers["content-encoding"]).toBeUndefined();
    expect(r.body.toString()).toBe("plain");
  });

  it("leaves other methods alone", async () => {
    expect((await get("/pai-sim/assets/mujoco-abc.wasm", { "accept-encoding": "br" }, "POST")).status).toBe(299);
  });
});
