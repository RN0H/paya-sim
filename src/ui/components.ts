/**
 * Paya Sim's small component set (DOM). Every panel builds its controls from
 * these, so they look and behave the same everywhere; the styles are the
 * `.ui-*` rules in style.css, built on the tokens in tokens.css.
 *
 * - button / iconButton: primary, secondary (default) or quiet; at least
 *   44×44 px on touch screens.
 * - select: a labelled native <select> (native pickers are the most
 *   accessible choice on phones).
 * - panel (`.ui-panel`): a side panel on wide screens, a bottom sheet on
 *   phones. Markup lives in index.html.
 * - dialog (`.ui-dialog`): a small non-modal card over the sim.
 * - toast: a short message that announces itself and fades away.
 * - toggle: an on/off switch built on a real checkbox (keeps its native
 *   keyboard and screen-reader behaviour).
 */

type Props<K extends keyof HTMLElementTagNameMap> = Partial<HTMLElementTagNameMap[K]> & { className?: string };

/** Create an element with properties and children. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<K> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

export type ButtonVariant = "primary" | "secondary" | "quiet";

export interface ButtonOptions {
  variant?: ButtonVariant;
  /** Smaller padding for inline buttons (still a full touch target on touch screens). */
  small?: boolean;
  /** Extra classes (hooks for tests and layout). */
  className?: string;
  disabled?: boolean;
  /** Accessible name when it differs from the visible text. */
  ariaLabel?: string;
  onClick?: (e: MouseEvent) => void;
}

/** The class list for a button; exported so static markup can match it. */
export function buttonClass(variant: ButtonVariant = "secondary", small = false): string {
  return ["ui-btn", variant !== "secondary" ? `ui-btn--${variant}` : "", small ? "ui-btn--small" : ""].filter(Boolean).join(" ");
}

export function button(label: string | Node, opts: ButtonOptions = {}): HTMLButtonElement {
  const b = el("button", { type: "button", className: [buttonClass(opts.variant, opts.small), opts.className ?? ""].join(" ").trim() }, label);
  if (opts.disabled) b.disabled = true;
  if (opts.ariaLabel) b.setAttribute("aria-label", opts.ariaLabel);
  if (opts.onClick) b.addEventListener("click", opts.onClick);
  return b;
}

/** A square button showing only an icon; `label` is its accessible name (and tooltip). */
export function iconButton(icon: SVGElement, label: string, opts: Omit<ButtonOptions, "ariaLabel"> = {}): HTMLButtonElement {
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  const b = button(icon, { ...opts, ariaLabel: label });
  b.classList.add("ui-icon-btn");
  b.title = label;
  return b;
}

/** A native <select> with the component styling. */
export function select(id: string, options: ReadonlyArray<{ value: string; label: string }> = []): HTMLSelectElement {
  const s = el("select", { id, className: "ui-select" });
  for (const o of options) s.append(el("option", { value: o.value }, o.label));
  return s;
}

/** An on/off switch: a checkbox styled as a switch, inside its label. */
export function toggle(id: string, label: string, checked = false): { root: HTMLLabelElement; input: HTMLInputElement } {
  const input = el("input", { type: "checkbox", id, checked, className: "ui-toggle-input" });
  const root = el("label", { htmlFor: id, className: "ui-toggle" }, input, el("span", { className: "ui-toggle-track", ariaHidden: "true" }), el("span", { className: "ui-toggle-label" }, label));
  return { root, input };
}

const TOAST_MS = 4000;

/**
 * Show a short message at the bottom of the screen. It's read out by screen
 * readers (a polite live region) and goes away by itself; a newer toast
 * replaces an older one.
 */
export function toast(message: string, ms = TOAST_MS): HTMLElement {
  let region = document.getElementById("toasts");
  if (!region) {
    region = el("div", { id: "toasts", className: "ui-toasts" });
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }
  const t = el("p", { className: "ui-toast" }, message);
  region.replaceChildren(t);
  window.setTimeout(() => t.remove(), ms);
  return t;
}

/** The current value of a CSS custom property on :root (e.g. a colour token). */
export function cssToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
