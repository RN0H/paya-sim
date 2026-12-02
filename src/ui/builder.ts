/**
 * The builder panel: start from a template, pick parts, toggle sensors.
 * Every change produces a new RobotSpec and calls `onChange`; the app
 * recompiles and reloads the sim. Built from native form controls (radio
 * groups, checkboxes) so it works with a keyboard and screen readers.
 *
 * DOM only: the editing rules live in ./builderModel.ts (unit-tested).
 */
import { cloneSpec, spotWords, type MountSpot, type RobotSpec } from "../robot/spec";
import { TEMPLATES, templateSpec } from "../robot/templates";
import {
  builderErrors,
  jointWords,
  mountNotes,
  partOptions,
  SPOT_CHOICES,
  withMount,
  withMountPoint,
  withMountSpot,
  withoutIngredient,
  withoutMount,
  sensorOptions,
  withColor,
  withName,
  withPart,
  withSensor,
  type PartField,
} from "./builderModel";
import { button, el, select } from "./components";

/** What the builder shows about one of the user's own ingredients. */
export interface IngredientInfo {
  name: string;
  /** Its attachment points' names, in card order. */
  points: string[];
  joint: "none" | "hinge" | "slide";
}

export interface BuilderOptions {
  initial: RobotSpec;
  /**
   * A valid spec to build. Return an error message if it couldn't be loaded
   * (the previous scene keeps running), or null on success.
   */
  onChange(spec: RobotSpec): string | null;
  /** Look up one of the user's own ingredients (A9), for the "On your robot" list. */
  ingredient?(id: string): IngredientInfo | undefined;
  /** How a robot's name is said aloud (#53: a name a link brought is filtered); as written when absent. */
  shownName?(name: string): string;
}

const PART_LEGENDS: Record<PartField, string> = { chassis: "Chassis", wheels: "Wheels", motor: "Motors" };
const DEFAULT_COLOR = "#3366cc";

let uid = 0;

export class BuilderPanel {
  private current: RobotSpec;
  /** Whether the sim is running this panel's robot (vs. another scene). */
  private showing = false;
  private readonly nameInput: HTMLInputElement;
  private readonly nameError: HTMLElement;
  private readonly colorInput: HTMLInputElement;
  private readonly errorBox: HTMLElement;
  private readonly notice: HTMLElement;
  private readonly status: HTMLElement;
  private readonly radios = new Map<PartField, HTMLInputElement[]>();
  private readonly sensorBoxes: HTMLInputElement[] = [];
  /** The "Ingredients (parts)" section: "My ingredients" (A9) is added at its end. */
  readonly ingredientsSection: HTMLElement;
  /** "On your robot" (A9): the user's own ingredients fitted to this robot. The app places it after "My ingredients". */
  readonly mountsSection: HTMLElement;
  private readonly mountList: HTMLUListElement;
  private readonly mountNotes: HTMLElement;

