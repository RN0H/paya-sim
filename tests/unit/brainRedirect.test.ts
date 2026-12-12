/**
 * Critic #205: a brain file behind a redirect (not on Hugging Face) used to
 * be accepted at "Give it a brain" and shared, while every receiver was
 * refused with "Check your connection". Now:
 * - "Give it a brain" and a receiver's download use the same redirect rule
 *   (`brainRedirect`): only Hugging Face may send the download on;
 * - the sharer is told at "Add brain" that links can't include such an address;
 * - a receiver's refusal names the real cause, never their connection;
 * - telling the two apart asks the same address again without following, so
 *   nothing is ever sent to where the redirect points.
 */
import { describe, expect, it } from "vitest";
import { brainAddress, downloadBrainAddress, type BrainAddress } from "../../src/policy/attach";
import {
  ADDRESS_REDIRECTS,
  brainRedirect,
  DOWNLOAD_CANCELLED,
  DOWNLOAD_FAILED,
  fetchPolicyWeights,
  REDIRECT_REFUSED,
  type FetchLike,
} from "../../src/policy/fetch";
import { ownReason, watchReason } from "../../src/policy/verify";
import { sha256Hex } from "../../src/share/hash";
import type { PolicyRef } from "../../src/share/link";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const HF = `https://huggingface.co/paya/line-rover/resolve/${COMMIT}/model.safetensors`;
const OTHER = "https://files.example/brains/model.safetensors";
const bytes = new TextEncoder().encode("weights");
const ioBytes = new TextEncoder().encode("{}");
const policy = (url: string) => ({ weights: { url, sha256: sha256Hex(bytes), format: "safetensors" } }) as unknown as PolicyRef;

type Call = { url: string; redirect: string };
type Answer = "ok" | "redirect-browser" | "redirect-node" | "network" | "ok-after-network";

/**
 * A fake server. `weights` decides how the weights address answers:
 * a redirect throws under `redirect: "error"` (as a browser's fetch does), and
 * under `"manual"` gives a browser's "opaqueredirect" or a 302 as Node's would.
 */
function server(weights: Answer, calls: Call[], cancelled: string[] = []): FetchLike {
  let networkFailures = 0;
  return async (url, init) => {
    calls.push({ url, redirect: init.redirect });
    const okRes = (b: Uint8Array) => ({ ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => b.slice().buffer });
    if (url.endsWith("io.json")) return okRes(ioBytes);
    if (weights === "network") throw new TypeError("Failed to fetch");
    if (weights === "ok-after-network") {
      if (networkFailures++ === 0) throw new TypeError("Failed to fetch");
      const body = new ReadableStream<Uint8Array>({ cancel: () => void cancelled.push(url) });
      return { ...okRes(bytes), body };
    }
    if (weights === "ok") return okRes(bytes);
    // A redirect.
    if (init.redirect === "follow") return okRes(bytes); // what the old "Give it a brain" got
    if (init.redirect === "error") throw new TypeError("Failed to fetch");
    if (weights === "redirect-browser") return { ok: false, status: 0, type: "opaqueredirect", headers: { get: () => null }, body: null, arrayBuffer: async () => new ArrayBuffer(0) };
    const body = new ReadableStream<Uint8Array>({ cancel: () => void cancelled.push(url) });
    return { ok: false, status: 302, type: "basic", headers: { get: (n: string) => (n === "location" ? "https://cdn.files.example/m" : null) }, body, arrayBuffer: async () => new ArrayBuffer(0) };
  };
}

function address(url: string): BrainAddress {
  const a = brainAddress(url);
  if (!a.ok) throw new Error(a.error);
  return a.value;
}

describe("brainRedirect: one rule for sharing and receiving", () => {
  it("only Hugging Face may redirect", () => {
    expect(brainRedirect(HF)).toBe("follow");
    expect(brainRedirect(HF.replace("huggingface.co", "huggingface.co."))).toBe("follow");
    expect(brainRedirect(HF.replace("huggingface.co", "HF.co"))).toBe("follow");
    expect(brainRedirect(OTHER)).toBe("error");
    expect(brainRedirect("https://huggingface.co.evil.example/m.safetensors")).toBe("error");
    expect(brainRedirect("http://files.example/m.safetensors")).toBe("error");
    expect(brainRedirect("not a url")).toBe("error");
  });

  it("'Give it a brain' downloads the weights with the same rule a receiver uses", async () => {
    for (const url of [HF, OTHER]) {
      const atAttach: Call[] = [];
      expect((await downloadBrainAddress(address(url), server("ok", atAttach))).ok).toBe(true);
      const atReceive: Call[] = [];
      expect((await fetchPolicyWeights(policy(address(url).weightsUrl), server("ok", atReceive))).ok).toBe(true);
      const weightsAtAttach = atAttach.filter((c) => !c.url.endsWith("io.json"));
      expect(weightsAtAttach).toEqual(atReceive);
      expect(atReceive).toEqual([{ url: address(url).weightsUrl, redirect: brainRedirect(url) }]);
    }
  });

  it("io.json (which never goes in a link) may still follow redirects", async () => {
    const calls: Call[] = [];
    await downloadBrainAddress(address(OTHER), server("ok", calls));
    expect(calls.find((c) => c.url.endsWith("io.json"))?.redirect).toBe("follow");
  });
});

