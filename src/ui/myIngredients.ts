/**
 * The "My ingredients" part of the builder (A9): add an ingredient file
 * (file picker, or drop it on the page), see your own parts, remove them.
 * Every file passes the A3 gate (`validateIngredient`) before it's kept, or is
 * refused with the plain-language reason. Kept only in this browser.
 *
 * DOM only: the rules live in ./myIngredientsModel.ts (unit-tested).
 */
import type { Checked, ValidIngredient } from "../robot/ingredient";
import { button, el, toast } from "./components";
import { describeIngredient, importIngredient, shortName, type IngredientStore, type StoredIngredient } from "./myIngredientsModel";
import { ShareIngredientDialog } from "./shareIngredient";

export interface MyIngredientsOptions {
  /** Where ingredients are kept (IndexedDB, or the page-lifetime fallback). */
  store: Promise<IngredientStore>;
  /** The A3 gate, bound to the physics engine. */
  validate(bytes: Uint8Array): Checked<ValidIngredient>;
  /**
   * Open the card editor for a 3D file (.stl, .xml, .mjz). It hands the
   * finished package to `submit`. Resolves to the plain reason when the file
   * can't be used, else null. Without it, only ingredient files can be added.
   */
  makeIngredient?(fileName: string, bytes: Uint8Array, submit: (fileName: string, text: string) => Promise<string | null>): Promise<string | null>;
  /**
   * Fit an ingredient to the robot being built. Resolves to the plain reason
   * when the ingredient itself can't be used (shown here), else null (the
   * builder shows its own problems, like a full robot). Without it, there's no "Put on robot".
   */
  attach?(item: StoredIngredient): Promise<string | null>;
  /** Called after an ingredient was removed (the robot should drop it too). */
  removed?(item: StoredIngredient): void;
  /**
   * "Share": publish a part (box 4). `check` downloads the link the maker
   * pasted and resolves to the plain reason it isn't this exact file, or null.
   * Without it, there's no "Share" button.
   */
  share?: { background: HTMLElement[]; check(item: StoredIngredient, url: string, signal: AbortSignal): Promise<string | null> };
}

/** 3D files that go to the card editor rather than being read as an ingredient file. */
export const isModelFile = (name: string): boolean => /\.(stl|xml|mjz)$/i.test(name);

let uid = 0;

export class MyIngredients {
  readonly root: HTMLElement;
  private items: StoredIngredient[] = [];
  private store: IngredientStore | null = null;
  private readonly list: HTMLUListElement;
  private readonly empty: HTMLElement;
  private readonly note: HTMLElement;
  private readonly errorBox: HTMLElement;
  private readonly addBtn: HTMLButtonElement;
  private readonly input: HTMLInputElement;
  private busy = false;
  private shareDialog: ShareIngredientDialog | null = null;
  /** Resolves once the stored list has been read (tests and the app can wait on it). */
  readonly ready: Promise<void>;

  constructor(private readonly opts: MyIngredientsOptions) {
    const headingId = `b-mine-${++uid}`;
    const inputId = `${headingId}-file`;
    this.input = el("input", { id: inputId, type: "file", accept: opts.makeIngredient ? ".json,.stl,.xml,.mjz,application/json,model/stl" : ".json,application/json", className: "visually-hidden" });
    // The visible button opens the picker; the input itself is out of the tab order.
    this.input.tabIndex = -1;
    this.input.setAttribute("aria-hidden", "true");
    this.input.addEventListener("change", () => {
      const file = this.input.files?.[0];
      this.input.value = ""; // allow adding the same file again after fixing it
      if (file) void this.importFile(file);
    });
    this.addBtn = button("Add an ingredient", { small: true, className: "b-mine-add", onClick: () => {
        if (!this.busy) this.input.click();
      },
    });
    this.addBtn.setAttribute("aria-describedby", `${headingId}-about`);

    this.list = el("ul", { className: "b-mine-list" });
    this.empty = el("p", { className: "b-detail b-mine-empty" }, "None yet.");
    this.note = el("p", { className: "b-detail b-mine-note" }, "This browser won't keep them after you close the page.");
    this.note.hidden = true;
    this.errorBox = el("div", { className: "b-errors b-mine-error" });
    this.errorBox.setAttribute("role", "alert");
    this.errorBox.hidden = true;

    this.root = el(
      "section",
      { className: "b-mine" },
      el("h4", { id: headingId }, "My ingredients"),
      el(
        "p",
        { className: "b-detail", id: `${headingId}-about` },
        opts.makeIngredient
          ? "Your own parts, made from a 3D file (.stl, or a MuJoCo .xml or .mjz) or added from an ingredient file (.json). They stay in this browser until you share them."
          : "Your own parts, added from an ingredient file (.json). They stay in this browser until you share them.",
        // Dropping needs a mouse: phones don't show this part.
        el("span", { className: "b-mine-drop" }, " You can also drop the file on the page."),
      ),
      this.note,
      this.list,
      this.empty,
      this.errorBox,
      el("div", { className: "b-mine-actions" }, this.addBtn, this.input),
    );
    this.root.setAttribute("aria-labelledby", headingId);
    this.render();
    this.ready = this.load();
  }

