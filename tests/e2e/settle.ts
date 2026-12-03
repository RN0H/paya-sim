/**
 * Wait until the page's CSS transitions and animations have finished (#116).
 *
 * Colours fade between light and dark (`--motion-fast` on `.ui-btn` and
 * friends), so an accessibility audit that runs right after
 * `page.emulateMedia({ colorScheme })` can read a button half-way through
 * its fade and report a contrast problem that isn't there once it settles.
 * On a busy, software-rendered browser the fade can take far longer than its
 * nominal 120 ms, so a fixed sleep isn't enough: this waits for the
 * animations themselves.
 *
 * `document.getAnimations()` brings style up to date first, so a transition
 * that a scheme change has just started is always seen. Endless animations
 * (none today) and paused ones are left alone. If something is still
 * running after `timeoutMs`, it throws and names it, so a test never audits
 * a page mid-fade without saying so.
 */
import type { Page } from "@playwright/test";

export async function settled(page: Page, timeoutMs = 10_000): Promise<void> {
  const stuck = await page.evaluate(async (limit) => {
    const deadline = performance.now() + limit;
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    const running = () =>
      document.getAnimations().filter((a) => {
        // Paused animations are skipped: nothing in the app pauses one today. If something ever
        // does, treat it here, or an audit would read it mid-fade.
        if (a.playState !== "running" && !a.pending) return false;
        const end = a.effect?.getComputedTiming().endTime;
        return typeof end === "number" && Number.isFinite(end);
      });
    for (;;) {
      const now = running();
      if (now.length === 0) {
        // One more frame, in case finishing one fade started another.
        await frame();
        if (running().length === 0) return null;
        continue;
      }
      const left = deadline - performance.now();
      if (left <= 0) {
        return now.map((a) => {
          const target = (a.effect as KeyframeEffect | null)?.target;
          const name = a instanceof CSSTransition ? a.transitionProperty : a instanceof CSSAnimation ? a.animationName : "animation";
          return `${name} on ${target ? target.id || target.getAttribute("class") || target.tagName : "?"}`;
        });
      }
      await Promise.race([Promise.all(now.map((a) => a.finished.catch(() => undefined))), new Promise((r) => setTimeout(r, left))]);
    }
  }, timeoutMs);
  if (stuck) throw new Error(`Animations still running after ${timeoutMs} ms: ${stuck.join(", ")}`);
}
