import wasmUrl from "@mujoco/mujoco/mujoco.wasm?url";
import { friendlyLoadError, loadEngine, Sim, type Mujoco } from "./physics/engine";
import { SceneRenderer } from "./render/renderer";
import { SimLoop } from "./app/loop";
import { DriveInput, driveTopSpeed, wheelSpeeds } from "./app/drive";
import { maxReach, ReachArm } from "./app/reach";
import { ReachInput } from "./app/reachInput";
import { ReachCues } from "./render/reachCues";
import { LiftControl } from "./ui/liftControl";
import { REACH_ARM } from "./scenes/reach";
import { DEFAULT_SCENE_ID, findScene, SCENES } from "./scenes";
import { templateSpec } from "./robot/templates";
import { HUMANOID_ENVS, humanoidScene, type HumanoidSpec } from "./robot/humanoidSpec";
import type { RobotSpec } from "./robot/spec";
import { BuilderPanel } from "./ui/builder";
import { MyIngredients } from "./ui/myIngredients";
import type { CardEditor } from "./ui/cardEditor";
import { openIngredientStore } from "./ui/ingredientDb";
import { looksLikeIngredientFile, privateIngredientsMessage } from "./ui/myIngredientsModel";
import { fetchIngredient, ingredientRef, linkProblem, notTheSameFile, DOWNLOAD_TIMEOUT_MS, PART_CHANGED, PART_MISSING, PART_UNUSABLE, receiverMessage, recipeIngredients, refsForMounts, storedBytes } from "./ui/shareIngredientModel";
import { sha256Hex } from "./share/hash";
import { validateIngredient, type PreparedIngredient } from "./robot/ingredient";
import { mountParts } from "./robot/mount";
import { fittedProblems, SETTLE_LIMIT_LINK } from "./robot/mountCheck";
import { ROBOT_BODY } from "./robot/compile";
import { DEFAULT_ENV_ID, ENVIRONMENTS, envScene, findEnv, GoalTracker, simView, type EnvView, type TrackedStatus } from "./envs";
import { GoalBanner } from "./ui/goalBanner";
import { CodePanel } from "./ui/codePanel";
import { isSoftwareRenderer } from "./render/software";
import type { Controller } from "./control/controller";
import { formatProgramError, type Language } from "./control/api";
import { startInWorker } from "./control/host";
import { isStarterProgram, STARTER_CODE, STARTER_PYTHON } from "./control/starters";
import { claimSummary, deviceDetails, humanoidWaitingHint, sharedBrainCheckWords, sharedRunToast, shareDetails, verdictLine } from "./share/details";
import { claimCommand, isStandardClaim, standardSeeds } from "./policy/score";
import { compareEngine, type VerifyOutcome } from "./share/version";

/** The remix bar's line for a claim not measured from the world's standard starts (#95). */
const NOT_STANDARD_HEADLINE = "This recipe claims a score, but it wasn't measured from the world's standard starting spots, so it can't be checked.";
import { recipeMjz } from "./share/mjz";
import { sharedName, sharedPartWords, UNTITLED_PART } from "./share/outsideText";
import { decodeShare, migrateShare, payloadFromHash, remixOf, SHARE_VERSION, makeShareLink, shareProblem, shareUrl, stripBlockIds, type ShareCore, type ShareState } from "./share/link";
import type { IngredientRef, ClaimedResult, PolicyRef, WeightFormat } from "./share/link";
import type { HumanoidReply } from "./policy/humanoidTrial";
import type { PolicyClaimReply, PolicyClaimRequest, PolicyParseReply, PolicyRolloutReply, PolicyRolloutRequest } from "./policy/testHooks";
import type { LivePolicy } from "./policy/live";
import { madeForThisBody, otherBodyNote } from "./policy/fit";
import type { OwnClaim } from "./policy/ownClaim";
import { brainForLink, type AttachedBrain } from "./policy/attach";
import { askBrainHost, brainHost, gettingBrainFrom, isKnownBrainHost, notDownloaded } from "./policy/fetch";
import { BrainPanel } from "./ui/brainPanel";
import type { Mlp } from "./policy/mlp";
import { RemixBar, ShareDialog, type LinkResult } from "./ui/share";
import { cssToken, toast } from "./ui/components";
import { Guide, Welcome } from "./ui/firstRun";
import { createHint } from "./ui/hint";
import { padHowTo, worldRoom } from "./ui/worldRoom";
import { describeScene, MoveWatcher, viewLabel, yawOf, type FloorPose, type SceneFacts } from "./ui/sceneWords";
import { findOffering, Offerings } from "./ui/offerings";
import { OFFERING_PARAM, offeringUrl } from "./ui/offeringsModel";
import {
  applyChoice,
  choiceOf,
  compareText,
  GUIDE_PROGRAM,
  GUIDE_SECONDS,
  markFirstRun,
  pageStorage,
  readFirstRun,
  shouldWelcome,
  type GuideChoice,
  type GuideStep,
} from "./ui/firstRunModel";
import "./style.css";

/** Larger files are almost certainly not a single-file MJCF model. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const CUSTOM_OPTION = "__custom";
const BUILD_OPTION = "__build";
const HUMANOID_OPTION = "__humanoid";
/** Scene id for the robot made in the builder. */
const BUILD_SCENE = "build";
/** Scene id for a recipe's humanoid (A7), in its world. */
const HUMANOID_SCENE = "humanoid";
/** The camera on the humanoid (#147): a sphere round its middle (m) that takes in a ~1.3 m figure. */
const HUMANOID_VIEW = { height: 0.6, radius: 0.85 };

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/** Hooks for automated browser tests (tests/e2e). Not a public API. */
export interface TestHooks {
  ready: boolean;
  error: string | null;
  time(): number;
  stats(): { fps: number; realtimeFactor: number; lowQuality: boolean };
  bodyPos(name: string): [number, number, number];
  /** The reaching arm's target (where its hand is heading), or null outside that scene. */
  reachTarget(): [number, number, number] | null;
  /** The reaching arm's lift (m) and whether the aim is out of reach, or null outside that scene. */
  reach(): { lift: number; outOfReach: boolean } | null;
  /** Where a world point (MuJoCo coordinates) is on the page, in client pixels (null: behind the camera). */
  screenPoint(x: number, y: number, z: number): { x: number; y: number } | null;
  setDrive(forward: number, turn: number): void;
  reset(): void;
  /** Id of the bundled scene shown, or "custom" for a user's file. */
  scene(): string;
  /** Model name of the scene shown (MJCF `<mujoco model="...">`). */
  modelName(): string;
  /** Last load error shown to the user, or null. */
  loadError(): string | null;
  /** Environment the robot is in ("build" scene only), or null. */
  env(): string | null;
  /** The environment goal's status, or null outside an environment. */
  goal(): TrackedStatus | null;
  /** Number of geoms currently drawn. */
  drawnGeoms(): number;
  /** The robot spec the builder shows (read-only: tests build through the UI). */
  builderSpec(): RobotSpec;
  /** Camera position in render coordinates. */
  cameraPos(): [number, number, number];
  /** The controller program: "none" (never run or stopped), "running" or "failed", its last error and wheel command. */
  program(): {
    state: "none" | "running" | "failed";
    error: string | null;
    wheels: { left: number; right: number };
    time: number;
    /** The running program's language, or null. */
    language: Language | null;
    /** False while a Python program waits for Python to load. */
    loaded: boolean;
  };
  /**
   * The sim's path since the program last started, one row per physics step
   * (the first 2,000): [sim time, x, y, z of the "rover" body, ...all of qpos].
   */
  programTrace(): number[][];
  /** The 3D sky colour as "#rrggbb" (follows light/dark mode). */
  sceneColor(): string;
  /** The stock floor's colour as "#rrggbb", or "" when the scene has none. */
  floorColor(): string;
  /** Whether the camera glides after a drag (off with reduced motion). */
  cameraDamping(): boolean;
  /** Whether the camera is keeping the robot in view (#25). */
  cameraFollow(): boolean;
  /** A4: parse a brain file in the policy worker (layer sizes, or the refusal). */
  policyParse(bytes: number[], format: WeightFormat, name: string, padTo?: number, probe?: number[]): Promise<PolicyParseReply>;
  /** A4: parse a brain file, then roll it out headlessly for each seed with this page's MuJoCo (trace hashes). */
  policyRollout(req: PolicyRolloutRequest): Promise<PolicyRolloutReply>;
  /** A5: parse a brain file, then measure its claim (claim.ts) with this page's MuJoCo. */
  policyClaim(req: PolicyClaimRequest): Promise<PolicyClaimReply>;
  /** A7: the G1 humanoid's physics and brain path in this page (testHooks.ts `humanoidCheck`). */
  humanoidCheck(seconds: number): Promise<HumanoidReply>;
  /**
   * A3/A4: the shared brain playing in the live sim ("Watch it drive itself"):
   * its state, why it stopped, policy ticks so far, and the trace hash of
   * its first `trace.steps` physics steps (null until that many have run).
   */
  policy(): { state: "none" | "loading" | "running" | "failed"; error: string | null; ticks: number; trace: { steps: number; hash: string | null } };
  /** A6 box 1: the brain given to the robot built here, or null. */
  ownBrain(): {
    name: string;
    sha256: string;
    url: string;
    robot: string;
    license: string;
    shareable: boolean;
    driving: boolean;
    /** A6 box 5: "Time its laps" running, and the lap time measured here that links carry (null when none). */
    timing: boolean;
    claim: ClaimedResult | null;
  } | null;
  /** A6: "Check it on this device": running, and the last verdict (null until one finishes). */
  check(): { running: boolean; verdict: { kind: string; reason?: string; message: string } | null };
  /** A6: shorten the check's time limit, to test "didn't finish" when it's too slow. */
  setCheckTimeout(ms: number): void;
  /** First run: is the welcome showing, which tour step is showing (null: none), and the last demo drive's distance. */
  firstRun(): { welcome: boolean; step: GuideStep | null; distance: number | null };
}

declare global {
  interface Window {
    __paiSim: TestHooks;
  }
}

interface Current {
  sim: Sim;
  /** Bundled scene id, "custom" (a user's file) or "build" (the builder's robot). */
  sceneId: string;
  /** For the "build" scene: the environment it's in. */
  envId: string | null;
  /** Actuator ids and the top speed (rad/s) the drive pad commands. */
  drive: { left: number; right: number; maxSpeed: number } | null;
  /** The "reach" scene's arm, whose hand follows the pointer. */
  reach: ReachArm | null;
}