  /** The ingredients shown, newest first. */
  get ingredients(): readonly StoredIngredient[] {
    return this.items;
  }

  private async load(): Promise<void> {
    this.store = await this.opts.store;
    this.note.hidden = this.store.lasting;
    this.items = await this.store.list();
    this.render();
  }

  /**
   * Check a file and keep it if it passes. Returns true when it was added.
   * A 3D file opens the card editor instead (true when the editor opened).
   */
  async importFile(file: File): Promise<boolean> {
    if (this.busy) {
      this.showError(`Still checking the last file. Add "${shortName(file.name)}" again in a moment.`);
      return false;
    }
    const makeIngredient = this.opts.makeIngredient;
    if (makeIngredient && isModelFile(file.name)) {
      await this.ready;
      const bytes = await readBytes(file);
      if (!bytes) {
        this.showError(`Couldn't read "${shortName(file.name)}". Try adding it again.`);
        return false;
      }
      let refused: string | null;
      try {
        refused = await makeIngredient(file.name, bytes, (name, text) => this.importText(name, text));
      } catch {
        refused = `Couldn't open "${shortName(file.name)}" to make an ingredient. Try adding it again.`;
      }
      this.showError(refused);
      return refused === null;
    }
    this.setBusy(true);
    try {
      await this.ready;
      // Let "Checking…" show before the physics check holds the page for a moment.
      await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      const bytes = await readBytes(file);
      if (!bytes) {
        this.showError(`Couldn't read "${shortName(file.name)}". Try adding it again.`);
        return false;
      }
      const refused = await this.importBytes(file.name, bytes);
      this.showError(refused);
      return refused === null;
    } finally {
      this.setBusy(false);
    }
  }

  /** Check and keep a package the card editor made. Resolves to the plain reason it was refused, or null. */
  private async importText(fileName: string, text: string): Promise<string | null> {
    await this.ready;
    const refused = await this.importBytes(fileName, new TextEncoder().encode(text));
    if (refused === null) this.showError(null);
    return refused;
  }

  private async importBytes(fileName: string, bytes: Uint8Array): Promise<string | null> {
    const result = importIngredient(fileName, bytes, (b) => this.opts.validate(b), this.items, Date.now());
    if (!result.ok) return result.message;
    const saved = await this.store!.put(result.item);
    this.items = [result.item, ...this.items];
    this.render();
    const said = saved
      ? `Added "${result.item.name}" to My ingredients.`
      : `Added "${result.item.name}" for now, but this browser couldn't save it for next time.`;
    toast(said); // also read out by screen readers
    return null;
  }

  private async removeItem(item: StoredIngredient, index: number): Promise<void> {
    if (!(await this.store!.remove(item.id))) {
      this.showError(`Couldn't remove "${item.name}": this browser wouldn't change its saved parts. Try again.`);
      return;
    }
    this.showError(null);
    this.items = this.items.filter((i) => i.id !== item.id);
    this.render();
    this.opts.removed?.(item);
    toast(`Removed "${item.name}".`);
    // Keep focus in the list (the next item's Remove button), or on Add when the list is empty.
    const buttons = this.list.querySelectorAll<HTMLButtonElement>(".b-mine-remove");
    (buttons[Math.min(index, buttons.length - 1)] ?? this.addBtn).focus();
  }