describe("a redirect at 'Add brain' (the sharer)", () => {
  for (const kind of ["redirect-browser", "redirect-node"] as const) {
    it(`is refused with a reason that says links can't include it (${kind})`, async () => {
      const calls: Call[] = [];
      expect(await downloadBrainAddress(address(OTHER), server(kind, calls))).toEqual({ ok: false, error: ADDRESS_REDIRECTS });
      // Never followed: every request went to the address the sharer typed (or its io.json).
      expect(calls.every((c) => c.url === OTHER || c.url === "https://files.example/brains/io.json")).toBe(true);
      expect(calls.filter((c) => c.url === OTHER).map((c) => c.redirect)).toEqual(["error", "manual"]);
    });
  }

  it("the message is plain, and says what to do", () => {
    expect(ADDRESS_REDIRECTS).toContain("links can't include it");
    expect(ADDRESS_REDIRECTS).toContain("Hugging Face");
    expect(ADDRESS_REDIRECTS).not.toMatch(/redirect|CORS|HTTP|3\d\d/i);
  });

  it("Hugging Face's own redirect to its file servers is still fine", async () => {
    const calls: Call[] = [];
    expect((await downloadBrainAddress(address(HF), server("redirect-browser", calls))).ok).toBe(true);
    expect(calls.filter((c) => !c.url.endsWith("io.json")).map((c) => c.redirect)).toEqual(["follow"]);
  });
});

describe("a redirect when a link's brain is downloaded (the receiver)", () => {
  for (const kind of ["redirect-browser", "redirect-node"] as const) {
    it(`names the real cause, not the connection (${kind})`, async () => {
      const calls: Call[] = [];
      const cancelled: string[] = [];
      expect(await fetchPolicyWeights(policy(OTHER), server(kind, calls, cancelled))).toEqual({ ok: false, error: REDIRECT_REFUSED });
      expect(calls).toEqual([
        { url: OTHER, redirect: "error" },
        { url: OTHER, redirect: "manual" },
      ]);
      // Node's 302 has a body: it's dropped, not read.
      if (kind === "redirect-node") expect(cancelled).toEqual([OTHER]);
    });
  }

  it("the message doesn't blame the connection, and passes the verdict filters unchanged", () => {
    expect(REDIRECT_REFUSED).not.toMatch(/connection|try again/i);
    expect(REDIRECT_REFUSED).toContain("Ask whoever shared the recipe for a new link");
    expect(ownReason(REDIRECT_REFUSED)).toBe(REDIRECT_REFUSED);
    expect(watchReason(REDIRECT_REFUSED)).toBe(REDIRECT_REFUSED);
    expect(watchReason(`${REDIRECT_REFUSED} Verified on this device.`)).not.toContain("Verified");
  });

  it("a real network failure still says to check the connection", async () => {
    const calls: Call[] = [];
    expect(await fetchPolicyWeights(policy(OTHER), server("network", calls))).toEqual({ ok: false, error: DOWNLOAD_FAILED });
    expect(calls.map((c) => c.redirect)).toEqual(["error", "manual"]);
  });

  it("a failure that clears up on the second ask isn't called a redirect (and that answer isn't read)", async () => {
    const cancelled: string[] = [];
    expect(await fetchPolicyWeights(policy(OTHER), server("ok-after-network", [], cancelled))).toEqual({ ok: false, error: DOWNLOAD_FAILED });
    expect(cancelled).toEqual([OTHER]);
  });

  it("a cancelled download isn't asked again", async () => {
    const calls: Call[] = [];
    const stop = new AbortController();
    stop.abort();
    expect(await fetchPolicyWeights(policy(OTHER), server("network", calls), stop.signal)).toEqual({ ok: false, error: DOWNLOAD_CANCELLED });
    expect(calls.map((c) => c.redirect)).toEqual(["error"]);
  });

  it("Hugging Face failures aren't asked again either (they follow, so a failure is the network)", async () => {
    const calls: Call[] = [];
    expect(await fetchPolicyWeights(policy(HF), server("network", calls))).toEqual({ ok: false, error: DOWNLOAD_FAILED });
    expect(calls.map((c) => c.redirect)).toEqual(["follow"]);
  });
});
