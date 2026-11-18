/**
 * The one way a brain (policy weights) file gets read: size first, then a
 * check that it isn't a pickle, then the parser for its format. Never
 * throws; every refusal is a plain-language sentence. Pure: no DOM, no
 * Three.js (the page calls this inside a worker, src/policy/parseWorker.ts).
 */
import type { WeightFormat } from "../share/link";
import { POLICY_LIMITS, TOO_BIG } from "./limits";
import { readOnnx } from "./onnx";
import { readSafetensors, type LoadResult } from "./safetensors";

export type { LoadResult };

export const PICKLE_REFUSED =
  "This brain file is a Python \"pickle\" (.pt, .pth, .pkl), a kind of file that can run hidden code when it's opened, so we won't open it. Ask its maker for a .safetensors or .onnx version.";
export const NOT_A_POLICY = "We can't read this file as a robot brain. We read .safetensors and .onnx files.";

/** File names that are pickles (or PyTorch archives of pickles). */
export const isPickleName = (name: string): boolean => /\.(pt|pth|pkl|pickle|ckpt|bin|joblib)$/i.test(name.split(/[?#]/)[0]!);

/**
 * Bytes that look like a pickle or a PyTorch archive: pickle protocol 2+
 * starts with 0x80 then the protocol number; `torch.save` writes a zip
 * ("PK\x03\x04") holding a pickle; protocol 0/1 pickles start with an
 * opcode such as "(" or "}" followed by more opcodes, and end with ".".
 */
export function looksLikePickle(bytes: Uint8Array): boolean {
  if (bytes.length >= 2 && bytes[0] === 0x80 && bytes[1]! >= 1 && bytes[1]! <= 5) return true;
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return true;
  if (bytes.length >= 2 && (bytes[0] === 0x28 || bytes[0] === 0x7d || bytes[0] === 0x5d) && bytes[bytes.length - 1] === 0x2e) return true;
  return false;
}

/** The format a file's bytes look like, or null. */
export function sniffFormat(bytes: Uint8Array): WeightFormat | null {
  // safetensors: u64 LE header length, then "{".
  if (bytes.length >= 9 && bytes[4] === 0 && bytes[5] === 0 && bytes[6] === 0 && bytes[7] === 0 && bytes[8] === 0x7b) return "safetensors";
  // ONNX ModelProto starts with field 1 (ir_version, varint): key byte 0x08.
  if (bytes.length >= 2 && bytes[0] === 0x08) return "onnx";
  return null;
}

/**
 * Read a brain file. `format` is what the recipe says it is; the bytes must
 * agree. `name` (a file name or URL) is only used to spot pickles early.
 */
export function loadPolicyWeights(bytes: Uint8Array, format: WeightFormat, name = ""): LoadResult {
  if (bytes.length > POLICY_LIMITS.maxFileBytes) return { ok: false, error: TOO_BIG };
  if (isPickleName(name)) return { ok: false, error: PICKLE_REFUSED };
  // We never unpickle anything: a file that isn't safetensors or ONNX is
  // refused either way. Spotting a pickle only picks the clearer message.
  // (Sniff first: a safetensors header length can start with byte 0x80.)
  const seen = sniffFormat(bytes);
  if (seen === null) return { ok: false, error: looksLikePickle(bytes) ? PICKLE_REFUSED : NOT_A_POLICY };
  if (seen !== format) return { ok: false, error: `This brain file is ${seen === "onnx" ? "an ONNX" : "a safetensors"} file, but the recipe says it's ${format === "onnx" ? "ONNX" : "safetensors"}.` };
  return format === "onnx" ? readOnnx(bytes) : readSafetensors(bytes);
}
