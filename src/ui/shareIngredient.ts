/**
 * "Share this ingredient" (A9, box 4): a small modal that explains, in plain
 * words, that sharing publishes the part (by the maker, on Hugging Face),
 * shows its license, lets them download the file, and takes the published
 * file's link back. The page then checks the link really serves this exact
 * file before recipes may point at it.
 *
 * DOM only: the rules live in ./shareIngredientModel.ts (unit-tested). It
 * reuses the card editor's modal styles (`.ce-*`).
 */
import { button, el, iconButton } from "./components";
import { downloadName, publishedUrl, storedBytes } from "./shareIngredientModel";
import type { StoredIngredient } from "./myIngredientsModel";

export interface ShareIngredientOptions {
  /** The page behind the dialog, made inert while it's open. */
  background: HTMLElement[];
  /** Check that `url` serves exactly this ingredient's file. Resolves to the plain reason it doesn't, or null. Cancel aborts `signal`. */
  check(item: StoredIngredient, url: string, signal: AbortSignal): Promise<string | null>;
  /** Called once the link checked out (the caller keeps it). Resolves to the element to focus afterwards, if any. */
  shared(item: StoredIngredient, url: string): Promise<HTMLElement | null>;
}

const closeIcon = () => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  for (const d of ["M6 6l12 12", "M18 6L6 18"]) {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
};

export class ShareIngredientDialog {
  readonly root: HTMLElement;
  private readonly heading: HTMLHeadingElement;
  private readonly license: HTMLElement;
  private readonly status: HTMLElement;
  private readonly downloadBtn: HTMLButtonElement;
  private readonly input: HTMLInputElement;
  private readonly errorBox: HTMLElement;
  private readonly shareBtn: HTMLButtonElement;
  private item: StoredIngredient | null = null;
  private returnFocus: HTMLElement | null = null;
  private busy = false;
  /** Aborts the link check that's running (Cancel, Escape or × during a check). */
  private checking: AbortController | null = null;

