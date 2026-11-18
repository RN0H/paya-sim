/** Shared by the A4 golden data generator and its tests. */

/** The golden rollout: Sensor bot on the line track, these seeds, this long. */
export const ROLLOUT = { template: "sensor-bot", env: "line", seeds: [0, 1, 2], seconds: 4 } as const;

/** A float64's exact bit pattern as 16 hex digits (big-endian), so goldens compare bit-for-bit. */
export function bits(x: number): string {
  const v = new DataView(new ArrayBuffer(8));
  v.setFloat64(0, x);
  return v.getBigUint64(0).toString(16).padStart(16, "0");
}