  constructor(
    form: HTMLFormElement,
    private readonly opts: BuilderOptions,
  ) {
    this.current = cloneSpec(opts.initial);
    form.noValidate = true;
    form.addEventListener("submit", (e) => e.preventDefault());

    // ---- Not-showing notice ------------------------------------------------
    const showBtn = button("Show my robot", { small: true, className: "b-show" });
    showBtn.addEventListener("click", () => this.apply(this.current, `${this.opts.shownName ? this.opts.shownName(this.current.name) : this.current.name} is in the scene.`));
    this.notice = el("p", { className: "b-notice" }, "Another scene is running. ", showBtn);
    this.notice.hidden = true;

    // ---- Templates ---------------------------------------------------------
    const templates = el("fieldset", { className: "b-templates" }, el("legend", {}, "Start from a template"));
    for (const t of TEMPLATES) {
      const btn = button(el("span", { className: "b-template-name" }, t.spec.name), { className: "b-template" });
      btn.append(el("span", { className: "b-detail" }, t.blurb));
      btn.dataset.template = t.id;
      btn.addEventListener("click", () => this.apply(templateSpec(t.id), `Started from ${t.spec.name}.${this.partsNote()}`, true));
      templates.append(btn);
    }

    // ---- Name and colour ---------------------------------------------------
    const nameId = `b-name-${++uid}`;
    const nameErrId = `${nameId}-error`;
    this.nameInput = el("input", { id: nameId, type: "text", autocomplete: "off", spellcheck: false });
    this.nameInput.setAttribute("aria-describedby", nameErrId);
    this.nameError = el("p", { id: nameErrId, className: "b-field-error" });
    // Announced when the message changes (not on every keystroke).
    this.nameError.setAttribute("aria-live", "polite");
    this.nameError.hidden = true;
    // Show name problems while typing; rebuild when the edit is committed.
    this.nameInput.addEventListener("input", () => this.showErrors(this.pending()));
    this.nameInput.addEventListener("change", () => this.apply(this.pending(), "Renamed.", true));

    const colorId = `b-color-${++uid}`;
    this.colorInput = el("input", { id: colorId, type: "color" });
    this.colorInput.addEventListener("change", () => this.apply(withColor(this.current, this.colorInput.value), "Repainted."));

    const nameRow = el(
      "div",
      { className: "b-row" },
      el("div", { className: "b-name" }, el("label", { htmlFor: nameId }, "Name"), this.nameInput),
      el("div", { className: "b-color" }, el("label", { htmlFor: colorId }, "Colour"), this.colorInput),
    );

    // ---- Parts -------------------------------------------------------------
    const partSets = (["chassis", "wheels", "motor"] as const).map((field) => {
      const set = el("fieldset", { className: "b-choices" }, el("legend", {}, PART_LEGENDS[field]));
      const group = `b-${field}-${++uid}`;
      const inputs: HTMLInputElement[] = [];
      for (const o of partOptions(field)) {
        const input = el("input", { type: "radio", name: group, value: o.id });
        input.addEventListener("change", () => {
          if (input.checked) this.apply(withPart(this.current, field, o.id), `${o.label} fitted.`);
        });
        // Clicking the part already fitted fires no "change"; if another scene
        // is running, that click should still bring the robot back.
        input.addEventListener("click", () => {
          if (!this.showing && this.current[field] === o.id) this.apply(this.current, `${o.label} fitted.`);
        });
        inputs.push(input);
        set.append(
          el("label", { className: "b-choice" }, input, el("span", { className: "b-choice-name" }, o.label), el("span", { className: "b-detail" }, o.detail)),
        );
      }
      this.radios.set(field, inputs);
      return set;
    });

    // ---- Sensors -----------------------------------------------------------
    const sensors = el("fieldset", { className: "b-choices" }, el("legend", {}, "Sensors"));
    for (const o of sensorOptions()) {
      const box = el("input", { type: "checkbox", value: o.id });
      box.addEventListener("change", () =>
        this.apply(withSensor(this.current, o.id, box.checked), `${o.label} ${box.checked ? "added" : "removed"}.`),
      );
      this.sensorBoxes.push(box);
      sensors.append(
        el("label", { className: "b-choice" }, box, el("span", { className: "b-choice-name" }, o.label), el("span", { className: "b-detail" }, o.detail)),
      );
    }

    this.errorBox = el("div", { className: "b-errors" });
    this.errorBox.setAttribute("role", "alert");
    this.errorBox.hidden = true;
    this.status = el("p", { className: "visually-hidden" });
    this.status.setAttribute("role", "status");

    // ---- Ingredients (the Paya kitchen word for parts, with the plain word beside it) ----
    const ingredientsId = `b-ingredients-${++uid}`;
    const ingredients = el(
      "section",
      { className: "b-ingredients" },
      el("h3", { id: ingredientsId }, "Ingredients (parts)"),
      el("p", { className: "b-detail" }, "Mix and match: each one changes how your robot moves or senses."),
      ...partSets,
      sensors,
    );
    ingredients.setAttribute("aria-labelledby", ingredientsId);
    this.ingredientsSection = ingredients;

    // ---- On your robot (A9) ---------------------------------------------------
    const mountsId = `b-mounts-${++uid}`;
    this.mountList = el("ul", { className: "b-mine-list b-mounts-list" });
    this.mountNotes = el("p", { className: "b-detail b-mounts-notes" });
    this.mountsSection = el(
      "section",
      { className: "b-mine b-mounts" },
      el("h4", { id: mountsId }, "On your robot"),
      el("p", { className: "b-detail" }, "Your own parts fitted to this robot. Pick where each one goes."),
      this.mountList,
      this.mountNotes,
    );
    this.mountsSection.setAttribute("aria-labelledby", mountsId);
    this.mountsSection.hidden = true;

    form.append(this.notice, templates, nameRow, this.nameError, ingredients, this.errorBox, this.status);
    this.sync(true);
  }

