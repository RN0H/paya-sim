/**
 * Input for the reaching arm (src/app/reach.ts): where the hand goes, and
 * how high.
 *
 * Aim (the spot the hand goes to):
 * - Mouse or pen: hovering aims; dragging still turns the camera and the
 *   wheel still zooms.
 * - Touch: one finger aims; two fingers turn and zoom the camera (one-finger
 *   camera turning is switched off while this is on).
 * - Keyboard: arrow keys / WASD, relative to the camera (wired in main.ts
 *   through DriveInput).
 *
 * Lift (how far above the spot): Shift + wheel, or hold Q / E (also Page Up
 * / Page Down). The on-screen Lift slider is src/ui/liftControl.ts.
 */
import { TOUCH } from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { keysBelongTo } from "./drive";

export interface ReachInputOptions {
  /** The canvas the scene is drawn on. */
  surface: HTMLElement;
  controls: OrbitControls;
  /** A screen point (client pixels) the user is pointing at. */
  onPoint(clientX: number, clientY: number): void;
  /** Change the lift by this much (m), from the wheel. */
  onLift(delta: number): void;
}

/** Lift per pixel of Shift + wheel (one notch, ~100 px, is 2 cm). */
const LIFT_PER_WHEEL_PX = 0.0002;
const LIFT_UP_KEYS = ["e", "pageup"];
const LIFT_DOWN_KEYS = ["q", "pagedown"];

export class ReachInput {
  private on = false;
  /** Touches currently on the surface, by pointer id. */
  private readonly touches = new Set<number>();
  /** The camera's own touch gestures, put back when this is switched off. */
  private readonly saved: { ONE?: TOUCH | null; TWO?: TOUCH | null };
  private readonly held = new Set<string>();

  constructor(private readonly opts: ReachInputOptions) {
    this.saved = { ...opts.controls.touches };
    const { surface } = opts;
    surface.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch") return;
      this.touches.add(e.pointerId);
      if (this.on && this.touches.size === 1) opts.onPoint(e.clientX, e.clientY);
    });
    surface.addEventListener("pointermove", (e) => {
      if (!this.on) return;
      if (e.pointerType === "touch") {
        // One finger aims; a second finger means the camera.
        if (this.touches.size === 1 && this.touches.has(e.pointerId)) opts.onPoint(e.clientX, e.clientY);
      } else if (e.buttons === 0) {
        // Hover only: a held button is a camera drag.
        opts.onPoint(e.clientX, e.clientY);
      }
    });
    const lift = (e: PointerEvent) => this.touches.delete(e.pointerId);
    surface.addEventListener("pointerup", lift);
    surface.addEventListener("pointercancel", lift);

    // Shift + wheel lifts. Caught on the way down (capture, on the canvas's
    // parent) so the camera's zoom never sees it.
    (surface.parentElement ?? surface).addEventListener(
      "wheel",
      (e) => {
        if (!this.on || !e.shiftKey || e.target !== surface) return;
        e.preventDefault();
        e.stopPropagation();
        // Some browsers turn Shift + wheel into sideways scrolling.
        const px = e.deltaY || e.deltaX;
        const scale = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1; // lines, pages -> px
        opts.onLift(-px * scale * LIFT_PER_WHEEL_PX);
      },
      { capture: true, passive: false },
    );

    window.addEventListener("keydown", (e) => {
      if (!this.on || keysBelongTo(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (LIFT_UP_KEYS.includes(k) || LIFT_DOWN_KEYS.includes(k)) {
        this.held.add(k);
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => this.held.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.held.clear());
  }

  /** +1 while a lift-up key is held, -1 for lift-down, 0 otherwise. */
  get liftKeys(): number {
    const up = LIFT_UP_KEYS.some((k) => this.held.has(k));
    const down = LIFT_DOWN_KEYS.some((k) => this.held.has(k));
    return (up ? 1 : 0) - (down ? 1 : 0);
  }

  get enabled(): boolean {
    return this.on;
  }

  /** Follow the pointer (the reach scene is showing) or not. */
  set enabled(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    this.held.clear();
    // OrbitControls does nothing for a gesture set to null.
    this.opts.controls.touches = on ? { ONE: null, TWO: TOUCH.DOLLY_ROTATE } : { ...this.saved };
  }
}
