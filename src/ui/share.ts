/**
 * Share and remix UI (DOM only; links themselves are made in src/share/).
 *
 * - The Share button makes a link to the sim, copies it, and shows it in a
 *   small dialog (so it can be copied by hand where the clipboard is blocked).
 * - The remix bar shows on a page opened from a link: you're editing a copy,
 *   remixed from that link (and, if it was a remix itself, from its parent).
 */

export type LinkResult = { ok: true; url: string; remixOf: { name: string; url: string } | null } | { ok: false; reason: string };

export interface ShareDialogOptions {
  /** Make the link for the sim as it is now. */
  makeLink(): Promise<LinkResult>;
  /** The robot and environment as a `.mjz` file for other MuJoCo apps (MuJoCo Live), or why not. */
  makeModelFile?(): { ok: true; fileName: string; bytes: Uint8Array } | { ok: false; reason: string };
}

import { button, buttonClass, el } from "./components";
import type { DetailRow } from "../share/details";
import { sharedName } from "../share/outsideText";
import { remixActions, runLabel, type RemixAction } from "./remixActions";
import { OFFERING_NEXT } from "./offeringsModel";

/** Links longer than this may be cut by some chat apps and browsers. */
const LONG_LINK = 2000;


/**
 * Start copying a link that's still being made. Must be called during the
 * click: Safari only allows clipboard writes inside the user's gesture, and
 * `ClipboardItem` takes a promise for exactly this. Resolves false when it
 * didn't work (the caller then tries the other ways).
 */
function copyLater(link: Promise<LinkResult>): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== "function" || !navigator.clipboard?.write) return Promise.resolve(false);
    const blob = link.then((l) => (l.ok ? new Blob([l.url], { type: "text/plain" }) : Promise.reject(new Error(l.reason))));
    // No link (the dialog shows why): the write fails, which is expected, not an unhandled rejection.
    blob.catch(() => {});
    return navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]).then(
      () => true,
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  }
}

/** Copy `text`; false when the browser won't let us (the user copies it by hand). */
async function copyText(text: string, field: HTMLInputElement): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Blocked (no permission, not a secure page): try the old way.
  }
  try {
    field.focus();
    field.select();
    // Deprecated, but the only way on older browsers (and it needs no permission).
    return document.execCommand("copy");
  } catch {
    return false;
  }
}

