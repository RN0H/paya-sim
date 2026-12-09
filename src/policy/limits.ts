/**
 * Size and shape limits for policy files, checked before anything is parsed
 * (file size, header size) and while parsing (parameters, layers, widths),
 * so an oversized or hostile file can't make a phone run out of memory.
 * Pure.
 */
export const POLICY_LIMITS = {
  /** Largest weights file, in bytes (a 1M-parameter float32 MLP is ~4 MB). */
  maxFileBytes: 8 * 1024 * 1024,
  /** Largest safetensors JSON header, in bytes. */
  maxHeaderBytes: 256 * 1024,
  /** Most weights and biases in total. */
  maxParameters: 1_000_000,
  /** Most dense layers. */
  maxLayers: 12,
  /** Widest layer (inputs or outputs). */
  maxWidth: 2048,
  /** Most tensors / graph nodes a file may list (parsed or not). */
  maxEntries: 512,
} as const;

const mb = (n: number) => `${Math.round((n / (1024 * 1024)) * 10) / 10} MB`;

export const TOO_BIG = `This brain file is too big: the most we run is ${mb(POLICY_LIMITS.maxFileBytes)}.`;
export const TOO_MANY_PARAMETERS = `This brain is too big to run on a phone: the most we run is ${POLICY_LIMITS.maxParameters.toLocaleString("en-US")} numbers (weights).`;
export const TOO_MANY_LAYERS = `This brain has too many layers: the most we run is ${POLICY_LIMITS.maxLayers}.`;
export const TOO_WIDE = `This brain has a layer that's too wide: the most we run is ${POLICY_LIMITS.maxWidth} numbers per layer.`;
export const TOO_MANY_ENTRIES = `This brain file lists too many parts: the most we read is ${POLICY_LIMITS.maxEntries}.`;

/** How long parsing may take before we give up (a phone reading an 8 MB file takes well under a second). Used by ./parse.ts. */
export const PARSE_TIMEOUT_MS = 20_000;
export const PARSE_TIMEOUT = `Reading this brain file took longer than ${PARSE_TIMEOUT_MS / 1000} seconds, so we stopped.`;
export const WORKER_FAILED = "We couldn't read this brain file (the reader stopped unexpectedly).";

/** How long a whole "Check it on this device" may take before it counts as "didn't finish" (a phone runs the 8-lap claim in well under a minute). Used by ./check.ts. */
export const CHECK_TIMEOUT_MS = 5 * 60_000;