  /** The last spec that was built (always valid). */
  get spec(): RobotSpec {
    return cloneSpec(this.current);
  }

  /** The current spec with the name as typed (may be invalid). */
  private pending(): RobotSpec {
    return withName(this.current, this.nameInput.value);
  }

  /** Start over from a template (as if its button was pressed). */
  useTemplate(id: string): void {
    const spec = templateSpec(id);
    this.apply(spec, `Started from ${spec.name}.${this.partsNote()}`, true);
  }

  /** Said when a new robot replaces one carrying the user's own parts. */
  private partsNote(): string {
    return this.current.ingredients?.length ? " Your own parts came off; put them back from My ingredients." : "";
  }

  /** Build `spec` as if the user had picked it here (the guided tour changes the robot this way). */
  useSpec(spec: RobotSpec, said: string): void {
    this.apply(cloneSpec(spec), said, true);
  }

  /**
   * Fit one of the user's own ingredients to the robot, on the first free
   * spot. Returns the plain reason when it can't be, else null.
   */
  attach(id: string, name: string): string | null {
    const r = withMount(this.current, id, name);
    if (!r.ok) {
      this.showOther([r.message]);
      return r.message;
    }
    return this.apply(r.spec, r.said);
  }

  /**
   * Take every copy of ingredient `id` off the robot (it was removed from My
   * ingredients). When another scene is running, it stays running: the
   * robot is rebuilt without the part the next time it's shown.
   */
  detachIngredient(id: string, name: string): void {
    if (!(this.current.ingredients ?? []).some((m) => m.id === id)) return;
    const next = withoutIngredient(this.current, id);
    if (!this.showing) {
      this.current = next;
      this.sync(false);
      return;
    }
    this.apply(next, `"${name}" was taken off your robot.`);
  }

  /**
   * Tell the panel whether the sim is running its robot. When it isn't (the
   * user picked another scene), the panel says so and offers to show it.
   */
  setShowing(showing: boolean): void {
    this.showing = showing;
    this.notice.hidden = showing;
  }

  /**
   * Try a new spec: show errors inline, or build it.
   * `withTypedName`: the change is about the name (or replaces it, like a
   * template), so the Name field follows the result. Otherwise a name the
   * user is still fixing is left in the field, with its error.
   */
  private apply(next: RobotSpec, said: string, withTypedName = false): string | null {
    const errs = builderErrors(next);
    if (errs.name.length || errs.other.length) {
      this.showErrors(next);
      return [...errs.name, ...errs.other].join(" ");
    }
    const failure = this.opts.onChange(next);
    if (failure) {
      this.showOther([failure]);
      this.sync(false);
      return failure;
    }
    this.current = cloneSpec(next);
    this.sync(withTypedName);
    this.showErrors(this.pending());
    this.announce(said);
    return null;
  }

  private announce(text: string): void {
    // Clear first so a repeated message ("Small chassis fitted.") is re-read.
    this.status.textContent = "";
    requestAnimationFrame(() => (this.status.textContent = text));
  }

  /** Show validation errors for `spec`; returns true when there are none. */
  private showErrors(spec: RobotSpec): boolean {
    const errs = builderErrors(spec);
    const nameMsg = errs.name.join(" ");
    if (this.nameError.textContent !== nameMsg) this.nameError.textContent = nameMsg;
    this.nameError.hidden = nameMsg === "";
    this.nameInput.setAttribute("aria-invalid", String(nameMsg !== ""));
    this.showOther(errs.other);
    return errs.name.length === 0 && errs.other.length === 0;
  }