export class ShareDialog {
  private readonly field: HTMLInputElement;
  private readonly copyBtn: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly note: HTMLElement;
  private readonly linkPart: HTMLElement;
  private readonly heading: HTMLElement;
  private request = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly toggle: HTMLButtonElement,
    private readonly opts: ShareDialogOptions,
  ) {
    const body = root.querySelector<HTMLElement>("[data-share-body]")!;
    this.heading = root.querySelector<HTMLElement>("h2")!;
    this.heading.tabIndex = -1;
    const fieldId = "share-link";
    this.field = el("input", { id: fieldId, type: "text", readOnly: true, className: "share-field" });
    this.field.setAttribute("aria-describedby", "share-about");
    this.field.addEventListener("focus", () => this.field.select());
    this.copyBtn = button("Copy link", { variant: "primary", className: "c-run" });
    this.copyBtn.addEventListener("click", () => void this.copy());
    this.status = el("p", { className: "share-status", role: "status" });
    this.note = el("p", { className: "b-detail share-note" });
    this.linkPart = el(
      "div",
      { className: "share-link" },
      el("label", { htmlFor: fieldId }, "Link"),
      el("div", { className: "share-row" }, this.field, this.copyBtn),
      el(
        "p",
        { id: "share-about", className: "b-detail" },
        "A recipe is a link to this robot, its program and its environment. Anyone who opens it can remix their own copy. Nothing is uploaded: the whole recipe is in the link.",
      ),
      this.note,
    );
    if (opts.makeModelFile) this.linkPart.append(this.exportPart(opts.makeModelFile));
    body.append(this.linkPart, this.status);

    toggle.addEventListener("click", () => {
      if (!root.hidden) this.returnTo = null; // closed from the toggle: focus stays on it
      return root.hidden ? void this.open() : this.close();
    });
    root.querySelector("[data-share-close]")!.addEventListener("click", () => this.close());
    root.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      this.close();
    });
  }

  /**
   * "Use it in other MuJoCo apps": a `.mjz` download, collapsed by default
   * (progressive disclosure: most people only need the link).
   */
  private exportPart(make: NonNullable<ShareDialogOptions["makeModelFile"]>): HTMLElement {
    const download = button("Download model (.mjz)", { className: "share-export-btn" });
    download.addEventListener("click", () => {
      const file = make();
      this.status.textContent = "";
      if (!file.ok) {
        requestAnimationFrame(() => (this.status.textContent = file.reason));
        return;
      }
      const url = URL.createObjectURL(new Blob([Uint8Array.from(file.bytes)], { type: "application/zip" }));
      const a = el("a", { href: url, download: file.fileName, hidden: true });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      requestAnimationFrame(() => (this.status.textContent = `Downloaded ${file.fileName}.`));
    });
    return el(
      "details",
      { className: "remix-details share-export" },
      el("summary", {}, "Use it in other MuJoCo apps"),
      el(
        "p",
        { className: "b-detail" },
        "Download the robot and its environment as a .mjz model file. It opens in MuJoCo Live (live.mujoco.org) and other MuJoCo apps. The program or trained brain (policy) stays here: share the link for those.",
      ),
      download,
    );
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** Where focus goes back to on close, when something other than the toggle opened it (#64). */
  private returnTo: HTMLElement | null = null;

  /**
   * Make a link to the sim as it is now, copy it, and show it. `returnTo`
   * is the button that opened it, for focus on close (the header's toggle
   * when absent).
   */
  async open(returnTo?: HTMLElement): Promise<void> {
    const req = ++this.request;
    this.returnTo = returnTo ?? null;
    this.root.hidden = false;
    this.toggle.setAttribute("aria-expanded", "true");
    this.linkPart.hidden = true;
    this.status.textContent = "Making the link…";
    this.heading.focus();
    const making = this.opts.makeLink().catch(
      (): LinkResult => ({ ok: false, reason: "Something went wrong making the link. Try again." }),
    );
    const copied = copyLater(making);
    const link = await making;
    if (req !== this.request || this.root.hidden) return;
    if (!link.ok) {
      this.status.textContent = link.reason;
      this.root.querySelector<HTMLElement>("[data-share-close]")!.focus();
      return;
    }
    this.field.value = link.url;
    this.note.replaceChildren();
    if (link.remixOf) {
      this.note.append(
        "It's a remix: the link remembers it was remixed from ",
        el("a", { href: link.remixOf.url, target: "_blank", rel: "noopener" }, `“${sharedName(link.remixOf.name)}”`),
        ". ",
      );
    }
    if (link.url.length > LONG_LINK) {
      this.note.append(`This link is long (${link.url.length.toLocaleString("en")} characters); some apps may cut it short. A shorter program makes a shorter link.`);
    }
    this.note.hidden = this.note.childNodes.length === 0;
    this.linkPart.hidden = false;
    await this.copy(await copied);
  }

  close(): void {
    if (this.root.hidden) return;
    this.request++;
    this.root.hidden = true;
    this.toggle.setAttribute("aria-expanded", "false");
    const back = this.returnTo;
    this.returnTo = null;
    // Back to the opener if it's still on screen; otherwise the header's toggle.
    if (back && back.isConnected && !back.closest("[hidden]") && back.getClientRects().length > 0) back.focus();
    else this.toggle.focus();
  }

  private async copy(alreadyCopied = false): Promise<void> {
    const ok = alreadyCopied || (await copyText(this.field.value, this.field));
    // Clear first so a repeated message is announced again.
    this.status.textContent = "";
    const said = ok ? "Link copied. Paste it anywhere to share your recipe." : "Select the link above and copy it to share your recipe.";
    requestAnimationFrame(() => (this.status.textContent = said));
    if (ok) this.copyBtn.focus();
    else {
      this.field.focus();
      this.field.select();
    }
  }
}

export interface RemixInfo {
  /** Name of the shared sim (the robot's or the scene's). */
  name: string;
  /** The link this page was opened from. */
  url: string;
  /** The link that one was remixed from, if any. */
  parent: { name: string; url: string } | null;
  /** Runs the link's program, or stops it (absent when it has none). */
  run?: { start(): void; stop(): void };
  /**
   * #79: the page was opened from an Offering in the gallery. The bar then
   * names what the visitor picked (its title and sentence) and what to do
   * next, instead of "Remixed from …" (which is for links someone sent).
   */
  offering?: { title: string; text: string } | null;
  /** Plays the link's robot driven by its brain (policy), or stops it (absent when it has none). */
  watch?: { start(): void; stop(): void };
  /** "Check it on this device": re-runs the claim here, or cancels (absent when there's no claim to check). */
  check?: { start(): void; stop(): void };
  /**
   * #64: opens "Share recipe". After "verified on this device" the bar's next
   * step is sharing your own copy, so a "Share your copy" button then leads.
   */
  share?: (opener: HTMLElement) => void;
  /** The claim in one plain line ("The sharer says: …"), shown when there's one. */
  claim?: string | null;
  /**
   * A6: the recipe has a brain, but it was made for a different body, so it
   * isn't offered ("made for a different body"); the plain reason, or null.
   */
  policyNote?: string | null;
  /** Fingerprints, policy and claimed result: shown only behind "Details". */
  details?: DetailRow[];
}

/** The "Watch it drive itself" button's states. */
export type WatchState = "idle" | "loading" | "running";

export const WATCH_LABELS: Record<WatchState, string> = {
  idle: "Watch it drive itself",
  loading: "Cancel getting its brain",
  running: "Stop watching",
};

/** The "Check it on this device" button's states. */
export type CheckState = "idle" | "running";

export const CHECK_LABELS: Record<CheckState, string> = {
  idle: "Check it on this device",
  running: "Stop checking",
};

/** The "Remixed from …" bar on a page opened from a share link. */
export class RemixBar {
  private watchBtn: HTMLButtonElement | null = null;
  private watchState: WatchState = "idle";
  private checkBtn: HTMLButtonElement | null = null;
  /** #64: "Share your copy", shown (and leading) once the check verified. */
  private shareBtn: HTMLButtonElement | null = null;
  private checkLeads = false;
  private verified = false;
  /** #64 QA: false while the world on screen isn't the one the check verified in. */
  private verdictHere = true;
  /** "Run its program", and whether it sits beside a brain (then it follows, as "… instead"). */
  private runBtn: HTMLButtonElement | null = null;
  private runBesideBrain = false;
  private programRunning = false;
  private textEl: HTMLElement | null = null;
  private checkState: CheckState = "idle";
  private checkStatus: HTMLElement | null = null;
  private detailsEl: HTMLDetailsElement | null = null;
  private fitNote: HTMLElement | null = null;
  private fits = true;
  /** #129: "Hide" / "Show": the bar folds to one line; it never vanishes. */
  private toggleBtn: HTMLButtonElement | null = null;
  private collapsed = false;

  constructor(private readonly root: HTMLElement) {}

  /**
   * #129: fold the bar to one line (the claim or verdict, and "Show"), or
   * open it again. Nothing is stopped or forgotten: a brain keeps driving and
   * a check keeps running (their Stop buttons stay in the line), and the
   * verdict stays in the line.
   */
  setCollapsed(collapsed: boolean): void {
    this.collapsed = collapsed;
    this.root.classList.toggle("remix--collapsed", collapsed);
    const t = this.toggleBtn;
    if (!t) return;
    t.textContent = collapsed ? "Show" : "Hide";
    t.setAttribute("aria-expanded", String(!collapsed));
  }

  /**
   * Show the check's progress or verdict. `text` goes in the status line
   * (announced to screen readers); `outcome` marks a finished check.
   */
  setChecking(state: CheckState, text: string, outcome?: "verified" | "couldnt-verify" | "didnt-finish"): void {
    this.checkState = state;
    this.syncCheckHidden();
    const b = this.checkBtn;
    if (b) {
      b.textContent = CHECK_LABELS[state];
      if (state === "running") b.setAttribute("aria-busy", "true");
      else b.removeAttribute("aria-busy");
    }
    // A new check forgets the last verdict; a finished one sets it.
    if (state === "running" || outcome) this.verified = outcome === "verified";
    this.syncLead();
    const st = this.checkStatus;
    if (!st) return;
    st.textContent = text;
    if (outcome) st.dataset.outcome = outcome;
    else delete st.dataset.outcome;
  }

  /**
   * Replace the "Checked on this device" rows in Details (the sharer's rows
   * stay). Only that group is redrawn, so someone reading Details keeps
   * their place.
   */
  setDeviceDetails(rows: DetailRow[], sharer?: DetailRow[]): void {
    const device = rows.map((r) => ({ ...r, group: "device" as const }));
    if (!this.detailsEl) {
      if (!device.length) return;
      this.detailsEl = detailsList([...device, ...(sharer ?? [])]);
      this.root.append(this.detailsEl);
      return;
    }
    const section = this.detailsEl.querySelector<HTMLElement>(".remix-device");
    section?.replaceChildren(...detailsGroup("Checked on this device", device));
    // #64: the sharer's rows can be redrawn too (their claimed score then points at the check's result).
    // Rows are forced into the sharer's group: nothing passed here can land under "Checked on this device".
    if (sharer) {
      const own = sharer.map((r) => ({ ...r, group: "sharer" as const }));
      this.detailsEl.querySelector<HTMLElement>(".remix-sharer")?.replaceChildren(...detailsGroup("The sharer says", own));
    }
  }

  /**
   * A6: mark the brain as made for a different body (`note` says why, in
   * plain words) or as fitting again (null). While it doesn't fit, "Watch it
   * drive itself" and "Check it on this device" are hidden (a check already
   * running keeps its Stop button), so the bar never offers the brain for a
   * body it wasn't made for.
   */
  setPolicyFit(note: string | null): void {
    this.fits = note === null;
    if (this.watchBtn) this.watchBtn.hidden = !this.fits;
    this.syncCheckHidden();
    const n = this.fitNote;
    // Empty when it fits (CSS takes it out of the layout but keeps it for
    // screen readers); never `hidden` or `display: none`, so a change is announced.
    if (n && n.textContent !== (note ?? "")) n.textContent = note ?? "";
  }

  /**
   * #64 QA: whether the world on screen is the one the last check ran in.
   * In another world "Share your copy" steps out of the bar (sharing then
   * would share a copy that was never checked); back in that world it returns.
   */
  setVerdictHere(here: boolean): void {
    if (this.verdictHere === here) return;
    this.verdictHere = here;
    this.syncLead();
  }

  private syncCheckHidden(): void {
    if (this.checkBtn) this.checkBtn.hidden = !this.fits && this.checkState === "idle";
    // With the brain hidden (and no check still stopping), the program is all
    // the bar offers: it leads, without "instead". One primary button at a time.
    const run = this.runBtn;
    if (run && this.runBesideBrain) {
      const lead = !this.fits && this.checkState === "idle";
      run.className = `${buttonClass(lead ? "primary" : "secondary")} c-run`;
      run.textContent = runLabel(!lead, this.programRunning);
    }
    this.syncLead();
  }

  /**
   * #64: after "verified on this device", "Share your copy" appears and
   * leads, and "Check it on this device" steps back to a secondary button
   * (it would only check again). One primary button at a time: if the
   * program leads (the brain is hidden), sharing follows it.
   */
  private syncLead(): void {
    const runLeads = !!this.runBtn && this.runBesideBrain && !this.fits && this.checkState === "idle";
    const share = this.shareBtn;
    if (share) {
      // While the brain doesn't fit the body on screen, the verdict isn't about this robot: no share prompt.
      // Nor in another world: the verdict was for the world it was checked in.
      share.hidden = !this.verified || !this.fits || !this.verdictHere;
      share.className = `${buttonClass(this.verified && !runLeads ? "primary" : "secondary")} c-share-copy`;
    }
    const check = this.checkBtn;
    // #129: a running check keeps its Stop when the bar is folded ("remix-live").
    if (check) check.className = `${buttonClass(this.checkLeads && !this.verified ? "primary" : "secondary")} c-check${this.checkState === "running" ? " remix-live" : ""}`;
  }

  /** #79: while the program runs, "Run its program" becomes "Stop the program" (like "Stop watching"). */
  setProgramRunning(running: boolean): void {
    if (this.programRunning === running) return;
    this.programRunning = running;
    const run = this.runBtn;
    if (!run) return;
    const lead = !this.runBesideBrain || (!this.fits && this.checkState === "idle");
    run.textContent = runLabel(!lead, running);
  }

  /**
   * Move focus to the bar's text, so a screen reader reads what opened and
   * the next Tab reaches its buttons (#79: used when an Offering opens).
   */
  focusText(): void {
    if (!this.root.hidden) this.textEl?.focus();
  }

  /** Show whether the shared brain is loading or driving. */
  setWatching(state: WatchState): void {
    this.watchState = state;
    const b = this.watchBtn;
    if (!b) return;
    b.textContent = WATCH_LABELS[state];
    if (state === "loading") b.setAttribute("aria-busy", "true");
    else b.removeAttribute("aria-busy");
    // #129: a driving (or loading) brain keeps its Stop when the bar is folded.
    b.classList.toggle("remix-live", state !== "idle");
  }

  show(info: RemixInfo): void {
    const link = (name: string, url: string) => el("a", { href: url, target: "_blank", rel: "noopener" }, `“${sharedName(name)}”`);
    // An Offering says what the visitor picked; a link someone sent says where it came from.
    const text = info.offering
      ? el("p", { className: "remix-text remix-offering", tabIndex: -1 }, el("strong", {}, `${info.offering.title}.`), ` ${info.offering.text} ${OFFERING_NEXT}`)
      : el(
          "p",
          { className: "remix-text", tabIndex: -1 },
          el("strong", {}, "Remixed from ", link(info.name, info.url)),
          ": you're editing your own copy; that link won't change. To get a link to your copy, use Share recipe (the share button at the top).",
        );
    if (info.parent && !info.offering) text.append(" ", el("span", { className: "remix-parent" }, "It was itself remixed from ", link(info.parent.name, info.parent.url), "."));
    this.textEl = text;
    this.programRunning = false;
    this.verified = false;
    this.verdictHere = true;
    this.checkBtn = null;
    this.checkLeads = false;
    const buttons = el("div", { className: "remix-buttons" });
    // #64: hidden until a check verifies; then it leads, so it comes first.
    this.shareBtn = null;
    if (info.share && info.check) {
      const share = info.share;
      // Not "Share recipe": that name stays unique to the header's button (tests rely on it).
      // The bar's sentence says where that button is, so the two read as one step (#64 QA).
      const shareBtn = (this.shareBtn = button("Share your copy", { variant: "primary", className: "c-share-copy" }));
      shareBtn.hidden = true;
      shareBtn.addEventListener("click", () => share(shareBtn));
      buttons.append(shareBtn);
    }
    // When there's a brain it leads; a program that came along follows (#89).
    this.runBtn = null;
    this.runBesideBrain = !!info.watch;
    const make: Record<RemixAction, (primary: boolean) => HTMLButtonElement> = {
      run: (primary) => {
        const run = info.run!;
        const runBtn = (this.runBtn = button(runLabel(!!info.watch), { variant: primary ? "primary" : "secondary", className: "c-run" }));
        runBtn.addEventListener("click", () => (this.programRunning ? run.stop() : run.start()));
        return runBtn;
      },
      watch: (primary) => {
        const watch = info.watch!;
        const watchBtn = (this.watchBtn = button(WATCH_LABELS.idle, { variant: primary ? "primary" : "secondary", className: "c-watch" }));
        // Tapping while it's getting the brain cancels, like Stop.
        watchBtn.addEventListener("click", () => (this.watchState === "idle" ? watch.start() : watch.stop()));
        return watchBtn;
      },
      check: (primary) => {
        const check = info.check!;
        const checkBtn = (this.checkBtn = button(CHECK_LABELS.idle, { variant: primary ? "primary" : "secondary", className: "c-check" }));
        this.checkLeads = primary;
        checkBtn.addEventListener("click", () => (this.checkState === "idle" ? check.start() : check.stop()));
        return checkBtn;
      },
    };
    for (const { action, primary } of remixActions({ run: !!info.run, watch: !!info.watch, check: !!info.check })) buttons.append(make[action](primary));
    // #129: "Hide" folds the bar to one line instead of removing it, so the
    // claim, the verdict and the check stay one tap away ("Show").
    const toggle = (this.toggleBtn = button("Hide", { className: "c-remix-toggle" }));
    toggle.addEventListener("click", () => this.setCollapsed(!this.collapsed));
    buttons.append(toggle);
    this.root.replaceChildren(text);
    // Folded, the bar still says what it is: the claim line when there is one, else this.
    if (!info.claim) this.root.append(el("p", { className: "remix-mini" }, el("strong", {}, info.offering ? info.offering.title : `“${sharedName(info.name)}”`)));
    this.checkStatus = null;
    if (info.claim) {
      // One plain line with the claim; it becomes the check's progress and verdict.
      const st = (this.checkStatus = el("p", { className: "remix-check" }, info.claim));
      st.setAttribute("role", "status");
      this.root.append(st);
    }
    // Always there (a live region must exist before it changes to be announced).
    // A polite live region (not a second role=status: the claim line is the bar's status).
    const fit = (this.fitNote = el("p", { className: "remix-fit" }));
    fit.setAttribute("aria-live", "polite");
    this.root.append(fit);
    this.setPolicyFit(info.policyNote ?? null);
    this.root.append(buttons);
    const rows = info.details ?? [];
    this.detailsEl = rows.length ? detailsList(rows) : null;
    if (this.detailsEl) this.root.append(this.detailsEl);
    this.setCollapsed(false);
    this.root.hidden = false;
  }
}

/** One headed group of Details rows (nothing when there are none). */
function detailsGroup(heading: string, items: DetailRow[]): HTMLElement[] {
  if (!items.length) return [];
  const list = el("dl", { className: "remix-details-list" });
  for (const r of items) {
    const value = r.href ? el("a", { href: r.href, target: "_blank", rel: "noopener noreferrer" }, r.value) : document.createTextNode(r.value);
    list.append(el("dt", {}, r.term), el("dd", { className: r.code ? "remix-code" : "" }, value));
  }
  return [el("h3", { className: "remix-details-heading" }, heading), list];
}

/**
 * A collapsed "Details" list (native <details>: keyboard, touch and screen
 * readers for free), in two headed groups: what this device checked, and
 * what the sharer says. Link-supplied rows never sit under the first.
 */
function detailsList(rows: DetailRow[]): HTMLDetailsElement {
  const device = el("div", { className: "remix-device" }, ...detailsGroup("Checked on this device", rows.filter((r) => r.group === "device")));
  const sharer = el("div", { className: "remix-sharer" }, ...detailsGroup("The sharer says", rows.filter((r) => r.group !== "device")));
  const parts = [device, sharer];
  // A focusable, labelled scroll box, so keyboard users can scroll it when it's taller than the bar allows.
  const scroller = el("div", { className: "remix-details-scroll", tabIndex: 0 }, ...parts);
  scroller.setAttribute("role", "region");
  scroller.setAttribute("aria-label", "Details of this recipe");
  return el("details", { className: "remix-details" }, el("summary", {}, "Details"), scroller);
}
