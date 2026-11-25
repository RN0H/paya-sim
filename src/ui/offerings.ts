/**
 * A8 Offerings: the gallery (DOM). The list and its rules are in
 * offeringsModel.ts; the entries are the static offerings.json, loaded the
 * first time the gallery opens (so it costs nothing on the first screen).
 *
 * A modal sheet over the page: a heading, one line about what's here, and a
 * card per entry (picture, title, one sentence, badges). Every card is a
 * link to its recipe; opening one opens that recipe on this site.
 */
import { button, el } from "./components";
import { badgeLabel, listed, offeringFor, offeringsProblems, previewPath, type Offering, type OfferingsFile } from "./offeringsModel";

export interface OfferingsOptions {
  /** Open entry `id`'s recipe (its `#s=…` part) on this site. */
  onOpen(link: string, id: string): void;
  /** The gallery closed without opening anything. */
  onClose(): void;
  /** Elements made inert while the gallery shows (the rest of the page). */
  background: HTMLElement[];
}

/** Load the file (a separate chunk, fetched on first use). */
async function loadFile(): Promise<OfferingsFile> {
  const data: unknown = (await import("./offerings.json")).default;
  const problems = offeringsProblems(data);
  if (problems.length) throw new Error(`offerings.json: ${problems.join("; ")}`);
  return data as OfferingsFile;
}

/** Load the list (a separate chunk, fetched on first open). */
async function loadOfferings(): Promise<Offering[]> {
  return listed(await loadFile());
}

/**
 * #79: the Offering this page was opened from (`id` from `?offering=`), when
 * its recipe is exactly `hash`; otherwise (or if the list can't load) null.
 */
export async function findOffering(id: string | null, hash: string): Promise<Offering | null> {
  if (!id) return null;
  try {
    return offeringFor(await loadFile(), id, hash);
  } catch (err) {
    console.warn(err);
    return null;
  }
}

export class Offerings {
  readonly root: HTMLElement;
  private readonly list: HTMLElement;
  private readonly note: HTMLElement;
  private readonly heading: HTMLHeadingElement;
  private loaded: Promise<void> | null = null;
  private returnFocus: HTMLElement | null = null;

  constructor(private readonly opts: OfferingsOptions) {
    this.heading = el("h2", { id: "offerings-title", tabIndex: -1 }, "Offerings");
    this.list = el("ul", { className: "off-list" });
    this.list.setAttribute("aria-labelledby", "offerings-title");
    this.note = el("p", { className: "off-note", role: "status" });
    const close = button("Close", { className: "off-close", ariaLabel: "Close Offerings", onClick: () => this.close() });
    this.root = el(
      "div",
      { id: "offerings", className: "off-gallery" },
      el(
        "div",
        { className: "off-sheet ui-dialog" },
        el("div", { className: "off-head" }, el("div", {}, this.heading, el("p", { className: "off-lede" }, "Robots ready to try. Open one to drive it, change it and share your own version.")), close),
        this.note,
        this.list,
      ),
    );
    // A click on plain text keeps focus inside the sheet (so Escape and the arrow keys stay with the gallery).
    (this.root.firstElementChild as HTMLElement).tabIndex = -1;
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-labelledby", "offerings-title");
    this.root.dataset.noDrive = "";
    this.root.hidden = true;
    this.root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      } else if (e.key === "Tab") this.trapTab(e);
    });
    // A tap on the dimmed backdrop (outside the sheet) closes it too.
    this.root.addEventListener("click", (e) => {
      if (e.target === this.root) this.close();
    });
    document.body.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  show(): void {
    this.returnFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    this.root.hidden = false;
    for (const b of this.opts.background) b.inert = true;
    this.heading.focus();
    this.loaded ??= this.fill().catch((err: unknown) => {
      this.loaded = null;
      console.warn(err);
      this.note.textContent = "Couldn't load Offerings. Check your connection and try again.";
    });
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    for (const b of this.opts.background) b.inert = false;
    if (this.returnFocus?.isConnected && this.returnFocus.getClientRects().length > 0) this.returnFocus.focus();
    this.returnFocus = null;
    this.opts.onClose();
  }

  /** Resolves once the cards are on the page. */
  ready(): Promise<void> {
    return this.loaded ?? Promise.resolve();
  }

  private async fill(): Promise<void> {
    this.note.textContent = "Loading…";
    const entries = await loadOfferings();
    this.list.replaceChildren(...entries.map((e) => this.card(e)));
    this.note.textContent = "";
  }

  private card(e: Offering): HTMLLIElement {
    const img = el("img", { className: "off-img", src: `${import.meta.env.BASE_URL}${previewPath(e.id)}`, alt: e.alt, width: 480, height: 240, loading: "lazy", decoding: "async" });
    const badges = el("span", { className: "off-badges" }, ...e.badges.map((b) => el("span", { className: "off-badge" }, badgeLabel(b))));
    const text = el("span", { className: "off-text", id: `off-${e.id}-text` }, e.text);
    // The title is the link (its name is the visible title); it stretches over the whole card so a tap anywhere opens it.
    const a = el("a", { className: "off-link", href: e.link }, e.title);
    a.dataset.offering = e.id;
    a.setAttribute("aria-describedby", text.id);
    a.addEventListener("click", (ev) => {
      if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; // new tab/window: the browser's own
      ev.preventDefault();
      this.root.hidden = true;
      for (const b of this.opts.background) b.inert = false;
      this.opts.onOpen(e.link, e.id);
    });
    return el("li", { className: "off-card" }, img, el("span", { className: "off-body" }, el("strong", { className: "off-title" }, a), text, badges));
  }

  /** Keep Tab inside the sheet. */
  private trapTab(e: KeyboardEvent): void {
    const focusable = [...this.root.querySelectorAll<HTMLElement>("button, a[href]")].filter((x) => x.getClientRects().length > 0);
    if (focusable.length === 0) return;
    const firstEl = focusable[0]!;
    const lastEl = focusable[focusable.length - 1]!;
    if (e.shiftKey && (document.activeElement === firstEl || document.activeElement === this.heading)) {
      e.preventDefault();
      lastEl.focus();
    } else if (!e.shiftKey && document.activeElement === lastEl) {
      e.preventDefault();
      firstEl.focus();
    }
  }
}
