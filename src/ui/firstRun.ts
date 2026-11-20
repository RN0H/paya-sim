/**
 * First-run experience: the DOM part. The logic (what to remember, the tour's
 * steps, the "see the difference" sentence) is in firstRunModel.ts.
 *
 * - Welcome: a modal card asking "What do you want to try?" with four big
 *   choices and a way out. The rest of the page is inert while it shows.
 * - Guide: a small card over the sim that walks through the tour, one step at
 *   a time. It never blocks the sim, and every step can be skipped.
 */
import { TEMPLATES } from "../robot/templates";
import { button, el, iconButton, toggle } from "./components";
import { GUIDE_SECONDS, metres, sameChoice, sharedHash, stepLabel, type GuideChoice, type GuideStep } from "./firstRunModel";

const SVG_NS = "http://www.w3.org/2000/svg";

/** A 24×24 line icon from path data. */
function icon(...paths: string[]): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "24");
  svg.setAttribute("height", "24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}

const ICONS = {
  drive: () => icon("M5 17h14v-5l-2-5H7l-2 5z", "M7 17v2M17 17v2", "M5 12h14"),
  build: () => icon("M14 7l3-3 3 3-3 3", "M4 20l9-9", "M14 4l6 6", "M4 14l6 6"),
  challenge: () => icon("M6 21V4", "M6 4h11l-2 4 2 4H6"),
  link: () => icon("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1", "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"),
  close: () => icon("M6 6l12 12", "M18 6L6 18"),
};

export type WelcomeChoice = "tour" | "build" | "challenge" | "skip";

export interface WelcomeOptions {
  /** A choice was made (the welcome has already closed). */
  onChoose(choice: WelcomeChoice): void;
  /** Open a pasted share link's `#s=…` part on this site. */
  onOpenLink(hash: string): void;
  /** Show Offerings, the gallery (A8). The welcome has already closed. */
  onOfferings(): void;
  /** Elements made inert while the welcome shows (the rest of the page). */
  background: HTMLElement[];
}

/** The "What do you want to try?" screen. */
export class Welcome {
  readonly root: HTMLElement;
  private readonly first: HTMLButtonElement;
  private readonly linkForm: HTMLFormElement;
  private readonly linkField: HTMLInputElement;
  private readonly linkError: HTMLElement;
  private returnFocus: HTMLElement | null = null;

  constructor(private readonly opts: WelcomeOptions) {
    const choose = (c: WelcomeChoice) => () => {
      this.close();
      opts.onChoose(c);
    };
    const choice = (id: string, ic: SVGElement, title: string, text: string, onClick: () => void) => {
      const b = el(
        "button",
        { type: "button", className: "fr-choice", id },
        el("span", { className: "fr-choice-icon" }, ic),
        el("span", { className: "fr-choice-text" }, el("strong", {}, title), el("span", {}, text)),
      );
      b.addEventListener("click", onClick);
      return b;
    };
    this.first = choice("fr-tour", ICONS.drive(), "Drive a robot", "A one-minute tour: pick a robot, watch it go, change it, share it.", choose("tour"));
    const linkBtn = choice("fr-link", ICONS.link(), "Open something shared", "Paste a recipe link someone sent you.", () => this.showLinkForm());
    linkBtn.setAttribute("aria-expanded", "false");
    linkBtn.setAttribute("aria-controls", "fr-link-form");

    this.linkField = el("input", { id: "fr-link-field", type: "url", className: "fr-link-field", placeholder: "https://…#s=…", autocomplete: "off" });
    this.linkField.setAttribute("aria-describedby", "fr-link-error");
    this.linkError = el("p", { id: "fr-link-error", className: "fr-link-error", role: "alert" });
    this.linkForm = el(
      "form",
      { id: "fr-link-form", className: "fr-link-form" },
      el("label", { htmlFor: "fr-link-field" }, "Shared link"),
      el("div", { className: "fr-link-row" }, this.linkField, button("Open", { variant: "primary", className: "fr-link-open" })),
      this.linkError,
    );
    (this.linkForm.querySelector(".fr-link-open") as HTMLButtonElement).type = "submit";
    this.linkForm.hidden = true;
    // Our own check explains what a share link looks like; the browser's would only say "enter a URL".
    this.linkForm.noValidate = true;
    this.linkForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const hash = sharedHash(this.linkField.value);
      if (!hash) {
        this.linkError.textContent = "";
        requestAnimationFrame(() => (this.linkError.textContent = "That doesn't look like a Paya Sim link. Shared links have “#s=” in them."));
        this.linkField.focus();
        return;
      }
      this.close();
      opts.onOpenLink(hash);
    });
    this.linkForm.dataset.toggle = linkBtn.id;

    // A8: the gallery has its own address (?offerings), so this is a link; a tap opens it in place.
    const offeringsLink = el("a", { className: "fr-offerings", href: "?offerings" }, el("strong", {}, "Offerings"), ": robots people made to share");
    offeringsLink.addEventListener("click", (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      this.close();
      opts.onOfferings();
    });

    const heading = el("h2", { id: "fr-title" }, "What do you want to try?");
    this.root = el(
      "div",
      { id: "welcome", className: "fr-welcome" },
      el(
        "div",
        { className: "fr-card ui-dialog" },
        el("p", { className: "fr-hello" }, "Welcome to Paya Sim"),
        heading,
        el("p", { className: "fr-lede" }, "Robots you can build, drive and share, right here. Nothing to install."),
        el(
          "div",
          { className: "fr-choices" },
          this.first,
          choice("fr-build", ICONS.build(), "Build your own", "Pick ingredients (parts) and make a robot that's yours.", choose("build")),
          choice("fr-challenge", ICONS.challenge(), "Take on a challenge", "Follow a line, find a way out of a maze.", choose("challenge")),
          linkBtn,
        ),
        this.linkForm,
        offeringsLink,
        button("Skip, let me look around", { variant: "quiet", className: "fr-skip", onClick: choose("skip") }),
      ),
    );
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-labelledby", "fr-title");
    this.root.dataset.noDrive = "";
    this.root.hidden = true;
    this.root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        opts.onChoose("skip");
      } else if (e.key === "Tab") this.trapTab(e);
    });
    document.body.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  show(): void {
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.linkForm.hidden = true;
    this.linkError.textContent = "";
    this.root.querySelector("#fr-link")!.setAttribute("aria-expanded", "false");
    this.root.hidden = false;
    for (const b of this.opts.background) b.inert = true;
    this.first.focus();
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    for (const b of this.opts.background) b.inert = false;
    this.returnFocus?.focus?.();
  }

  private showLinkForm(): void {
    this.linkForm.hidden = false;
    this.root.querySelector("#fr-link")!.setAttribute("aria-expanded", "true");
    this.linkField.focus();
  }

  /** Keep Tab inside the card (aria-modal: the page behind is inert, but not every browser has `inert`). */
  private trapTab(e: KeyboardEvent): void {
    const focusable = [...this.root.querySelectorAll<HTMLElement>("button, input, a[href]")].filter((x) => x.getClientRects().length > 0);
    if (focusable.length === 0) return;
    const firstEl = focusable[0]!;
    const lastEl = focusable[focusable.length - 1]!;
    if (e.shiftKey && document.activeElement === firstEl) {
      e.preventDefault();
      lastEl.focus();
    } else if (!e.shiftKey && document.activeElement === lastEl) {
      e.preventDefault();
      firstEl.focus();
    }
  }
}