  private showOther(errors: string[]): void {
    this.errorBox.replaceChildren(...(errors.length ? [el("strong", {}, "Can't build this robot yet: "), errors.join(" ")] : []));
    this.errorBox.hidden = errors.length === 0;
  }

  /** Put the controls in line with the current spec. */
  private sync(resetName: boolean): void {
    const s = this.current;
    if (resetName) this.nameInput.value = s.name;
    this.colorInput.value = s.color ?? DEFAULT_COLOR;
    for (const [field, inputs] of this.radios) for (const i of inputs) i.checked = i.value === s[field];
    for (const b of this.sensorBoxes) b.checked = (s.sensors as string[]).includes(b.value);
    this.renderMounts();
  }

  /** Redraw "On your robot" (also after an ingredient's details change). */
  renderMounts(): void {
    const mounts = this.current.ingredients ?? [];
    const focused = this.mountList.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.focusKey : undefined;
    this.mountList.replaceChildren(
      ...mounts.map((m, index) => {
        const info = this.opts.ingredient?.(m.id);
        const name = info?.name ?? "A part that's no longer in My ingredients";
        const nameId = `b-mount-${++uid}`;
        const where = select(`${nameId}-spot`, SPOT_CHOICES);
        where.value = m.spot;
        where.dataset.focusKey = `${index}-spot`;
        where.setAttribute("aria-label", `Where ${info?.name ?? "this part"} goes`);
        where.addEventListener("change", () => {
          const spot = where.value as MountSpot;
          this.apply(withMountSpot(this.current, index, spot), `"${name}" moved ${spotWords(spot)}.`);
        });
        // Each label stays beside its menu when the row wraps on a phone.
        const field = (label: string, control: HTMLSelectElement) => el("span", { className: "b-mount-field" }, el("label", { htmlFor: control.id, className: "b-mount-label" }, label), control);
        const controls: HTMLElement[] = [field("Where", where)];
        if (info && info.points.length > 1) {
          const point = select(`${nameId}-point`, info.points.map((p, i) => ({ value: String(i), label: p })));
          point.value = String(m.point);
          point.dataset.focusKey = `${index}-point`;
          point.setAttribute("aria-label", `Touches at: which point of ${info.name} touches the robot`);
          point.addEventListener("change", () => this.apply(withMountPoint(this.current, index, Number(point.value)), `"${name}" is now attached at ${point.selectedOptions[0]?.text ?? "that point"}.`));
          controls.push(field("Touches at", point));
        }
        const off = button("Take off", {
          small: true,
          variant: "quiet",
          className: "b-mount-off",
          ariaLabel: `Take off: ${info?.name ?? "this part"}`,
          onClick: () => {
            this.apply(withoutMount(this.current, index), `"${name}" was taken off your robot.`);
            // Keep focus in the list, or on the section heading's list when it's now empty.
            const offs = this.mountList.querySelectorAll<HTMLButtonElement>(".b-mount-off");
            const putBack = [...this.ingredientsSection.querySelectorAll<HTMLElement>(".b-mine-attach")];
            const nextFocus = offs[Math.min(index, offs.length - 1)] ?? putBack.find((b) => b.getAttribute("aria-label") === `Put on robot: ${info?.name}`) ?? putBack[0];
            nextFocus?.focus();
          },
        });
        off.dataset.focusKey = `${index}-off`;
        return el(
          "li",
          { className: "b-mine-item b-mount" },
          el(
            "div",
            { className: "b-mine-text" },
            el("span", { className: "b-choice-name", id: nameId }, name),
            el("span", { className: "b-detail" }, info ? jointWords(info.joint) : "Take it off, or add it to My ingredients again."),
            el("div", { className: "b-mount-controls" }, ...controls),
          ),
          off,
        );
      }),
    );
    const notes = mountNotes(this.current);
    this.mountNotes.textContent = notes.join(" ");
    this.mountNotes.hidden = notes.length === 0;
    this.mountsSection.hidden = mounts.length === 0;
    if (focused) this.mountList.querySelector<HTMLElement>(`[data-focus-key="${focused}"]`)?.focus();
  }
}
