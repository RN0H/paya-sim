/**
 * A6 box 1: "Give it a brain" in the builder. Behind a collapsed control
 * (ground rule 1: policies are an advanced feature), the person pastes the
 * address of a trained brain (policy), or tries one from files on this
 * device. Once attached: its name, its license, whether links include it
 * (and why not), "Watch it drive itself", "Time its laps" (A6 box 5: a
 * lap time measured here, which links then carry for others to check) and
 * "Remove".
 *
 * DOM only: the rules live in src/policy/attach.ts (unit-tested). Built
 * from the shared components (`button`, `el`).
 */
import { button, el } from "./components";
import { licenseLabel, sharedName } from "../share/outsideText";

export interface BrainPanelOptions {
  /** Attach the brain at this address. Resolves to the plain reason it can't, or null. */
  addAddress(address: string, signal: AbortSignal): Promise<string | null>;
  /** Attach a brain from picked files. Resolves to the plain reason it can't, or null. */
  addFiles(files: File[]): Promise<string | null>;
  watch(): void;
  stopWatching(): void;
  /** Measure its lap time on this device (A6 box 5). */
  time(): void;
  stopTiming(): void;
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
  private readonly timing: HTMLElement;
  private readonly timeBtn: HTMLButtonElement;
  private readonly timeResult: HTMLElement;
  private timingState: "idle" | "running" = "idle";
  private shareable = false;
  private fits = true;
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
    // A6 box 5: a lap time measured here goes in links, for others to check.
    this.timeBtn = button("Time its laps", { small: true, className: "brain-time", onClick: () => this.toggleTiming() });
    this.timeResult = el("p", { className: "b-detail brain-timed" });
    this.timeResult.setAttribute("aria-live", "polite");
    this.timing = el(
      "div",
      { className: "brain-timing" },
      el("p", { className: "b-detail" }, "Runs it 8 times on this device to measure its lap time, so links you share can say it."),
      el("div", { className: "brain-buttons" }, this.timeBtn),
      this.timeResult,
    );
    this.attached = el(
      "div",
      { className: "brain-attached" },
      this.nameEl,
      this.licenseEl,
      this.shareEl,
      this.fitNote,
      el("div", { className: "brain-buttons" }, this.watchBtn, remove),
      this.timing,
    );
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
    this.nameEl.textContent = `Brain: ${sharedName(info.name, "Untitled brain")}${info.fromFile ? " (from this device)" : ""}`;
    this.licenseEl.textContent = info.license ? `License: ${licenseLabel(info.license)}` : "License: not stated";
    this.shareEl.textContent = info.shareNote ?? "Links you share include this brain. Whoever opens one gets exactly this file, or nothing.";
    this.shareable = info.shareNote === null;
    this.setTiming("idle", "");
  }

  /** A changed body: the brain won't drive it (null clears the note). */
  setFit(note: string | null): void {
    this.fitNote.textContent = note ?? "";
    this.fitNote.hidden = note === null;
    this.watchBtn.hidden = note !== null;
    this.fits = note === null;
    this.syncTiming();
  }

  /**
   * Timing its laps: running (the button stops it) or idle, and what to say
   * (the lap time, why there's none, or "" to keep what's there).
   */
  setTiming(state: "idle" | "running", text?: string): void {
    const changed = state !== this.timingState;
    this.timingState = state;
    this.timeBtn.textContent = state === "running" ? "Stop timing" : "Time its laps";
    if (text !== undefined) this.timeResult.textContent = text;
    this.syncTiming();
    // The progress and the lap time sit under the button, often below the sheet's fold on a phone.
    // Scroll once when timing starts and once with the result, not on every progress tick.
    if (text && (changed || state === "idle") && !this.timing.hidden && this.root.open) this.timeResult.scrollIntoView({ block: "nearest" });
  }

  /** Only a brain links can include, on a body it fits, can be timed for a link (what was said about its last timing stays). */
  private syncTiming(): void {
    this.timing.hidden = !this.shareable;
    this.timeBtn.hidden = !this.fits && this.timingState === "idle";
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

  private toggleTiming(): void {
    if (this.timingState === "idle") this.opts.time();
    else this.opts.stopTiming();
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