export interface GuideOptions {
  /** Load a ready-made robot and run the demo drive. */
  onPick(templateId: string): void;
  /** Run the demo drive again on the robot as it is. */
  onReplay(): void;
  /** The drive of `step` was interrupted (Reset, a scene change, Run): drive it again. */
  onRetry(step: "move" | "compare"): void;
  /** Apply the "one thing" and run the demo drive again. */
  onTry(choice: GuideChoice): void;
  /** Make and copy the share link (the tour is finished). */
  onShare(): void;
  /** The tour was skipped. */
  onSkip(): void;
}

/** The guided tour card. Main drives it: it says which step to show and what happened. */
export class Guide {
  readonly root: HTMLElement;
  private readonly count: HTMLElement;
  private readonly heading: HTMLHeadingElement;
  private readonly body: HTMLElement;
  /** One live region for the whole tour, so updates are announced (a freshly inserted one often isn't). */
  private readonly status: HTMLElement;
  private step: GuideStep | null = null;

  constructor(private readonly opts: GuideOptions) {
    this.count = el("p", { className: "fr-count" });
    this.heading = el("h2", { id: "guide-title", tabIndex: -1 });
    this.body = el("div", { className: "fr-guide-body" });
    this.status = el("p", { className: "fr-status", role: "status" });
    const skip = iconButton(ICONS.close(), "Skip the tour", { variant: "quiet", className: "fr-guide-skip" });
    skip.addEventListener("click", () => {
      this.hide();
      opts.onSkip();
    });
    this.root = el(
      "section",
      { id: "guide", className: "fr-guide ui-dialog" },
      el("div", { className: "fr-guide-head" }, el("div", {}, this.count, this.heading), skip),
      this.status,
      this.body,
    );
    this.root.setAttribute("aria-labelledby", "guide-title");
    this.root.dataset.noDrive = "";
    this.root.hidden = true;
    // No Escape here: skipping is for good, so it takes the × button (Escape keeps closing panels).
  }

  get current(): GuideStep | null {
    return this.root.hidden ? null : this.step;
  }

  hide(): void {
    this.root.hidden = true;
    this.step = null;
  }

