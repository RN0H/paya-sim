/**
 * The one-line hint over the 3D view ("Drive with the arrow pad · …").
 *
 * On a phone in portrait the hint used to be hidden outright, so a scene with
 * no obvious control (the reaching arm) gave no instruction at all (#65). Now
 * every screen shows it when a scene opens. On narrow screens it steps aside
 * after the person first touches the view or a control, and comes back
 * whenever its text changes (another scene, a program or a brain starts
 * driving), so it never sits on the robot for good.
 *
 * The hint is a polite live region (aria-live is set in index.html, so the
 * region exists before its first change): screen readers hear the new
 * instruction when the scene changes.
 */
export interface Hint {
  /** Set the text. A changed text shows the hint again; the same text does nothing. */
  set(text: string): void;
}

/** Narrow screens, where the hint steps aside after first use (matches the CSS breakpoint). */
const NARROW = "(max-width: 600px)";

/**
 * @param el the hint paragraph
 * @param usedBy elements whose first touch means "got it": the view's canvas,
 *   the drive pad, the Lift control
 */
export function createHint(el: HTMLElement, usedBy: () => HTMLElement[]): Hint {
  const done = () => {
    if (window.matchMedia(NARROW).matches) el.classList.add("hint-done");
  };
  // Capture on the document: the canvas and the pad stop some events, and
  // the elements can be swapped out (a new renderer canvas).
  document.addEventListener(
    "pointerdown",
    (e) => {
      const t = e.target;
      if (!(t instanceof Node)) return;
      if (usedBy().some((u) => u.contains(t))) done();
    },
    { capture: true, passive: true },
  );
  return {
    set(text) {
      if (el.textContent === text) return;
      el.textContent = text;
      el.classList.remove("hint-done");
    },
  };
}
