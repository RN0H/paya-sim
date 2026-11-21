/**
 * A6 box 1: "Give it a brain" in the builder. Behind a collapsed control
 * (ground rule 1: policies are an advanced feature), the person pastes the
 * address of a trained brain (policy), or tries one from files on this
 * device. Once attached: its name, its license, whether links include it
 * (and why not), "Watch it drive itself" and "Remove".
 *
 * DOM only: the rules live in src/policy/attach.ts (unit-tested). Built
 * from the shared components (`button`, `el`).
 */
import { button, el } from "./components";

export interface BrainPanelOptions {
  /** Attach the brain at this address. Resolves to the plain reason it can't, or null. */
  addAddress(address: string, signal: AbortSignal): Promise<string | null>;
  /** Attach a brain from picked files. Resolves to the plain reason it can't, or null. */
  addFiles(files: File[]): Promise<string | null>;
  watch(): void;
  stopWatching(): void;
  remove(): void;
}

/** What the panel shows about the attached brain. */
export interface BrainInfo {
  name: string;
  license: string;
  /** Why links won't include it, or null. */
  shareNote: string | null;
  fromFile: boolean;
}

let uid = 0;

export class BrainPanel {
  readonly root: HTMLDetailsElement;
  private readonly input: HTMLInputElement;
  private readonly addBtn: HTMLButtonElement;
  private readonly fileBtn: HTMLButtonElement;
  private readonly fileInput: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly errorBox: HTMLElement;
  private readonly form: HTMLElement;
  private readonly attached: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly licenseEl: HTMLElement;
  private readonly shareEl: HTMLElement;
  private readonly watchBtn: HTMLButtonElement;
  private readonly fitNote: HTMLElement;
  private loading: AbortController | null = null;
  private watching: "idle" | "loading" | "running" = "idle";

