/**
 * Critic #60: a shared brain file's website is named before anything is
 * sent there, and only Hugging Face is downloaded from without asking.
 */
import { describe, expect, it } from "vitest";
import { askBrainHost, brainHost, fetchPolicyWeights, gettingBrainFrom, HUGGING_FACE_HOSTS, isKnownBrainHost, notDownloaded, type FetchLike } from "../../src/policy/fetch";
import { sha256Hex } from "../../src/share/hash";
import type { PolicyRef } from "../../src/share/link";

const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567/model.safetensors";

describe("brainHost", () => {
  it("names the website a brain file would come from", () => {
    expect(brainHost(HF)).toBe("huggingface.co");
    expect(brainHost("https://tracker.example/p/recipient-42/model.safetensors")).toBe("tracker.example");
    expect(brainHost("https://Files.Example.ORG./brains/a.onnx")).toBe("files.example.org");
    expect(brainHost("https://cdn.example:8443/a.onnx")).toBe("cdn.example");
  });

  it("shows international names in their xn-- form, so a look-alike can't pass for Hugging Face", () => {
    // Cyrillic "а" in place of the Latin "a".
    const host = brainHost("https://huggingfаce.co/x/y/resolve/0123456789abcdef0123456789abcdef01234567/m.safetensors");
    expect(host).not.toBeNull();
    expect(host!.startsWith("xn--")).toBe(true);
    expect(isKnownBrainHost(host!)).toBe(false);
  });

  it("is null when the address would be refused anyway (nothing is sent, nothing to ask)", () => {
    expect(brainHost("http://huggingface.co/a.safetensors")).toBeNull();
    expect(brainHost("https://192.168.1.5/a.safetensors")).toBeNull();
    expect(brainHost("https://user:pw@example.com/a.safetensors")).toBeNull();
    expect(brainHost("https://example.com/model.pkl")).toBeNull();
    expect(brainHost("not a url")).toBeNull();
  });
});

describe("isKnownBrainHost", () => {
  it("knows Hugging Face's own names only", () => {
    for (const h of HUGGING_FACE_HOSTS) expect(isKnownBrainHost(h)).toBe(true);
    for (const h of ["tracker.example", "huggingface.co.evil.test", "evilhuggingface.co", "cdn-lfs.huggingface.co.example", "github.com"]) {
      expect(isKnownBrainHost(h)).toBe(false);
    }
  });

  it("gets a known host from a real address, trailing dot and case included", () => {
    expect(isKnownBrainHost(brainHost(HF.replace("huggingface.co", "HuggingFace.co."))!)).toBe(true);
    expect(isKnownBrainHost(brainHost(HF.replace("huggingface.co", "hf.co"))!)).toBe(true);
  });
});

describe("the words", () => {
  it("name the website in the question, the progress line and the refusal", () => {
    const q = askBrainHost("tracker.example");
    expect(q).toContain("tracker.example");
    expect(q).toMatch(/Download it\?$/);
    expect(q).toContain("opened this recipe");
    expect(gettingBrainFrom("huggingface.co")).toBe("Getting the robot's brain file from huggingface.co and checking its fingerprint…");
    expect(gettingBrainFrom(null)).toBe("Getting the robot's brain file and checking its fingerprint…");
    expect(notDownloaded("tracker.example")).toBe("Didn't download the brain file, so nothing was sent to tracker.example.");
  });
});

describe("redirects (#60)", () => {
  /** A fake fetch that records the redirect mode it was asked for and serves `bytes`. */
  const fake = (bytes: Uint8Array, modes: string[]): FetchLike => async (_url, init) => {
    modes.push(init.redirect);
    return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => bytes.slice().buffer };
  };
  const bytes = new TextEncoder().encode("weights");
  const policy = (url: string) => ({ weights: { url, sha256: sha256Hex(bytes), format: "safetensors" as const } }) as unknown as PolicyRef;

  it("only Hugging Face may send the download on to another server", async () => {
    const modes: string[] = [];
    expect((await fetchPolicyWeights(policy(HF), fake(bytes, modes))).ok).toBe(true);
    expect((await fetchPolicyWeights(policy("https://tracker.example/m.safetensors"), fake(bytes, modes))).ok).toBe(true);
    expect(modes).toEqual(["follow", "error"]);
  });
});
