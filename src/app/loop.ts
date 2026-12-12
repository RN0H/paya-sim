/**
 * Fixed-timestep simulation loop decoupled from render rate.
 * Physics advances in model.opt.timestep increments to keep results
 * deterministic; rendering happens once per animation frame.
 */
import type { Sim } from "../physics/engine";

// Let physics catch up on slow frames (low-end devices render at ~5-10 fps),
// but cap it so a backgrounded tab doesn't trigger a huge burst of steps.
const MAX_FRAME_SECONDS = 0.25;
// Hard cap on physics steps per frame. A user model with a tiny timestep
// (e.g. 0.0001 s) would otherwise need thousands of steps per frame and could
// lock the tab on a slow device; past the cap it simply runs slower than real time.
export const MAX_STEPS_PER_FRAME = 1000;
// While a controller program holds physics (lockstep, see src/control/), each
// control tick needs a message round trip to its worker, and a message can
// only be handled between frames. On a device that spends a whole frame
// rendering (software GL: ~150 ms), that's one tick per frame, i.e. ~20% of
// real time. So when physics is held and has fallen behind, skip drawing for
// a while to leave the main thread free for the round trips. Only when
// drawing is what's slow, though: if the program itself is slow (the worker
// is the bottleneck), skipping frames wouldn't help.
/** Backlog (s) past which a held frame skips drawing. Fast devices never get this far behind. */
export const BEHIND_SECONDS = 0.05;
/** But draw at least this often (ms), so the view never freezes. */
export const MAX_RENDER_GAP_MS = 250;
/** If the frame after a drawn one comes later than this (ms), drawing is slow. */
export const SLOW_RENDER_MS = 50;
// Frames can come quickly and still leave no room for messages: the browser's
// own work after our callback (compositing a software-GL canvas, say) can
// keep the main thread busy until the next frame. Seen on a 2-CPU machine
// with SwiftShader (#257): frames every 33-50 ms, yet a message posted after
// a drawn frame waited ~57 ms, so a program got one tick per frame and ran at
// half speed. So the loop also measures that directly: right after each drawn
// frame it posts itself a message and times how long it waits. Drawing
// counts as slow when that wait fills most of the frame (little main-thread
// time is left for round trips), and is long in absolute terms too.
/** A message wait (ms) after a drawn frame below this never counts as slow drawing. */
export const SLOW_MESSAGE_MS = 20;
/** ...and it must also be at least this share of the time to the next frame. */
export const SLOW_MESSAGE_SHARE = 0.75;

/** Whether messages wait so long after drawing that drawing is what's slow. */
export function messagesStarved(delayMs: number, frameMs: number): boolean {
  return delayMs > SLOW_MESSAGE_MS && delayMs >= SLOW_MESSAGE_SHARE * frameMs;
}

/**
 * Measures how long a message posted to this thread waits before it's
 * handled. One measurement at a time.
 */
export interface MessageDelayProbe {
  /** Start a measurement (ignored while one is already waiting). */
  ping(): void;
  /**
   * The shorter of the last two measured waits (ms), so one spike (garbage
   * collection, say) doesn't count; 0 before the first.
   */
  readonly delayMs: number;
}

/** A probe that posts itself a message through a MessageChannel. */
export class ChannelProbe implements MessageDelayProbe {
  private last = [0, 0];
  private sentAt = -1;
  private readonly channel: MessageChannel | null;

  constructor() {
    this.channel = typeof MessageChannel === "function" ? new MessageChannel() : null;
    if (!this.channel) return;
    this.channel.port1.onmessage = () => {
      if (this.sentAt < 0) return;
      this.last = [this.last[1]!, performance.now() - this.sentAt];
      this.sentAt = -1;
    };
  }

  get delayMs(): number {
    return Math.min(this.last[0]!, this.last[1]!);
  }

  /** A measurement is waiting. */
  get waiting(): boolean {
    return this.sentAt >= 0;
  }

  ping(): void {
    if (!this.channel || this.sentAt >= 0) return;
    this.sentAt = performance.now();
    this.channel.port2.postMessage(0);
  }