  /** Step 1: pick a ready-made robot. */
  showPick(): void {
    const list = el("div", { className: "fr-robots", role: "group" });
    list.setAttribute("aria-label", "Ready-made robots");
    for (const t of TEMPLATES) {
      const b = el("button", { type: "button", className: "fr-robot" }, el("strong", {}, t.spec.name), el("span", {}, t.blurb));
      b.addEventListener("click", () => this.opts.onPick(t.id));
      list.append(b);
    }
    this.render("pick", "Pick a robot", [list], "Each one is ready to go. You can change it in a moment.");
  }

  /** Step 2: the robot is driving; `distance` arrives once the drive is over. */
  showMove(name: string, distance: number | null): void {
    const said =
      distance === null
        ? `${name} is driving straight ahead for ${GUIDE_SECONDS} seconds. Watch it go!`
        : `${name} went ${metres(distance)} in ${GUIDE_SECONDS} seconds.`;
    const again = button("Watch again", { onClick: () => this.opts.onReplay(), disabled: distance === null });
    const next = button("Next", { variant: "primary", disabled: distance === null });
    next.dataset.next = "change";
    this.render("move", "Watch it go", [el("div", { className: "fr-actions" }, again, next)], said, distance === null);
  }

  /** The drive on this step stopped before it finished: say so and offer to drive again. */
  showInterrupted(): void {
    const step = this.current;
    if (step !== "move" && step !== "compare") return;
    const again = button("Drive again", { variant: "primary", onClick: () => this.opts.onRetry(step) });
    this.render(step, step === "move" ? "Watch it go" : "See the difference", [el("div", { className: "fr-actions" }, again)], "The drive stopped before it finished.");
  }

  /** Step 3: change one thing. */
  showChange(current: GuideChoice): void {
    const wheels = toggle("guide-wheels", "Big wheels", current.bigWheels);
    const motors = toggle("guide-motors", "Fast motors", current.fastMotors);
    const tryIt = button("Try it", {
      variant: "primary",
      onClick: () => {
        const choice = { bigWheels: wheels.input.checked, fastMotors: motors.input.checked };
        if (sameChoice(choice, current)) {
          this.say("Flip a switch first, then try it.");
          return;
        }
        this.opts.onTry(choice);
      },
    });
    this.render("change", "Change one thing", [
      el("div", { className: "fr-toggles" }, wheels.root, motors.root),
      el("div", { className: "fr-actions" }, tryIt),
    ], "Flip a switch, then try it to see what changes.");
  }

  /** Step 4: the robot drives again with the change; `text` arrives once it's done. */
  showCompare(text: string | null, onChangeAgain: () => void): void {
    const again = button("Change something else", { onClick: onChangeAgain, disabled: text === null });
    const next = button("Next", { variant: "primary", disabled: text === null });
    next.dataset.next = "share";
    this.render("compare", "See the difference", [el("div", { className: "fr-actions" }, again, next)], text ?? `Driving again for ${GUIDE_SECONDS} seconds…`, text === null);
  }

  /** Step 5: share it. */
  showShare(): void {
    const share = button("Share it", { variant: "primary", onClick: () => this.opts.onShare() });
    this.render("share", "Share it", [el("div", { className: "fr-actions" }, share)], "Make a recipe: a link to your robot. Anyone who opens it gets their own copy to drive and remix.");
  }

  /** Put a message in the live region (cleared first, so a repeat is announced again). */
  private say(text: string): void {
    this.status.textContent = "";
    requestAnimationFrame(() => (this.status.textContent = text));
  }

  /** Wire a "Next" button (marked with data-next) to a callback. */
  onNext(cb: (to: GuideStep) => void): void {
    this.root.addEventListener("click", (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("button[data-next]") : null;
      if (b && !b.disabled) {
        e.stopImmediatePropagation();
        cb(b.dataset.next as GuideStep);
      }
    }, true);
  }

  /**
   * Show a step. A new step moves focus to its heading (so keyboard and
   * screen-reader users hear where they are); an update to the same step
   * (e.g. the drive finished) keeps focus where it was, unless it was on a
   * button that was just replaced.
   */
  private render(step: GuideStep, title: string, content: Node[], text: string, waiting = false): void {
    const sameStep = this.step === step && !this.root.hidden;
    const hadFocus = this.root.contains(document.activeElement) && document.activeElement !== this.heading;
    this.step = step;
    this.root.dataset.step = step;
    this.root.setAttribute("aria-busy", String(waiting));
    this.count.textContent = stepLabel(step);
    this.heading.textContent = title;
    this.body.replaceChildren(...content);
    // A new step's text is read with its heading; an update to the same step is announced.
    if (sameStep) this.say(text);
    else this.status.textContent = text;
    this.root.hidden = false;
    if (!sameStep) this.heading.focus();
    else if (hadFocus) {
      // The button that had focus was replaced: land on this step's main action.
      const main = this.body.querySelector<HTMLButtonElement>(".ui-btn--primary:not(:disabled)") ?? this.heading;
      main.focus();
    }
  }
}