async function main(): Promise<void> {
  const hooks: TestHooks = (window.__paiSim = {
    ready: false,
    error: null,
    time: () => 0,
    stats: () => ({ fps: 0, realtimeFactor: 0, lowQuality: false }),
    bodyPos: () => [0, 0, 0],
    reachTarget: () => null,
    reach: () => null,
    screenPoint: () => null,
    setDrive: () => {},
    reset: () => {},
    scene: () => "",
    modelName: () => "",
    loadError: () => null,
    env: () => null,
    goal: () => null,
    drawnGeoms: () => 0,
    builderSpec: () => templateSpec("hauler"),
    cameraPos: () => [0, 0, 0],
    program: () => ({ state: "none", error: null, wheels: { left: 0, right: 0 }, time: 0, language: null, loaded: false }),
    programTrace: () => [],
    sceneColor: () => "",
    floorColor: () => "",
    cameraDamping: () => true,
    cameraFollow: () => false,
    firstRun: () => ({ welcome: false, step: null, distance: null }),
    policyParse: () => Promise.resolve({ error: "not ready", layers: [] }),
    policyRollout: () => Promise.resolve({ error: "not ready", runs: [] }),
    policyClaim: () => Promise.resolve({ error: "not ready", score: null, traceHash: "", laps: [] }),
    humanoidCheck: () => Promise.reject(new Error("not ready")),
    policy: () => ({ state: "none", error: null, ticks: 0, trace: { steps: 0, hash: null } }),
    ownBrain: () => null,
    check: () => ({ running: false, verdict: null }),
    setCheckTimeout: () => {},
  });

  const status = $("#status");
  /** The browser's fetch, as the ingredient download wants it (no cookies, no referrer). */
  const browserFetch = (url: string, init: RequestInit) => fetch(url, init);
  /** Aborts after `ms` (AbortSignal.timeout isn't in older Safari). */
  const timeoutSignal = (ms: number): AbortSignal => {
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  };
  /** Aborts when either signal does (AbortSignal.any isn't in older Safari). */
  const anySignal = (a: AbortSignal, b: AbortSignal): AbortSignal => {
    const both = new AbortController();
    for (const s of [a, b]) {
      if (s.aborted) both.abort();
      else s.addEventListener("abort", () => both.abort(), { once: true });
    }
    return both.signal;
  };
  try {
    status.textContent = "Loading physics engine…";
    const mj: Mujoco = await loadEngine({ locateFile: () => wasmUrl });
    const params = new URLSearchParams(location.search);

    // A share link (#s=…) is the whole sim: it wins over ?scene= / ?env=.
    // A broken one falls back to the default scene, with a message.
    const payload = payloadFromHash(location.hash);
    let opened: ShareState | null = null;
    let linkError: string | null = null;
    if (payload !== null) {
      status.textContent = "Opening the shared recipe…";
      const read = await decodeShare(payload);
      // Old (v1) links open exactly as before; re-sharing them makes a current link.
      if (read.ok) opened = migrateShare(read.state);
      else linkError = read.error;
    }
    const openedUrl = location.href;
    // Pasting another link into this tab only changes the fragment: open it properly.
    // (and going Back from a link's page to the plain site shows the plain site).
    window.addEventListener("hashchange", (e) => {
      if (payloadFromHash(location.hash) !== null || payloadFromHash(new URL(e.oldURL).hash) !== null) location.reload();
    });

    const picker = $<HTMLSelectElement>("#scene-picker");
    for (const s of SCENES) picker.add(new Option(s.name, s.id));

    // ?env=<id> opens the builder's robot in an environment (with the
    // template that suits it); otherwise ?scene=<id> picks a bundled scene.
    const wantsEnv = payload === null && params.has("env");
    let envId = wantsEnv ? findEnv(params.get("env")).id : DEFAULT_ENV_ID;
    let initialSpec = templateSpec(wantsEnv ? findEnv(envId).suggestedTemplate : "hauler");
    let first: Current | null = null;
    /** A7: the opened recipe's humanoid (the one `HUMANOID_SCENE` shows), if it has one. */
    let shownHumanoid: HumanoidSpec | null = null;
    /** #53: names an opened link brought. They're the sender's words, so they're shown filtered; a name the person types stays as written. */
    const linkNames = new Set<string>();
    if (opened?.robot) linkNames.add(opened.robot.name);
    if (opened?.humanoid) linkNames.add(opened.humanoid.name);
    const shownName = (name: string, fallback?: string): string => (linkNames.has(name) ? sharedName(name, fallback) : name);
    /** The scene that shows the opened recipe's own robot: its humanoid, or the builder's robot. */
    const recipeScene = () => (opened?.humanoid ? HUMANOID_SCENE : BUILD_SCENE);
    /** A9: ingredients that passed the gate this session, by id (the user's own are checked again before first use). */
    const checkedParts = new Map<string, PreparedIngredient>();
    /** A9: shared ingredients the opened link brought, by id (they travel on when the recipe is re-shared). */
    const linkRefs = new Map<string, IngredientRef>();
    /** A part's name as we say it: one a link brought is filtered like a link's robot name (#70, #53). */
    const partShown = (name: string, id: string): string => (linkRefs.has(id) ? sharedName(name, UNTITLED_PART) : name);
    /** A rover's own parts that passed the gate here, for a check or timing run in the worker (#69). One missing is left out, and the run says so. */
    const partsFor = (spec: RobotSpec): [string, PreparedIngredient][] =>
      (spec.ingredients ?? []).flatMap((m): [string, PreparedIngredient][] => {
        const prep = checkedParts.get(m.id);
        return prep ? [[m.id, prep]] : [];
      });
    /** Download, fingerprint-check and gate a link's parts. Resolves to the plain reason the recipe can't open, or null. */
    const loadLinkParts = async (mounts: readonly { id: string }[], refs: readonly IngredientRef[] | undefined): Promise<string | null> => {
      const needed = refsForMounts(mounts, refs);
      if (!needed) return PART_MISSING;
      // Downloaded side by side, each with a time limit: a slow site must never stop the page loading.
      const downloads = await Promise.all(needed.map((ref) => fetchIngredient(ref.url, ref.sha256, browserFetch, PART_CHANGED, timeoutSignal(DOWNLOAD_TIMEOUT_MS))));
      for (const [i, ref] of needed.entries()) {
        const got = downloads[i]!;
        if (!got.ok) return receiverMessage(got);
        // Whoever made it, every ingredient passes the gate before use.
        const checked = validateIngredient(mj, got.bytes);
        // Never the gate's own reason: it can quote the file, and a link's file must not speak in our voice (#70).
        if (!checked.ok) return PART_UNUSABLE;
        checkedParts.set(ref.sha256, checked.value.prepared);
        linkRefs.set(ref.sha256, ref);
      }
      return null;
    };
    if (opened?.robot?.ingredients?.length) {
      // The sharer's own parts: downloaded, fingerprint-checked and gated before the robot is built.
      status.textContent = "Downloading the recipe's parts…";
      const problem = await loadLinkParts(opened.robot.ingredients, opened.ingredients);
      if (problem) {
        linkError = problem;
        opened = null;
      }
    }
    if (opened?.robot) {
      // Validated already, but a link must never stop the page from loading.
      let mounted;
      let fitProblem: string | null = null;
      if (opened.robot.ingredients?.length) {
        // A link's part names go through the same filter as its robot's name in what we say (#70, #53).
        const fitted = mountParts(opened.robot, (id) => checkedParts.get(id), partShown);
        if (fitted.ok) mounted = fitted.value;
        else fitProblem = fitted.reasons.join(" ");
      }
      const built = envScene(findEnv(opened.env), opened.robot, mounted);
      try {
        if (fitProblem) throw new Error(fitProblem);
        if (!built.ok) throw new Error(built.errors.join(" "));
        const sim = new Sim(mj, built.xml);
        const robot = opened.robot;
        const partName = (i: number) => {
          const id = robot.ingredients![i]!.id;
          const name = checkedParts.get(id)?.pkg.card.name;
          return name === undefined ? "This part" : partShown(name, id);
        };
        // Refused before it's shown: a part in the ground, or one that kicks the robot when left alone (#54, #133).
        const grounded = fittedProblems(sim, robot, partName, SETTLE_LIMIT_LINK);
        if (grounded.length) {
          sim.dispose();
          throw new Error(grounded.join(" "));
        }
        first = makeCurrent(sim, BUILD_SCENE, opened.env!);
        envId = opened.env!;
        initialSpec = opened.robot;
      } catch (err) {
        linkError = `The robot in this link can't be built: ${friendlyLoadError(err)}`;
        opened = null;
      }
    } else if (opened?.humanoid) {
      // A7: a recipe's humanoid, standing at the start of its world (the walkway).
      const built = humanoidScene(findEnv(opened.env), opened.humanoid);
      try {
        if (!built.ok) throw new Error(built.errors.join(" "));
        first = makeCurrent(new Sim(mj, built.xml), HUMANOID_SCENE, opened.env!);
        shownHumanoid = opened.humanoid;
        // The builder's robot goes in the same world if the person switches to it.
        envId = opened.env!;
      } catch (err) {
        linkError = `The humanoid in this link can't be built: ${friendlyLoadError(err)}`;
        opened = null;
      }
    } else if (wantsEnv) {
      const built = envScene(findEnv(envId), initialSpec);
      if (built.ok) first = makeCurrent(new Sim(mj, built.xml), BUILD_SCENE, envId);
    }
    if (!first) {
      const initial = findScene(opened?.scene ?? (payload === null ? params.get("scene") : null));
      first = makeCurrent(new Sim(mj, initial.xml), initial.id, null);
    }
    let cur: Current = first;

    const envPicker = $<HTMLSelectElement>("#env-picker");
    // Shown while a scene other than "My robot" runs: picking any environment then loads the robot into it.
    const envPlaceholder = new Option("Challenges…", "");
    envPlaceholder.disabled = true;
    envPicker.add(envPlaceholder);
    for (const e of ENVIRONMENTS) envPicker.add(new Option(e.name, e.id));

    /** The goal of the environment the robot is in (null outside one), and its view of the sim. */
    let goal: GoalTracker | null = null;
    let goalView: EnvView | null = null;
    const trackGoal = () => {
      goal = cur.envId ? new GoalTracker(findEnv(cur.envId)) : null;
      goalView = goal ? simView(cur.sim) : null;
    };
    trackGoal();

    /**
     * The guided tour's demo drive (see firstRunModel.ts): where the robot
     * started and how far it got after GUIDE_SECONDS of sim time. Measured
     * inside the physics step, so it's the same on every device.
     */
    let demo: { ctl: Controller; start: [number, number] | null; distance: number | null } | null = null;
    let onDemoDone: ((distance: number) => void) | null = null;
    /** Runs the current demo drive again from the start (Reset, or after an interruption). */
    let demoRetry: (() => void) | null = null;
    const measureDemo = (s: Sim) => {
      if (!demo || demo.distance !== null) return;
      const id = s.bodyId("rover");
      if (id < 0) return;
      const x = s.data.xpos[3 * id]!;
      const y = s.data.xpos[3 * id + 1]!;
      if (!demo.start) demo.start = [x, y];
      if (s.time < GUIDE_SECONDS) return;
      const d = (demo.distance = Math.hypot(x - demo.start[0], y - demo.start[1]));
      // Tell the UI after the step, not from inside it.
      const done = onDemoDone;
      setTimeout(() => done?.(d), 0);
    };

    const view = new SceneRenderer($("#viewport"));
    // Follow the device's light/dark and reduced-motion settings, live.
    const darkQuery = matchMedia("(prefers-color-scheme: dark)");
    const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
    // The reaching arm's depth cues (ring, drop line, height grid, reach outline).
    const reachCues = new ReachCues({ center: REACH_ARM.shoulder, radius: maxReach() });
    view.addOverlay(reachCues.group);
    const applyTheme = () => {
      reachCues.setColor(cssToken("--color-accent"));
      view.setBackground(cssToken("--color-scene"));
      view.setFloorColor(cssToken("--color-floor"));
      view.setReducedMotion(motionQuery.matches);
    };
    applyTheme();
    hooks.sceneColor = () => view.backgroundHex();
    hooks.floorColor = () => view.floorHex();
    hooks.cameraDamping = () => view.controls.enableDamping;
    // addEventListener on MediaQueryList needs Safari 14+; older ones keep the first theme.
    darkQuery.addEventListener?.("change", applyTheme);
    motionQuery.addEventListener?.("change", applyTheme);
    view.load(cur.sim);
    // Keep the rover in view while it drives (#25). Scenes without one (the
    // reaching arm, a file someone opened) keep a still camera.
    // "Find my robot": shown once the person has panned away from the robot.
    // #45: the 3D view in words, for screen readers. The canvas is a labelled
    // image (its label kept current, at most once a second); "Describe the
    // scene" (shown when focused) speaks a fuller summary; and when the robot
    // stops after someone drives it, one sentence says what the drive did.
    const moves = new MoveWatcher();
    const sceneLive = $("#scene-live");
    const robotPose = (): FloorPose | null => {
      if (followBody < 0) return null;
      const p = cur.sim.data.xpos;
      const q = cur.sim.data.xquat;
      const i = followBody;
      return { x: p[3 * i]!, y: p[3 * i + 1]!, yaw: yawOf(q[4 * i]!, q[4 * i + 1]!, q[4 * i + 2]!, q[4 * i + 3]!) };
    };
    // Called only from frames and clicks, which come after main() has set up
    // `builtSpec`, `program` and `live` below (no await before they're declared).
    /** #109: the open panel the drive pad stepped aside for on a short phone, if any (see src/ui/worldRoom.ts). */
    const padTuckedBy = (): "Build" | "Code" | null => {
      const b = document.body.classList;
      return b.contains("pad-tucked") ? (b.contains("building") ? "Build" : "Code") : null;
    };
    const sceneFacts = (): SceneFacts => {
      const name =
        cur.sceneId === BUILD_SCENE ? shownName(builtSpec.name) : cur.sceneId === HUMANOID_SCENE && shownHumanoid ? shownName(shownHumanoid.name, "Untitled humanoid") : cur.sceneId === "custom" ? cur.sim.modelName || "Your robot" : findScene(cur.sceneId).name;
      const env = cur.envId ? findEnv(cur.envId) : null;
      const now = robotPose();
      // Same cases as the hint (syncUi), as one plain sentence.
      const touch = matchMedia("(pointer: coarse)").matches;
      const howTo = live
        ? "Its brain is driving it."
        : program
          ? "A program is driving it."
          : cur.reach
            ? touch
              ? "Drag a finger to move the arm's hand."
              : "Point, or use the arrow keys, to move the arm's hand."
            : cur.drive
              ? touch
                ? `${padHowTo(padTuckedBy(), "it")}.`
                : "Drive it with the arrow keys or the drive buttons."
              : null;
      // Before the first frame, where it is now is where it started.
      return { name, start: now ? (moves.start ?? now) : null, now, challenge: env ? { name: env.name, goal: env.goal } : null, howTo };
    };
    /** Speak a sentence politely (cleared first, so the same sentence twice is spoken twice). */
    const say = (text: string) => {
      sceneLive.textContent = "";
      requestAnimationFrame(() => {
        sceneLive.textContent = text;
      });
    };
    view.renderer.domElement.setAttribute("role", "img");
    let labelAt = -Infinity;
    const updateViewLabel = (force = false) => {
      const now = performance.now();
      if (!force && now - labelAt < 1000) return;
      labelAt = now;
      const label = viewLabel(sceneFacts());
      if (view.renderer.domElement.getAttribute("aria-label") !== label) view.renderer.domElement.setAttribute("aria-label", label);
    };
    $("#describe").addEventListener("click", () => say(describeScene(sceneFacts())));
    const findRobotBtn = $<HTMLButtonElement>("#find-robot");
    let followBody = -1;
    const followPos: [number, number, number] = [0, 0, 0];
    /** Look up the robot in the scene now running (call after every model swap). */
    const trackRobot = () => {
      followBody = cur.sim.bodyId(ROBOT_BODY);
      moves.reset();
      findRobotBtn.hidden = view.following || followBody < 0;
    };
    view.setFollowSource(() => {
      if (followBody < 0) return null;
      const p = cur.sim.data.xpos;
      followPos[0] = p[3 * followBody]!;
      followPos[1] = p[3 * followBody + 1]!;
      followPos[2] = p[3 * followBody + 2]!;
      return followPos;
    });
    view.onFollowChange = (on) => {
      findRobotBtn.hidden = on || followBody < 0;
    };
    findRobotBtn.addEventListener("click", () => {
      // The button hides itself: keep keyboard and screen-reader users' place
      // on the drive pad (or the header, when the pad is away).
      if (document.activeElement === findRobotBtn) {
        const pad = $<HTMLElement>("#drive-pad");
        (pad.hidden || !pad.getClientRects().length ? $<HTMLElement>("#reset") : pad.querySelector<HTMLElement>('[data-key="arrowup"]')!).focus();
      }
      view.findRobot();
    });
    trackRobot();
    hooks.cameraFollow = () => view.following;
    /**
     * Point the camera at a new scene. #147: the humanoid is framed on its
     * own (the whole walkway would draw it ~50 px tall on a phone).
     */
    const frameScene = (sim: Sim, sceneId: string) => {
      const body = sceneId === HUMANOID_SCENE ? sim.bodyId(ROBOT_BODY) : -1;
      if (body < 0) return view.frame(sim);
      const p = sim.data.xpos as ArrayLike<number>;
      view.frameRegion([p[3 * body]!, p[3 * body + 1]!, HUMANOID_VIEW.height], HUMANOID_VIEW.radius);
    };
    frameScene(cur.sim, cur.sceneId);

    const drive = new DriveInput();
    // The reaching arm: its hand goes to the surface you point at, raised by Lift.
    /** When the lift last changed (ms): the height grid shows for a moment after. */
    let liftChangedAt = -Infinity;
    const LIFT_GRID_MS = 1200;
    const setLift = (m: number) => {
      const arm = cur.reach;
      if (!arm) return;
      arm.setLift(m);
      liftChangedAt = performance.now();
    };
    const reachInput = new ReachInput({
      surface: view.renderer.domElement,
      controls: view.controls,
      onPoint: (x, y) => {
        const arm = cur.reach;
        if (!arm) return;
        const bodyOf = cur.sim.model.geom_bodyid;
        // Anything but the arm itself (and its marker): the floor, the blocks, the pedestal.
        const hit = view.pick(x, y, (g) => !arm.ownsBody(bodyOf[g] as number));
        if (hit) arm.pointAt(hit.point, hit.normal);
      },
      onLift: (d) => cur.reach && setLift(cur.reach.lift + d),
    });
    const liftControl = new LiftControl({
      root: $("#lift"),
      tag: $("#reach-tag"),
      live: $("#reach-live"),
      max: REACH_ARM.maxLift,
      onInput: setLift,
    });
    /** Arrow keys / WASD move the reaching arm's hand at this speed (m/s), relative to the camera. */
    const REACH_KEY_SPEED = 0.35;
    /** Q / E (Page Down / Page Up) lift it at this speed (m/s). */
    const LIFT_KEY_SPEED = 0.25;
    for (const btn of document.querySelectorAll<HTMLElement>("[data-key]")) {
      drive.bindButton(btn, btn.dataset.key!);
    }
    let override: { forward: number; turn: number } | null = null;
    /** The running controller program, if any. It drives the wheels instead of the pad. */
    let program: Controller | null = null;
    let programFailure: string | null = null;
    /**
     * A3/A4: the shared recipe's brain driving the robot ("Watch it drive
     * itself"), on the same control tick as programs. Playing it checks nothing.
     */
    let live: LivePolicy | null = null;
    let liveMlp: Mlp | null = null;
    let liveLoading: AbortController | null = null;
    let liveError: string | null = null;
    let remixBar: RemixBar | null = null;
    /** A6 box 1: a brain the person gave the robot they built (by address, or from files to try). */
    let ownBrain: { brain: AttachedBrain; mlp: Mlp; claim: OwnClaim | null } | null = null;
    /** A6 box 5: "Time its laps" in progress (abort to stop), and the body and world it's timing on. */
    let timing: { ctl: AbortController; body: string; env: string } | null = null;
    const stopTiming = () => {
      timing?.ctl.abort();
      timing = null;
    };
    /** The brain driving now is `ownBrain`'s (not the opened recipe's). */
    let liveOwn = false;
    let brainPanel: BrainPanel | null = null;
    /** A6: whether the opened recipe's brain was made for its own body (a remix with a new body's isn't). */
    let linkBrainFits = true;
    /** A6: the opened recipe's parent has the brain's own body (the note points there). */
    let originalFits = false;
    /**
     * A6 box 4: whenever the robot's body changes, mark the recipe's brain
     * "made for a different body" (Watch and Check hidden) unless it was made
     * for exactly this body; changing the body back offers it again.
     */
    /** The last check's verdict, for tests (`__paiSim.check()`). */
    let checkVerdict: VerifyOutcome | null = null;
    /** The world the last verdict was for: the hint only repeats it while the brain drives in that world (#64). */
    let checkVerdictEnv: string | null = null;
    /**
     * #64: whether what's on screen is the world the last check ran in (true
     * before any check). Another world, or a scene that isn't a world (the
     * arm, a file), isn't what was checked.
     */
    const inVerdictWorld = (): boolean =>
      checkVerdictEnv === null || (cur.sceneId === recipeScene() && (cur.envId ?? DEFAULT_ENV_ID) === checkVerdictEnv);
    /** What the last finished check found, for the shared brain driving in the world it was checked in. */
    const checkedHere = (): VerifyOutcome["kind"] | null =>
      checkVerdict && checkVerdictEnv !== null && inVerdictWorld() ? checkVerdict.kind : null;
    const refreshPolicyFit = () => {
      brainPanel?.setFit(ownBrain && !madeForThisBody(ownBrain.brain.policy, builtSpec) ? otherBodyNote("attached") : null);
      // A6 box 5: a lap time belongs to the body and world it was measured on.
      const now = { body: watchMod ? watchMod.timingBody(builtSpec) : null, env: cur.sceneId === BUILD_SCENE ? (cur.envId ?? DEFAULT_ENV_ID) : "" };
      if (timing && (timing.body !== now.body || timing.env !== now.env)) {
        stopTiming();
        brainPanel?.setTiming("idle", watchMod?.TIMING_STOPPED ?? "");
      }
      if (ownBrain?.claim && watchMod && !watchMod.ownClaimForLink(ownBrain.claim, { sha256: ownBrain.brain.policy.weights.sha256, ...now })) {
        ownBrain.claim = null;
        brainPanel?.setTiming("idle", watchMod.CLAIM_DROPPED);
      }
      if (!remixBar) return;
      // #64 QA: the bar's share prompt only stands in the world the check verified in.
      remixBar.setVerdictHere(inVerdictWorld());
      const policy = opened?.robot || opened?.humanoid ? opened.policy : undefined;
      if (!policy) return remixBar.setPolicyFit(null);
      // A7: a humanoid's body can't be changed here, so its brain fits it or never does.
      if (opened?.humanoid) return remixBar.setPolicyFit(linkBrainFits ? null : otherBodyNote("link", originalFits));
      if (madeForThisBody(policy, builtSpec)) return remixBar.setPolicyFit(null);
      remixBar.setPolicyFit(linkBrainFits ? otherBodyNote("edited") : otherBodyNote("link", originalFits));
    };

    /** A6: "Check it on this device" in progress (abort to cancel). */
    let checking: AbortController | null = null;
    /** The check's time limit (tests shorten it with `__paiSim.setCheckTimeout`). */
    let checkTimeoutMs: number | undefined;
    /** For a brain that reads a steering command: how to steer it, for the hint. */
    const steerHint = (run: LivePolicy, touch: boolean) => (!run.steerable ? "" : touch ? " · steer it with the arrow pad" : " · steer it with the arrow keys");
    /** True once the person has steered the running brain by hand (reset whenever a brain starts). */
    let steeredByHand = false;
    /**
     * Steering for brains that read a command: the pad (or a test's override).
     * Until the person touches the pad, it's the world's own command (full
     * speed ahead on the walkway, A7), so the run left alone is the shared
     * run the claim measured. Once they've steered, the pad is theirs: let
     * go and it stops, as on the line track.
     */
    const steerFromPad = () => {
      if (override) return override;
      if (drive.cmd.forward !== 0 || drive.cmd.turn !== 0) steeredByHand = true;
      return steeredByHand ? drive.cmd : claimCommand(cur.envId);
    };
    const WATCH_FAILED = "We couldn't start the robot's brain. Check your connection and try again.";
    /** See TestHooks.programTrace. */
    let trace: number[][] = [];
    let traceBody = 0;
    const TRACE_STEPS = 2000;

    const loop = new SimLoop(
      cur.sim,
      (s) => {
        if (cur.reach) {
          const cmd = override ?? drive.cmd;
          if (cmd.forward !== 0 || cmd.turn !== 0) {
            const { ahead, right } = view.floorAxes();
            const d = REACH_KEY_SPEED * s.timestep;
            // turn is +1 for left.
            cur.reach.nudge((ahead[0] * cmd.forward - right[0] * cmd.turn) * d, (ahead[1] * cmd.forward - right[1] * cmd.turn) * d);
          }
          const up = reachInput.liftKeys;
          if (up !== 0) setLift(cur.reach.lift + up * LIFT_KEY_SPEED * s.timestep);
          cur.reach.apply(s);
        }
        if (goal && goalView) goal.update(goalView);
        if (live && live.target === s) {
          const go = live.beforeStep();
          if (live.driver.state === "failed") {
            // Stop once, after this step (not from inside it), and only if it's still this run.
            const failed = live;
            const failedOwn = liveOwn;
            live = null;
            setTimeout(() => {
              if (!live && !liveLoading) {
                if (failed.target === cur.sim) standBackUp();
                const error = failed.driver.error;
                // #203: a link's brain never puts its words in our toast; your own brain's reasons stay.
                stopWatching(error && !failedOwn ? sharedBrainError(error) : error);
              }
            }, 0);
          }
          return go;
        }
        if (program) {
          if (demo && program === demo.ctl) measureDemo(s);
          const go = program.beforeStep();
          if (go !== false && trace.length < TRACE_STEPS) {
            const x = s.data.xpos as ArrayLike<number>;
            const q = s.data.qpos as ArrayLike<number>;
            const row = [s.time, x[3 * traceBody]!, x[3 * traceBody + 1]!, x[3 * traceBody + 2]!];
            for (let i = 0; i < q.length; i++) row.push(q[i]!);
            trace.push(row);
          }
          return go;
        }
        if (!cur.drive) return;
        const cmd = override ?? drive.cmd;
        const { left, right } = wheelSpeeds(cmd, cur.drive.maxSpeed);
        s.data.ctrl[cur.drive.left] = left;
        s.data.ctrl[cur.drive.right] = right;
      },
      (s) => {
        view.sync(s);
        if (!cur.reach) {
          // Only a person driving the wheels counts: a program or a brain keeps the robot moving on its own.
          const cmd = override ?? drive.cmd;
          const driving = !program && !live && cur.drive !== null && (cmd.forward !== 0 || cmd.turn !== 0);
          const stopped = moves.update(s.time, robotPose(), driving);
          if (stopped) say(stopped);
        }
        updateViewLabel();
        const arm = cur.reach;
        if (arm) {
          const target = arm.point;
          const lifting = performance.now() - liftChangedAt < LIFT_GRID_MS;
          reachCues.update({ target, outOfReach: arm.outOfReach, lifting });
          liftControl.update(arm.lift, arm.outOfReach, view.toScreen(target));
        } else {
          reachCues.update(null);
        }
        view.render();
      },
    );
    loop.start();

    // ---- Scene switching ---------------------------------------------------
    const pad = $("#drive-pad");
    const hint = createHint($("#hint"), () => {
      const used: HTMLElement[] = [pad, $("#lift")];
      const canvas = document.querySelector<HTMLElement>("#viewport > canvas");
      if (canvas) used.push(canvas);
      return used;
    });
    const errorBox = $("#load-error");
    const errorText = $("#load-error-text");
    const errorTitle = $("#load-error-title");
    const errorSub = $("#load-error-sub");
    let lastError: string | null = null;

    const showError = (msg: string, kind: "model" | "link" = "model") => {
      lastError = msg;
      errorTitle.textContent = kind === "link" ? "Couldn't open that link." : "Couldn't open that model.";
      errorSub.textContent = kind === "link" ? "Showing the default scene instead." : "The previous scene is still running.";
      // Clear first so screen readers re-announce a repeated message.
      errorText.textContent = "";
      errorBox.hidden = true;
      requestAnimationFrame(() => {
        if (lastError !== msg) return; // dismissed or replaced meanwhile
        errorText.textContent = msg;
        errorBox.hidden = false;
      });
    };
    const clearError = () => {
      lastError = null;
      errorBox.hidden = true;
    };
    $("#load-error-close").addEventListener("click", clearError);

    const syncUi = () => {
      // #147: a recipe's humanoid stands still until a brain drives it. Left
      // alone it would fall over by itself, before anyone could do anything.
      const waiting = cur.sceneId === HUMANOID_SCENE && live === null;
      loop.standby = waiting;
      builder.setShowing(cur.sceneId === BUILD_SCENE);
      envPicker.value = cur.envId ?? "";
      // A humanoid has no sensor parts, so the banner gives no sensor tips for it.
      banner.show(cur.envId ? findEnv(cur.envId) : null, cur.envId && cur.sceneId === BUILD_SCENE ? shownSpec() : null);
      if (goal) banner.update(goal.status);
      const hasDrive = cur.drive !== null;
      remixBar?.setProgramRunning(program !== null);
      // A brain that reads a steering command is steered with the pad (A7); others drive alone.
      // A robot without wheels (a walker) shows it only for a brain that reads steering.
      pad.hidden = program !== null || (live !== null ? !live.steerable : !hasDrive);
      // Touch screens (phones, tablets) get touch wording.
      const touch = window.matchMedia("(pointer: coarse)").matches;
      const view = touch ? "drag to look around · pinch to zoom" : "drag to look around · scroll to zoom";
      reachInput.enabled = cur.reach !== null;
      liftControl.show(cur.reach !== null);
      hint.set(
        live
        ? liveOwn
          ? `Your robot's brain is driving${steerHint(live, touch)} · ${view}`
          : `The shared brain is driving${sharedBrainCheckWords(checkedHere())}${steerHint(live, touch)} · ${view}`
        : waiting
        ? `${liveLoading ? "Getting its brain…" : humanoidWaitingHint(!!opened?.policy && linkBrainFits, touch)} · ${view}`
        : program
        ? `Your program is driving · ${view}`
        : cur.reach
        ? touch
          ? "Drag a finger to move the arm's hand · Lift raises it · two fingers to look around"
          : "Point (or use arrow keys) to move the arm's hand · Shift+scroll or Q/E to lift · drag to look around"
        : hasDrive
        ? `${touch ? padHowTo(padTuckedBy()) : "Drive with arrow keys or WASD"} · ${view}`
        : view[0]!.toUpperCase() + view.slice(1),
      );
      if (cur.sceneId === BUILD_SCENE) {
        let opt = picker.querySelector<HTMLOptionElement>(`option[value="${BUILD_OPTION}"]`);
        if (!opt) picker.add((opt = new Option("", BUILD_OPTION)));
        opt.textContent = `My robot: ${shownName(cur.sim.modelName) || "robot"}`;
        picker.value = BUILD_OPTION;
      } else if (cur.sceneId === HUMANOID_SCENE) {
        let opt = picker.querySelector<HTMLOptionElement>(`option[value="${HUMANOID_OPTION}"]`);
        if (!opt) picker.add((opt = new Option("", HUMANOID_OPTION)));
        opt.textContent = `Humanoid: ${shownHumanoid ? shownName(shownHumanoid.name, "Untitled humanoid") : "G1"}`;
        picker.value = HUMANOID_OPTION;
      } else if (cur.sceneId === "custom") {
        let opt = picker.querySelector<HTMLOptionElement>(`option[value="${CUSTOM_OPTION}"]`);
        if (!opt) picker.add((opt = new Option("", CUSTOM_OPTION)));
        opt.textContent = `Your file: ${cur.sim.modelName || "model"}`;
        picker.value = CUSTOM_OPTION;
      } else {
        picker.value = cur.sceneId;
      }
    };

    /**
     * Swap in a new model. Returns false (and keeps the old scene running) if
     * MuJoCo rejects the XML.
     */
    let customXml: string | null = null;
    // Bumped by every load request so a slow file read can't overwrite a
    // scene the user picked afterwards.
    let loadSeq = 0;

    /** Put the scene (or, for the robot, its environment) in the URL. Defaults are left out. */
    const setSceneParam = (id: string | null, env: string | null = null) => {
      const url = new URL(location.href);
      if (id && id !== DEFAULT_SCENE_ID) url.searchParams.set("scene", id);
      else url.searchParams.delete("scene");
      if (env && env !== DEFAULT_ENV_ID) url.searchParams.set("env", env);
      else url.searchParams.delete("env");
      // The sim isn't the link's any more: a reload keeps what's showing.
      url.hash = "";
      url.searchParams.delete(OFFERING_PARAM);
      history.replaceState(null, "", url);
    };

    const swapIn = (sim: Sim, sceneId: string, keepCamera: boolean, env: string | null = null) => {
      clearError();
      if (program) stopProgram("Stopped: the scene changed. Press Run to start it on this robot.");
      if (live || liveLoading) stopWatching(null);
      const old = cur.sim;
      cur = makeCurrent(sim, sceneId, env);
      trackGoal();
      override = null;
      loop.setSim(sim);
      view.load(sim);
      if (!keepCamera) frameScene(sim, sceneId);
      trackRobot();
      old.dispose();
      // #64 QA: a scene that isn't a world (Hello, the arm, a file) wasn't what the check verified.
      remixBar?.setVerdictHere(inVerdictWorld());
      syncUi();
    };

    const loadXml = (xml: string, sceneId: string, env: string | null = null): boolean => {
      let sim: Sim;
      try {
        sim = new Sim(mj, xml);
      } catch (err) {
        showError(friendlyLoadError(err));
        syncUi(); // put the picker back on the scene that is still running
        return false;
      }
      swapIn(sim, sceneId, false, env);
      return true;
    };

    // ---- Builder -----------------------------------------------------------
    /**
     * Load a builder spec as the "My robot" scene, in environment `env`.
     * `reframe` points the camera at the whole scene. Returns an error message, or null.
     */
    /** The robot in the "My robot" scene (the builder only takes a spec once it has loaded). */
    let builtSpec: RobotSpec = initialSpec;
    /** The robot as the goal banner names it (#53: a name a link brought is filtered). */
    const shownSpec = (): RobotSpec => (linkNames.has(builtSpec.name) ? { ...builtSpec, name: shownName(builtSpec.name) } : builtSpec);
    const loadBuild = (spec: RobotSpec, env: string = envId, reframe = false): string | null => {
      let mounted;
      if (spec.ingredients?.length) {
        const fitted = mountParts(spec, (id) => checkedParts.get(id), partShown);
        if (!fitted.ok) return fitted.reasons.join(" ");
        mounted = fitted.value;
      }
      const built = envScene(findEnv(env), spec, mounted);
      if (!built.ok) return built.errors.join(" ");
      let sim: Sim;
      try {
        sim = new Sim(mj, built.xml);
      } catch (err) {
        return friendlyLoadError(err);
      }
      // A mesh part collides as the shape fitted around it, which can reach lower than the mesh (#54).
      const partName = (i: number) => {
        const id = spec.ingredients![i]!.id;
        const name = checkedParts.get(id)?.pkg.card.name;
        return name === undefined ? "This part" : partShown(name, id);
      };
      // A part whose joint snaps into the floor, or anything else that moves the robot left alone (#133).
      const grounded = fittedProblems(sim, spec, partName);
      if (grounded.length) {
        sim.dispose();
        return grounded.join(" ");
      }
      loadSeq++;
      // Rebuilding the robot keeps the user's view; only re-frame when coming
      // from a scene laid out differently (another environment, the arm, a
      // user's file). The Hello rover sits where the playground robot does.
      const sameLayout =
        !reframe &&
        ((cur.sceneId === BUILD_SCENE && cur.envId === env) || (cur.sceneId === "hello" && env === DEFAULT_ENV_ID));
      envId = env;
      builtSpec = built.spec;
      swapIn(sim, BUILD_SCENE, sameLayout, env);
      refreshPolicyFit();
      setSceneParam(null, env);
      return null;
    };

    const builderPanel = $("#builder");
    const builderToggle = $<HTMLButtonElement>("#builder-toggle");
    /** My ingredients, once made (the builder asks for names while it's being made, from an opened recipe's parts). */
    let mine: MyIngredients | undefined;
    const builder = new BuilderPanel($<HTMLFormElement>("#builder-form"), {
      initial: initialSpec, // the Hello scene's robot, or the template suiting ?env=
      onChange: (spec) => loadBuild(spec),
      shownName: (name) => shownName(name),
      ingredient: (id) => {
        const item = mine?.find(id);
        const card = checkedParts.get(id)?.pkg.card;
        // A part from an opened link isn't in My ingredients: its card names it,
        // in words that can't pass for the app's own (#187). Your own part keeps your words.
        const name = item?.name ?? card?.name;
        if (name === undefined) return undefined;
        const words = sharedPartWords(name, card?.attachments.map((a) => a.name) ?? [], !item && linkRefs.has(id));
        return { ...words, joint: card?.joint ?? "none" };
      },
    });
    // A9: the user's own ingredients, in the builder's "Ingredients (parts)" section.
    // A9: a 3D file (.stl, .xml, .mjz) becomes an ingredient through the card editor.
    let cardEditor: CardEditor | null = null;
    const myIngredients = new MyIngredients({
      store: openIngredientStore(),
      validate: (bytes) => validateIngredient(mj, bytes),
      makeIngredient: async (name, bytes, submit) => {
        // Loaded on first use: it's not on the page's load path.
        if (!cardEditor) {
          const { CardEditor } = await import("./ui/cardEditor");
          cardEditor ??= new CardEditor({ mj, background: [$(".bar"), $("#remix"), $(".workspace")] });
        }
        return cardEditor.open(name, bytes, submit);
      },
      attach: async (item) => {
        if (!checkedParts.has(item.id)) {
          // Stored parts can be edited by hand: they pass the gate again before going on a robot,
          // and must still be the file their id names, since the id is what a brain's body fingerprint covers (#69).
          const bytes = storedBytes(item);
          if (sha256Hex(bytes) !== item.id) return `Couldn't use "${item.name}": it changed after it was added. Add it again from its file.`;
          const checked = validateIngredient(mj, bytes);
          if (!checked.ok) return `Couldn't use "${item.name}": ${checked.reasons[0] ?? "it isn't a valid ingredient any more."}`;
          checkedParts.set(item.id, checked.value.prepared);
        }
        builder.attach(item.id, item.name); // the builder shows its own problems (where the robot's errors go)
        return null;
      },
      removed: (item) => {
        builder.detachIngredient(item.id, item.name);
        if (!linkRefs.has(item.id)) checkedParts.delete(item.id);
      },
      // Box 4: the maker publishes the file; we check the link serves exactly it.
      share: {
        background: [$(".bar"), $("#remix"), $(".workspace")],
        check: async (item, url, signal) => {
          const got = await fetchIngredient(url, item.id, browserFetch, notTheSameFile(item.name), anySignal(signal, timeoutSignal(DOWNLOAD_TIMEOUT_MS)));
          return got.ok ? null : got.error;
        },
      },
    });
    mine = myIngredients;
    builder.ingredientsSection.append(myIngredients.root, builder.mountsSection);
    // A6 box 1: "Give it a brain", collapsed at the end of the builder.
    brainPanel = new BrainPanel({
      addAddress: async (address, signal) => {
        try {
          watchMod ??= await import("./policy/watch");
          const addr = watchMod.brainAddress(address);
          if (!addr.ok) return addr.error;
          const got = await watchMod.loadBrainFromAddress(addr.value, anySignal(signal, timeoutSignal(DOWNLOAD_TIMEOUT_MS)));
          const name = decodeURIComponent(addr.value.weightsUrl.split("/").pop() ?? "brain");
          return await attachOwnBrain(got, addr.value.weightsUrl, name);
        } catch {
          return WATCH_FAILED;
        }
      },
      addFiles: async (files) => {
        try {
          watchMod ??= await import("./policy/watch");
          const picked = watchMod.pickBrainFiles(files);
          if (!picked.ok) return picked.error;
          const { weights, io, format } = picked.value;
          if (weights.size > watchMod.POLICY_LIMITS.maxFileBytes) return watchMod.TOO_BIG;
          if (io.size > watchMod.MAX_IO_BYTES) return watchMod.BAD_IO_FILE;
          const [wb, ib] = await Promise.all([weights.arrayBuffer(), io.arrayBuffer()]);
          const got = await watchMod.readBrainFiles(new Uint8Array(wb), format, weights.name, new Uint8Array(ib));
          return await attachOwnBrain(got, null, weights.name);
        } catch {
          return WATCH_FAILED;
        }
      },
      watch: () => watchOwnBrain(),
      stopWatching: () => stopWatching(null),
      time: () => void timeOwnBrain(),
      stopTiming: () => {
        stopTiming();
        brainPanel?.setTiming("idle", watchMod?.TIMING_STOPPED ?? "");
      },
      remove: () => {
        stopTiming();
        if (liveOwn) stopWatching(null);
        ownBrain = null;
        brainPanel?.setBrain(null);
        brainPanel?.say("Brain removed.");
        refreshPolicyFit();
      },
    });
    $("#builder-form").append(brainPanel.root);
    const banner = new GoalBanner($("#goal"), (id) => builder.useTemplate(id));
    banner.focusAfterTip = envPicker;

    envPicker.addEventListener("change", () => {
      if (!envPicker.value) return;
      // A new environment is laid out differently: show all of it.
      const failure = loadBuild(builder.spec, envPicker.value, true);
      if (failure) {
        showError(failure);
        syncUi();
      }
    });
    let builderOpen = false;
    const setBuilderOpen = (open: boolean) => {
      if (open && codeOpen) setCodeOpen(false, false);
      builderOpen = open;
      builderPanel.hidden = !open;
      builderToggle.setAttribute("aria-expanded", String(open));
      document.body.classList.toggle("building", open);
      if (open) builderPanel.querySelector<HTMLElement>("[data-template]")?.focus();
      else builderToggle.focus();
    };
    builderToggle.addEventListener("click", () => setBuilderOpen(!builderOpen));
    $("#builder-close").addEventListener("click", () => setBuilderOpen(false));
    window.addEventListener("keydown", (e) => {
      // Escape closes a panel, unless it's closing a control's own popup.
      if (e.key !== "Escape" || e.defaultPrevented || e.target instanceof HTMLSelectElement) return;
      // In Blockly's menus and field editors, Escape closes them, not the panel.
      if (e.target instanceof Element && e.target.closest(".blocklyWidgetDiv, .blocklyDropDownDiv")) return;
      if (shareDialog.isOpen) {
        e.preventDefault();
        shareDialog.close();
        return;
      }
      if (builderOpen) {
        e.preventDefault();
        setBuilderOpen(false);
      } else if (codeOpen) {
        e.preventDefault();
        setCodeOpen(false);
      }
    });

    // ---- Code panel (controller programs) ------------------------------------
    const codePanelEl = $("#code");
    const codeToggle = $<HTMLButtonElement>("#code-toggle");
    let codeOpen = false;
    function setCodeOpen(open: boolean, moveFocus = true): void {
      if (open && builderOpen) setBuilderOpen(false);
      codeOpen = open;
      if (!open) code.hidePopups();
      codePanelEl.hidden = !open;
      codeToggle.setAttribute("aria-expanded", String(open));
      document.body.classList.toggle("coding", open);
      // On touch screens, focusing the editor would pop up the keyboard over the sim.
      if (open) code.shown();
      if (!moveFocus) return;
      if (open) (window.matchMedia("(pointer: coarse)").matches ? code.firstControl : code.editor).focus();
      else codeToggle.focus();
    }
    codeToggle.addEventListener("click", () => setCodeOpen(!codeOpen));
    $("#code-close").addEventListener("click", () => setCodeOpen(false));

    // #109: on a phone, what steps aside so the robot stays in sight, from the
    // room the world actually has (the strip above an open sheet).
    const viewportEl = $("#viewport");
    const measureRoom = () => {
      const room = worldRoom({ width: window.innerWidth, worldHeight: viewportEl.clientHeight, panelOpen: builderOpen || codeOpen });
      const wasTucked = document.body.classList.contains("pad-tucked");
      document.body.classList.toggle("pad-tucked", room.tuckPad);
      document.body.classList.toggle("hint-beside", room.hintBeside);
      // The hint's wording says where the pad went.
      if (wasTucked !== room.tuckPad) syncUi();
    };
    new ResizeObserver(measureRoom).observe(viewportEl);
    measureRoom();

    /** The code of the program last started, for restarting it on Reset. */
    let programCode: string | null = null;
    let programLanguage: Language = "javascript";
    /** The running program's language has loaded (Python takes a while the first time). */
    let programLoaded = false;

    /** Stop the shared brain (or its download). `error` says why, when it failed. */
    /**
     * #147: the humanoid stands still once no brain drives it, so it goes back
     * to standing at the start, not frozen mid-step or mid-fall.
     */
    const standBackUp = () => {
      if (cur.sceneId !== HUMANOID_SCENE) return;
      cur.sim.reset();
      if (goal) {
        goal.restart();
        banner.update(goal.status);
      }
    };
    const stopWatching = (error: string | null) => {
      liveLoading?.abort();
      liveLoading = null;
      // Its motors stop with it (the sim it drove may already be gone after a scene change).
      if (live && live.target === cur.sim) {
        live.release();
        // #147: the humanoid stands still once no brain drives it, so it goes
        // back to standing at the start, not frozen mid-step or mid-fall.
        standBackUp();
      }
      live = null;
      liveOwn = false;
      liveError = error;
      remixBar?.setWatching("idle");
      brainPanel?.setWatching("idle");
      if (error) toast(error, 8000);
      syncUi();
    };

    /** The shared run is the recipe's robot in its world: anywhere else it wouldn't be a replay. */
    const notItsWorld = (): string | null =>
      cur.sceneId !== recipeScene() || cur.envId !== (opened?.env ?? DEFAULT_ENV_ID)
        ? `Open the recipe's own robot in its world (${findEnv(opened?.env).name}) to watch its brain drive it.`
        : null;

    /** The brain runner, loaded on first "Watch it drive itself" (the page doesn't carry it until then). */
    let watchMod: typeof import("./policy/watch") | null = null;

    /**
     * #203: why a link's brain can't start or stopped, without the link's or
     * the brain file's own words (the check path filters the same way).
     */
    // The filter lives in the on-demand module: without it nothing brain-made is shown (fails closed).
    const sharedBrainError = (error: string): string => (error === WATCH_FAILED ? error : watchMod ? watchMod.watchReason(error) : WATCH_FAILED);

    /** Start (or start over) the shared brain on the robot showing. Needs `watchMod`. */
    const restartWatching = (policy: PolicyRef, mlp: Mlp, announce = true) => {
      if (!watchMod) return stopWatching(WATCH_FAILED);
      const away = notItsWorld();
      if (away) return stopWatching(away);
      const body = cur.sceneId === HUMANOID_SCENE && shownHumanoid ? shownHumanoid : builtSpec;
      const started = watchMod.startLivePolicy(cur.sim, body, policy, mlp, undefined, steerFromPad);
      if (!started.ok) return stopWatching(sharedBrainError(started.errors.join(" ")));
      live = started.run;
      liveOwn = false;
      liveMlp = mlp;
      liveError = null;
      override = null;
      steeredByHand = false;
      // A fresh attempt at the challenge, from the start, like Reset.
      if (goal) {
        goal.restart();
        banner.update(goal.status);
      }
      remixBar?.setWatching("running");
      if (announce) toast(sharedRunToast(live.steerable, checkedHere()));
      syncUi();
    };

    /** #60: websites the person agreed, this visit, to download a shared brain file from. */
    const agreedBrainHosts = new Set<string>();
    /**
     * #60: may a shared brain file be downloaded from `host`? Yes for Hugging
     * Face, and for a website already agreed to this visit. Any other website
     * the link chose is named first and the person decides, since the download
     * tells that website they opened the recipe. Null: nothing will be sent.
     */
    const mayDownloadBrain = (host: string | null): boolean => {
      if (host === null || isKnownBrainHost(host) || agreedBrainHosts.has(host)) return true;
      // Plain confirm(): accessible everywhere, and it names the site before anything is sent.
      if (!window.confirm(askBrainHost(host))) return false;
      agreedBrainHosts.add(host);
      return true;
    };

    /** "Watch it drive itself": download and check the recipe's brain, then let it drive. */
    const startWatching = async (policy: PolicyRef) => {
      const away = notItsWorld();
      if (away) return stopWatching(away);
      const host = brainHost(policy.weights.url);
      // A No changes nothing but the message (a brain already driving keeps driving).
      if (!mayDownloadBrain(host)) return void toast(notDownloaded(host!), 8000);
      if (program) stopProgram("Stopped your program to watch the shared brain.");
      stopWatching(null);
      const ctl = (liveLoading = new AbortController());
      remixBar?.setWatching("loading");
      toast(gettingBrainFrom(host));
      let got: Awaited<ReturnType<typeof import("./policy/watch").loadSharedBrain>>;
      try {
        watchMod ??= await import("./policy/watch");
        got = await watchMod.loadSharedBrain(policy, ctl.signal);
      } catch {
        got = { ok: false, error: WATCH_FAILED };
      }
      if (liveLoading !== ctl) return; // stopped or replaced meanwhile
      liveLoading = null;
      if (!got.ok) return stopWatching(sharedBrainError(got.error));
      restartWatching(policy, got.mlp);
    };

    /** A6 box 1: let the brain given to the robot here drive it (from the start, like Reset). */
    const watchOwnBrain = (announce = true) => {
      if (!ownBrain || !watchMod) return;
      if (program) stopProgram("Stopped your program to watch your robot's brain.");
      const brain = ownBrain;
      stopWatching(null);
      if (cur.sceneId !== BUILD_SCENE) return stopWatching("Show your robot (My robot) to watch its brain drive it.");
      const started = watchMod.startLivePolicy(cur.sim, builtSpec, brain.brain.policy, brain.mlp, undefined, steerFromPad);
      if (!started.ok) return stopWatching(started.errors[0] === watchMod.OTHER_BODY ? otherBodyNote("attached") : started.errors.join(" "));
      live = started.run;
      liveOwn = true;
      liveMlp = brain.mlp;
      liveError = null;
      override = null;
      steeredByHand = false;
      if (goal) {
        goal.restart();
        banner.update(goal.status);
      }
      brainPanel?.setWatching("running");
      if (announce) toast("Your robot's brain is driving.");
      syncUi();
    };

    /** A6 box 1: put a brain (downloaded or picked) on the robot showing. Resolves to the plain reason it can't, or null. */
    const attachOwnBrain = async (got: import("./policy/watch").BrainFiles, url: string | null, fileName: string): Promise<string | null> => {
      if (!got.ok) return got.error;
      if (!watchMod) return WATCH_FAILED;
      if (cur.sceneId !== BUILD_SCENE) return "Show your robot (My robot) first: a brain goes on the robot you built.";
      const made = watchMod.attachBrain({ bytes: got.bytes, format: got.format, mlp: got.mlp, ioFile: got.ioFile, url, fileName, spec: builtSpec });
      if (!made.ok) return made.error;
      // It must be able to read this robot's sensors and drive its motors.
      const bound = watchMod.bindPolicy(cur.sim, made.value.policy.io, got.mlp);
      if (!bound.ok) return `This brain can't drive this robot: ${bound.errors.join(" ")}`;
      if (liveOwn) stopWatching(null);
      stopTiming();
      ownBrain = { brain: made.value, mlp: got.mlp, claim: null };
      brainPanel?.setBrain({ name: made.value.name, license: made.value.policy.license, shareNote: made.value.shareNote, fromFile: made.value.fromFile });
      refreshPolicyFit();
      return null;
    };

    /**
     * A6 box 5: "Time its laps": measure the attached brain's lap time here,
     * exactly as a receiver's "Check it on this device" will re-run it (the
     * same worker), so links made with it carry a claim others can check.
     */
    const timeOwnBrain = async () => {
      if (!ownBrain || !watchMod || brainForLink(ownBrain.brain) === null) return;
      const mod = watchMod;
      if (cur.sceneId !== BUILD_SCENE) return brainPanel?.setTiming("idle", "Show your robot (My robot) to time its laps.");
      const env = cur.envId ?? DEFAULT_ENV_ID;
      if (!mod.canTimeIn(env)) return brainPanel?.setTiming("idle", mod.TIMING_ONLY_LINE);
      if (!madeForThisBody(ownBrain.brain.policy, builtSpec)) return brainPanel?.setTiming("idle", otherBodyNote("attached"));
      const body = mod.timingBody(builtSpec);
      stopTiming();
      const brain = ownBrain;
      const spec = builtSpec;
      const seeds = [...mod.OWN_CLAIM_SEEDS];
      const t = (timing = { ctl: new AbortController(), body, env });
      brain.claim = null;
      brainPanel?.setTiming("running", `Timing it here: 0 of ${seeds.length} runs done…`);
      let run: import("./policy/verify").CheckRun | null;
      try {
        run = await mod.checkOnDevice(
          { spec, parts: partsFor(spec), env, io: brain.brain.policy.io, mlp: brain.mlp, policyRobot: brain.brain.policy.robot, seeds },
          {
            wasmUrl,
            signal: t.ctl.signal,
            timeoutMs: checkTimeoutMs,
            onProgress: (done, n) => timing === t && brainPanel?.setTiming("running", `Timing it here: ${done} of ${n} runs done…`),
          },
        );
      } catch {
        run = t.ctl.signal.aborted ? null : { ok: false, error: WATCH_FAILED };
      }
      if (timing !== t || ownBrain !== brain) return; // stopped, replaced or removed meanwhile
      timing = null;
      const timed = mod.ownClaimFrom(run, { sha256: brain.brain.policy.weights.sha256, body, env, seeds }, t.ctl.signal.aborted);
      if (timed.ok) brain.claim = timed.value;
      brainPanel?.setTiming("idle", timed.message);
    };

    /**
     * A6 "Check it on this device": re-run the recipe's claim here, in a
     * worker, on the recipe's own robot and world (whatever is on screen),
     * and show one of the three honest outcomes. Nothing is fetched until
     * it's tapped; the brain file's fingerprint is checked before it's read.
     */
    const startChecking = async (shared: ShareState, policy: PolicyRef, claim: ClaimedResult) => {
      const env = shared.env ?? DEFAULT_ENV_ID;
      // #60: ask before a download from a website the link chose (none happens for a
      // claim from other starts, which is never run, or while its brain already plays here).
      const host = brainHost(policy.weights.url);
      const downloads = !(standardSeeds(env) !== null && !isStandardClaim(env, claim.seeds)) && !(live && liveMlp && !liveOwn);
      if (downloads && !mayDownloadBrain(host)) {
        remixBar?.setChecking("idle", notDownloaded(host!));
        return;
      }
      checking?.abort();
      const ctl = (checking = new AbortController());
      checkVerdict = null;
      remixBar?.setChecking("running", downloads ? gettingBrainFrom(host) : "Getting ready to run it here…");
      remixBar?.setDeviceDetails([], shareDetails(shared));
      syncUi();
      let mod: typeof import("./policy/watch") | null = null;
      let run: import("./policy/verify").CheckRun | null;
      try {
        mod = watchMod ??= await import("./policy/watch");
        // A claim not measured from the world's standard starts is never run or fetched (critic #95).
        const brain = mod.unstandardClaim(env, claim)
          ? null
          : live && liveMlp && !liveOwn
            ? ({ ok: true, mlp: liveMlp } as const)
            : await mod.loadSharedBrain(policy, ctl.signal);
        if (ctl.signal.aborted || brain === null) run = null;
        else if (!brain.ok) run = { ok: false, error: brain.error };
        else {
          const total = claim.seeds.length;
          remixBar?.setChecking("running", `Running it here: 0 of ${total} runs done…`);
          run = await mod.checkOnDevice(
            { spec: (shared.robot ?? shared.humanoid)!, parts: shared.robot ? partsFor(shared.robot) : [], env, io: policy.io, mlp: brain.mlp, policyRobot: policy.robot, seeds: claim.seeds },
            {
              wasmUrl,
              signal: ctl.signal,
              timeoutMs: checkTimeoutMs,
              onProgress: (done, n) => checking === ctl && remixBar?.setChecking("running", `Running it here: ${done} of ${n} runs done…`),
            },
          );
        }
      } catch {
        run = ctl.signal.aborted ? null : { ok: false, error: WATCH_FAILED };
      }
      if (checking !== ctl) return; // replaced by a newer check
      checking = null;
      const outcome = mod
        ? mod.checkOutcome(claim, run, env)
        : run === null
          ? ({ kind: "didnt-finish", message: "Didn't finish on this device, so the result wasn't checked." } as const)
          : ({ kind: "couldnt-verify", reason: "cant-run", message: `Couldn't verify on this device: ${WATCH_FAILED}` } as const);
      checkVerdict = { ...outcome };
      checkVerdictEnv = env;
      remixBar?.setVerdictHere(inVerdictWorld());
      // #64: a verified line keeps the number it verified; Details and the hint agree with it.
      remixBar?.setChecking("idle", verdictLine(shared, outcome), outcome.kind);
      remixBar?.setDeviceDetails(
        deviceDetails({
          outcome,
          traceHash: run?.ok ? run.traceHash : undefined,
          score: run?.ok ? { env: shared.env, value: run.score, runs: run.runs } : undefined,
        }),
        // A check that didn't finish found nothing, so the claim still reads "not checked yet".
        shareDetails(shared, outcome.kind !== "didnt-finish"),
      );
      syncUi();
    };

    const stopProgram = (message: string) => {
      program?.stop();
      program = null;
      programCode = null;
      code.setRunning(false, message);
      syncUi();
    };

    const startProgram = (text: string, language: Language) => {
      if (live || liveLoading) stopWatching(null);
      program?.stop();
      program = null;
      programFailure = null;
      if (!cur.drive) {
        code.setRunning(false, "This scene has no robot to drive. Pick Hello rover, Sensor playground, a challenge or your own robot.");
        return;
      }
      cur.sim.reset();
      override = null;
      programCode = text;
      programLanguage = language;
      programLoaded = language === "javascript";
      trace = [];
      traceBody = Math.max(0, cur.sim.bodyId("rover"));
      const sim = cur.sim;
      const ctl: Controller = startInWorker(
        sim,
        text,
        {
          onLogs: (lines) => code.addOutput(lines),
          onError: (err) => {
            if (program !== ctl) return;
            program = null;
            programCode = null;
            programFailure = formatProgramError(err);
            code.setRunning(false);
            code.showError(err);
            syncUi();
          },
        },
        () => loop.pump(),
        language,
        () => {
          // Python has loaded (called later, never during startInWorker).
          if (program !== ctl) return;
          programLoaded = true;
          code.setRunning(true, `Running on ${sim.modelName || "the robot"}.`);
        },
      );
      program = ctl;
      code.setRunning(
        true,
        programLoaded ? `Running on ${sim.modelName || "the robot"}.` : "Loading Python… The first run downloads about 12 MB, so it can take a while.",
      );
      syncUi();
    };

    const code = new CodePanel($("#code-body"), {
      initialCode: STARTER_CODE,
      initialPython: STARTER_PYTHON,
      onRun: startProgram,
      onStop: () => stopProgram("Stopped."),
    });
    if (opened?.program) code.restore(opened.program);
    syncUi();

    // ---- Share + remix ---------------------------------------------------------
    /** The sim as a link describes it, or why it can't be shared. */
    const snapshot = (): ShareCore | string => {
      const p = code.program();
      const extra: Pick<ShareCore, "program" | "policy" | "ingredients" | "result"> = {};
      // The editor's untouched starting point isn't the sharer's program (#89):
      // links leave it out, so the receiver isn't offered "Run its program" for
      // placeholder code, and the same recipe gives the same link.
      if (!isStarterProgram(p) && cur.sceneId !== HUMANOID_SCENE) extra.program = p.blocks ? { ...p, blocks: stripBlockIds(p.blocks) } : p;
      // A policy and ingredients from the opened link travel with its robot or
      // scene (nothing here edits them yet), but not to a different scene.
      const sameKind =
        cur.sceneId === BUILD_SCENE ? !!opened?.robot : cur.sceneId === HUMANOID_SCENE ? !!opened?.humanoid : cur.sceneId === opened?.scene;
      if (sameKind && opened?.policy) extra.policy = opened.policy;
      // A6 box 1: a brain given to the robot here replaces the link's. Only
      // one with an https address and a license goes in a link.
      // A brain that doesn't fit the body showing (the body was changed after) stays out too.
      if (cur.sceneId === BUILD_SCENE && ownBrain) {
        const own = brainForLink(ownBrain.brain);
        if (own && madeForThisBody(own, builtSpec)) {
          extra.policy = own;
          // A6 box 5: with the lap time measured here, if it was measured on exactly this.
          const claim = watchMod && watchMod.ownClaimForLink(ownBrain.claim, { sha256: own.weights.sha256, body: watchMod.timingBody(builtSpec), env: cur.envId ?? DEFAULT_ENV_ID });
          if (claim) extra.result = claim;
        } else delete extra.policy;
      }
      if (cur.sceneId === BUILD_SCENE && builtSpec.ingredients?.length) {
        // A9: the recipe carries a reference (hash + link) for every part on the robot. A link
        // must not point at parts only this browser has (it would break for whoever opens it).
        const needs = recipeIngredients(builtSpec.ingredients, (id) => {
          const url = myIngredients.find(id)?.url;
          if (url && !linkProblem(url)) return ingredientRef(myIngredients.find(id)!, url);
          return linkRefs.get(id);
        });
        if (!needs.ok) return privateIngredientsMessage(needs.privateIds.map((id) => `“${myIngredients.find(id)?.name ?? "your own part"}”`));
        extra.ingredients = needs.refs;
      }
      if (cur.sceneId === BUILD_SCENE) return { v: SHARE_VERSION, robot: builtSpec, env: cur.envId ?? DEFAULT_ENV_ID, ...extra };
      // A7: the humanoid has no program or home-made parts (links can't carry them for it).
      if (cur.sceneId === HUMANOID_SCENE && shownHumanoid) return { v: SHARE_VERSION, humanoid: shownHumanoid, env: cur.envId ?? "walk", ...extra };
      if (cur.sceneId === "custom") {
        return "A model opened from a file can't go in a link yet. Pick “My robot” or one of the bundled scenes to share.";
      }
      return { v: SHARE_VERSION, scene: cur.sceneId, ...extra };
    };
    /** Where links point: this page without its query (the link holds everything). */
    const siteUrl = () => location.origin + location.pathname;
    // Names in a link are the sender's words: never shown as written (#53).
    const coreName = (c: ShareCore) => (c.robot ? sharedName(c.robot.name) : c.humanoid ? sharedName(c.humanoid.name, "Untitled humanoid") : findScene(c.scene).name);
    const shareDialog = new ShareDialog($("#share"), $<HTMLButtonElement>("#share-toggle"), {
      makeLink: async (): Promise<LinkResult> => {
        const core = snapshot();
        if (typeof core === "string") return { ok: false, reason: core };
        const state = remixOf(core, opened);
        // Never hand out a link the other side can't open (#209).
        const made = await makeShareLink(siteUrl(), state);
        if (!made.ok) return made;
        const url = made.url;
        const parent = state.parent && !shareProblem(state.parent) ? { name: coreName(state.parent), url: await shareUrl(siteUrl(), state.parent) } : null;
        return { ok: true, url, remixOf: parent };
      },
      makeModelFile: () => {
        const core = snapshot();
        if (typeof core === "string") return { ok: false, reason: cur.sceneId === "custom" ? "A model opened from a file is already a model file: use the file you opened." : core };
        return recipeMjz(core);
      },
    });
    if (opened) {
      const shared = opened;
      // A remix whose body was changed still carries its brain (the reference
      // travels on); refreshPolicyFit() marks it and hides Watch until the body fits.
      const body = shared.robot ?? shared.humanoid;
      const policy = body ? shared.policy : undefined;
      linkBrainFits = !policy || madeForThisBody(policy, body!);
      // A claim over anything but the world's standard starts, made with this same version (#95).
      const claimEnv = shared.env ?? DEFAULT_ENV_ID;
      const offStandard =
        !!shared.result && standardSeeds(claimEnv) !== null && !isStandardClaim(claimEnv, shared.result.seeds) && compareEngine(shared.result.engine) === "same";
      const parentBody = shared.parent?.robot ?? shared.parent?.humanoid;
      originalFits = !!(policy && parentBody && madeForThisBody(policy, parentBody));
      const fromOffering = await findOffering(params.get(OFFERING_PARAM), new URL(openedUrl).hash);
      (remixBar = new RemixBar($("#remix"))).show({
        name: coreName(shared),
        url: openedUrl,
        details: shareDetails(shared),
        parent: shared.parent ? { name: coreName(shared.parent), url: await shareUrl(siteUrl(), shared.parent) } : null,
        // Older links carry the starter code too: it isn't "its program" (#89).
        run:
          shared.program && !isStarterProgram(shared.program)
            ? {
                start: () => {
                  // Blocks run as blocks: show them (Blockly needs to be on screen to start).
                  if (shared.program?.blocks && !codeOpen) setCodeOpen(true, false);
                  code.run();
                },
                stop: () => stopProgram("Stopped."),
              }
            : undefined,
        // #79: opened from the gallery: greet with what was picked (only if the address's entry is exactly this recipe).
        offering: fromOffering ? { title: fromOffering.title, text: fromOffering.text } : null,
        watch: policy ? { start: () => void startWatching(policy), stop: () => stopWatching(null) } : undefined,
        // A claim that can't be checked here (its brain doesn't fit this body) isn't headlined; one not
        // measured from the world's standard starts (same version, so that's the only reason) says so instead (#95).
        claim: !linkBrainFits ? null : offStandard ? NOT_STANDARD_HEADLINE : claimSummary(shared),
        // A claim whose brain doesn't fit its own robot, or that wasn't measured from the standard starts,
        // can't be checked (it would only say "couldn't verify").
        check:
          policy && shared.result && linkBrainFits && !offStandard
            ? { start: () => void startChecking(shared, policy, shared.result!), stop: () => checking?.abort() }
            : undefined,
        // #64: after "verified", sharing your own copy is the next step.
        share: (opener) => void shareDialog.open(opener),
      });
      refreshPolicyFit();
      // #79: keyboard and screen-reader users land on what they opened, not back at the top of the page.
      if (fromOffering) remixBar.focusText();
    }

    picker.addEventListener("change", () => {
      loadSeq++;
      if (picker.value === BUILD_OPTION) {
        // Back to the robot from the builder.
        const failure = loadBuild(builder.spec);
        if (failure) {
          showError(failure);
          syncUi();
        }
        return;
      }
      if (picker.value === HUMANOID_OPTION && shownHumanoid) {
        // Back to the recipe's humanoid, in its world.
        // Its world is the walkway (the only one a humanoid goes in), even after the tour let go of the link.
        const built = humanoidScene(findEnv(HUMANOID_ENVS[0]), shownHumanoid);
        if (!built.ok) {
          showError(built.errors.join(" "));
          syncUi();
        } else if (loadXml(built.xml, HUMANOID_SCENE, HUMANOID_ENVS[0]!)) setSceneParam(null);
        return;
      }
      if (picker.value === CUSTOM_OPTION) {
        // Re-open the last file the user loaded.
        if (customXml && loadXml(customXml, "custom")) setSceneParam(null);
        else syncUi();
        return;
      }
      const scene = findScene(picker.value);
      if (loadXml(scene.xml, scene.id)) setSceneParam(scene.id);
    });

    const openFile = async (file: File) => {
      const seq = ++loadSeq;
      if (/\.(json|stl|mjz)$/i.test(file.name)) {
        // An ingredient file, or a 3D part (.stl / .mjz) for the card editor, goes to My ingredients, in the builder.
        if (!builderOpen) setBuilderOpen(true);
        myIngredients.root.scrollIntoView({ block: "nearest" });
        await myIngredients.importFile(file);
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        showError(`"${file.name}" is too big (${(file.size / 1e6).toFixed(1)} MB). Single-file MJCF models are usually under 1 MB.`);
        return;
      }
      let text: string;
      try {
        text = await file.text();
      } catch {
        showError(`"${file.name}" couldn't be read. Try opening it again.`);
        return;
      }
      if (seq !== loadSeq) return; // the user picked something else meanwhile
      if (looksLikeIngredientFile(file.name, text.slice(0, 64))) {
        // An ingredient file dropped on the page goes to My ingredients, in the builder.
        if (!builderOpen) setBuilderOpen(true);
        myIngredients.root.scrollIntoView({ block: "nearest" });
        await myIngredients.importFile(file);
        return;
      }
      if (!/<mujoco[\s>]/i.test(text)) {
        showError(`"${file.name}" doesn't look like a MuJoCo model: it has no <mujoco> element.`);
        return;
      }
      if (loadXml(text, "custom")) {
        customXml = text;
        setSceneParam(null);
        toast(`Opened "${file.name}".`);
      }
    };

    const fileInput = $<HTMLInputElement>("#file-input");
    fileInput.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      fileInput.value = ""; // allow re-opening the same file after editing it
      if (file) void openFile(file);
    });

    // Drag-and-drop anywhere on the page.
    const overlay = $("#drop-overlay");
    let dragDepth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    window.addEventListener("dragenter", (e) => {
      if (!hasFiles(e)) return;
      dragDepth++;
      overlay.hidden = false;
    });
    window.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) overlay.hidden = true;
    });
    window.addEventListener("dragover", (e) => {
      if (hasFiles(e)) e.preventDefault();
    });
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      dragDepth = 0;
      overlay.hidden = true;
      const file = e.dataTransfer?.files[0];
      // Nothing opens behind the card editor while it's showing.
      if (file && !cardEditor?.isOpen) void openFile(file);
    });

    // Adaptive quality: if the device can't hold ~24 fps, drop to the cheap
    // renderer. Accessibility on low-end hardware is a core goal.
    // Software-rendered WebGL (no GPU) is always slow: start in lite mode, so
    // the first seconds run in real time too.
    if (params.get("quality") === "low") view.setLowQuality(true);
    else if (params.get("quality") !== "high") {
      if (isSoftwareRenderer(view.glRendererName)) view.setLowQuality(true);
      setTimeout(() => {
        if (!view.isLowQuality && loop.stats.fps > 0 && loop.stats.fps < 24) view.setLowQuality(true);
      }, 2500);
    }

    const hud = $("#hud");
    setInterval(() => {
      if (goal) banner.update(goal.status);
      // The tour's drive was stopped or replaced (scene change, Run, Stop, an error): let the tour offer a retry.
      if (demo && program !== demo.ctl && demo.distance === null) {
        demo = null;
        onDemoDone = null;
        guide.showInterrupted();
      }
      // Plain words on screen; the numbers (frame rate, real-time factor) are in the tooltip.
      const { fps, realtimeFactor } = loop.stats;
      const slow = !loop.paused && !loop.standby && fps > 0 && realtimeFactor < 0.8;
      const graphics = view.isLowQuality ? " · simple graphics" : "";
      hud.textContent = `Time ${cur.sim.time.toFixed(1)} s${slow ? " · running slow" : ""}${graphics}`;
      hud.title = `${fps.toFixed(0)} frames a second · ${(realtimeFactor * 100).toFixed(0)}% of real time${view.isLowQuality ? " · simple graphics to keep up" : ""}`;
    }, 250);

    // Reset restarts a running program too, so it starts from the beginning.
    const resetAll = () => {
      if (demo && program === demo.ctl && demoRetry) {
        demoRetry(); // the tour's drive starts over (and stays the tour's)
        return;
      }
      cur.reach?.reset();
      if (live && liveOwn) watchOwnBrain(false);
      else if (live && liveMlp && opened?.policy) restartWatching(opened.policy, liveMlp, false);
      else if (program && programCode !== null) startProgram(programCode, programLanguage);
      else cur.sim.reset();
      // A fresh attempt now, even while paused (the loop only checks the goal when it steps).
      if (goal) {
        goal.restart();
        banner.update(goal.status);
      }
    };
    $("#reset").addEventListener("click", resetAll);
    const pauseBtn = $<HTMLButtonElement>("#pause");
    pauseBtn.addEventListener("click", () => {
      loop.paused = !loop.paused;
      pauseBtn.textContent = loop.paused ? "Play" : "Pause";
    });

    Object.assign(hooks, {
      // Loaded on demand: the page doesn't carry the policy runner until something uses it.
      policyParse: async (bytes: number[], format: WeightFormat, name: string, padTo?: number, probe?: number[]) => (await import("./policy/testHooks")).policyParse(bytes, format, name, padTo, probe),
      policyRollout: async (req: PolicyRolloutRequest) => (await import("./policy/testHooks")).policyRollout(mj, req),
      policyClaim: async (req: PolicyClaimRequest) => (await import("./policy/testHooks")).policyClaim(mj, req),
      humanoidCheck: async (seconds: number) => (await import("./policy/testHooks")).humanoidCheck(mj, seconds),
      policy: () => ({
        state: live ? (live.driver.state === "failed" ? "failed" : "running") : liveLoading ? "loading" : liveError ? "failed" : "none",
        error: live?.driver.error ?? liveError,
        ticks: live?.driver.ticks ?? 0,
        trace: live?.traceHash() ?? { steps: 0, hash: null },
      }),
      check: () => ({ running: checking !== null, verdict: checkVerdict }),
      ownBrain: () =>
        ownBrain && {
          name: ownBrain.brain.name,
          sha256: ownBrain.brain.policy.weights.sha256,
          url: ownBrain.brain.policy.weights.url,
          robot: ownBrain.brain.policy.robot,
          license: ownBrain.brain.policy.license,
          shareable: brainForLink(ownBrain.brain) !== null,
          driving: liveOwn,
          timing: timing !== null,
          claim: ownBrain.claim?.claim ?? null,
        },
      setCheckTimeout: (ms: number) => {
        checkTimeoutMs = ms;
      },
      time: () => cur.sim.time,
      stats: () => ({ ...loop.stats, lowQuality: view.isLowQuality }),
      bodyPos: (name: string) => {
        const id = cur.sim.bodyId(name);
        if (id < 0) throw new Error(`no body named "${name}"`);
        const p = cur.sim.data.xpos;
        return [p[3 * id]!, p[3 * id + 1]!, p[3 * id + 2]!];
      },
      reachTarget: () => cur.reach?.point ?? null,
      reach: () => (cur.reach ? { lift: cur.reach.lift, outOfReach: cur.reach.outOfReach } : null),
      screenPoint: (x: number, y: number, z: number) => {
        const p = view.toScreen([x, y, z]);
        if (!p) return null;
        const r = view.renderer.domElement.getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y };
      },
      setDrive: (forward: number, turn: number) => {
        override = { forward, turn };
      },
      reset: resetAll,
      scene: () => cur.sceneId,
      modelName: () => cur.sim.modelName,
      loadError: () => lastError,
      env: () => cur.envId,
      goal: () => (goal ? { ...goal.status } : null),
      drawnGeoms: () => view.drawnCount,
      builderSpec: () => builder.spec,
      cameraPos: () => view.camera.position.toArray(),
      program: () => ({
        state: program ? "running" : programFailure ? "failed" : "none",
        error: programFailure,
        wheels: program?.wheels ?? { left: 0, right: 0 },
        time: program?.time ?? 0,
        language: program ? programLanguage : null,
        loaded: !!program && programLoaded,
      }),
      programTrace: () => trace.map((r) => [...r]),
    } satisfies Partial<TestHooks>);
    // ---- First run: "What do you want to try?" and the guided tour --------------
    const storage = pageStorage();
    /** The tour's first drive, kept to compare against after the change. */
    let tourBefore: { choice: GuideChoice; distance: number } | null = null;
    let lastDistance: number | null = null;
    const stopDemo = () => {
      onDemoDone = null;
      demoRetry = null;
      if (demo && program === demo.ctl) stopProgram("Stopped.");
      demo = null;
    };
    /** Run the demo drive on the robot as it is; `then` gets the distance. */
    const runDemo = (then: (distance: number) => void) => {
      stopDemo();
      demoRetry = () => runDemo(then);
      // Look at the whole drive from the side, so the robot crosses the screen.
      view.frameRegion(DEMO_VIEW.center, DEMO_VIEW.radius, DEMO_VIEW.from);
      startProgram(GUIDE_PROGRAM, "javascript");
      if (!program) return;
      demo = { ctl: program, start: null, distance: null };
      const ctl = program;
      onDemoDone = (d) => {
        if (!demo || demo.ctl !== ctl) return;
        lastDistance = d;
        onDemoDone = null;
        demoRetry = null;
        // The demo has stopped the wheels: hand the robot back (the pad returns).
        if (program === ctl) stopProgram("Stopped.");
        demo = null;
        then(d);
      };
    };
    const endTour = (how: "done" | "skipped") => {
      markFirstRun(storage, how);
      stopDemo();
      document.body.classList.remove("touring");
    };
    const robotName = () => shownName(builtSpec.name);
    const guide = new Guide({
      onPick: (id) => {
        envId = DEFAULT_ENV_ID; // the tour drives on the open playground
        opened = null; // a template, not the link this page opened: its share link isn't a remix
        builder.useTemplate(id);
        tourBefore = null;
        guide.showMove(robotName(), null);
        runDemo((d) => {
          tourBefore = { choice: choiceOf(builtSpec), distance: d };
          guide.showMove(robotName(), d);
        });
      },
      onReplay: () => {
        guide.showMove(robotName(), null);
        runDemo((d) => guide.showMove(robotName(), d));
      },
      onRetry: (step) => {
        // Back to the tour's robot if another scene was picked meanwhile.
        if (cur.sceneId !== BUILD_SCENE) {
          envId = DEFAULT_ENV_ID;
          const failure = loadBuild(builder.spec);
          if (failure) showError(failure);
        }
        if (step === "move") {
          guide.showMove(robotName(), null);
          runDemo((d) => {
            tourBefore ??= { choice: choiceOf(builtSpec), distance: d };
            guide.showMove(robotName(), d);
          });
        } else {
          const before = tourBefore ?? { choice: choiceOf(builtSpec), distance: lastDistance ?? 0 };
          guide.showCompare(null, backToChange);
          runDemo((d) => {
            const after = { choice: choiceOf(builtSpec), distance: d };
            guide.showCompare(compareText(before, after), backToChange);
            tourBefore = after;
          });
        }
      },
      onTry: (choice) => {
        const before = tourBefore ?? { choice: choiceOf(builtSpec), distance: lastDistance ?? 0 };
        builder.useSpec(applyChoice(builtSpec, choice), "Changed by the tour.");
        guide.showCompare(null, backToChange);
        runDemo((d) => {
          const after = { choice: choiceOf(builtSpec), distance: d };
          guide.showCompare(compareText(before, after), backToChange);
          tourBefore = after;
        });
      },
      onShare: () => {
        endTour("done");
        guide.hide();
        void shareDialog.open();
      },
      onSkip: () => {
        endTour("skipped");
        toast("Tour skipped. Build, Code and “Share recipe” are at the top whenever you want them.");
        $<HTMLButtonElement>("#builder-toggle").focus();
      },
    });
    const backToChange = () => guide.showChange(choiceOf(builtSpec));
    guide.onNext((to) => {
      if (to === "change") guide.showChange(choiceOf(builtSpec));
      else if (to === "share") guide.showShare();
    });
    $("#viewport").append(guide.root);

    const startTour = () => {
      document.body.classList.add("touring");
      if (builderOpen) setBuilderOpen(false);
      if (codeOpen) setCodeOpen(false, false);
      guide.showPick();
    };
    /** Open a recipe's `#s=…` part on this site (links work from whatever site serves the page). */
    /** Open a recipe link's `#s=…` part as a fresh page; `offeringId` when it was picked in the gallery (#79). */
    const openRecipe = (hash: string, offeringId?: string) => {
      markFirstRun(storage, "skipped");
      const target = offeringId ? offeringUrl(siteUrl(), { id: offeringId, link: hash }) : siteUrl() + hash;
      // The same link as the one open doesn't change the address: reload it instead.
      if (offeringId ? location.href === target : location.hash === hash) location.reload();
      else location.assign(target);
    };
    const welcome = new Welcome({
      background: [$(".bar"), $("#remix"), $(".workspace")],
      onChoose: (choice) => {
        if (choice === "tour") return startTour();
        markFirstRun(storage, "skipped");
        if (choice === "build") {
          const failure = cur.sceneId === BUILD_SCENE ? null : loadBuild(builder.spec);
          if (failure) showError(failure);
          setBuilderOpen(true);
        } else if (choice === "challenge") {
          const line = findEnv("line");
          envId = line.id;
          builder.useTemplate(line.suggestedTemplate);
        }
      },
      onOpenLink: (hash) => openRecipe(hash),
      onOfferings: () => {
        offeringsFromWelcome = true;
        offerings.show();
      },
    });
    // A8: Offerings, the curated gallery: from the start screen (closing it goes back
    // there), or at its own address (?offerings).
    let offeringsFromWelcome = false;
    /** This page's address with or without ?offerings (other settings, like ?quality, are kept). */
    const offeringsAddress = (on: boolean) => {
      const u = new URL(location.href);
      if (on) u.searchParams.set("offerings", "");
      else u.searchParams.delete("offerings");
      return u.href.replace(/offerings=(?=&|#|$)/, "offerings");
    };
    const offerings = new Offerings({
      background: [$(".bar"), $("#remix"), $(".workspace")],
      onOpen: (hash, id) => {
        // Back from the recipe comes back to the gallery.
        try {
          history.replaceState(history.state, "", offeringsAddress(true));
        } catch {
          // Not allowed here (rare): Back goes to the plain site instead.
        }
        openRecipe(hash, id);
      },
      onClose: () => {
        if (params.has("offerings")) {
          try {
            history.replaceState(history.state, "", offeringsAddress(false));
          } catch {
            // Harmless: a reload shows the gallery again.
          }
        }
        // Back to the start screen if it came from there, or if this visitor hasn't seen it yet.
        if (offeringsFromWelcome || readFirstRun(storage) === null) welcome.show();
        offeringsFromWelcome = false;
      },
    });
    // The name in the header goes back to the start screen.
    $("#home").addEventListener("click", () => {
      if (guide.current) {
        stopDemo();
        guide.hide();
        document.body.classList.remove("touring");
      }
      welcome.show();
    });
    hooks.firstRun = () => ({ welcome: welcome.isOpen, step: guide.current, distance: lastDistance });

    if (linkError) showError(linkError, "link");
    hooks.ready = true;
    status.hidden = true;
    // Back from a recipe opened in the gallery: a page restored from the browser's cache shows the gallery again.
    window.addEventListener("pageshow", (e) => {
      if (e.persisted && payloadFromHash(location.hash) === null && new URLSearchParams(location.search).has("offerings") && !offerings.isOpen) offerings.show();
    });
    if (payload === null && params.has("offerings")) offerings.show();
    else if (shouldWelcome({ stored: readFirstRun(storage), hasLink: payload !== null, search: location.search })) welcome.show();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    hooks.error = msg;
    status.textContent = `Something went wrong loading the simulator: ${msg}`;
    status.classList.add("error");
    console.error(err);
  }
}

/** Where the camera looks during the tour's demo drive: the robot starts at the origin and drives up to ~2.5 m along +x. */
const DEMO_VIEW = { center: [1.2, 0, 0.1], radius: 1.5, from: [0.3, -1, 0.7] } as const;

function makeCurrent(sim: Sim, sceneId: string, envId: string | null): Current {
  // Only the bundled scene: a user's own file with similar names isn't steered.
  const reach = sceneId === "reach" ? ReachArm.find(sim) : null;
  const left = sim.actuatorId("left");
  const right = sim.actuatorId("right");
  if (left < 0 || right < 0) return { sim, sceneId, envId, drive: null, reach };
  // Full stick = the motors' top speed (compiled robots set it per motor part).
  const range = sim.model.actuator_ctrlrange;
  const limits = sim.model.actuator_ctrllimited;
  const maxSpeed = driveTopSpeed(
    { limited: !!limits[left], max: range[2 * left + 1]! },
    { limited: !!limits[right], max: range[2 * right + 1]! },
  );
  const drive = { left, right, maxSpeed };
  return { sim, sceneId, envId, drive, reach };
}

void main();
