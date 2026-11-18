/**
 * A tiny zip writer and a careful zip reader, for `.mjz` model archives
 * (MuJoCo's zip container: a model XML plus the files it refers to).
 *
 * - `writeZip()` stores files uncompressed, with fixed timestamps, so the same
 *   files always give the same bytes (determinism) and no compressor is needed.
 * - `readZip()` reads archives made elsewhere (stored or deflated). It treats
 *   the archive as untrusted: limits on entry count and total size are checked
 *   before inflating, inflation stops at the declared size, CRCs are checked,
 *   and names that could escape a folder (`..`, absolute paths, backslashes)
 *   are refused. Encrypted, split and zip64 archives are refused.
 *
 * Pure: no DOM, no Three.js. Inflating uses `DecompressionStream("deflate-raw")`
 * (browsers since 2023, Node 21.2+); without it, deflated archives are refused
 * with a plain reason and stored ones still open.
 */

export type ZipChecked<T> = { ok: true; value: T } | { ok: false; reasons: string[] };

export interface ZipEntry {
  /** Path inside the archive, with `/` separators. */
  name: string;
  data: Uint8Array;
}

export interface ZipLimits {
  /** Most entries (files and folders) the archive may list. */
  maxEntries: number;
  /** Most bytes all files may hold once unpacked. */
  maxTotalBytes: number;
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = { maxEntries: 64, maxTotalBytes: 2_000_000 };

let crcTable: Uint32Array | null = null;

/** CRC-32 (IEEE), as zip uses. */
export function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** 1980-01-01 00:00 in DOS date/time: a fixed timestamp keeps archives byte-identical. */
const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1;
/** General-purpose flag 11: names are UTF-8. */
const UTF8_FLAG = 0x0800;

/** Make a zip with every file stored (not compressed). Same input, same bytes. */
export function writeZip(entries: readonly ZipEntry[]): Uint8Array {
  const enc = new TextEncoder();
  const names = entries.map((e) => enc.encode(e.name));
  const local = entries.reduce((n, e, i) => n + 30 + names[i]!.length + e.data.length, 0);
  const central = entries.reduce((n, _e, i) => n + 46 + names[i]!.length, 0);
  const out = new Uint8Array(local + central + 22);
  const view = new DataView(out.buffer);
  let at = 0;
  const offsets: number[] = [];
  const crcs = entries.map((e) => crc32(e.data));
  entries.forEach((e, i) => {
    const name = names[i]!;
    offsets.push(at);
    view.setUint32(at, 0x04034b50, true);
    view.setUint16(at + 4, 20, true); // version needed: 2.0
    view.setUint16(at + 6, UTF8_FLAG, true);
    view.setUint16(at + 8, 0, true); // stored
    view.setUint16(at + 10, DOS_TIME, true);
    view.setUint16(at + 12, DOS_DATE, true);
    view.setUint32(at + 14, crcs[i]!, true);
    view.setUint32(at + 18, e.data.length, true);
    view.setUint32(at + 22, e.data.length, true);
    view.setUint16(at + 26, name.length, true);
    view.setUint16(at + 28, 0, true);
    out.set(name, at + 30);
    out.set(e.data, at + 30 + name.length);
    at += 30 + name.length + e.data.length;
  });
  const cdStart = at;
  entries.forEach((e, i) => {
    const name = names[i]!;
    view.setUint32(at, 0x02014b50, true);
    view.setUint16(at + 4, 20, true); // made by: 2.0, MS-DOS attributes
    view.setUint16(at + 6, 20, true);
    view.setUint16(at + 8, UTF8_FLAG, true);
    view.setUint16(at + 10, 0, true);
    view.setUint16(at + 12, DOS_TIME, true);
    view.setUint16(at + 14, DOS_DATE, true);
    view.setUint32(at + 16, crcs[i]!, true);
    view.setUint32(at + 20, e.data.length, true);
    view.setUint32(at + 24, e.data.length, true);
    view.setUint16(at + 28, name.length, true);
    // extra, comment, disk, internal and external attributes: all zero
    view.setUint32(at + 42, offsets[i]!, true);
    out.set(name, at + 46);
    at += 46 + name.length;
  });
  view.setUint32(at, 0x06054b50, true);
  view.setUint16(at + 8, entries.length, true);
  view.setUint16(at + 10, entries.length, true);
  view.setUint32(at + 12, at - cdStart, true);
  view.setUint32(at + 16, cdStart, true);
  return out;
}

/** True when the bytes start like a zip archive. */
export function looksLikeZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** A name that stays inside the archive's folder, or null. */
export function safeEntryName(name: string): string | null {
  if (!name || name.length > 255) return null;
  if (name.includes("\\") || name.includes("\0") || name.startsWith("/") || /^[A-Za-z]:/.test(name)) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return null;
  const parts = name.split("/");
  if (parts.some((p) => p === ".." || p === ".")) return null;
  return name;
}

interface CentralEntry {
  name: string;
  method: number;
  flags: number;
  crc: number;
  compressed: number;
  size: number;
  offset: number;
}

/**
 * Read a zip archive (untrusted). Folders are skipped; every file comes back
 * with its full path. Never throws.
 */
export async function readZip(bytes: Uint8Array, limits: ZipLimits = DEFAULT_ZIP_LIMITS): Promise<ZipChecked<ZipEntry[]>> {
  const fail = (why: string): ZipChecked<never> => ({ ok: false, reasons: [`This archive can't be opened: ${why}`] });
  try {
    if (!looksLikeZip(bytes)) return fail("it isn't a zip file.");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // The end-of-central-directory record is in the last 22 + 65,535 bytes.
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) return fail("it's damaged (its table of contents is missing).");
    const disk = view.getUint16(eocd + 4, true);
    const cdDisk = view.getUint16(eocd + 6, true);
    const count = view.getUint16(eocd + 10, true);
    const cdSize = view.getUint32(eocd + 12, true);
    const cdStart = view.getUint32(eocd + 16, true);
    if (disk !== 0 || cdDisk !== 0) return fail("it's split into several parts.");
    if (count === 0xffff || cdStart === 0xffffffff) return fail("it uses the zip64 format, which is only needed for huge files.");
    if (count > limits.maxEntries) return fail(`it holds too many files (${count}; the limit is ${limits.maxEntries}).`);
    if (cdStart + cdSize > eocd) return fail("it's damaged (its table of contents is out of range).");

    const dec = new TextDecoder("utf-8", { fatal: true });
    const entries: CentralEntry[] = [];
    let at = cdStart;
    let total = 0;
    for (let i = 0; i < count; i++) {
      if (at + 46 > eocd || view.getUint32(at, true) !== 0x02014b50) return fail("it's damaged (a table entry is broken).");
      const flags = view.getUint16(at + 8, true);
      const method = view.getUint16(at + 10, true);
      const crc = view.getUint32(at + 16, true);
      const compressed = view.getUint32(at + 20, true);
      const size = view.getUint32(at + 24, true);
      const nameLen = view.getUint16(at + 28, true);
      const extraLen = view.getUint16(at + 30, true);
      const commentLen = view.getUint16(at + 32, true);
      const offset = view.getUint32(at + 42, true);
      if (at + 46 + nameLen > eocd) return fail("it's damaged (a file name is out of range).");
      let rawName: string;
      try {
        rawName = dec.decode(bytes.subarray(at + 46, at + 46 + nameLen));
      } catch {
        return fail("a file name in it isn't readable text.");
      }
      at += 46 + nameLen + extraLen + commentLen;
      if (rawName.endsWith("/")) {
        if (size !== 0) return fail(`the folder "${rawName.slice(0, 60)}" holds data.`);
        continue;
      }
      const name = safeEntryName(rawName);
      if (!name) return fail(`the file name "${rawName.slice(0, 60)}" could point outside the archive.`);
      if (flags & 0x0001) return fail("it's password-protected.");
      if (method !== 0 && method !== 8) return fail(`"${name}" is packed in a way we can't read (only plain zip compression is supported).`);
      if (compressed === 0xffffffff || size === 0xffffffff) return fail("it uses the zip64 format, which is only needed for huge files.");
      total += size;
      if (total > limits.maxTotalBytes) return fail(`it's too big once unpacked (the limit is ${(limits.maxTotalBytes / 1e6).toFixed(1)} MB).`);
      if (entries.some((e) => e.name === name)) return fail(`it holds "${name}" twice.`);
      entries.push({ name, method, flags, crc, compressed, size, offset });
    }

    const files: ZipEntry[] = [];
    for (const e of entries) {
      const h = e.offset;
      if (h + 30 > cdStart || view.getUint32(h, true) !== 0x04034b50) return fail(`it's damaged (can't find "${e.name}").`);
      const start = h + 30 + view.getUint16(h + 26, true) + view.getUint16(h + 28, true);
      if (start + e.compressed > cdStart) return fail(`it's damaged ("${e.name}" is cut short).`);
      const packed = bytes.subarray(start, start + e.compressed);
      let data: Uint8Array | null;
      if (e.method === 0) {
        if (e.compressed !== e.size) return fail(`it's damaged ("${e.name}" has the wrong size).`);
        data = packed;
      } else {
        const inflated = await inflateRaw(packed, e.size);
        if (inflated === undefined) return fail("this browser can't unpack compressed zip files.");
        data = inflated;
      }
      if (!data || data.length !== e.size) return fail(`it's damaged ("${e.name}" doesn't unpack to its stated size).`);
      if (crc32(data) !== e.crc) return fail(`it's damaged ("${e.name}" doesn't match its checksum).`);
      files.push({ name: e.name, data: Uint8Array.from(data) });
    }
    return { ok: true, value: files };
  } catch {
    return fail("it's damaged.");
  }
}