  constructor(private readonly opts: BrainPanelOptions) {
    const id = ++uid;
    const inputId = `brain-url-${id}`;
    const aboutId = `brain-about-${id}`;
    this.input = el("input", {
      id: inputId,
      type: "url",
      inputMode: "url",
      autocomplete: "off",
      spellcheck: false,
      placeholder: "https://huggingface.co/…/model.safetensors",
      className: "ce-input brain-url",
    });
    this.input.setAttribute("aria-describedby", aboutId);
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void this.submit();
      }
    });
    this.addBtn = button("Add brain", { variant: "primary", small: true, className: "brain-add", onClick: () => void this.submit() });
    // No `accept` filter: iPhone's file picker can grey out file types it doesn't know (.safetensors).
    this.fileInput = el("input", { type: "file", multiple: true, hidden: true, className: "brain-file-input" });
    this.fileInput.setAttribute("aria-hidden", "true");
    this.fileInput.tabIndex = -1;
    this.fileInput.addEventListener("change", () => void this.pickFiles());
    this.fileBtn = button("Try files from this device", { small: true, className: "brain-file", onClick: () => this.fileInput.click() });
    this.status = el("p", { className: "b-detail brain-status" });
    this.status.setAttribute("role", "status");
    this.errorBox = el("div", { className: "b-errors brain-error", role: "alert" });
    this.errorBox.hidden = true;

    this.form = el(
      "div",
      { className: "brain-form" },
      el("label", { htmlFor: inputId, className: "brain-label" }, "Brain file address"),
      this.input,
      el(
        "p",
        { className: "b-detail", id: aboutId },
        "A Hugging Face file at a fixed version, or any https address. Its io.json (what the brain reads and which motors it drives) must sit next to it.",
      ),
      el("div", { className: "brain-buttons" }, this.addBtn, this.fileBtn),
      this.fileInput,
    );

    this.nameEl = el("p", { className: "brain-name" });
    this.licenseEl = el("p", { className: "b-detail brain-license" });
    this.shareEl = el("p", { className: "b-detail brain-share" });
    this.fitNote = el("p", { className: "b-detail brain-fit" });
    this.fitNote.hidden = true;
    this.watchBtn = button("Watch it drive itself", { variant: "primary", small: true, className: "brain-watch", onClick: () => this.toggleWatch() });
    const remove = button("Remove brain", { variant: "quiet", small: true, className: "brain-remove", onClick: () => this.opts.remove() });
    this.attached = el("div", { className: "brain-attached" }, this.nameEl, this.licenseEl, this.shareEl, this.fitNote, el("div", { className: "brain-buttons" }, this.watchBtn, remove));
    this.attached.hidden = true;

    this.root = el(
      "details",
      { className: "remix-details brain-panel" },
      el("summary", {}, "Give it a brain (trained policy)"),
      el("p", { className: "b-detail" }, "A brain is a trained program that drives the robot by itself. Advanced: you need a brain file made for this robot."),
      this.form,
      this.attached,
      this.status,
      this.errorBox,
    );
  }

  /** Show the attached brain, or the form when there's none. */
  setBrain(info: BrainInfo | null): void {
    this.form.hidden = info !== null;
    this.attached.hidden = info === null;
    if (!info) {
      this.setWatching("idle");
      // Remove had focus and is now hidden: keep the keyboard in the section.
      if (this.root.contains(document.activeElement) || document.activeElement === document.body) this.input.focus();
      return;
    }
    this.root.open = true;
    this.nameEl.textContent = `Brain: ${info.name}${info.fromFile ? " (from this device)" : ""}`;
    this.licenseEl.textContent = info.license ? `License: ${info.license}` : "License: not stated";
    this.shareEl.textContent = info.shareNote ?? "Links you share include this brain. Whoever opens one gets exactly this file, or nothing.";
  }

  /** A changed body: the brain won't drive it (null clears the note). */
  setFit(note: string | null): void {
    this.fitNote.textContent = note ?? "";
    this.fitNote.hidden = note === null;
    this.watchBtn.hidden = note !== null;
  }

  setWatching(state: "idle" | "loading" | "running"): void {
    this.watching = state;
    this.watchBtn.textContent = state === "idle" ? "Watch it drive itself" : "Stop watching";
  }

  /** Say something in the panel's status line. */
  say(text: string): void {
    this.status.textContent = text;
  }

  private toggleWatch(): void {
    if (this.watching === "idle") this.opts.watch();
    else this.opts.stopWatching();
  }

  private showError(message: string | null): void {
    this.errorBox.textContent = message ?? "";
    this.errorBox.hidden = message === null;
    if (message) this.errorBox.scrollIntoView({ block: "nearest" });
  }

  private setBusy(busy: boolean): void {
    this.addBtn.disabled = busy;
    this.fileBtn.disabled = busy;
    this.input.disabled = busy;
  }

  private async submit(): Promise<void> {
    if (this.loading) return;
    const address = this.input.value.trim();
    if (!address) {
      this.showError("Paste the address of the brain file first.");
      this.input.focus();
      return;
    }
    this.showError(null);
    const ctl = (this.loading = new AbortController());
    this.setBusy(true);
    this.say("Getting the brain file and its io.json…");
    const problem = await this.opts.addAddress(address, ctl.signal);
    this.loading = null;
    this.setBusy(false);
    this.finish(problem, "brain-url");
  }

  private async pickFiles(): Promise<void> {
    const files = [...(this.fileInput.files ?? [])];
    this.fileInput.value = "";
    if (!files.length) return;
    this.showError(null);
    this.setBusy(true);
    this.say("Reading the brain file…");
    const problem = await this.opts.addFiles(files);
    this.setBusy(false);
    this.finish(problem, "brain-file");
  }

  private finish(problem: string | null, from: "brain-url" | "brain-file"): void {
    if (problem) {
      this.say("");
      this.showError(problem);
      (from === "brain-url" ? this.input : this.fileBtn).focus();
      return;
    }
    this.input.value = "";
    this.say("Brain added.");
    this.watchBtn.focus();
  }
}
