/**
 * #257: frames can come quickly (every 33–50 ms) while the browser's own work
 * after each drawn frame still keeps messages waiting ~57 ms, so a held
 * program got one control tick per frame and ran at half speed. SimLoop now
 * also times a message posted right after each drawn frame, and treats a
 * wait over SLOW_MESSAGE_MS as slow drawing.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChannelProbe, MAX_RENDER_GAP_MS, SLOW_MESSAGE_MS, SimLoop, messagesStarved, type MessageDelayProbe } from "../../src/app/loop";
import type { Sim } from "../../src/physics/engine";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A probe whose measured wait the test sets; counts pings. */
class FakeProbe implements MessageDelayProbe {
  pings = 0;
  constructor(public delayMs: number) {}
  ping(): void {
    this.pings++;
  }
}

/**
 * A device whose frames come every `frameMs` whether drawn or not (drawing
 * looks cheap by frame timing), with a program that answers between frames
 * only when the frame wasn't drawn or `answerAfterDraw` is set: a drawn frame
 * keeps the main thread busy until the next one.
 */
function device(probe: MessageDelayProbe, frameMs: number, answerAfterDraw: boolean) {
  let cb: FrameRequestCallback | null = null;
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => {
    cb = f;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(performance, "now").mockReturnValue(0);
  let steps = 0;
  let drew = false;
  let waiting = false;
  const sim = { timestep: 0.002, step: () => void steps++ } as unknown as Sim;
  // Lockstep like src/control/controller.ts: every 10 steps (1/50 s) wait for an answer.
  let toTick = 0;
  const hold = () => {
    if (waiting) return false;
    if (toTick === 0) {
      waiting = true;
      return false;
    }
    toTick--;
    return true;
  };
  const loop = new SimLoop(sim, hold, () => void (drew = true), probe);
  loop.start();
  let now = 0;
  let frames = 0;
  let drawn = 0;
  return {
    loop,
    steps: () => steps,
    frames: () => frames,
    drawn: () => drawn,
    run(ms: number) {
      const end = now + ms;
      while (now < end) {
        now += frameMs;
        drew = false;
        cb!(now);
        frames++;
        if (drew) drawn++;
        // Between frames: a free main thread handles many round trips (the
        // worker answers at once); a busy one handles none.
        if (!drew || answerAfterDraw) {
          for (let i = 0; i < 50 && waiting; i++) {
            waiting = false;
            toTick = 10;
            loop.pump();
          }
        }
      }
    },
  };
}

describe("SimLoop: messages that wait after drawing count as slow drawing (#257)", () => {
  it("skips drawing while held and behind when messages wait too long, and keeps real time", () => {
    const probe = new FakeProbe(57);
    const d = device(probe, 40, false);
    d.run(3000);
    // ~Real time: 3 s of 2 ms steps is 1500 (allow the start-up frames).
    expect(d.steps()).toBeGreaterThan(1500 * 0.8);
    // Still draws at least every MAX_RENDER_GAP_MS (+ a frame's slack).
    expect(d.drawn()).toBeGreaterThanOrEqual(Math.floor(3000 / (MAX_RENDER_GAP_MS + 40)));
    expect(d.drawn()).toBeLessThan(d.frames());
  });

  it("without the probe's signal the same device runs far below real time (the bug)", () => {
    const probe = new FakeProbe(0);
    const d = device(probe, 40, false);
    d.run(3000);
    expect(d.drawn()).toBe(d.frames()); // frames look quick, so every one is drawn
    expect(d.steps()).toBeLessThan(1500 * 0.6); // one tick (10 steps) per 40 ms frame
  });

  it("draws every frame when messages don't wait, even if the program is slow", () => {
    const probe = new FakeProbe(1);
    const d = device(probe, 16, false);
    d.run(1000);
    expect(d.drawn()).toBe(d.frames());
  });

  it("draws every frame when nothing is behind, however long messages wait", () => {
    const probe = new FakeProbe(SLOW_MESSAGE_MS * 5);
    const d = device(probe, 16, true); // answers between every frame: never behind
    d.run(1000);
    expect(d.drawn()).toBe(d.frames());
    expect(d.steps()).toBeGreaterThan(500 * 0.9);
  });

  it("keeps drawing on a 30 fps phone whose messages wait less than most of a frame", () => {
    // A slow program on a decent phone: skipping frames wouldn't help, so don't.
    const probe = new FakeProbe(22);
    const d = device(probe, 33, false);
    d.run(2000);
    expect(d.drawn()).toBe(d.frames());
  });

  it("draws every frame on standby, whatever the probe says", () => {
    const probe = new FakeProbe(500);
    const d = device(probe, 40, false);
    d.loop.standby = true;
    d.run(1000);
    expect(d.drawn()).toBe(d.frames());
  });

  it("measures only after drawn frames", () => {
    const probe = new FakeProbe(57);
    const d = device(probe, 40, false);
    d.run(3000);
    expect(probe.pings).toBe(d.drawn());
  });

  it("draws every frame while paused, whatever the probe says", () => {
    const probe = new FakeProbe(500);
    const d = device(probe, 40, false);
    d.loop.paused = true;
    d.run(1000);
    expect(d.drawn()).toBe(d.frames());
  });
});

describe("messagesStarved", () => {
  it("needs a wait that is both long and most of the frame", () => {
    expect(messagesStarved(57, 40)).toBe(true); // #257's machine
    expect(messagesStarved(57, 50)).toBe(true);
    expect(messagesStarved(22, 33)).toBe(false); // most of a 30 fps frame is still free
    expect(messagesStarved(15, 16)).toBe(false); // under SLOW_MESSAGE_MS: never
    expect(messagesStarved(SLOW_MESSAGE_MS, 1)).toBe(false);
    expect(messagesStarved(0, 0)).toBe(false);
  });
});

/** Wait until the probe's message has been handled (or give up after 2 s). */
async function settled(probe: ChannelProbe): Promise<void> {
  const until = Date.now() + 2000;
  while (probe.waiting && Date.now() < until) await new Promise((r) => setTimeout(r, 5));
  expect(probe.waiting).toBe(false);
}

function busy(ms: number): void {
  const until = performance.now() + ms;
  while (performance.now() < until) {
    // keep the thread busy, as drawing would
  }
}

describe("ChannelProbe", () => {
  it("times how long a message waits behind busy work, ignoring one spike", async () => {
    const probe = new ChannelProbe();
    try {
      expect(probe.delayMs).toBe(0);
      probe.ping();
      busy(40);
      await settled(probe);
      expect(probe.delayMs).toBe(0); // one slow sample alone doesn't count
      probe.ping();
      busy(40);
      await settled(probe);
      expect(probe.delayMs).toBeGreaterThanOrEqual(35); // two in a row do
      probe.ping();
      await settled(probe);
      probe.ping();
      await settled(probe);
      expect(probe.delayMs).toBeLessThan(35); // a free thread answers sooner
    } finally {
      probe.close();
    }
  });

  it("ignores a ping while one is already waiting", async () => {
    const probe = new ChannelProbe();
    try {
      for (let i = 0; i < 2; i++) {
        probe.ping();
        busy(30);
        probe.ping(); // must not restart the clock
        await settled(probe);
      }
      expect(probe.delayMs).toBeGreaterThanOrEqual(25);
    } finally {
      probe.close();
    }
  });
});