  /** Close the channel (so a test process can exit). */
  close(): void {
    if (!this.channel) return;
    this.channel.port1.onmessage = null;
    this.channel.port1.close();
    this.channel.port2.close();
  }
}

export interface LoopStats {
  fps: number;
  /** Simulated seconds per wall-clock second (1.0 = real time). */
  realtimeFactor: number;
}

export class SimLoop {
  paused = false;
  /**
   * Waiting for something to watch (#147: a recipe's humanoid stands still
   * until its brain starts). Physics doesn't advance and no backlog builds
   * up, as when paused, but it isn't the person's pause: the Pause button
   * and the "running slow" note ignore it. Drawing carries on.
   */
  standby = false;
  readonly stats: LoopStats = { fps: 0, realtimeFactor: 0 };
  private accum = 0;
  private last = 0;
  private raf = 0;
  private frames = 0;
  private simTimeWindow = 0;
  private windowStart = 0;
  private lastRender = -Infinity;
  /**
   * How long the last drawn frame took (ms): the time to the next animation
   * frame, since much of the cost (e.g. software GL) lands after our callback.
   */
  private renderMs = 0;
  private drewLast = false;
  /** The last run() stopped because beforeStep held physics. */
  private held = false;

  /**
   * @param beforeStep called before every physics step. Returning `false`
   *   holds physics (e.g. while a controller program computes its next
   *   command); call `pump()` to continue once it's ready.
   * @param probe measures how long messages wait after a drawn frame (see
   *   SLOW_MESSAGE_MS). Made on `start()` if not given; tests pass a fake.
   */
  constructor(
    private sim: Sim,
    private readonly beforeStep: (sim: Sim) => boolean | void,
    private readonly onFrame: (sim: Sim) => void,
    private probe: MessageDelayProbe | null = null,
  ) {}

  setSim(sim: Sim): void {
    this.sim = sim;
    this.accum = 0;
  }

  start(): void {
    const probe = (this.probe ??= new ChannelProbe());
    this.last = performance.now();
    this.windowStart = this.last;
    const tick = (now: number) => {
      const dt = Math.min((now - this.last) / 1000, MAX_FRAME_SECONDS);
      this.last = now;
      if (!this.paused && !this.standby) {
        // While held, don't pile up more than one frame's worth of backlog.
        this.accum = Math.min(this.accum + dt, MAX_FRAME_SECONDS);
        this.run();
      }
      if (this.drewLast) this.renderMs = now - this.lastRender;
      // Measured only after drawn frames, so skipping doesn't hide the cost of drawing.
      const slowDrawing = this.renderMs > SLOW_RENDER_MS || messagesStarved(probe.delayMs, this.renderMs);
      const behind = !this.paused && !this.standby && this.held && this.accum > BEHIND_SECONDS && slowDrawing;
      if (!behind || now - this.lastRender >= MAX_RENDER_GAP_MS) {
        this.onFrame(this.sim);
        probe.ping();
        this.drewLast = true;
        this.lastRender = now;
        this.frames++; // fps counts frames drawn
      } else {
        this.drewLast = false;
      }
      const elapsed = (now - this.windowStart) / 1000;
      if (elapsed >= 0.5) {
        this.stats.fps = this.frames / elapsed;
        this.stats.realtimeFactor = this.simTimeWindow / elapsed;
        this.frames = 0;
        this.simTimeWindow = 0;
        this.windowStart = now;
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** Run the physics steps owed since the last frame (after a hold in `beforeStep`). */
  pump(): void {
    if (!this.paused && !this.standby) this.run();
  }

  private run(): void {
    const h = this.sim.timestep;
    let steps = 0;
    this.held = false;
    while (this.accum >= h && steps < MAX_STEPS_PER_FRAME) {
      if (this.beforeStep(this.sim) === false) {
        this.held = true;
        return; // held: keep the backlog
      }
      this.sim.step();
      this.accum -= h;
      this.simTimeWindow += h;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accum = 0; // drop the backlog
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    if (this.probe instanceof ChannelProbe) {
      this.probe.close();
      this.probe = null; // the next start() makes a fresh one
    }
  }
}
