/**
 * A minimal protocol buffers reader and writer: just enough to read (and,
 * for fixtures, write) the ONNX messages an MLP needs. Reading is bounded:
 * every length is checked against the bytes that are actually there, and
 * nesting depth is limited by the callers (ONNX messages are shallow).
 * Pure.
 */

export const WIRE_VARINT = 0;
export const WIRE_I64 = 1;
export const WIRE_LEN = 2;
export const WIRE_I32 = 5;

export class ProtoError extends Error {}

export interface Field {
  field: number;
  wire: number;
  /** Varint value (exact up to 2^53; larger values are rejected). */
  int: number;
  /** Bytes of a length-delimited or fixed-width field. */
  bytes: Uint8Array;
}

/** Iterate the fields of one message. Throws ProtoError on malformed input. */
export function* fields(buf: Uint8Array): Generator<Field> {
  let at = 0;
  const varint = (): number => {
    let result = 0;
    let scale = 1;
    for (let i = 0; i < 10; i++) {
      if (at >= buf.length) throw new ProtoError("truncated varint");
      const b = buf[at++]!;
      result += (b & 0x7f) * scale;
      if (!(b & 0x80)) {
        if (!Number.isSafeInteger(result)) throw new ProtoError("varint too large");
        return result;
      }
      scale *= 128;
    }
    throw new ProtoError("varint too long");
  };
  const take = (n: number): Uint8Array => {
    if (n < 0 || at + n > buf.length) throw new ProtoError("truncated field");
    const out = buf.subarray(at, at + n);
    at += n;
    return out;
  };
  while (at < buf.length) {
    const key = varint();
    const field = Math.floor(key / 8);
    const wire = key % 8;
    if (field === 0) throw new ProtoError("field number 0");
    switch (wire) {
      case WIRE_VARINT:
        yield { field, wire, int: varint(), bytes: new Uint8Array(0) };
        break;
      case WIRE_I64:
        yield { field, wire, int: 0, bytes: take(8) };
        break;
      case WIRE_LEN:
        yield { field, wire, int: 0, bytes: take(varint()) };
        break;
      case WIRE_I32:
        yield { field, wire, int: 0, bytes: take(4) };
        break;
      default:
        throw new ProtoError(`unsupported wire type ${wire}`);
    }
  }
}

/**
 * Varint ints64 as JS numbers: negative int64 values come as 10-byte
 * varints, which exceed 2^53 and are rejected, so only non-negative values
 * are representable (all ONNX dims and attributes an MLP needs are).
 */
export function packedVarints(f: Field): number[] {
  if (f.wire === WIRE_VARINT) return [f.int];
  if (f.wire !== WIRE_LEN) throw new ProtoError("bad packed field");
  const out: number[] = [];
  let at = 0;
  const buf = f.bytes;
  while (at < buf.length) {
    let result = 0;
    let scale = 1;
    for (let i = 0; ; i++) {
      if (i >= 10 || at >= buf.length) throw new ProtoError("bad packed varint");
      const b = buf[at++]!;
      result += (b & 0x7f) * scale;
      if (!(b & 0x80)) break;
      scale *= 128;
    }
    if (!Number.isSafeInteger(result)) throw new ProtoError("varint too large");
    out.push(result);
  }
  return out;
}

const decoder = new TextDecoder("utf-8", { fatal: true });
export const text = (f: Field): string => {
  if (f.wire !== WIRE_LEN) throw new ProtoError("expected a string");
  return decoder.decode(f.bytes);
};

// ---- writing (fixtures and tests) -------------------------------------------------------

export class ProtoWriter {
  private parts: number[] = [];

  private varint(n: number): void {
    if (!Number.isSafeInteger(n) || n < 0) throw new Error("ProtoWriter: varint must be a non-negative safe integer");
    while (n >= 128) {
      this.parts.push((n % 128) | 0x80);
      n = Math.floor(n / 128);
    }
    this.parts.push(n);
  }

  int(field: number, n: number): this {
    this.varint(field * 8 + WIRE_VARINT);
    this.varint(n);
    return this;
  }

  bytes(field: number, b: Uint8Array): this {
    this.varint(field * 8 + WIRE_LEN);
    this.varint(b.length);
    for (const x of b) this.parts.push(x);
    return this;
  }

  string(field: number, s: string): this {
    return this.bytes(field, new TextEncoder().encode(s));
  }

  message(field: number, m: ProtoWriter): this {
    return this.bytes(field, m.finish());
  }

  float(field: number, x: number): this {
    this.varint(field * 8 + WIRE_I32);
    const b = new Uint8Array(4);
    new DataView(b.buffer).setFloat32(0, x, true);
    for (const v of b) this.parts.push(v);
    return this;
  }

  finish(): Uint8Array {
    return Uint8Array.from(this.parts);
  }
}
