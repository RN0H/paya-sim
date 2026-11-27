/**
 * The ingredient card editor (A9): make an ingredient from a 3D file (STL,
 * or an MJCF .xml / .mjz). One screen, every choice already filled in with a
 * sensible default, so "Add to My ingredients" works straight away:
 *
 *   a 3D preview (tap the part to add an attachment point; drag to turn it),
 *   name, size (units, for STL), material (and the weight it gives),
 *   attachment points (tap, or pick a side), how it moves, license,
 *   and under "Details" the simplified shape it bumps into things as.
 *
 * Modal over the page, phone first (a full-height sheet on small screens),
 * keyboard and screen reader friendly: the side picker does everything a tap
 * on the preview does. The rules live in ./cardEditorModel.ts (unit-tested);
 * the package it makes goes through the same A3 gate as any ingredient file.
 */
import type { Mujoco } from "../physics/engine";
import { PartPreview, type SurfacePick } from "../render/partPreview";
import { readModelFile } from "../robot/modelSource";
import { MAX_NAME_CHARS } from "../robot/ingredient";
import { button, cssToken, el, iconButton, select } from "./components";
import {
  COLLISION_CHOICES,
  JOINT_CHOICES,
  LICENSE_CHOICES,
  MATERIAL_CHOICES,
  SIDES,
  UNITS,
  describePoint,
  describeSize,
  draftPackage,
  draftProblems,
  fitProblem,
  massProblem,
  openPreview,
  partBounds,
  partMass,
  sidePoint,
  sizeProblem,
  startDraft,
  tappedPoint,
  unitScale,
  type Bounds,
  type CardDraft,
  type SideId,
  type UploadedPart,
} from "./cardEditorModel";
import { formatMass, shortName } from "./myIngredientsModel";

export interface CardEditorOptions {
  mj: Mujoco;
  /** Elements made inert while the editor shows (the rest of the page). */
  background: HTMLElement[];
}

/**
 * Hand the finished package (JSON text) to My ingredients. Resolves to null
 * when it was added (the editor closes), or the plain reason it was refused
 * (the editor stays open to fix it).
 */
export type SubmitIngredient = (fileName: string, text: string) => Promise<string | null>;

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

const choices = <T extends { id: string; label: string }>(list: readonly T[]) => list.map((c) => ({ value: c.id, label: c.label }));

export class CardEditor {
  readonly root: HTMLElement;
  private readonly heading: HTMLHeadingElement;
  private readonly fromLine: HTMLElement;
  private readonly previewBox: HTMLElement;
  private readonly previewHint: HTMLElement;
  private readonly nameInput: HTMLInputElement;
  private readonly unitsRow: HTMLElement;
  private readonly units: HTMLSelectElement;
  private readonly sizeText: HTMLElement;
  private readonly material: HTMLSelectElement;
  private readonly massText: HTMLElement;
  private readonly pointList: HTMLUListElement;
  private readonly side: HTMLSelectElement;
  private readonly joint: HTMLSelectElement;
  private readonly license: HTMLSelectElement;
  private readonly collisionRow: HTMLElement;
  private readonly collision: HTMLSelectElement;
  private readonly collisionNote: HTMLElement;
  private readonly fitNote: HTMLElement;
  private readonly errorBox: HTMLElement;
  private readonly addBtn: HTMLButtonElement;
  private readonly foot: HTMLElement;
  private readonly announcer: HTMLElement;

  private preview: PartPreview | null = null;
  private part: UploadedPart | null = null;
  private draft: CardDraft | null = null;
  private bounds: Bounds | null = null;
  private submit: SubmitIngredient | null = null;
  private returnFocus: HTMLElement | null = null;
  private busy = false;
  private opening = false;
  /** Counts openings, so a late answer can't act on a newer card. */
  private session = 0;

