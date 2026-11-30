/**
 * SimLoop standby (#147): while waiting for something to watch, physics
 * doesn't advance and no backlog builds up, but frames are still drawn
 * (the camera can move), and it isn't the person's pause.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SimLoop } from "../../src/app/loop";
import type { Sim } from "../../src/physics/engine";

function fakeSim(timestep: number) {
  let steps = 0;
  const sim = { timestep, step: () => void steps++ } as unknown as Sim;
  return { sim, steps: () => steps };
}

function manualFrames() {
  let cb: FrameRequestCallback | null = null;
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => {
    cb = f;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  return (now: number) => cb!(now);
}

afterEach(() => vi.unstubAllGlobals());

describe("SimLoop standby", () => {
  it("doesn't step while on standby, keeps drawing, and resumes without a burst of owed steps", () => {
    const frame = manualFrames();
    const { sim, steps } = fakeSim(0.002);
    vi.spyOn(performance, "now").mockReturnValue(0);
    let drawn = 0;
    let before = 0;
    const loop = new SimLoop(sim, () => void before++, () => void drawn++);
    loop.standby = true;
    loop.start();
    for (let t = 16; t <= 2000; t += 16) frame(t);
    expect(steps()).toBe(0);
    expect(before).toBe(0);
    expect(drawn).toBe(125);
    expect(loop.paused).toBe(false);
    loop.pump();
    expect(steps()).toBe(0);
    // Released: only the next frame's worth of steps (16 ms ≈ 8), not 2 s of backlog.
    loop.standby = false;
    frame(2016);
    expect(steps()).toBeGreaterThanOrEqual(7);
    expect(steps()).toBeLessThanOrEqual(8);
    loop.stop();
  });
});