/**
 * Inflate raw deflate data, stopping as soon as it grows past `size` (so a
 * zip bomb can't use much memory). `undefined` when the platform can't
 * inflate; `null` when the data is broken or longer than `size`.
 */
/** Compressed bytes handed to the inflater at a time. */
const INFLATE_SLICE = 1024;

async function inflateRaw(packed: Uint8Array, size: number): Promise<Uint8Array | null | undefined> {
  if (typeof DecompressionStream === "undefined") return undefined;
  let stream: DecompressionStream;
  try {
    stream = new DecompressionStream("deflate-raw" as CompressionFormat);
  } catch {
    return undefined;
  }
  const out = new Uint8Array(size);
  let got = 0;
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  // Feed the input in small slices, each only once the stream wants more, so a
  // bomb (deflate packs ~1000:1) can't queue more than about a megabyte of
  // output ahead of the size check. Errors surface on the reader.
  let stopped = false;
  const feed = (async () => {
    try {
      for (let i = 0; i < packed.length && !stopped; i += INFLATE_SLICE) {
        await writer.ready;
        if (stopped) break;
        await writer.write(Uint8Array.from(packed.subarray(i, i + INFLATE_SLICE)));
      }
      if (!stopped) await writer.close();
    } catch {
      /* the reader sees the error */
    }
  })();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (got + value.length > size) {
        stopped = true;
        await reader.cancel().catch(() => undefined);
        await writer.abort().catch(() => undefined);
        return null;
      }
      out.set(value, got);
      got += value.length;
    }
  } catch {
    stopped = true;
    return null;
  }
  await feed;
  return got === size ? out : null;
}