  constructor(private readonly opts: CardEditorOptions) {
    const field = (id: string, label: string, control: HTMLElement, ...after: HTMLElement[]) =>
      el("div", { className: "ce-field" }, el("label", { htmlFor: id }, label), control, ...after);

    this.heading = el("h2", { id: "ce-title", tabIndex: -1 }, "Make an ingredient (part)");
    this.fromLine = el("p", { className: "ce-lede" });
    this.previewBox = el("div", { className: "ce-preview" });
    this.previewHint = el("p", { className: "b-detail ce-hint", id: "ce-hint" });

    this.nameInput = el("input", { id: "ce-name", type: "text", maxLength: MAX_NAME_CHARS, autocomplete: "off", className: "ce-input" });
    this.nameInput.addEventListener("input", () => this.change({ name: this.nameInput.value }));

    this.units = select("ce-units", choices(UNITS));
    this.units.addEventListener("change", () => this.changeUnits(this.units.value as CardDraft["units"]));
    this.sizeText = el("p", { className: "b-detail ce-out", id: "ce-size" });
    this.sizeText.setAttribute("aria-live", "polite");
    this.unitsRow = field("ce-units", "The file's units", this.units);
    this.units.setAttribute("aria-describedby", "ce-size");

    this.material = select("ce-material", choices(MATERIAL_CHOICES));
    this.material.addEventListener("change", () => this.change({ material: this.material.value as CardDraft["material"] }, true));
    this.massText = el("p", { className: "b-detail ce-out", id: "ce-mass" });
    this.massText.setAttribute("aria-live", "polite");
    this.material.setAttribute("aria-describedby", "ce-mass");

    this.pointList = el("ul", { className: "ce-points" });
    this.side = select("ce-side", choices(SIDES));
    const addPoint = button("Add point", { small: true, className: "ce-add-point", onClick: () => this.addSidePoint(this.side.value as SideId) });

    this.joint = select("ce-joint", choices(JOINT_CHOICES));
    this.joint.addEventListener("change", () => this.change({ joint: this.joint.value as CardDraft["joint"] }));
    this.license = select("ce-license", choices(LICENSE_CHOICES));
    this.license.addEventListener("change", () => this.change({ license: this.license.value }));

    this.collision = select("ce-collision", choices(COLLISION_CHOICES));
    this.collision.addEventListener("change", () => this.changeCollision(this.collision.value as CardDraft["collision"]));
    this.collisionRow = field("ce-collision", "Bumps into things as", this.collision);
    this.collisionNote = el("p", { className: "b-detail" });
    this.fitNote = el("p", { className: "b-detail ce-out ce-out--bad", id: "ce-fit" });
    this.fitNote.setAttribute("aria-live", "polite");
    this.collision.setAttribute("aria-describedby", "ce-fit");

    this.errorBox = el("div", { className: "b-errors ce-error", role: "alert" });
    this.errorBox.hidden = true;
    this.announcer = el("p", { className: "visually-hidden", role: "status" });

    this.addBtn = button("Add to My ingredients", { variant: "primary", className: "ce-add", onClick: () => void this.finish() });
    const cancel = button("Cancel", { variant: "quiet", className: "ce-cancel", onClick: () => this.close() });
    this.foot = el("div", { className: "ce-foot" }, this.errorBox, el("div", { className: "ce-actions" }, cancel, this.addBtn));
    const close = iconButton(closeIcon(), "Close without adding", { variant: "quiet", className: "ce-close", onClick: () => this.close() });

    const section = (title: string, ...children: (HTMLElement | string)[]) => el("section", { className: "ce-section" }, el("h3", {}, title), ...children);

    this.root = el(
      "div",
      { id: "card-editor", className: "ce-backdrop" },
      el(
        "div",
        { className: "ce-card ui-dialog" },
        el("div", { className: "ui-dialog-head ce-head" }, this.heading, close),
        this.fromLine,
        this.previewBox,
        this.previewHint,
        section("Name", field("ce-name", "What is it called?", this.nameInput)),
        section("Size and weight", this.unitsRow, this.sizeText, field("ce-material", "Made of", this.material), this.massText),
        section(
          "Attachment points",
          el("p", { className: "b-detail", id: "ce-points-about" }, "Where it connects to a robot. Tap the part above to add one, or pick a side."),
          this.pointList,
          el("div", { className: "ce-side-row" }, field("ce-side", "Side", this.side), addPoint),
        ),
        section("How it moves", field("ce-joint", "When it's on a robot", this.joint)),
        section("License", field("ce-license", "Others may use it under", this.license), el("p", { className: "b-detail" }, "It stays in this browser until you share it. Once shared, others may use it under this license.")),
        el("details", { className: "ce-details" }, el("summary", {}, "Details"), this.collisionRow, this.fitNote, this.collisionNote),
        // The reason a part was refused sits in the same sticky footer as Add, so on a phone it shows
        // where the person is looking instead of below the fold (#49).
        this.foot,
        this.announcer,
      ),
    );
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-labelledby", "ce-title");
    this.root.dataset.noDrive = "";
    this.root.hidden = true;
    document.body.append(this.root);
  }