  constructor(private readonly opts: ShareIngredientOptions) {
    this.heading = el("h2", { id: "si-title", tabIndex: -1 });
    this.license = el("p", { className: "b-detail", id: "si-license" });
    this.status = el("p", { className: "b-detail si-status" });
    this.downloadBtn = button("Download the file", { small: true, className: "si-download", onClick: () => this.download() });
    this.input = el("input", {
      id: "si-link",
      type: "url",
      inputMode: "url",
      autocomplete: "off",
      spellcheck: false,
      placeholder: "https://huggingface.co/…",
      className: "ce-input si-input",
    });
    this.input.setAttribute("aria-describedby", "si-link-about");
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void this.submit();
      }
    });
    this.errorBox = el("div", { className: "b-errors si-error", role: "alert" });
    this.errorBox.hidden = true;
    this.shareBtn = button("Check and share", { variant: "primary", className: "si-share", onClick: () => void this.submit() });
    const cancel = button("Cancel", { variant: "quiet", className: "si-cancel", onClick: () => this.close() });
    const close = iconButton(closeIcon(), "Close without sharing", { variant: "quiet", className: "ce-close", onClick: () => this.close() });

    this.root = el(
      "div",
      { id: "share-ingredient", className: "ce-backdrop si-backdrop" },
      el(
        "div",
        { className: "ce-card ui-dialog si-card" },
        el("div", { className: "ui-dialog-head ce-head" }, this.heading, close),
        el(
          "p",
          { className: "ce-lede", id: "si-about" },
          "Sharing publishes this part: anyone who opens a recipe that uses it can download it. Paya Sim has no server of its own, so you publish the file yourself, on Hugging Face (a free site for sharing files), then paste its link here.",
        ),
        this.license,
        this.status,
        el(
          "ol",
          { className: "si-steps" },
          el("li", {}, el("p", {}, "Download the ingredient file."), this.downloadBtn),
          el(
            "li",
            {},
            el("p", {}, "Upload it, unchanged, to a public repository on Hugging Face."),
            el(
              "details",
              { className: "ce-details" },
              el("summary", {}, "How"),
              el(
                "p",
                { className: "b-detail" },
                "Sign in at huggingface.co (it's free). Make a new model repository and set it to public. Under “Files”, choose “Add file”, then “Upload files”, and pick the file you downloaded. Open the uploaded file and copy the address from your browser.",
              ),
            ),
          ),
          el(
            "li",
            {},
            el("label", { htmlFor: "si-link" }, "Paste the file's link"),
            this.input,
            el("p", { className: "b-detail", id: "si-link-about" }, "We download it once to check it's exactly this part. Nothing is sent to Paya Sim."),
          ),
        ),
        this.errorBox,
        el("div", { className: "ce-actions si-actions" }, cancel, this.shareBtn),
      ),
    );
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-labelledby", "si-title");
    this.root.setAttribute("aria-describedby", "si-about");
    this.root.dataset.noDrive = "";
    this.root.hidden = true;
    document.body.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(item: StoredIngredient): void {
    if (this.isOpen) return;
    this.item = item;
    this.heading.textContent = `Share “${item.name}”`;
    this.license.textContent = `License: ${item.license}. Once it's shared, others may use it under this license.`;
    this.status.textContent = item.url ? `Shared already, at the link below. To move it, paste the new link.` : "Not shared yet: it's only in this browser.";
    this.downloadBtn.textContent = `Download “${downloadName(item.name)}”`;
    this.input.value = item.url ?? "";
    this.showError(null);
    this.setBusy(false);
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.root.hidden = false;
    window.addEventListener("keydown", this.onKey, true);
    for (const b of this.opts.background) b.inert = true;
    this.heading.focus();
  }

  close(focus: HTMLElement | null = this.returnFocus): void {
    if (this.root.hidden) return;
    // Closing during a check stops it (a slow site must never trap the person here).
    this.checking?.abort();
    this.checking = null;
    this.setBusy(false);
    this.root.hidden = true;
    window.removeEventListener("keydown", this.onKey, true);
    for (const b of this.opts.background) b.inert = false;
    this.item = null;
    (focus?.isConnected ? focus : this.returnFocus)?.focus?.();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this.close();
    } else if (e.key === "Tab") this.trapTab(e);
  };

  private trapTab(e: KeyboardEvent): void {
    const focusable = [...this.root.querySelectorAll<HTMLElement>("button, input, summary")].filter((x) => x.getClientRects().length > 0);
    if (focusable.length === 0) return;
    const firstEl = focusable[0]!;
    const lastEl = focusable[focusable.length - 1]!;
    if (!this.root.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? lastEl : firstEl).focus();
    } else if (e.shiftKey && (document.activeElement === firstEl || document.activeElement === this.heading)) {
      e.preventDefault();
      lastEl.focus();
    } else if (!e.shiftKey && document.activeElement === lastEl) {
      e.preventDefault();
      firstEl.focus();
    }
  }

  private download(): void {
    if (!this.item) return;
    try {
      // The exact bytes in My ingredients: its fingerprint is what recipes check.
      const url = URL.createObjectURL(new Blob([storedBytes(this.item) as Uint8Array<ArrayBuffer>], { type: "application/json" }));
      const a = el("a", { href: url, download: downloadName(this.item.name) });
      a.hidden = true;
      this.root.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      this.showError("This browser wouldn't save the file. Try again, or try another browser.");
    }
  }

  private async submit(): Promise<void> {
    const item = this.item;
    if (!item || this.busy) return;
    const link = publishedUrl(this.input.value);
    if (!link.ok) {
      this.showError(link.message);
      this.input.focus();
      return;
    }
    this.input.value = link.url;
    this.setBusy(true);
    const checking = (this.checking = new AbortController());
    let refused: string | null;
    try {
      refused = await this.opts.check(item, link.url, checking.signal);
    } catch {
      refused = "Couldn't check that link. Try again.";
    }
    if (this.item !== item || checking.signal.aborted) return; // closed meanwhile
    if (refused) {
      this.checking = null;
      this.setBusy(false);
      this.showError(refused);
      this.input.focus();
      return;
    }
    // Still busy while it's saved, so a second tap can't share it twice.
    const next = await this.opts.shared(item, link.url);
    this.checking = null;
    this.setBusy(false);
    this.close(next);
  }

  private setBusy(busy: boolean): void {
    this.busy = busy;
    this.shareBtn.setAttribute("aria-disabled", String(busy));
    this.shareBtn.textContent = busy ? "Checking the file…" : "Check and share";
  }

  private showError(message: string | null): void {
    this.errorBox.textContent = "";
    this.errorBox.hidden = message === null;
    if (message !== null) {
      requestAnimationFrame(() => {
        this.errorBox.textContent = message;
        // Keep the reason in view (on a phone it could be below the fold).
        this.errorBox.scrollIntoView({ block: "nearest" });
      });
    }
  }
}
