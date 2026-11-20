/**
 * The reaching arm's on-screen controls and readouts:
 *
 * - the Lift slider (a real `<input type="range">`, upright on the right
 *   edge where a thumb rests; keyboard and screen readers get it for free);
 * - a small tag beside the target: "18 cm up", or "Out of reach";
 * - a polite announcement when the aim goes out of reach.
 *
 * Markup lives in index.html (#lift, #reach-tag, #reach-live).
 */

/** "18 cm": a lift (m) in whole centimetres. */
export function liftWords(m: number): string {
  return `${Math.round(Math.max(0, m) * 100)} cm`;
}

/** The tag beside the target, or null when there's nothing to say (on the surface, in reach). */
export function tagWords(lift: number, outOfReach: boolean): string | null {
  if (outOfReach) return "Out of reach";
  return Math.round(lift * 100) >= 1 ? `${liftWords(lift)} up` : null;
}

export const OUT_OF_REACH_MESSAGE = "Out of reach: the hand stops as near as it can.";
/** Don't repeat the out-of-reach announcement more often than this (ms) while the pointer wavers at the edge. */
const ANNOUNCE_GAP_MS = 4000;
/** Where the tag sits relative to the target on screen (px): up and to the right, clear of the hand. */
const TAG_OFFSET = { x: 16, y: -34 };

export interface LiftControlOptions {
  /** The #lift group: label, range input and output. */
  root: HTMLElement;
  tag: HTMLElement;
  live: HTMLElement;
  /** Highest lift (m). */
  max: number;
  /** The user moved the slider to this lift (m). */
  onInput(m: number): void;
}

export class LiftControl {
  private readonly input: HTMLInputElement;
  private readonly output: HTMLOutputElement;
  private wasOut = false;
  private lastAnnounce = -Infinity;
  private shownCm = -1;

  constructor(private readonly opts: LiftControlOptions) {
    this.input = opts.root.querySelector("input")!;
    this.output = opts.root.querySelector("output")!;
    this.input.min = "0";
    this.input.max = String(Math.round(opts.max * 100));
    this.input.step = "1";
    this.input.addEventListener("input", () => opts.onInput(Number(this.input.value) / 100));
    this.show(false);
  }

  /** Show the controls (the reach scene is on) or hide them. */
  show(on: boolean): void {
    this.opts.root.hidden = !on;
    if (!on) {
      this.opts.tag.hidden = true;
      this.opts.live.textContent = "";
      this.wasOut = false;
    }
  }

  /** Call once a frame with the arm's state and where the target is on screen (null: off screen). */
  update(lift: number, outOfReach: boolean, screen: { x: number; y: number } | null, now = performance.now()): void {
    const cm = Math.round(lift * 100);
    if (cm !== this.shownCm) {
      this.shownCm = cm;
      // Don't fight a finger that's dragging the slider: it already shows this value.
      if (Number(this.input.value) !== cm) this.input.value = String(cm);
      const words = liftWords(lift);
      this.input.setAttribute("aria-valuetext", words);
      this.output.textContent = words;
    }

    const { tag } = this.opts;
    const text = tagWords(lift, outOfReach);
    if (text && screen) {
      if (tag.textContent !== text) tag.textContent = text;
      tag.dataset.out = String(outOfReach);
      tag.hidden = false;
      // To the right of the target, unless that runs into the Lift slider or
      // off the view: then to its left. (Both share the view's coordinates.)
      const width = tag.offsetWidth;
      const view = tag.offsetParent instanceof HTMLElement ? tag.offsetParent.clientWidth : Infinity;
      const limit = Math.min(view, this.opts.root.hidden ? Infinity : this.opts.root.offsetLeft) - 8;
      let x = screen.x + TAG_OFFSET.x;
      if (x + width > limit) x = screen.x - TAG_OFFSET.x - width;
      tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(screen.y + TAG_OFFSET.y)}px)`;
    } else {
      tag.hidden = true;
    }

    if (outOfReach && !this.wasOut && now - this.lastAnnounce > ANNOUNCE_GAP_MS) {
      this.lastAnnounce = now;
      // Clear first so a repeat is announced again.
      this.opts.live.textContent = "";
      requestAnimationFrame(() => (this.opts.live.textContent = OUT_OF_REACH_MESSAGE));
    }
    this.wasOut = outOfReach;
  }
}