  /**
   * Keys while open, caught on the window before the page's own handlers: focus
   * can fall to <body> (a tap on plain text), and Escape must still close this
   * editor, not the builder behind it.
   */
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      // Escape that closes a dropdown's own list doesn't throw the card away.
      if (e.target instanceof HTMLSelectElement) return;
      e.preventDefault();
      e.stopPropagation();
      this.close();
    } else if (e.key === "Tab") this.trapTab(e);
  };

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** The 3D preview, when the browser could make one (tests use it to find the part on screen). */
  get previewView(): PartPreview | null {
    return this.preview;
  }

  /** The editor's current card choices (tests). */
  get current(): CardDraft | null {
    return this.draft;
  }

  /**
   * Read `bytes` and open the editor. Resolves to the plain reason when the
   * file can't be made into an ingredient (the editor doesn't open), else null.
   */
  async open(fileName: string, bytes: Uint8Array, submit: SubmitIngredient): Promise<string | null> {
    const shown = shortName(fileName);
    if (this.isOpen || this.opening) return `Finish or close the part you're making first, then add "${shown}".`;
    this.opening = true;
    try {
      return await this.openNow(fileName, shown, bytes, submit);
    } finally {
      this.opening = false;
    }
  }

  private async openNow(fileName: string, shown: string, bytes: Uint8Array, submit: SubmitIngredient): Promise<string | null> {
    const model = await readModelFile(fileName, bytes);
    if (!model.ok) return `Couldn't use "${shown}". ${model.reasons[0] ?? ""}`.trim();
    const part = startDraft(this.opts.mj, fileName, model.value);
    if (!part.ok) return `Couldn't use "${shown}". ${part.reasons[0] ?? ""}`.trim();
    this.part = part.value;
    this.draft = { ...part.value.draft, attachments: [...part.value.draft.attachments] };
    this.submit = submit;
    this.fromLine.textContent = `From "${shown}". Every choice has a starting value: check them, then add it.`;
    this.nameInput.value = this.draft.name;
    this.units.value = this.draft.units;
    this.unitsRow.hidden = !!part.value.unitsFixed;
    this.material.value = this.draft.material;
    this.joint.value = this.draft.joint;
    this.license.value = this.draft.license;
    this.collision.value = this.draft.collision;
    const stl = part.value.kind === "stl";
    this.collisionRow.hidden = !stl;
    this.collisionNote.textContent = stl
      ? "A simpler shape keeps the simulation fast. We picked the closest one; the see-through shape in the preview shows it."
      : "This part bumps into things as its own simple shapes.";
    this.showError(null);
    this.setBusy(false);

    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.root.hidden = false;
    this.session++;
    window.addEventListener("keydown", this.onKey, true);
    for (const b of this.opts.background) b.inert = true;
    this.makePreview();
    this.refresh(true);
    this.heading.focus();
    return null;
  }

  close(): void {
    // While the part is being checked it may already be on its way into My ingredients: wait for the answer.
    if (this.root.hidden || this.busy) return;
    this.root.hidden = true;
    window.removeEventListener("keydown", this.onKey, true);
    for (const b of this.opts.background) b.inert = false;
    this.preview?.dispose();
    this.preview = null;
    this.part = null;
    this.draft = null;
    this.submit = null;
    this.returnFocus?.focus?.();
  }

  // ---- changes -------------------------------------------------------------------------

  private change(patch: Partial<CardDraft>, remass = false): void {
    if (!this.draft) return;
    Object.assign(this.draft, patch);
    this.showError(null); // the last refusal was about the card as it was
    if (remass) this.updateMass();
  }

  private changeUnits(units: CardDraft["units"]): void {
    if (!this.draft) return;
    this.showError(null);
    // Points were placed on the part: they grow and shrink with it.
    const k = unitScale(units) / unitScale(this.draft.units);
    this.draft.attachments = this.draft.attachments.map((p) => ({ ...p, pos: p.pos.map((v) => Number((v * k).toPrecision(9))) as [number, number, number] }));
    this.draft.units = units;
    this.refresh(true);
  }

  private changeCollision(collision: CardDraft["collision"]): void {
    if (!this.draft) return;
    this.draft.collision = collision;
    this.showError(null);
    this.refresh(false);
  }

  private addSidePoint(side: SideId): void {
    if (!this.draft || !this.bounds) return;
    if (sizeProblem(this.bounds)) {
      this.say("Pick units that make the part a usable size first.");
      return;
    }
    this.addPoint(sidePoint(side, this.bounds, this.draft.attachments));
  }

  private onTap(hit: SurfacePick | null): void {
    if (!this.draft) return;
    if (this.bounds && sizeProblem(this.bounds)) {
      this.say("Pick units that make the part a usable size first.");
      return;
    }
    if (!hit) {
      this.say("That tap missed the part. Tap on the part itself.");
      return;
    }
    this.addPoint(tappedPoint(hit.pos, hit.normal, this.draft.attachments));
  }

  private addPoint(p: CardDraft["attachments"][number]): void {
    if (!this.draft) return;
    if (this.draft.attachments.length >= 16) {
      this.say("That's the most attachment points a part can have (16). Remove one first.");
      return;
    }
    this.draft.attachments = [...this.draft.attachments, p];
    this.renderPoints(this.draft.attachments.length - 1);
    this.say(`Added attachment point "${p.name}", ${this.bounds ? describePoint(p, this.bounds) : ""}.`);
  }

  private removePoint(index: number): void {
    if (!this.draft) return;
    const [gone] = this.draft.attachments.splice(index, 1);
    this.renderPoints();
    this.say(`Removed attachment point "${gone?.name ?? ""}".`);
    const removes = this.pointList.querySelectorAll<HTMLButtonElement>(".ce-remove-point");
    (removes[Math.min(index, removes.length - 1)] ?? this.side).focus();
  }

  // ---- drawing -------------------------------------------------------------------------

  private makePreview(): void {
    this.preview?.dispose();
    this.preview = null;
    try {
      this.preview = new PartPreview(this.previewBox, {
        background: cssToken("--color-scene"),
        marker: cssToken("--color-accent"),
        selected: cssToken("--color-focus"),
      });
      this.preview.onTap = (hit) => this.onTap(hit);
      this.previewBox.hidden = false;
      this.previewHint.textContent = "Tap the part to add an attachment point. Drag to turn it.";
    } catch {
      // No WebGL: everything still works from the side picker.
      this.previewBox.hidden = true;
      this.previewHint.textContent = "This browser can't show the 3D preview. Pick sides below to place attachment points.";
    }
  }

  /** Re-measure the part (size, weight, preview) after units or shape changed. */
  private refresh(reframe: boolean): void {
    const { part, draft } = this;
    if (!part || !draft) return;
    const b = partBounds(this.opts.mj, part, draft);
    this.bounds = b.ok ? b.value : null;
    const problem = this.bounds ? sizeProblem(this.bounds) : (b.ok ? null : b.reasons[0]!);
    this.sizeText.textContent = problem ?? (this.bounds ? `About ${describeSize(this.bounds)}.` : "");
    this.sizeText.classList.toggle("ce-out--bad", !!problem);
    if (problem) {
      this.massText.textContent = "";
    } else {
      this.updateMass();
    }
    if (this.preview && !problem) {
      const sim = openPreview(this.opts.mj, part, draft);
      if (sim.ok) {
        try {
          this.preview.show(sim.value, reframe);
        } finally {
          sim.value.dispose();
        }
      }
    }
    this.fitNote.textContent = problem ? "" : (fitProblem(this.opts.mj, part, draft) ?? "");
    this.renderPoints();
  }

  private updateMass(): void {
    if (!this.part || !this.draft) return;
    const m = partMass(this.opts.mj, this.part, this.draft);
    const problem = this.weightProblem(m);
    this.massText.textContent = problem ?? (m.ok ? `Weighs about ${formatMass(m.value)}.` : "");
    this.massText.classList.toggle("ce-out--bad", !!problem);
  }

  /** What's wrong with the part's weight (from `partMass`), or null when the gate will accept it. */
  private weightProblem(m: ReturnType<typeof partMass>): string | null {
    if (!m.ok) return m.reasons[0] ?? "The part's weight couldn't be worked out.";
    return massProblem(m.value, this.part?.unitsFixed ? "mjcf" : "mesh");
  }

  private renderPoints(selected = -1): void {
    const points = this.draft?.attachments ?? [];
    this.pointList.replaceChildren(
      ...points.map((p, i) =>
        el(
          "li",
          { className: "ce-point" },
          el("span", { className: "ce-point-text" }, el("strong", {}, p.name), " ", this.bounds ? describePoint(p, this.bounds) : ""),
          button("Remove", { small: true, variant: "quiet", className: "ce-remove-point", ariaLabel: `Remove attachment point ${p.name}`, onClick: () => this.removePoint(i) }),
        ),
      ),
    );
    if (points.length === 0) this.pointList.append(el("li", { className: "b-detail ce-point-none" }, "None yet."));
    // While the size is refused the preview still shows the last good size: don't draw points at the new one.
    if (!(this.bounds && sizeProblem(this.bounds))) this.preview?.setPoints(points, selected);
  }

  // ---- finishing -----------------------------------------------------------------------

  private async finish(): Promise<void> {
    const { part, draft, submit } = this;
    if (this.busy || !part || !draft || !submit) return;
    const problems = draftProblems(draft);
    const sizeIssue = this.bounds ? sizeProblem(this.bounds) : "The part's size couldn't be measured.";
    if (sizeIssue) problems.push(sizeIssue);
    else {
      const weightIssue = this.weightProblem(partMass(this.opts.mj, part, draft));
      if (weightIssue) problems.push(weightIssue);
    }
    if (problems.length) {
      const fixName = !draft.name.trim();
      this.showError(problems.join(" "), !fixName);
      if (fixName) this.nameInput.focus();
      return;
    }
    const session = this.session;
    this.setBusy(true);
    let added = false;
    try {
      // Let "Checking…" show before the physics check holds the page for a moment.
      await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      const text = JSON.stringify(draftPackage(part, draft));
      // The name is only used in messages: say the part's name, not a file the person never had.
      const refused = await submit(draft.name.trim(), text);
      if (refused) this.showError(refused, true);
      else added = true;
    } finally {
      this.setBusy(false);
    }
    if (added && session === this.session) this.close();
  }

  private setBusy(busy: boolean): void {
    this.busy = busy;
    this.addBtn.setAttribute("aria-disabled", String(busy));
    this.addBtn.textContent = busy ? "Checking the ingredient…" : "Add to My ingredients";
  }

  /** Show (or clear) why Add didn't work. `reveal` brings it into sight (not when focus moves to a field to fix). */
  private showError(message: string | null, reveal = false): void {
    this.errorBox.textContent = "";
    this.errorBox.hidden = message === null;
    if (message === null) return;
    requestAnimationFrame(() => {
      this.errorBox.textContent = message;
      // On a phone the footer is sticky, so it's already in sight; on a larger screen, bring it there.
      if (!reveal) return;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.foot.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    });
  }

  /** Read a short update out to screen readers. */
  private say(message: string): void {
    this.announcer.textContent = "";
    requestAnimationFrame(() => (this.announcer.textContent = message));
  }

  private trapTab(e: KeyboardEvent): void {
    const focusable = [...this.root.querySelectorAll<HTMLElement>("button, input, select, summary, canvas[tabindex]")].filter((x) => x.getClientRects().length > 0);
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
}
