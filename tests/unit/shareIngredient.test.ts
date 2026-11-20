/**
 * A9 box 4: sharing your own ingredient (src/ui/shareIngredientModel.ts).
 * The maker's link is checked to serve exactly their file; a recipe carries
 * a reference for every part on its robot; the receiver's download is
 * fingerprint-checked, size-capped and never sends cookies or a referrer.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_PACKAGE_BYTES } from "../../src/robot/ingredient";
import { templateSpec } from "../../src/robot/templates";
import { sha256Hex } from "../../src/share/hash";
import { decodeShare, encodeShare, type IngredientRef } from "../../src/share/link";
import { privateIngredientsMessage } from "../../src/ui/myIngredientsModel";
import {
  downloadName,
  fetchIngredient,
  ingredientRef,
  isHuggingFace,
  isPrivateHost,
  NOT_HUGGING_FACE,
  storedBytes,
  linkProblem,
  notTheSameFile,
  PART_CHANGED,
  publishedUrl,
  receiverMessage,
  recipeIngredients,
  refsForMounts,
  type FetchLike,
} from "../../src/ui/shareIngredientModel";

const wheel = new Uint8Array(readFileSync(new URL("../fixtures/ingredients/wheel-stl.json", import.meta.url)));
const WHEEL_ID = sha256Hex(wheel);
const URL_OK = "https://huggingface.co/maker/parts/resolve/main/chunky-wheel.paya.json";

/** A fake fetch that serves `bytes` (or a status), and records what it was asked. */
function serve(bytes: Uint8Array | null, opts: { status?: number; length?: number; stream?: boolean; fail?: boolean } = {}) {
  const calls: { url: string; init: Parameters<FetchLike>[1] }[] = [];
  const fetcher: FetchLike = async (url, init) => {
    calls.push({ url, init });
    if (opts.fail) throw new TypeError("Failed to fetch");
    const status = opts.status ?? 200;
    const body = bytes ?? new Uint8Array();
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (n: string) => (n.toLowerCase() === "content-length" && opts.length !== undefined ? String(opts.length) : null) },
      body: opts.stream
        ? new ReadableStream<Uint8Array>({
            start(c) {
              for (let i = 0; i < body.length; i += 65536) c.enqueue(body.subarray(i, i + 65536));
              c.close();
            },
          })
        : null,
      arrayBuffer: async () => body.slice().buffer,
    };
  };
  return { fetcher, calls };
}