  /** The ingredient with this id, if it's in the list. */
  find(id: string): StoredIngredient | undefined {
    return this.items.find((i) => i.id === id);
  }

  /** The "Share this ingredient" dialog (made on first use). */
  get sharing(): ShareIngredientDialog | null {
    return this.shareDialog;
  }

  private openShare(item: StoredIngredient): void {
    const share = this.opts.share;
    if (!share) return;
    this.shareDialog ??= new ShareIngredientDialog({
      background: share.background,
      check: (i, url, signal) => share.check(i, url, signal),
      shared: (i, url) => this.markShared(i, url),
    });
    this.shareDialog.open(item);
  }

  private async markShared(item: StoredIngredient, url: string): Promise<HTMLElement | null> {
    const updated: StoredIngredient = { ...item, url };
    const saved = await this.store!.put(updated);
    this.items = this.items.map((i) => (i.id === item.id ? updated : i));
    this.render();
    toast(
      saved
        ? `“${item.name}” is shared. Recipes that use it can be shared now.`
        : `“${item.name}” is shared for now, but this browser couldn't save its link for next time.`,
    );
    // The list was redrawn: focus goes back to this part's (new) Shared button.
    const index = this.items.findIndex((i) => i.id === item.id);
    return this.list.querySelectorAll<HTMLButtonElement>(".b-mine-share")[index] ?? null;
  }

  private async attachItem(item: StoredIngredient): Promise<void> {
    this.showError(await this.opts.attach!(item));
  }

  private render(): void {
    this.list.replaceChildren(
      ...this.items.map((item, index) => {
        const remove = button("Remove", {
          small: true,
          variant: "quiet",
          className: "b-mine-remove",
          ariaLabel: `Remove ${item.name}`,
          onClick: () => void this.removeItem(item, index),
        });
        const attach = this.opts.attach
          ? button("Put on robot", {
              small: true,
              className: "b-mine-attach",
              ariaLabel: `Put on robot: ${item.name}`,
              onClick: () => void this.attachItem(item),
            })
          : null;
        const share = this.opts.share
          ? button(item.url ? "Shared" : "Share", {
              small: true,
              variant: "quiet",
              className: "b-mine-share",
              ariaLabel: item.url ? `Shared: ${item.name}. Change its link` : `Share ${item.name}`,
              onClick: () => this.openShare(item),
            })
          : null;
        return el(
          "li",
          { className: "b-mine-item" },
          el(
            "div",
            { className: "b-mine-text" },
            el("span", { className: "b-choice-name" }, item.name),
            el("span", { className: "b-detail" }, describeIngredient(item)),
            ...(this.opts.share ? [el("span", { className: "b-detail b-mine-where" }, item.url ? "Shared: recipes that use it can be shared." : "Only in this browser.")] : []),
          ),
          el("div", { className: "b-mine-buttons" }, ...(attach ? [attach] : []), ...(share ? [share] : []), remove),
        );
      }),
    );
    this.list.hidden = this.items.length === 0;
    this.empty.hidden = this.items.length > 0;
  }

  private setBusy(busy: boolean): void {
    this.busy = busy;
    // aria-disabled, not disabled: a disabled button loses keyboard focus.
    this.addBtn.setAttribute("aria-disabled", String(busy));
    this.addBtn.textContent = busy ? "Checking the ingredient…" : "Add an ingredient";
  }

  private showError(message: string | null): void {
    if (message === null && this.errorBox.hidden) return;
    // Clear first, so the same refusal twice in a row is read out again.
    this.errorBox.textContent = "";
    this.errorBox.hidden = message === null;
    if (message !== null) requestAnimationFrame(() => (this.errorBox.textContent = message));
  }
}

async function readBytes(file: File): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    return null;
  }
}