describe("the link the maker pastes", () => {
  it("turns a Hugging Face file page into its download link", () => {
    expect(publishedUrl("  https://huggingface.co/maker/parts/blob/main/chunky-wheel.paya.json  ")).toEqual({ ok: true, url: URL_OK });
    expect(publishedUrl("https://huggingface.co/datasets/maker/parts/blob/abc123/a.json")).toEqual({
      ok: true,
      url: "https://huggingface.co/datasets/maker/parts/resolve/abc123/a.json",
    });
    expect(publishedUrl("https://hf.co/maker/parts/blob/main/sub/blob/a.json")).toEqual({ ok: true, url: "https://hf.co/maker/parts/resolve/main/sub/blob/a.json" });
    // A download link stays as it is (minus a #fragment).
    expect(publishedUrl(URL_OK + "#top")).toEqual({ ok: true, url: URL_OK });
  });

  it("refuses links others couldn't open, in plain words", () => {
    expect(publishedUrl("   ")).toEqual({ ok: false, message: "Paste the link to your file first." });
    for (const bad of ["chunky-wheel.json", "http://huggingface.co/x/y/resolve/main/a.json", "ftp://x.org/a.json", "https://me:pw@huggingface.co/a.json", "javascript:alert(1)"]) {
      const r = publishedUrl(bad);
      expect(r.ok, bad).toBe(false);
      expect(!r.ok && r.message, bad).toMatch(/isn't a public https:\/\/ link/);
    }
    for (const lan of ["https://localhost/a.json", "https://192.168.1.20/a.json", "https://10.0.0.1/a.json", "https://[::1]/a.json", "https://laptop.local/a.json", "https://172.20.0.1/a.json"]) {
      const r = publishedUrl(lan);
      expect(!r.ok && r.message, lan).toMatch(/private network/);
    }
    // Only Hugging Face: opening a recipe must never contact a site its sharer picked.
    for (const other of ["https://example.org/blob/a.json", "https://huggingface.co.evil.org/a.json", "https://evilhuggingface.co/a.json"]) {
      const r = publishedUrl(other);
      expect(!r.ok && r.message, other).toBe(NOT_HUGGING_FACE);
    }
    const long = publishedUrl(`https://huggingface.co/${"a".repeat(2100)}.json`);
    expect(!long.ok && long.message).toMatch(/too long/);
  });

  it("knows private addresses from public ones", () => {
    for (const h of ["localhost", "127.0.0.1", "169.254.1.1", "100.64.0.1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "printer.lan"]) expect(isPrivateHost(h), h).toBe(true);
    for (const h of ["huggingface.co", "cdn-lfs.hf.co", "8.8.8.8", "172.32.0.1", "2606:4700::1"]) expect(isPrivateHost(h), h).toBe(false);
    expect(linkProblem(URL_OK)).toBeNull();
    for (const h of ["huggingface.co", "www.huggingface.co", "cdn-lfs.huggingface.co", "hf.co", "cas-bridge.xethub.hf.co"]) expect(isHuggingFace(h), h).toBe(true);
    for (const h of ["example.org", "huggingface.co.evil.org", "xhf.co", "hf.com"]) expect(isHuggingFace(h), h).toBe(false);
  });
});

describe("checking a download", () => {
  it("returns the bytes only when the fingerprint matches, without cookies or a referrer", async () => {
    const { fetcher, calls } = serve(wheel, { stream: true });
    const got = await fetchIngredient(URL_OK, WHEEL_ID, fetcher, "changed");
    expect(got.ok && sha256Hex(got.bytes)).toBe(WHEEL_ID);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "follow" });
  });

  it("refuses a file that isn't the shared one (a tampered or swapped file)", async () => {
    const tampered = wheel.slice();
    tampered[tampered.length - 3]! ^= 1;
    const got = await fetchIngredient(URL_OK, WHEEL_ID, serve(tampered).fetcher, PART_CHANGED);
    expect(got).toEqual({ ok: false, error: PART_CHANGED, problem: "changed" });
    expect(receiverMessage(got as Extract<typeof got, { ok: false }>)).toBe(PART_CHANGED);
    expect(PART_CHANGED).toMatch(/has changed since it was shared/);
    // The maker's own check names their part and says what to do.
    const mine = await fetchIngredient(URL_OK, WHEEL_ID, serve(tampered).fetcher, notTheSameFile("Chunky wheel"));
    expect(!mine.ok && mine.error).toBe("The file at that link isn't the same as “Chunky wheel” in My ingredients. Upload the file you downloaded here, without changing it, and paste its link again.");
  });

  it("explains a missing, private or unreachable file", async () => {
    const gone = await fetchIngredient(URL_OK, WHEEL_ID, serve(null, { status: 404 }).fetcher, "x");
    expect(gone).toMatchObject({ ok: false, problem: "status" });
    expect(!gone.ok && gone.error).toMatch(/answered 404/);
    const locked = await fetchIngredient(URL_OK, WHEEL_ID, serve(null, { status: 401 }).fetcher, "x");
    expect(!locked.ok && locked.error).toMatch(/isn't public/);
    const offline = await fetchIngredient(URL_OK, WHEEL_ID, serve(null, { fail: true }).fetcher, "x");
    expect(offline).toMatchObject({ ok: false, problem: "network" });
    expect(receiverMessage(offline as Extract<typeof offline, { ok: false }>)).toMatch(/couldn't download it\. Check your connection/);
    expect(receiverMessage(gone as Extract<typeof gone, { ok: false }>)).toMatch(/wouldn't send it/);
  });

  it("gives up on a site that doesn't answer in time", async () => {
    const never: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    const c = new AbortController();
    const pending = fetchIngredient(URL_OK, WHEEL_ID, never, "x", c.signal);
    c.abort();
    const got = await pending;
    expect(got).toMatchObject({ ok: false, problem: "timeout" });
    expect(receiverMessage(got as Extract<typeof got, { ok: false }>)).toMatch(/took too long/);
  });

  it("never downloads from a bad link, and stops reading past the size limit", async () => {
    const lan = serve(wheel);
    const bad = await fetchIngredient("https://192.168.0.2/a.json", WHEEL_ID, lan.fetcher, "x");
    expect(bad).toMatchObject({ ok: false, problem: "link" });
    expect(lan.calls).toHaveLength(0);
    expect(receiverMessage(bad as Extract<typeof bad, { ok: false }>)).toMatch(/isn't a Hugging Face address/);

    const big = new Uint8Array(MAX_PACKAGE_BYTES + 1);
    const declared = await fetchIngredient(URL_OK, sha256Hex(big), serve(new Uint8Array(), { length: big.length }).fetcher, "x");
    expect(declared).toMatchObject({ ok: false, problem: "size" });
    const streamed = await fetchIngredient(URL_OK, sha256Hex(big), serve(big, { stream: true }).fetcher, "x");
    expect(streamed).toMatchObject({ ok: false, problem: "size" });
    const whole = await fetchIngredient(URL_OK, sha256Hex(big), serve(big).fetcher, "x");
    expect(whole).toMatchObject({ ok: false, problem: "size" });
  });
});

describe("recipes with your own parts", () => {
  const A = "a".repeat(64);
  const B = "b".repeat(64);
  const ref = (id: string): IngredientRef => ingredientRef({ id, license: "CC-BY-4.0" }, `https://huggingface.co/m/p/resolve/main/${id.slice(0, 4)}.json`);

  it("carries one reference per part, once each, when every part is shared", () => {
    const r = recipeIngredients([{ id: A }, { id: B }, { id: A }], ref);
    expect(r).toEqual({ ok: true, refs: [ref(A), ref(B)] });
    expect(ref(A)).toEqual({ sha256: A, url: "https://huggingface.co/m/p/resolve/main/aaaa.json", format: "paya-ingredient", license: "CC-BY-4.0" });
  });

  it("lists the parts that are only in this browser", () => {
    expect(recipeIngredients([{ id: A }, { id: B }, { id: B }], (id) => (id === A ? ref(A) : undefined))).toEqual({ ok: false, privateIds: [B] });
    const msg = privateIngredientsMessage(["“Chunky wheel”"]);
    expect(msg).toMatch(/^Share the ingredient first\./);
    expect(msg).toMatch(/tap “Share” next to it in My ingredients/);
    expect(privateIngredientsMessage(["“A”", "“B”"])).toMatch(/tap “Share” next to them/);
  });

  it("finds the reference for every part on an opened recipe's robot, or says it can't", () => {
    expect(refsForMounts([{ id: A }, { id: A }, { id: B }], [ref(B), ref(A)])).toEqual([ref(A), ref(B)]);
    expect(refsForMounts([{ id: A }], [ref(B)])).toBeNull();
    expect(refsForMounts([{ id: A }], undefined)).toBeNull();
  });

  it("goes through a link and back unchanged", async () => {
    const robot = { ...templateSpec("hauler"), ingredients: [{ id: WHEEL_ID, spot: "top" as const, point: 0 }] };
    const refs = [ingredientRef({ id: WHEEL_ID, license: "CC-BY-4.0" }, URL_OK)];
    const decoded = await decodeShare(await encodeShare({ v: 2, robot, env: "playground", ingredients: refs }));
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.state.ingredients).toEqual(refs);
    expect(refsForMounts(decoded.state.robot!.ingredients!, decoded.state.ingredients)).toEqual(refs);
  });
});

describe("the file the maker downloads", () => {
  it("is byte for byte the file in My ingredients, even one saved with a byte-order mark", () => {
    const text = new TextDecoder().decode(wheel);
    expect(sha256Hex(storedBytes({ id: WHEEL_ID, text }))).toBe(WHEEL_ID);
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...wheel]);
    const stored = new TextDecoder().decode(withBom); // the decoder drops the mark
    expect(stored).toBe(text);
    expect(sha256Hex(storedBytes({ id: sha256Hex(withBom), text: stored }))).toBe(sha256Hex(withBom));
  });
});

describe("the downloaded file's name", () => {
  it("is the part's name, safe on every system", () => {
    expect(downloadName("Chunky wheel")).toBe("chunky-wheel.paya.json");
    expect(downloadName("Großer Ärm / v2")).toBe("groer-arm-v2.paya.json");
    expect(downloadName("../../etc")).toBe("etc.paya.json");
    expect(downloadName("☕")).toBe("ingredient.paya.json");
  });
});
