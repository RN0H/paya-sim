# Milestones

Paya Sim (formerly PAI Sim) is named after *payasam*, the South Indian
pudding made in batches at festivals and shared with everyone. That is the
product: robots, programs, policies and results made once and shared with
everyone, on any device.

- **Phase 0 — rover MVP: done** (M0–M6, below). Build, program, run and share
  a rover in the browser.
- **Alpha — the product MVP: in progress.** Alpha invests in the two cores:
  **UX/UI with accessibility**, and **Paya-share**. Form factors, benchmarks,
  teaching and learning are features that ride on those cores; alpha ships
  exactly one showcase feature (a humanoid on a shared pretrained policy) to
  stress-test them.
- **Beta — close the edge-case gap at deployment sites: drafted, not
  scheduled.** People at a deployment site capture an edge case on a phone,
  share it as a scenario, get a fix back and verify it on the phone (B0–B6,
  after alpha).

Rules for agents (see `CLAUDE.md`):

- Work on the **first milestone in your lane that isn't done** (see
  "Alpha lanes" below). One milestone per PR.
- Tick a box only when it's done *and* tested. Leave a short note under
  "Progress notes" when you stop partway.
- If a milestone is too big for one session, finish a coherent subset, tick
  what's done, and note what's left. The next run continues it.
- Acceptance criteria are the contract. If one is wrong or impossible, say so
  in the PR instead of quietly changing it.
- Items marked **(owner)** need the human owner (an account, a real device,
  an upload). Prepare everything for them, list the exact steps in the PR,
  and don't block on them: carry on with the rest.

---

# Alpha — the product MVP

## Alpha exit test

Alpha is done when this works end to end, on the owner's iPhone, with no
install and no account at any step:

> Someone shares a robot running a trained policy. A person with no robotics
> background opens the link on an iPhone. The weights download from Hugging
> Face and their hash checks out. The policy runs on the phone, and its score
> matches the claimed one exactly. The phone shows "verified on this device".
> The person remixes it and shares their own link.

## Alpha lanes

Alpha is built by two scheduled agents working in parallel, one per lane.
Each agent works only on its own lane's milestones, in the order listed, and
uses its own branch prefix so the two never collide.

| Lane | Milestones, in order | Branch prefix | Mainly touches |
|---|---|---|---|
| **Experience** | A1 → A2 → A9 → A8 | `daily/ux-` | `src/ui/`, styles, first run, ingredient import and card editor, gallery |
| **Share and policy** | A3 → A4 → A5 → A6 → A7 | `daily/core-` | `src/share/`, `src/policy/`, `src/robot/` (ingredient format), `scripts/` |

- Stay inside your lane's modules. If a milestone needs a small change in the
  other lane's area (for example the share lane adding a "Details" panel),
  keep it minimal, use the existing components from `src/ui/components.ts`,
  and call it out in the PR.
- Before starting, rebase on the latest `main`; the other lane may have
  merged since your last run.
- Edit only your own milestone's boxes in this file, and add Progress notes
  as new dated lines at the end, so the two lanes don't conflict here.
- A9 is split across the lanes: the ingredient format and validator
  (pure logic) are built by the share lane as part of A3; the import, card
  editor and agent skill are built by the experience lane in A9.
- **A10 (cooking by chat) is drafted but not in any lane.** Scheduled agents
  must not start it, or build parts of it under another milestone, until
  the owner adds it to a lane here.

## The Paya kitchen

The product's language, used in the UI and docs (A1 sets it up, every later
milestone follows it):

| Kitchen word | What it is |
|---|---|
| **Ingredient** | A part: wheel, body, link, sensor, or a user's uploaded mesh or MJCF |
| **Cooking** | Combining ingredients into a robot: drag and drop, or a user's own agent |
| **Recipe** | A share link: robot + environment + program or policy |
| **Taste test** | Running a recipe against a challenge; "whose payasam is sweeter?" |
| **Offerings** | The curated gallery (A8) |

Keep the words friendly but never at the cost of clarity: where a kitchen
word could confuse, show the plain word next to it ("Ingredients (parts)").

## Alpha ground rules

These apply to every alpha milestone, on top of `CLAUDE.md`.

1. **UX and accessibility come before features.** A feature that makes the
   first screen busier, adds jargon, or breaks keyboard, touch or screen-reader
   use is not done, however well it works.
   - Progressive disclosure: advanced controls (policy I/O, hashes, seeds,
     engine versions) live behind a "Details" or "Advanced" control, never on
     the first screen.
   - Plain language: no robotics or ML jargon in default UI text. If a term is
     unavoidable, explain it inline in one short sentence.
   - Every PR with UI changes runs the automated accessibility check
     (A1) on every screen it touches, and includes desktop and phone
     screenshots.
2. **Phone first.** Design and test at 390×844 touch before desktop. Touch
   targets at least 44×44 CSS px.
3. **Hosting is local for now.** The repo is private; the site runs on the
   owner's laptop (`npm run dev -- --host` / `npm run preview -- --host`).
   GitHub Pages is not the target. Share links must work from whatever origin
   serves the page.
4. **Tests never touch the network.** Anything fetched from Hugging Face is
   served from local fixtures in tests (same paths, same bytes). Real
   Hugging Face fetches are an **(owner)** check.
5. **Determinism is a feature.** Anything a share link claims (a trajectory,
   a score) must reproduce bit-for-bit on another device, or the UI must say
   honestly that it couldn't be checked.
6. **The engine version is pinned for alpha.** `@mujoco/mujoco` stays at
   exactly `3.17.0` (no `^`) until the alpha exit test passes. Upgrading to
   MuJoCo 4.x is a deliberate step after alpha, and doubles as the real test
   of A3's version handling. Never bump it inside a milestone PR.
7. **Nothing in the exit-test path depends on WebGPU.** ONNX Runtime Web
   doesn't offer WebGPU on iOS Safari, so on iPhone it runs on its WASM
   backend only. WebGPU may be an optional speed-up elsewhere, never a
   requirement.

## QA

A separate QA agent checks the builders' work twice a day. It never pushes
code: it comments on open PRs, files GitHub issues for bugs found on `main`,
and keeps `docs/qa/REPORT.md` current through its own small PRs.

- **On each open `daily/` PR:** runs `npm run check`, the e2e suite in
  Chromium and (where available) WebKit at phone and desktop sizes, checks the
  milestone's acceptance criteria one by one, and does a short exploratory
  pass of the new feature on a 390×844 touch viewport. It posts one comment
  starting `QA:` with a verdict (**pass**, **pass with notes**, or **fail**)
  and numbered findings. Builders treat QA findings like review comments.
- **On `main`:** runs the full suite, re-checks determinism (golden traces and
  hashes reproduce in Node, Chromium and WebKit), axe on every screen, and the
  performance test. Every bug becomes an issue labelled `qa` plus its lane
  (`lane:ux` or `lane:core`) and a severity (`sev:high`, `sev:medium`,
  `sev:low`), with exact repro steps.
- **Builders fix `sev:high` QA issues in their lane before starting a new
  milestone**, one issue per PR, branch `daily/<lane-prefix>fix-<issue>`.
- QA also tracks the alpha exit test: how much of it can be run end to end
  today (in WebKit at iPhone size as a stand-in) and what blocks the rest.

## A1 — Paya identity + design system

Goal: Paya Sim looks and feels like one warm, inviting product, not a lab tool.

- [x] Rename in the UI, page title, README and `CLAUDE.md` to "Paya Sim"
      (keep code identifiers and the repo name as they are; that rename is a
      separate **(owner)** decision). Update `CLAUDE.md`'s "Live site" line
      to the local-hosting setup (ground rule 3).
- [x] Design tokens in one place (`src/ui/theme.ts` or CSS custom
      properties): colours (light and dark), type scale, spacing, radii,
      focus ring. Warm, festive palette inspired by the name; every text and
      icon colour pair meets WCAG 2.2 AA contrast.
- [x] A small component set used everywhere: button, icon button, panel or
      bottom sheet, dialog, toast, toggle, select. Existing panels (builder,
      code, share, goal banner) move onto it.
- [x] Automated accessibility check in the e2e suite with `@axe-core/playwright`
      (dev dependency only): zero serious or critical violations on every
      screen, desktop and phone.
- [x] Respects `prefers-reduced-motion` and `prefers-color-scheme`.
- [x] Kitchen vocabulary (see "The Paya kitchen" above) across the UI:
      parts panel → "Ingredients (parts)", share → "Share recipe", gallery
      → "Offerings". Plain words stay visible next to kitchen words.
- **Acceptance:** the axe check runs on every screen in desktop and 390×844
  viewports with zero serious or critical violations; a unit test checks every
  token colour pair used for text against AA contrast; e2e screenshots of every
  screen, light and dark, phone and desktop, checked by eye and attached to
  the PR; the perf test still passes.

## A2 — First-run experience

Goal: a person with no robotics background, on a phone, makes a robot do
something and feels good about it, without reading instructions.

- [x] A first screen that asks one simple question ("What do you want to
      try?") with three or four big choices (e.g. drive a robot, build your
      own, watch a robot walk, open something shared), not a full editor.
- [x] A guided first run: pick a ready-made robot → see it move → change one
      thing → see the difference → "Share it". Skippable at every step, never
      shown again once finished or skipped (remembered in `localStorage`,
      wrapped in try/catch).
- [x] The full editor (builder, code, environments) stays one tap away for
      people who want it.
- [x] Every default UI string reviewed for jargon (ground rule 1).
- **Acceptance:** e2e on a 390×844 touch viewport completes the guided run
  using only taps (no test hooks) and ends with a share link copied; the same
  run passes with keyboard only on desktop; e2e checks the guide doesn't
  reappear after finishing or skipping; axe check passes on every step;
  screenshots of every step attached.

## A3 — Paya-share v2: link format with results and policy slots

Goal: one link format that carries everything alpha needs, so links made
today keep opening forever.

- [x] `SHARE_VERSION` 2 in `src/share/`, with a migration: every v1 link
      still opens exactly as before.
- [x] v2 state adds:
  - an optional **policy** reference: `{ weights: { sha256, url, format },
    robot: <spec hash>, io: { observation layout, normalization, action
    scaling, control Hz }, license, deterministic: boolean }`;
  - an optional **claimed result**: `{ score, traceHash, seeds, engine }`,
    where `engine` identifies the MuJoCo build and the policy runner version;
  - optional **ingredient** references for user-made parts, same shape as
    policy weights: `{ sha256, url, format, license }`, so recipes with
    uploaded parts can be shared later without changing the format.
- [x] Ingredient format + validator (`src/robot/ingredient.ts`, pure, also
      usable headlessly; the gate for A9): an ingredient package = a mesh
      (STL) or MJCF fragment plus its card (name, material or mass, attachment
      points, joint type if any, collision shape, license). The validator
      checks the schema, size and mesh limits (max file size, max triangles),
      that nothing executable is included, and runs a physics sanity test
      (drop the part in an empty scene for 2 s: zero instability, mass and
      inertia valid). Every ingredient passes this gate before use, whoever
      made it.
- [x] Canonical hashing (`src/share/hash.ts`, pure): a stable SHA-256 of a
      robot spec, a policy reference and a full sim state (canonical JSON:
      sorted keys, fixed number formatting), so the same thing always gets
      the same hash on every browser.
- [x] Opening a link with a claimed result can play its replay before
      anything is verified (replay = rendering only). (Done: "Watch it drive
      itself" in the remix bar plays the recipe's brain from the start.)
- [x] Engine version handling: a claim records the exact MuJoCo build and
      policy-runner version. When a link's versions differ from the current
      site, the verify step says so in plain words ("made with an older
      version of Paya Sim, so results may differ") instead of a generic
      "couldn't verify", and the recipe still opens and runs. Unit tests with
      fixture links carrying an older engine version. (Done: the verdict
      logic, Details and fixtures; A6's verify UI must use `verifyOutcome()`.)
- [x] Works with MuJoCo Live: a recipe can be exported as a self-contained
      `.mjz` that opens in MuJoCo Live (robot + environment; programs and
      policies stay Paya-only), and the ingredient format accepts MuJoCo
      Live-style model sources (`https://`, `github:` shorthand, `.mjz`
      archives) through the same validator. `.mjb` files (compiled, tied to
      one MuJoCo version) are refused with a plain-language reason.
      (Done: export + the pure source/archive reader and gate; the paste or
      upload UI is A9's. Opening a download in live.mujoco.org is an
      **(owner)** check.)
- [x] The remix bar shows the lineage in plain words; details (hashes,
      engine) sit behind "Details".
- **Acceptance:** unit round-trip tests for v2, including every optional
  field; unit tests that a fixed set of v1 links (checked in under
  `tests/share/`) still decode to the same state; unit tests that hashes are
  stable (golden hashes checked in) and change when any hashed field
  changes; `decodeShare()` still never throws on malformed input (fuzz test
  with random bytes); typical v2 links without a policy stay under 2,000
  characters.

## A4 — Deterministic policy runner

Goal: a small policy produces bit-identical actions on every device, so a
shared score can be checked exactly.

- [x] `src/policy/` (new module, pure, no DOM, no Three.js): load a small MLP
      (dense layers + common activations such as ReLU, tanh, ELU) from
      **safetensors** and from the **ONNX** MLP subset (Gemm / MatMul / Add +
      those activations). Anything outside the subset is rejected with a
      readable reason, never guessed.
- [x] No WebGPU anywhere in the runner or the exit-test path (ground rule
      7). If ONNX Runtime Web is used for policies outside the subset, it is
      configured for its WASM backend on iOS.
- [x] Inference uses only IEEE-754 basic arithmetic in a fixed order. No
      `Math.exp` / `Math.tanh` / other transcendental `Math.*` (their results
      can differ between browsers): use our own fixed implementations.
- [x] Never load pickle formats (`.pt`, `.pkl`, `.pth`): reject them with a
      plain-language message (loading a pickle can run code).
- [x] Size and shape limits (max file size, max parameters, max layers),
      checked before parsing; parsing happens in a worker.
- [x] Observation builder per robot: turns sim state into the policy's input
      vector according to the policy's `io` contract; action mapper turns
      outputs into actuator commands. Stochastic policies run their mean
      action.
- [x] Policies drive the robot through the same control tick as programs
      (M4), so the sim loop and goals don't change.
- **Acceptance:** unit tests: a checked-in fixture MLP (safetensors and
  ONNX versions of the same weights) gives identical outputs from both
  loaders; golden output vectors checked in; the custom activations match
  reference values within documented error and are exactly reproducible;
  a full rollout with a fixture policy gives a golden trace hash in Node;
  **cross-engine e2e**: the same rollout in Playwright Chromium and WebKit
  gives the same trace hash as Node (if WebKit can't be installed in the
  agent's environment, say so in the PR and leave the WebKit run as an
  **(owner)** check); a pickle file and an oversized file are both rejected
  with a message, not a crash.

## A5 — First policy: a rover that follows the line

Goal: our own small, trusted policy to prove the pipeline before anything
third-party.

- [x] A training script under `scripts/` that runs in Node on CPU with the
      existing engine (e.g. evolution strategies over a small MLP; no Python,
      no GPU) and trains the Sensor bot to follow the line track (M5).
- [x] Output: safetensors weights + the `io` contract + a claimed result
      (score over a fixed set of seeds, trace hash), all produced by the
      script.
- [x] Training is reproducible from a seed in the agent's environment;
      training time and final score reported in the PR.
- [x] The weights are checked in as a test fixture (small) and prepared for
      upload. **(owner)**: create the Hugging Face repo, upload the files,
      and pin the commit; the PR lists the exact commands. (Done: checked in
      with a model card; the upload itself is still the **(owner)** step.)
- **Acceptance:** unit test: the checked-in policy finishes a lap on the
  line track for every evaluation seed, with zero instability; its trace hash
  matches the claimed result; the script's `--check` mode re-evaluates the
  checked-in weights and reproduces the claimed score exactly.

## A6 — Policy sharing + verify on this device

Goal: the exit test, end to end, on the rover policy.

- [x] Attach a policy to a robot: by Hugging Face URL (pinned revision), or by
      any HTTPS URL. A local file can be used to try a policy, with a plain
      message that sharing needs a URL. (Done: "Give it a brain" in the
      builder, `src/policy/attach.ts`.)
- [ ] On open: fetch the weights, check the SHA-256 before parsing. A
      mismatch refuses to run, with a plain-language message ("This robot's
      brain file has changed since it was shared, so we won't run it").
- [x] "Check it on this device" runs the claimed seeds locally (in a worker,
      with progress, cancellable) and compares trace hashes. Three honest
      outcomes, in plain words: **verified on this device**, **couldn't
      verify on this device** (different result, or the policy isn't on the
      deterministic runner), or **didn't finish** (cancelled or too slow).
      Never a false "verified". (Done: `src/policy/verify.ts` + worker; the
      score must match exactly as well as the trace hash.)
- [x] Remix keeps the policy reference; changing the robot body marks the
      policy as "made for a different body" instead of silently running it.
      (Done: `src/policy/fit.ts`; Watch and Check are hidden while the body
      doesn't fit.)
- [x] Custom user policies follow the same rules: same hash check, same
      limits, same three outcomes. (Done: "Time its laps" measures a claim
      for an attached brain here, in the check worker; links carry it, and
      the receiver's "Check it on this device" gives the three outcomes.
      `src/policy/ownClaim.ts`. Limit, as for every claim today: line track
      only (the only world with a claim score). Robots with mounted parts
      work too since #69.)
- [x] Policy details (hash, I/O contract, license, source link) behind
      "Details"; the license is always one tap away. (Done: Details is
      split into "Checked on this device" and "The sharer says", #53.)
- **Acceptance:** e2e at 390×844 touch, network fully mocked (ground
  rule 4): open a shared link with the A5 policy served from a local fixture
  at a Hugging Face-style path → replay plays → "Check it on this device" →
  "verified on this device" → remix → share → the new link opens in a fresh
  page with the policy intact. Separate e2e cases: tampered weights are
  refused; a claimed result that doesn't match shows "couldn't verify"; a
  claim made with an older engine shows the version message from A3's
  `verifyOutcome()` (fixtures in `tests/share/engine-links.json`); a
  pickle URL is refused; the axe check passes on every state of the flow.
  **(owner)**: the same flow on the owner's iPhone against the real Hugging
  Face URL, with the site served from the laptop over Wi-Fi; the PR gives
  step-by-step instructions.

## A7 — Showcase: a plain humanoid on an open pretrained policy

Goal: the "wow" moment, shared through everything above.

- [ ] Pick an open-source humanoid model and an open-source pretrained walking
      policy whose licenses allow use and redistribution. Prefer a policy
      that is a small MLP inside the A4 deterministic subset, so the humanoid
      can be verified on a phone too; only fall back to a non-deterministic
      runtime if no suitable MLP policy exists, and say why in the PR; record both
      licenses in the PR and in the policy's share details. Don't copy General
      Robotics' work.
- [ ] Plain vanilla: the humanoid stands and walks under the policy, with
      simple steering if the policy supports it. No goals, no pick-and-place.
- [ ] The humanoid and its policy are shared through A6. If the policy is
      outside the deterministic subset (A4), it runs on a non-deterministic
      runtime and the UI says "can't be verified" honestly; that is
      acceptable for the showcase.
- [ ] Performance: measured and reported in the PR (real-time factor on
      software-rendered Chrome, and on the owner's iPhone as an **(owner)**
      check). No target is set yet; the owner sets one after seeing the
      numbers.
- **Acceptance:** unit test: the humanoid stays upright for 20 s under the
  policy with zero instability; e2e opens the humanoid share link on a
  390×844 viewport and it walks (base moves ≥ 0.5 m) with no console errors;
  the axe check passes; screenshots attached; licenses listed.

## A8 — Offerings: a small curated gallery

Goal: someone who opens Paya Sim with no link still finds something
delightful to open, share and remix.

- [ ] An "Offerings" page listing curated share links (the rover policy, the
      humanoid, a few fun robots and environments), stored as a static JSON
      file in the repo; no backend. (Built: `src/ui/offerings.json`, written
      by `npm run offerings` from `scripts/offerings-lib.ts`, five entries
      listed. Not ticked until both are shown: the rover policy entry is a
      draft until the owner step below, and the humanoid entry is added
      after A7: put it in `scripts/offerings-lib.ts`, then `npm run build &&
      npm run offerings -- --previews`.)
- [ ] **(owner)**: upload the A5 brain (A5's owner step), then
      `npm run offerings -- --policy-ref <hf-user>/<repo> <commit>` so the
      rover policy entry is listed at its pinned address.
- [x] Each entry: title, one plain sentence, a preview image, and badges
      (e.g. "verified policy", "remix me"). (Done; badges are "Drives
      itself", "Score you can check", "Comes with a program", "Drive it
      yourself", "Remix me". Never "verified": only a check on the
      visitor's device can say that.)
- [x] Reachable from the first screen (A2). (A link under the four big
      choices, so the first screen doesn't get busier; the gallery also has
      its own address, `?offerings`.)
- **Acceptance:** unit test: every entry's link decodes with `decodeShare()`
  and every policy entry's hash matches its fixture; e2e opens the gallery
  on phone and desktop and opens every entry with no console errors; axe
  check passes; screenshots attached.

## A9 — Bring your own ingredient

Goal: anyone can add their own part, either by having their own agent build
it or by uploading a file, and it stays private until they share it.

- [x] Import an ingredient package (drag and drop or file picker). It passes
      the A3 validator or is refused with a plain-language reason. Imported
      ingredients are stored only in the browser (IndexedDB, wrapped in
      try/catch) and appear in the parts panel under "My ingredients".
- [x] Traditional upload: an STL or MJCF file plus a guided card editor with
      sensible defaults: pick a material (mass and inertia computed from
      shape and density), place attachment points by tapping the model, pick
      a joint type, and an automatic simplified collision shape. Phone first.
- [x] Agent route: an agent skill (`docs/agents/ingredient-skill.md`) that
      teaches any user's agent the ingredient rules and how to run the
      validator headlessly (`npx`/Node, using the same module) before handing
      the package to the user. The agent works for the user only; nothing is
      sent to Paya Sim.
- [x] Sharing: "Share this ingredient" explains in plain words that it will be
      published (to Hugging Face, by the user) and shows the license; the
      recipe then carries the ingredient's hash and URL, and the receiver's
      browser checks the hash. A recipe that uses a private ingredient can't
      be shared until the ingredient is shared; the UI says so instead of
      making a link that breaks for the receiver.
- **Acceptance:** unit tests: fixture ingredient packages (a valid wheel STL,
  a valid MJCF bracket, an oversized mesh, a missing card field, a part that
  blows up in the drop test) are accepted or refused correctly with the right
  reason; e2e at 390×844 touch: upload an STL, fill the card using taps only,
  attach it to a rover, drive it, reload and find it under "My ingredients";
  e2e: a recipe with a private ingredient shows the "share the ingredient
  first" message; with the ingredient served from a local fixture at a
  Hugging Face-style path, the shared recipe opens in a fresh page with the
  ingredient intact and a tampered file is refused; axe check passes on every
  new screen and state; screenshots attached.

## A10 — Cooking by chat: your own agent or a capture makes robots, ingredients and worlds

**Status: drafted, not scheduled.** Not in any lane (see "Alpha lanes").
The owner decides when it lands and which lane builds it. Needs A3's
validator (done) and A9's import (done).

A9's "Agent route" box stays in A9: the experience lane builds the
ingredient skill there as planned. A10's plug-in route (Part 1) builds on
that skill and does not write a second one. If A10 is scheduled before A9's
agent box is ticked, finish A9's box first.

Goal: someone describes a robot, a part or a world in plain words, or
captures a real place with their phone, and their own AI agent or a scan
turns it into something the simulator can use. It reaches the simulator only
after passing the same checks as an uploaded file. The result shares like
anything else.

One kitchen panel, two ways in: **Cook with your own AI** offers **Agent**
(describe it in words) and **Capture** (bring in a real place: answer a few
measurements, with optional photos, or import a phone scan). Both produce the
same validated outputs.

The first audience for Capture is robot deployment teams: someone scans a
deployment site, shares it with their engineers, the engineers train a robot
on it in their own tools, and they share the policy back so anyone can verify
it on a phone against that same site.

A10 comes in three parts:
- **Part 1, the plug-in route,** is the owner's preferred path: the user's
  own agent connects over MCP. It changes nothing in the share format and
  adds no UI to the first screen.
- **Part 2, custom environments and in-app chat,** changes the share format
  and handles a secret (the user's key). It lands only after the alpha exit
  test passes, unless the owner decides otherwise.
- **Part 3, Capture,** turns a real place into an environment. It needs Part
  2's environment format and lands after Part 2.

Rules for this milestone (on top of the alpha ground rules):

- **The harness is the product.** Every agent output goes through the same
  validators as a hand-made or uploaded one (A3 ingredient gate, robot spec
  validation, the environment validator below). Nothing an agent makes
  bypasses them, and nothing an agent writes is ever treated as trusted
  MJCF.
- **The agent works for the user.** No Paya backend, no Paya-held model or
  key, nothing sent to Paya Sim. The user brings the agent (or the key).
  What their agent makes is theirs and stays private until they share it.
- **Links carry results, never prompts.** A recipe stores the validated
  robot, ingredients and environment. Whoever opens it never runs a model,
  so determinism and verification work exactly as today.
- **Optional and out of the way.** The app works fully without an agent.
  Chat sits behind an "Advanced" control, never on the first screen, and
  its code loads only when opened.
- **Kitchen words.** UI text uses the Paya kitchen vocabulary with plain
  words beside it ("Cook with your own AI", "Add to my kitchen").
- **Tests never touch a model.** A scripted fake model replays fixture
  replies, including bad ones. Real models are an **(owner)** check.
- **Measurements first, scans second.** The default way to capture a place
  is a short interview: the user's own agent asks for a few dimensions and
  writes the environment. It works on any phone, needs no LiDAR or capture
  app, and gives an exact, editable spec small enough for a link. Importing
  a 3D scan is an upgrade for places the interview can't describe well
  (cluttered rooms, uneven floors).
- **We don't build reconstruction, and we don't depend on one app.** Capture
  apps already turn phones into 3D scans (for example Scaniverse, Polycam,
  RTAB-Map, or Apple's RoomPlan on LiDAR iPhones). Paya imports standard
  formats only (GLB/glTF, OBJ, STL, USDZ, PLY) and never embeds an app's
  code or relies on its account or cloud.
- **Photos and scans stay with the user.** They're processed on the device or
  by the user's own agent, never sent to Paya and never put in a link. The
  link carries the validated environment spec; a scan's visual mesh travels
  only as a private ingredient until the user shares it.
- **Honest about accuracy.** A captured world is labelled "An approximate
  model of your place" in the UI, and verified results say they were
  verified on that model, not on the real site.

### Part 1 — Plug in your own agent

- [ ] Harness tools (`src/agent/tools.ts`, pure, versioned): one tool set
      with JSON schemas and plain-language descriptions, usable from Node
      and the page: list the available parts and ingredients, make a robot
      from a spec, check an ingredient package, and describe the current
      recipe. Each tool returns either the validated result or
      plain-language errors an agent can act on ("there's no part called
      'tank-tread'; wheels are: …"). Limits on input sizes and on tool calls
      per request.
- [ ] Plug in your own agent: a Node entry point (`scripts/kitchen/`) that
      runs the harness tools headlessly, both as a command-line tool and as
      a local MCP server, so agents like Claude Code or Cursor can use them
      directly. It writes a recipe link or a package file the user brings in
      with A9's import. A cooking skill (`docs/agents/cooking-skill.md`)
      builds on A9's ingredient skill and teaches any agent the rules and
      the tools. MCP and command-line dependencies stay out of the site
      bundle (a unit test checks). Publishing the package to npm is
      **(owner)**.
- [ ] Sharing: anything an agent cooks shares through the normal paths:
      robot spec in the link, ingredients through A9's "Share this
      ingredient". An optional "made with help from an AI" line sits behind
      "Details". The prompt is never included unless the user chooses to
      add it.
- **Acceptance (Part 1):** unit tests for every tool with fixture agent
  outputs (valid robot, unknown part, wrong schema, oversized input, script
  or markup in names), each accepted or refused with the right
  plain-language reason; all existing v1/v2 share fixtures still decode the
  same; a Node smoke test starts the MCP server, lists the tools and makes a
  robot, with no network; e2e at 390×844 touch: open a recipe link written
  by the CLI fixture, drive the robot, share it again and open the new link
  in a fresh page with the robot intact; e2e: a package that fails the gate
  shows the plain reason and the kitchen is unchanged; the performance test
  still passes; screenshots attached. **(owner)**: a real MCP session from
  Claude Code with five prompts of your choosing, judged by eye.

### Part 2 — Custom environments and chat in the app (after the exit test)

- [ ] Environment format (`src/envs/spec.ts`, pure): a declarative
      `EnvironmentSpec`: floor size, simple props (walls, boxes, ramps,
      cylinders, floor lines) with sizes, positions and colours, a start
      pose, and a goal from a fixed set (reach a zone, push an object into a
      zone, follow a line, stay inside a ring) with a time limit. The
      validator checks the schema, prop count and size limits, that the
      start pose is clear of props, and runs a physics sanity test (load,
      2 s with a template rover: zero instability). The scene's MJCF is
      generated from the spec, never written by an agent. Playground and
      maze are re-expressed as specs, and their goal behaviour matches the
      hand-written versions in a unit test. A "make an environment" harness
      tool is added. Share v2 gets an optional inline `environment` slot
      (coordinate with the share lane: all existing v1/v2 fixtures decode
      unchanged, and a typical link with a custom environment stays under
      2,000 characters).
- [ ] Chat in the app, with your own key (`src/ui/chatPanel.ts` +
      `src/agent/`, lazily imported like the Blocks editor), only if the
      owner approves it under "no secrets" (`CLAUDE.md` rule 7): behind
      "Advanced → Cook with your own AI". The user's key is sent only to
      the model provider's API. It is kept for the session only unless the
      user ticks "remember on this device" (IndexedDB, wrapped in
      try/catch). It is never in a share link, and nothing loaded from a
      recipe can read it. Tool calls run in the browser through the harness
      tools. Each result shows as a preview, and nothing changes the scene
      until the user taps "Add to my kitchen". Recipe text and names go to
      the model as data. Model replies are shown as plain text, never HTML.
      One provider first, behind a small provider interface so others (or a
      browser key-wallet extension) can be added later. The panel has two
      options, **Agent** and **Capture**; Capture stays hidden until Part 3
      lands.
- **Acceptance (Part 2):** unit tests for environment fixtures (valid, one
  that blows up, one that traps the start pose, oversized), environment
  spec round trip, golden hashes and size limits; all existing v1/v2 share
  fixtures still decode the same; e2e: build an environment through the CLI
  fixture, import it, run the template rover to the goal. If chat ships:
  e2e at 390×844 touch with the scripted fake model: open chat, ask for a
  robot, preview it, add it, drive it, share, and open the link in a fresh
  page with the robot intact; no request goes anywhere except the mocked
  provider endpoint; with "remember" off the key isn't in the link,
  `localStorage` or IndexedDB after reload; an agent output that fails the
  gate shows the plain reason and the scene is unchanged; the bundle check
  shows no chat code loaded until the panel opens. The performance test
  still passes. The axe check passes on every new state (phone + desktop,
  light + dark). Screenshots attached. **(owner)**: a real model run with
  five prompts of your choosing, judged by eye.

### Part 3 — Capture a real place (after Part 2)

Measurements first:

- [ ] Measure-and-describe interview: the cooking skill and the "make an
      environment" tool get a guided interview. The user's own agent asks
      for the essentials one at a time, in plain words: the floor's length
      and width; doorways and openings (where and how wide); fixed obstacles
      such as racks, shelves, tables and pillars (size and position); the
      floor type (sets friction); and any ramps or steps. The user answers
      with a tape measure or the phone's measuring app, and can attach
      photos as hints for the agent. The agent writes an `EnvironmentSpec`;
      anything it guessed rather than was told is marked as a guess and
      shown to the user to confirm.
- [ ] In the app: **Capture** in the cook panel, with the interview as the
      default path. Preview the built world, correct it by dragging an
      obstacle or answering again, see the "approximate model" label, then
      tap "Add to my kitchen". Sharing it uses the normal recipe link.
- [ ] Hand off to engineers: from a captured world's "Details", export it as
      a MuJoCo file (`.mjz`, A3's MuJoCo Live interop) together with its
      spec, so engineers can train in their own tools. A policy they share
      back verifies against the same environment hash on any phone (A6).

Scans as an upgrade:

- [ ] Spike first: import one real room scan from each of Scaniverse (GLB),
      Polycam (glTF or OBJ), RTAB-Map (OBJ or PLY) and a RoomPlan app
      (USDZ), through A9's import as it is today. Record file size, load
      time, memory and real-time factor at 390×844 with 4× CPU throttle,
      what broke, and which conversion below is needed. Write it up in
      `docs/research/capture-spike.md`, and check each app's terms for
      using its exports in a shared product. The results decide the scope
      of the next box; update it in the same PR if the spike says so.
- [ ] Scan to environment (`src/envs/capture.ts`, pure): turn an imported
      scan into an `EnvironmentSpec`. The floor becomes a height field;
      walls and large objects are fitted to boxes (RoomPlan exports already
      give dimensioned boxes); small clutter is dropped from physics. An
      optional decimated copy of the scan is kept as visual-only geometry,
      within a size limit, and drawn faintly over the preview. LiDAR scans
      keep their real units; for scans without scale, the user confirms one
      known measurement (for example a doorway's width). The result goes
      through the environment validator and its physics sanity test like
      any other environment, and the user can correct it the same way as an
      interview result.

- **Acceptance (Part 3):** unit tests for interview fixtures (a complete set
  of answers, a missing dimension the agent must ask for, contradictory
  answers, an obstacle outside the floor), each producing a valid spec or a
  plain-language question or refusal; guessed values are flagged in the
  spec; the spike write-up is merged; unit tests for the scan converter with
  fixture scans (a clean room, a noisy one, one without scale, one
  oversized); golden hashes for converted specs; e2e at 390×844 touch with
  the scripted fake model: answer the interview, correct one obstacle by
  dragging, add it, run the template rover in it, share, and open the link
  in a fresh page with the same environment hash; e2e: import a fixture scan
  the same way; e2e: no photo or scan bytes appear in any link or network
  request; the exported `.mjz` loads in MuJoCo in Node; the performance test
  passes with the largest allowed captured world; axe passes on every new
  state; screenshots attached. **(owner)**: describe a real room on the
  iPhone through the interview, share it, and verify a policy on it; then
  try the same room from a free scanning app.
- **Not in A10:** text-to-mesh (free-form STL from words; quality isn't
  there yet), any model run when a recipe is opened, a Paya-hosted model or
  key, voice input, running photogrammetry or Gaussian-splat reconstruction
  ourselves, and rendering splats.
- **Owner decisions before scheduling:**
  1. Should Part 1 land before the alpha exit test, or after it?
  2. Is an in-app box for the user's own key acceptable under "no secrets"
     (`CLAUDE.md` rule 7)? If not, Part 2 ships only custom environments,
     and in-app chat waits for key-wallet extensions.
  3. Which lane? Part 1 is mostly `src/agent/` and `scripts/` (core);
     Part 2's chat panel is `src/ui/` (experience). A split like A9's works.
     Part 3's converter is `src/envs/` (core) and its panel is `src/ui/`
     (experience).

---

When every alpha milestone (A1–A9) is merged and the **(owner)** exit
test passes on the iPhone, alpha is done. A10 (cooking by chat) is drafted
above but outside that test unless the owner schedules it. Not scheduled
for alpha: more devices (Android, desktop Safari), other hosting platforms
besides Hugging Face, batches (collections of links), benchmarks and
leaderboards (taste tests), volunteer verification, consented data
contribution, real-robot pairs and the sim-to-real gap graph.

---

# Beta — close the edge-case gap at deployment sites (draft)

**Status: drafted, not scheduled.** Beta starts after the alpha exit test
passes on the owner's iPhone. None of B0–B6 is in any lane until the owner
adds it to a lane. Scheduled agents must not start any of it, or build parts
of it under another milestone, before then.

**North star.** People at a deployment site, whether a company or a single
user, can close the gap between what a robot was developed for and what it
meets in the real world. They capture an edge case that development didn't
cover, share it, get a fix back, and check the fix on a phone, without a
lab or a GPU, in hours instead of weeks.

**The loop** (the alpha exit test, with the edge case at the centre):

1. **Capture on site.** A field person describes or scans the place where
   the robot struggles, for example a staircase, and states what it must do
   ("climb it carrying nothing, at night"). Paya generates the assets from
   those requirements.
2. **Scenario.** Paya packages it as a scenario: environment, robot, task, a
   pass/fail rule and variations. It travels as a share link.
3. **Train.** Engineers export it to MuJoCo and train or patch the policy in
   their own tools.
4. **Share back and verify.** They share the policy back. Anyone, including
   the field person, opens the link on a phone and checks it: "passes this
   site's stairs, verified on this device".
5. **Edge-case book.** The scenario joins the site's book, so every future
   policy is checked against it.

The worked example for beta is **a quadruped climbing a captured staircase**.

Beta ground rules (on top of the alpha ground rules, which all still apply):

- **Scenarios are what we share.** A scenario is an environment, a robot, a
  task, a pass/fail rule and its variations, all content-addressed. A
  verified result always names the scenario hash it passed.
- **Generate from measurements; scans are a reference.** Stairs, ramps,
  curbs, gaps, doors and slopes come from parametric generators fed by
  measurements, so the physics is exact and the spec is small enough for a
  link. A scan is shown as visual reference and used to check the
  measurements, not as collision geometry, unless B2's spike shows a scan
  works better for a case.
- **Customer sites are confidential.** Photos and scans never leave the
  user's device or their own agent. Scenario links for sites are private by
  default (B5).
- **Honest about what was verified.** "Verified on this device" means the
  policy passed this scenario on this model of the site. The UI never
  implies it passed on the real site.
- **Still no backend.** Everything works from a static site, with users'
  own agents and compute for anything heavy.

## B0 — Spike: can a phone verify a stair-climbing quadruped?

The riskiest assumption in beta. Do this first, before building anything
else.

- [ ] A fixed stair scene (5 steps, 17 cm rise, 28 cm run), an
      open-licensed quadruped model (for example from MuJoCo Menagerie;
      check the licence), and a dummy brain of realistic size for a
      perceptive stair policy: proprioception plus a robot-centred height
      map of about 100–200 samples, an MLP of the size published stair
      policies use. Run it through A4's deterministic runner.
- [ ] Measure at 390×844 with 4× CPU throttle in Chromium: real-time factor,
      time to verify a 10-second, 8-seed claim, and memory. Check the trace
      hash matches Node. **(owner)**: the same on the iPhone in Safari.
- [ ] Find one open stair-climbing quadruped policy we can load, and test
      whether it climbs in MuJoCo as trained. Many are trained in Isaac Lab,
      so moving one into MuJoCo is a real risk. Record what breaks.
- **Acceptance:** `docs/research/beta-stairs-spike.md` with the numbers, a
  go/no-go for B4 as planned, and what would have to change if it's a no-go
  (smaller brain, shorter claim, fewer seeds, desktop-only verification for
  heavy robots).

## B1 — Scenario format

- [ ] `src/scenario/` (pure): a versioned `Scenario` = environment spec +
      robot spec + task + pass/fail rule + variations, hashed like A3's
      links. The task comes from a fixed set to start with: reach a zone,
      climb to a height, cross a gap, stay upright for N seconds, carry a
      load. The rule is deterministic arithmetic, like A5's lap watcher (no
      `Math.*` transcendentals).
- [ ] Variations: each scenario lists bounded ranges (for example step
      height ±1 cm, friction 0.6–1.0) and a seed list, so a claim covers the
      kind of staircase and not only one exact copy. Seeds pick the values
      deterministically.
- [ ] Share v3 (or a v2 slot, with A3's lane deciding): a link carries a
      scenario, and a claim names the scenario hash. All existing links keep
      decoding unchanged.
- **Acceptance:** unit tests and golden hashes for scenarios and variations;
  a claim made on one scenario is refused on another with a plain reason;
  all existing share fixtures decode the same; screenshots of the scenario's
  "Details".

## B2 — Capture a site (A10 Part 3, moved here)

- [ ] A10 Part 3 (the measure-and-describe interview, the Capture UI and the
      hand-off export) is built as part of beta. It writes a B1 scenario,
      not only an environment. The interview also asks what the robot has to
      do there and what counts as passing.
- [ ] Requirements as well as measurements: the user's own agent turns
      statements like "climb these stairs carrying nothing, at night" into
      the task, the pass/fail rule and the variations, and shows anything it
      guessed for the user to confirm.
- [ ] A10 Part 3's scan spike and scan import, kept as the upgrade path.
- **Acceptance:** A10 Part 3's acceptance, plus an e2e where an interview
  fixture produces a stair scenario whose hash is stable across runs.

## B3 — Generated assets, stairs first

- [ ] `src/envs/generators/` (pure): parametric generators that output
      environment-spec parts. Stairs first (step count, rise, run, width,
      landings, nosing, handrail, straight or L-shaped), then ramps, curbs,
      gaps, doors and slopes. Each generator validates its inputs against
      plain-language limits ("a 40 cm step is taller than this robot can be
      asked to climb") and passes the physics sanity test.
- [ ] Generators are tools in A10's harness, so a user's agent can call them
      from an interview, a description or a scan's measurements.
- **Acceptance:** unit tests and golden hashes per generator; the template
  quadruped (or rover, for ramps) settles without instability on every
  generator's defaults; e2e: generate stairs from a fixture interview, add
  them, share, and reopen with the same hash.

## B4 — A quadruped with a terrain-sensing brain

Needs B0's go.

- [ ] An open-licensed quadruped body as a robot template, compiled through
      the parts compiler or brought in as an A9 ingredient.
- [ ] The A4 runner and the brain contract (`io.json`) gain the inputs a
      stair policy needs: a robot-centred height map sampled from the
      scenario's geometry (deterministic, computed in the sim, no rendering
      involved), a velocity command and a gait clock. This also closes
      critic #75.
- [ ] One open stair-climbing policy, converted to the deterministic runner
      subset, climbs B3's default stairs, with its claim verified in Node
      and Chromium. **(owner)**: pick the policy and model from B0's
      shortlist, upload it to Hugging Face, and verify on the iPhone.
- **Acceptance:** goldens for the height-map input; the stair claim
  reproduces exactly in Node and Chromium; the performance numbers from B0
  still hold; screenshots at 390×844.

## B5 — Private scenario links

- [ ] Encrypted links: the scenario is encrypted in the browser, and the key
      lives in the part of the link after `#`, which browsers never send to
      a server. Anyone with the full link can open it; nobody else can,
      including any host the link passes through. Still no backend.
- [ ] Capture defaults to private links. Sharing publicly is an explicit
      choice, with a plain warning that the site's layout becomes readable
      by anyone with the link.
- [ ] A weights reference in a private link still uses A6's address and
      SHA-256. The UI says where the brain will be downloaded from before
      fetching it (critic #60).
- **Acceptance:** unit tests for encrypt and decrypt round trips, a wrong
  key, a tampered ciphertext and an oversized payload; e2e: a private link
  opens in a fresh page, and no scenario content appears in any network
  request; axe passes on the new states.

## B6 — The site's edge-case book

- [ ] A book is a named, ordered list of scenario links for one site, kept
      on the device (IndexedDB, wrapped in try/catch) and shareable as one
      private link.
- [ ] "Check this brain against the whole book": runs every scenario's
      claim on this device, in a cancellable worker, and shows pass, fail or
      couldn't-check per scenario in plain words.
- [ ] Adding a scenario that a policy fails marks the book as "has open edge
      cases" until a policy that passes it is shared back.
- **Acceptance:** unit tests for book format and hashing; e2e: build a book
  of three fixture scenarios, check a fixture brain that passes two and
  fails one, and share the book and reopen it with the same results;
  performance test on a three-scenario check.

**Not in beta yet:** real-robot data and the sim-to-real gap graph,
leaderboards, accounts or any server-side storage, outdoor terrain capture,
manipulation scenarios (beyond carrying a load), and running reconstruction
(photogrammetry or splats) ourselves.

**Owner decisions before scheduling beta:**
1. Lanes: B1, B3's generators, B4 and B5 fit the share and policy lane; B2's
   UI and B6 fit the experience lane.
2. Hosting: private links still need a host people outside your Wi-Fi can
   reach (the critic's top recommendation).
3. B0's go/no-go, and the quadruped and policy picked from its shortlist.

---

# Phase 0 — rover MVP ✅

The MVP: anyone can open a link, **build** a wheeled rover from parts,
**program** it, run it in an **environment**, and **share** a link that
anyone can **remix**. Done; kept here for reference.

## M0 — Harness + skeleton ✅

- [x] Vite + TypeScript (strict) app, deployed to GitHub Pages by Actions
- [x] MuJoCo WASM wrapper usable in Node and the browser
- [x] Three.js renderer for primitive geoms; hello-world scene with a drivable rover
- [x] Unit tests: settling, determinism, reset, driving direction, instability detector
- [x] Browser tests: loads without errors, drives (API + keyboard), perf budget, phone layout, screenshots
- [x] CI runs typecheck, unit, build and browser tests on every PR

## M1 — Load and render any MJCF ✅

Goal: the viewer is a general MuJoCo viewer, not just one scene.

- [x] Renderer supports `mesh` geoms (build `BufferGeometry` from `model.mesh_vert` / `mesh_face`) and per-geom materials/colors
- [x] Bundled sample scenes: hello rover, a 2-link arm, a cart-pole; a scene picker in the header (`?scene=<id>` in the URL selects one)
- [x] Load a user's single-file MJCF (`.xml`) by file picker and drag-and-drop; show a friendly error (not a crash) for invalid files
- [x] Drive pad only appears when the scene has `left`/`right` actuators
- **Acceptance:** e2e loads every bundled scene with no console errors and ≥ 80% real time; e2e loads a fixture `.xml` through the file input; an invalid file shows an error message and the previous scene keeps running; unit test that each bundled scene compiles and stays stable for 5 s.

## M2 — Parts → MJCF compiler ✅

Goal: robots are described as simple JSON and compiled to valid MJCF. This is the core of the product.

- [x] `src/robot/spec.ts`: `RobotSpec` type (chassis, wheels, motor, caster, sensors) + validation returning readable errors
- [x] `src/robot/parts.ts`: ~10 pre-tuned parts: 3 chassis sizes, 2 wheel sizes, 2 motors (fast / strong), caster ball, distance sensor (rangefinder), line sensor (downward rangefinder or color probe). Physically sensible masses, frictions, torques.
- [x] `src/robot/compile.ts`: pure function `compile(spec) → MJCF string`. Always uses `implicitfast`; actuators named `left`/`right`; sensors named predictably.
- [x] 3 templates (`src/robot/templates.ts`): "Scout" (small, fast), "Hauler" (big, strong), "Sensor bot" (with distance + line sensors)
- [x] Hello scene's rover replaced by a compiled template
- **Acceptance:** unit tests compile *every* combination of chassis × wheels × motor (with and without sensors) and each one: compiles, settles upright, drives forward ≥ 0.3 m in 2 s, never becomes unstable. Golden trajectories for the 3 templates (`tests/golden/`, generated by a script, checked in) with a tolerance test. Invalid specs give errors, never throw from inside MuJoCo.

## M3 — Builder UI ✅

Goal: a beginner builds a rover without touching code or files.

- [x] Side panel (bottom sheet on phones): start from a template, pick chassis / wheels / motor, toggle sensors
- [x] Every change recompiles and reloads the sim instantly, keeping camera position
- [x] Validation errors shown inline in plain language
- [x] Fully keyboard-accessible and labeled for screen readers
- **Acceptance:** e2e builds a rover from scratch through the UI only (clicks, no test hooks for building), drives it forward, and asserts it moved; same flow passes on a 390×844 touch viewport; screenshot of the panel on desktop and phone.

## M4 — Controller sandbox ✅

Goal: make the robot do things by itself.

- [x] User JavaScript runs in a Web Worker with a tiny API: `robot.setWheels(left, right)`, `robot.read(sensorName)`, `robot.time`; called each control tick (50 Hz)
- [x] Code editor panel with 3 example programs (drive in a square, avoid obstacles, follow a line)
- [x] Safety: an infinite loop or exception never freezes the page; worker is restarted and the error shown with a line number
- [x] Blocks editor (Blockly) that generates the same JS; switch between blocks and code view
- [x] Python is a stretch goal (Pyodide, lazy-loaded) — only if it keeps the perf budget
- **Acceptance:** unit tests for the controller API against the compiled template; e2e runs each example program and asserts its effect (square returns near start; avoider doesn't hit a wall in 10 s); e2e with `while(true){}` shows an error and the page stays responsive.

## M5 — Environments ✅

Goal: something to do.

- [x] Environments as data (`src/envs/`): flat playground, maze, line-follow track, sumo ring
- [x] Each environment has a goal, a timer, and a success/fail banner (maze: reach the exit; line: finish a lap; sumo: push the box out)
- [x] Environment picker; the robot spawns at the environment's start pose
- **Acceptance:** for every environment a *reference controller* (checked in under `tests/`) completes the goal in a unit test (Node, no browser), so we know each one is solvable; e2e switches through all environments with no errors and ≥ 80% real time.

## M6 — Share + remix ✅

Goal: a link is the whole sim.

- [x] Serialize robot spec + controller code + environment into the URL fragment (`#s=…`), compressed (`CompressionStream` deflate + base64url). No backend.
- [x] "Share" button copies the link; "Remix" makes clear you're editing a copy (shows "Remixed from …" with the parent link)
- [x] Opening a link restores the exact sim; malformed links show a friendly error and fall back to the default scene
- [x] Links stay under ~2,000 characters for typical robots
- **Acceptance:** unit round-trip tests (serialize → parse → deep equal) including unicode code; e2e builds a robot, writes code, shares, opens the link in a fresh page, and gets the same spec, the same code, and the same trajectory (determinism); an e2e for a corrupted link.

---

When M6 was merged, the MVP was done (Nov 2026). Original next ideas: weekly
challenges and leaderboards, arms, legged robots, Python, WebSerial bridge to
real hardware.

## Progress notes

_(Agents: add dated notes here when stopping partway through a milestone.)_

- 2026-11-02 (M1): done. Notes for later milestones: only single-file MJCF
  works (meshes must be inline `vertex=`; `file=` references give a friendly
  "another file" error). Height fields are not drawn yet. `Sim.actuatorNames()`
  reads MuJoCo's `names` buffer because `mj_id2name` returns garbage for
  unnamed objects in the WASM build.
- 2026-11-03 (M2): done. Notes for later milestones:
  - Wheel `ctrl` is a target wheel speed in rad/s (velocity actuators); the
    drive pad's full stick is the motor's top speed (`driveTopSpeed`, capped
    at 30 rad/s). M4's `robot.setWheels` should decide whether to expose
    rad/s or a −1…1 fraction of top speed.
  - Robots have two ball casters (front and back, lifted 3 mm) with the
    wheels in the middle, so they turn on the spot and can't tip either way.
  - The line sensor is two downward rangefinders: they read height, not
    colour. M5's line track should be thin non-colliding strips
    (`contype="0" conaffinity="0"`, a few mm tall) that the probes see as a
    drop in distance (see the line-sensor test in `tests/unit/robot.test.ts`).
  - The distance sensor reads -1 when nothing is in range.
  - `compile(spec, { pose, world })` places the robot and adds environment
    props; `world` is trusted MJCF. `npm run golden` regenerates
    `tests/golden/templates.json` (protected: only for intended physics changes).
  - The Hello scene uses the Hauler template: the protected hello test spins
    at ±10 rad/s for 1 s and expects yaw in (0.3, π), which faster-spinning
    templates (Scout) overshoot.
- 2026-11-04 (M3): done. Notes for later milestones:
  - The builder lives in `src/ui/` (`builder.ts` DOM, `builderModel.ts` pure
    logic). Its robot runs as scene id `"build"` ("My robot: <name>" in the
    picker); it isn't in the URL yet (M6 should put the spec in `#s=`).
  - `BuilderPanel.spec` is the last valid spec built; M4/M6 can read it.
  - Arrow keys don't drive while focus is inside `[data-no-drive]` (the
    builder), because they move between radio buttons there.
  - Use `cloneSpec()` (src/robot/spec.ts), not `structuredClone`: iOS Safari
    before 15.4 lacks it.
- 2026-11-05 (M4, part 1): done: Web Worker sandbox, code panel with 3
  examples, safety (watchdog + line numbers). Left: the Blockly editor
  (and the optional Python stretch goal). Notes:
  - Code lives in `src/control/`: `program.ts` (runs the program; the code
    inside the worker), `controller.ts` (lockstep with the sim), `host.ts`
    (the Worker + watchdog), `examples.ts`. The panel is `src/ui/codePanel.ts`.
  - Program shape: top-level code runs once on the first tick; a top-level
    `function loop() {}` runs every tick (50 Hz). `robot.setWheels(l, r)`
    takes -1..1 (fraction of the motor's top speed, i.e. the actuator's
    upper ctrlrange capped at 30 rad/s); `robot.time` is seconds since the
    program started (1/50 s per control tick); `console.log` shows in the panel. Blockly
    should generate this same shape.
  - Lockstep: physics holds at every control tick until the worker answers
    (`SimLoop` `beforeStep` returning false + `pump()`), so runs are
    deterministic regardless of device speed. M6 can rely on that.
  - Run resets the scene; Reset restarts a running program; changing the
    scene stops it. A tick that takes over 1 s (5 s for the first, which
    also loads the worker and runs the top-level code) terminates the
    worker and stops the program with an error (no line number for that);
    the next Run starts a fresh worker. Replies are checked (`parseReply`)
    and the worker removes `postMessage` and network APIs before user code
    runs, since M6 links will run other people's code.
  - Bundled "Sensor playground" scene (`?scene=sensors`): Sensor bot in a
    3 m walled pen with a circular line (radius 0.8 m). M5 may fold it into
    the environments.
  - The worker is a classic (not module) worker so Firefox < 114 works; it
    bundles acorn (~120 KB, loaded only on first Run) to find syntax error lines.
- 2026-11-06 (M4, part 2): Blockly editor done. Left in M4: only the
  optional Python stretch goal (owner to decide whether it blocks M5).
  Notes:
  - Blocks view = `src/ui/blocksEditor.ts` (DOM, lazily `import()`ed on the
    first switch to Blocks, ~220 KB gzip) + `src/control/blocks.ts` (block
    definitions, toolbox, block versions of the examples, and
    `blocksToCode()` / `workspaceToProgram()`, headless, unit-tested in
    Node). Nothing else may import either eagerly (a unit test checks).
  - Blocks generate into the same textarea: "when the program starts" →
    top-level code, "every tick" → `function loop()`. Blocks outside those
    hats are greyed out and don't run. Code can't be turned back into
    blocks: switching back after editing the code asks first. M6 should
    share the blocks workspace JSON (`BlocksEditor.save()`) when the Blocks
    view is in use, not only the generated code.
  - Blockly's images/cursors are served from `public/blockly-media/` (no
    CDN requests; an e2e test checks).
  - No "repeat while" block: sensors only change between ticks, so it
    would loop forever. Escape inside a Blockly menu closes the menu only.
  - `SimLoop` now skips drawing while a program holds physics, is more than
    50 ms behind and drawing is slow (> 50 ms per frame), drawing at least
    every 250 ms; `stats.fps` counts frames drawn. On software-rendered
    Chrome (~150 ms per frame) each worker round trip waited a whole frame,
    so programs ran at ~20% real time. The "running program keeps real time"
    e2e failed on `main` in this environment before the fix.
- 2026-11-08 (M4, part 3): Python done; M4 is complete. Notes:
  - Code view has a "Language" menu (JavaScript / Python); each language
    keeps its own code while the other shows; Blocks always make JavaScript
    (opening Blocks switches the menu back). M6 should share the language
    with the code.
  - Python API: `robot.set_wheels(l, r)` (`setWheels` also works),
    `robot.read(name)`, `robot.time`, `print()`; `def loop():` runs every
    tick. `src/control/python.ts` is the runner (pure; unit-tested on real
    Pyodide in Node); the Python versions of the examples drive exactly the
    same trajectory as the JavaScript ones (a unit test checks qpos equality).
  - Pyodide (pinned exact version in package.json, ~12 MB, ~6 MB gzipped)
    is served from our own site under `/pai-sim/pyodide/` by a small Vite
    plugin in `vite.config.ts` (copied from node_modules at build). Nothing
    downloads until a Python program runs; physics waits at the first tick
    while it loads (status "Loading Python…"), with a 120 s load timeout.
  - `src/control/pyWorker.ts` is a *module* worker (Pyodide's loader
    rejects classic workers), and Pyodide itself needs a recent browser
    (Firefox 114+ for module workers; only Chrome is tested here); older ones get a friendly "Python couldn't start" error and
    JavaScript/Blocks still work. Network/messaging APIs are blocked after
    Pyodide loads, before user code runs (`src/control/workerSafety.ts`,
    shared with the JS worker). Each run uses a fresh worker, so Reset
    re-initialises Python (a few seconds; files come from the HTTP cache).
- 2026-11-09 (M5): done. Notes for M6 and later:
  - `src/envs/`: one file per environment (`playground`, `maze`, `line`,
    `sumo`), each an `Environment` (id, name, goal text, time limit, start
    pose, world MJCF, sensors it needs, suggested template, `createGoal()`).
    `GoalTracker` (`goal.ts`) latches the first success/fail, applies the
    time limit, and starts a fresh attempt when sim time goes backwards
    (Reset, Run). The clock starts only when the robot first moves 2 cm
    from its spawn point (time spent writing a program doesn't count), and
    the reported time is from then. Goals read state through `EnvView` (`simView(sim)`), so
    they are pure and unit-tested in Node.
  - The "My robot" scene (`build`) is now the builder's robot *in an
    environment* (default: Playground, which is the old empty floor plus a
    target circle). The header's "Environment" picker (`#env-picker`)
    switches it; `?env=<id>` opens it with the environment's suggested
    template. The goal is checked before every physics step (in the loop's
    `beforeStep`), so it can't be skipped on slow frames. M6 should share
    the environment id along with the spec and code.
  - Reference controllers live in `tests/envs/reference.ts` (plain user
    JavaScript for a stock template); `tests/unit/envs.test.ts` runs each
    to success, and the e2e runs two of them through the code panel.
  - The maze reference uses timed 90° turns tuned for the Sensor bot; if
    parts or physics change, retune `QUARTER` there (not the test).
  - The old "Sensor playground" scene is still there; the line track and
    maze cover similar ground, so it could be folded in later.
- 2026-11-10 (M6): done; the rover MVP is complete. Notes for later:
  - `src/share/link.ts` (pure): `#s=<format><base64url>`, format "1" =
    deflate JSON (`CompressionStream`), "0" = plain JSON for browsers
    without it. State: `{ v: 1, robot + env | scene, program: { language,
    code, blocks? }, parent? }`. `decodeShare()` never throws; it validates
    the spec (`validateSpec`), env/scene ids, sizes (payload, inflated JSON,
    code) and the blocks JSON's shape (`blocksLookSane`), and drops a broken
    parent. Bump `SHARE_VERSION` only with a migration: old links must keep
    opening.
  - Remix: a link opened and changed records the opened link's core as
    `parent` (one level only, so links don't grow with each remix; deflate
    makes the shared program nearly free). Unchanged sims re-share the same
    link. The remix bar (`src/ui/share.ts`) shows "Remixed from …" and, for a
    remix of a remix, its parent.
  - Blocks are shared as the workspace JSON without block ids
    (`stripBlockIds`), plus the generated code. Blocks from a link are shown
    (and their code regenerated) before they run, so what runs is what the
    blocks say. A model opened from a file can't be shared (the dialog says so).
  - Changing the sim after opening a link removes `#s=` from the address
    bar, so a reload keeps the change. Pasting a link into an open tab
    reloads the page (`hashchange`).
  - `__paiSim.programTrace()` records [time, rover xyz, qpos…] per physics
    step from Run; the e2e uses it to check a shared sim drives identically.
  - Typical links are 650–900 characters (blocks: ~1,000–1,400; remixes of
    typical robots stay under 2,000).
- 2026-11-15 (A1, part 1): done: rename, design tokens (light + dark),
  axe checks, reduced motion and colour scheme. Left: the component-set box,
  because `toggle()` and `iconButton()` exist (in `src/ui/components.ts`,
  styled) but no screen uses them yet; A2's first-run screens should, with
  an axe step for each. Notes for later milestones:
  - Tokens live only in `src/ui/tokens.css`; `src/ui/theme.ts` lists the
    text pairs (`TEXT_PAIRS`) and outline pairs (`UI_PAIRS`) that
    `tests/unit/theme.test.ts` checks against AA in both schemes. A new
    colour pairing must be added there; the test also rejects raw colours in
    any `.css` file except tokens.css (TS colours aren't scanned: the 3D
    sky and stock floor come from `--color-scene` / `--color-floor`).
  - Controls: `button()`, `select()`, `toast()`, `toggle()`,
    `iconButton()` from `src/ui/components.ts`; static markup uses the same
    `.ui-btn`, `.ui-select`, `.ui-panel` (+ `-head`, `-body`), `.ui-dialog`,
    `.ui-banner` (`data-tone="success|danger"`) classes. There's no generic
    `button {}` style any more: an unclassed button is unstyled.
  - Touch screens: every control is at least 44×44 px (`--touch`); an e2e
    checks the builder, code panel, share dialog, remix bar and load error.
    The phone header is tight: "Paya Sim" + five buttons fit 390 px with
    ~8 px to spare in DejaVu Sans; the brand mark and "alpha" tag hide
    under 420 px.
  - `tests/e2e/a11y.spec.ts` walks every screen (phone/desktop ×
    light/dark) with axe; add a step there for every new screen or state.
  - Blockly keeps its own light theme in dark mode (`--color-blocks-*`).
- 2026-11-16 (A2): done, and A1's component-set box with it (the tour uses
  `toggle()` and `iconButton()`). Notes for later milestones:
  - `src/ui/firstRunModel.ts` (pure, unit-tested) + `src/ui/firstRun.ts`
    (DOM: `Welcome`, the modal "What do you want to try?" screen, and
    `Guide`, the tour card over the sim). Main wires them at the end of
    `main()`. Remembered as `localStorage["paya.firstRun"]` = `done` |
    `skipped`; the welcome only shows on a plain visit (no `#s=`, no
    `?scene=` / `?env=`). The "Paya Sim" name in the header (`#home`)
    reopens it on purpose.
  - Every e2e file starts as a returning visitor: `playwright.config.ts`
    sets that storage by default. `tests/e2e/firstRun.spec.ts` (and any new
    first-visit test) uses `test.use({ storageState: { cookies: [], origins: [] } })`.
  - The tour's demo drive is an ordinary program (`GUIDE_PROGRAM`) run
    through the M4 runner; the distance is measured inside the physics step
    at exactly 3 s of sim time, so it's the same on every device. A unit test
    checks every template moves and every switch makes a visible difference.
  - Start-screen choices: drive a robot (the tour), build your own (builder
    open), take on a challenge (line track), open something shared (paste a
    link; only its `#s=` part is used, so links from any origin open here).
    A8's gallery should become a fifth choice or replace the last one.
  - Jargon pass: HUD reads "Time 4.2 s" (+ "running slow", "simple
    graphics"; the numbers are in its tooltip), "Open file", "drag to look
    around", scenes "Robot arm" / "Pole on a cart". The Code panel keeps
    "every tick" (it's the advanced editor; the blocks are named that).
- 2026-11-16 (A3, part 1): done: v2 format + v1 migration, policy / claimed
  result / ingredient slots, canonical hashing, the ingredient format and
  validator, and "Details" in the remix bar. Left: the replay box (opening a
  link with a claimed result plays its replay). A program link's "Run its
  program" already replays it deterministically, but a policy recipe needs
  the A4 runner, so the box is left for A4/A6. Notes:
  - Decoding keeps a link's version: v1 links decode to exactly their old
    state (`v: 1`, checked against `tests/share/v1-links.json`); the app
    lifts them with `migrateShare()`. v2 slots inside a v1 link are ignored.
  - `src/share/hash.ts` has its own SHA-256 because `crypto.subtle` only
    exists on HTTPS/localhost, and phones open the laptop over plain HTTP.
    Canonical JSON is RFC 8785. Hashes are tagged by kind
    (`paya/robot`, `paya/policy`, `paya/state`), so A4's trace hash should
    use its own tag. Golden hashes: `tests/share/golden-hashes.json`.
  - File references must be `https:` (no passwords in the URL); pickle file
    names (`.pt`, `.pth`, `.pkl`, `.pickle`, `.ckpt`) and formats are refused
    at decode with a plain message. Policy `io` fields: `observation`
    (`{ source, size }[]`; A4 defines the source names), `normalization`
    (`mean` / `std`, one per input), `action` (`actuators`, `scale`,
    `offset?`), `controlHz`.
  - A remix keeps the policy and ingredients but never the claimed result;
    re-sharing an unchanged recipe gives the same link (claim kept).
  - Ingredients: `src/robot/ingredient.ts`; `validateIngredient(mj, file)` is
    the gate (schema with unknown fields refused, size/triangle limits,
    executable sniffing, a whitelisted MJCF subset rebuilt from a parsed
    tree, a 2 s drop test). Package = one JSON file (`format:
    "paya-ingredient"`, card + STL as base64 or an MJCF fragment). Fixtures
    in `tests/fixtures/ingredients/` (`node scripts/ingredient-fixtures.mjs`).
    A9 still needs: compiling an ingredient onto a robot at an attachment
    point (`ingredientMjcf()` prefixes names), and a headless CLI for the
    agent skill (Node can't import the TS sources directly yet).
- 2026-11-17 (A3, part 2): done: engine version handling. Left in A3: the
  replay box (needs the A4 runner for policy recipes) and MuJoCo Live
  interop (`.mjz` export, `https:` / `github:` / `.mjz` model sources through
  the ingredient validator, `.mjb` refused). Notes:
  - `src/share/version.ts` (pure): `MUJOCO_VERSION` (a unit test checks it
    against package.json and the WASM's `mj_versionString()`), `POLICY_RUNNER`
    (`"paya-mlp/1"`; A4 owns it: bump the generation whenever any computed
    action could change), `currentEngine()` (record it in every claim),
    `compareEngine()` → same / older / newer / different, `engineNote()` (the
    plain sentence), and `verifyOutcome(claim, run)` → the three A6 outcomes.
    An exact trace-hash match verifies even across versions; a mismatch on
    another version says "made with an older/newer/different version"
    instead of "ran differently" (checked before "not deterministic").
    Program recipes ignore the runner (`usesPolicy: false`). The verify UI
    itself is A6's: its acceptance now includes the older-engine case, and
    it must call `verifyOutcome()` rather than re-deciding. A4/A5: claims
    must record `currentEngine()`, and the runner's id is `POLICY_RUNNER`.
  - Details shows a "Version" row with that sentence when the claim's engine
    differs. Fixture links: `tests/share/engine-links.json` (protected).
- 2026-11-17 (A1): done (kitchen vocabulary, the last box), plus QA #15.
  Notes for later milestones:
  - Builder parts and sensors sit in an "Ingredients (parts)" section
    (`.b-ingredients`, an h3 under the panel's h2). Share is "Share recipe"
    (button, dialog title, tour text). There is no gallery yet: A8 names it
    "Offerings" ("Offerings (gallery)" where it could confuse).
  - The header wraps at every width (`.bar { flex-wrap: wrap }`) instead of
    running off screen. Share is an icon up to 1100 px (name "Share recipe"
    for screen readers); short screens (a phone on its side) get a tighter
    header without the readout or "alpha" tag so it stays one row at 844 px.
    `tests/e2e/kitchen.spec.ts` checks every header control is on screen at
    390–1280 px, and one row where there's room. A new header control must
    fit those sizes.
- 2026-11-18 (A9, part 1): done: importing an ingredient package (file
  picker or drop on the page) through the A3 gate, kept in IndexedDB, listed
  under "My ingredients" in the builder. Left in A9: the STL/MJCF upload with
  the card editor, attaching an ingredient to a robot, the agent skill (+ a
  headless validator CLI), and sharing. Notes:
  - `src/ui/myIngredientsModel.ts` (pure: `importIngredient()`, messages,
    `IngredientStore` + `memoryStore()`), `src/ui/ingredientDb.ts` (IndexedDB
    database "paya", store "ingredients", keyed by the package file's
    SHA-256; falls back to a page-lifetime store and says so),
    `src/ui/myIngredients.ts` (the panel, appended to the builder's
    `ingredientsSection`). Max 50 per browser; duplicates are refused.
  - A stored ingredient keeps its package text, so whoever attaches it to a
    robot next should run it through `validateIngredient()` again before use
    (stored data can be edited by hand).
  - A `.json` file (or text starting with `{`) dropped on the page or picked
    by the header's "Open file" goes to My ingredients and opens the builder;
    `.xml` still opens as a robot model.
- 2026-11-17 (A3, part 3): done: MuJoCo Live interop. Left in A3: only the
  replay box (needs the A4 runner for policy recipes). Notes:
  - `src/share/zip.ts` (pure): `writeZip()` (stored, fixed timestamps: same
    files, same bytes) and `readZip()` for untrusted archives (entry and size
    limits before unpacking, inflation fed in 1 KB slices and stopped at the
    declared size, CRC check; `..`/absolute names, passwords, zip64 and split
    archives refused). Inflating uses `DecompressionStream("deflate-raw")`.
  - `src/share/mjz.ts`: `recipeMjz(core)` → `{ fileName, bytes }`: one
    `model.xml` at the root (MuJoCo's own encoder uses that name). The share
    dialog has a collapsed "Use it in other MuJoCo apps" with "Download model
    (.mjz)". MuJoCo 3.17.0 opens a `.mjz` through its archive provider by
    loading the path `<archive>.mjz/model.xml` from an `MjVFS` (the tests do
    this; `mj_loadXML("<archive>.mjz")` alone does not work). Every template ×
    environment export runs bit-identically to the recipe's sim.
  - `src/robot/modelSource.ts` (pure + engine): `parseModelSource()` takes
    `https://` and `github:owner/repo/ref/path` (→ raw.githubusercontent.com;
    a ref can't contain `/`); `readModelFile(name, bytes)` turns `.xml`,
    `.mjz` and `.stl` into an ingredient shape (the model's one top-level
    body through the ingredient whitelist, degrees converted to radians, or
    its one STL mesh with its uniform scale); `validateModelFile(mj, name,
    bytes, card)` runs `validateIngredient`. `.mjb` (starts with int32 54321)
    and pickles are refused by name and by content. Not supported yet, each
    with a plain reason: `<include>`, `<default>` classes, plugins, OBJ
    meshes, posed or re-centred meshes, several top-level bodies.
  - A9: links still carry ingredients as `paya-ingredient` packages (card +
    shape); a model source is an import route into a package, not a new link
    format. Nothing fetches yet: when A9 fetches a source, ask before
    fetching from a link and refuse private/LAN addresses.
- 2026-11-18 (A4, part 1): done: everything but the "same control tick"
  box, which is left for A6 (see below), and the WebKit run of the
  cross-engine e2e (Playwright's WebKit can't be downloaded here: an
  **(owner)** check; the test runs by itself wherever WebKit is installed).
  Notes for A5–A7:
  - `src/policy/` (pure unless noted): `fmath.ts` (exp, expm1, tanh,
    sigmoid, ELU from + - * / only; a unit test bans transcendental `Math.*`
    and `**` anywhere in the module), `mlp.ts` (`Mlp`, `forward()`: bias
    first, then inputs left to right, in float64), `safetensors.ts` /
    `onnx.ts` (readers and writers), `load.ts` (`loadPolicyWeights()`: size,
    pickle, format, parse; never throws), `limits.ts`, `io.ts`
    (`bindPolicy()`), `driver.ts` (`PolicyDriver`, `TraceHasher`),
    `rollout.ts` (`rollout()`, `seedPose()`). Browser only: `parse.ts`
    (`parsePolicyInWorker()`) + `worker.ts`, and `testHooks.ts`
    (`__paiSim.policyParse` / `policyRollout`, lazy-loaded).
  - safetensors files must say how their layers connect: metadata key
    `paya.mlp` = JSON `{"layers":[{"weight","bias","activation","alpha"?}]}`,
    weights `[out, in]`. Tensors it doesn't name are ignored (that's how a
    stochastic policy runs its mean). ONNX: a chain of Gemm or MatMul+Add,
    each optionally followed by Relu/Tanh/Elu/Sigmoid (Identity allowed);
    only the path to the first output is used. Anything else is refused.
  - Observation sources: `sensor:<name>`, `qpos:a-b`, `qvel:a-b`
    (inclusive, numbered from the robot's own free joint, so environment
    props don't shift them), `prev_action`, `time`. Then `(x - mean) / std`. Actions:
    `ctrl = out * scale + offset`, written every step (held between policy
    ticks). A NaN/infinite output stops the policy and zeroes its motors.
    ReLU maps NaN to 0, so a NaN input doesn't always reach the output.
    ELU's alpha is float64 in safetensors but float32 in ONNX: use an alpha
    that's exact in float32 (e.g. 1) if both files must match.
    Ticks every `round(1 / controlHz / timestep)` physics steps.
  - Trace hash (A5 claims, A6 verify): SHA-256 over a header
    (`paya/trace v1 nq= nv= nu=`) and every physics step's `time, qpos,
    qvel, ctrl` as little-endian float64. Seeds: 0 = the environment's start
    pose; others nudge it by ≤ 1 cm and ≤ 0.05 rad (integer PRNG).
    `rollout()` runs `beforeStep → step → record → goal` like the page loop.
  - Left in A4, for A6: the page's live sim loop doesn't run policies yet.
    Wire `PolicyDriver.beforeStep()` in where the program controller's goes
    (same contract; it never holds physics) and tick that box.
  - The writers round weights to float32: A5 must measure its claim with
    the weights re-loaded from the written file, not the in-memory network.
  - ONNX: unused initializers are still decoded before the graph is
    walked (bounded by the 8 MB file limit and done in the worker).
  - Determinism: Node, Chromium (e2e) and JavaScriptCore (`bun
    scripts/policy-crosscheck.ts`; Bun runs Safari's JS and WASM engine) all
    give the golden trace hashes. MuJoCo's WASM imports no JS `Math`
    functions, so physics is bit-identical across engines. Caveat for A5/A6:
    goals use `Math.atan2` / `Math.hypot` (line track lap counting), so a
    score that depends on *when* a goal ends could in principle differ by a
    step on another browser, so `rollout()` runs a fixed length by default
    (`stopWhenDone: false`); score claims from the run. Bun on Linux is
    JavaScriptCore but not Apple's libm, so it isn't proof of Safari parity
    for those `Math.*` paths (start orientation and track geometry also use
    `Math.cos`/`sin`, but are rounded to a few decimals in the MJCF).
  - Fixtures: `node scripts/policy-fixtures.mjs` (our fixture MLP and golden
    data, PROTECTED) and `scripts/policy-reference-onnx.py` (files made by
    the official `onnx` package + ONNX Runtime outputs; needs Python, one-off).
  - A3's replay box is still open: it needs a policy recipe running in the
    page, which is A6's.
- 2026-11-18 (A9, part 2): done: the agent route. Left in A9: the STL/MJCF
  upload with the card editor, attaching an ingredient to a robot, and
  sharing. Notes:
  - `docs/agents/ingredient-skill.md` is the guide a person hands their own
    agent: the rules, the limits, a starter card and a complete MJCF example.
    `tests/unit/ingredientCli.test.ts` keeps it in sync with the validator
    (its examples must pass; every material, joint, collision shape and MJCF
    element/attribute it lists must be accepted). Change the guide when the
    ingredient rules change, or that test fails.
  - The checker: `scripts/ingredient-cli.ts` (`check`, `pack <model> --card`,
    `card`; `--json`; exit 0 accepted / 1 refused / 2 usage) runs the A3 gate
    unchanged; `pack` uses `readModelFile()` + `packageFromModel()`, so the
    card editor's upload route can share the same steps.
    `vite.tools.config.ts` builds it into `dist/tools/paya-ingredient.mjs`
    (one file, Node 20+) with `mujoco.wasm` and the guide beside it, as part
    of `npm run build`, so the site serves all three under `tools/`. In a
    checkout: `npm run ingredient -- check <file>`.
- 2026-11-19 (Fix #32, core lane): programs from links can no longer reach
    other servers. The site now carries a Content-Security-Policy in a
    `<meta>` tag (`src/app/csp.ts`, added by `cspPlugin` in
    `vite.config.ts`): scripts only from our own site. Program workers start
    from `blob:` URLs inside a hidden `srcdoc` frame whose own policy adds
    `connect-src 'self'` (`src/control/sandbox.ts`), because the page needs
    `connect-src https:` for model and brain downloads and a JSON module
    import is checked against `connect-src`. The name deny-list
    (`workerSafety.ts`) stays as defence in depth. Checked in Chromium only;
    Safari/iOS and Firefox are owner checks.
- 2026-11-18 (A5): done (the Hugging Face upload is the **(owner)** step).
  Notes for A6–A7:
  - `scripts/train-line-policy.mjs` (+ `scripts/line-policy-lib.ts`):
    OpenAI-ES over a 4→12→2 tanh MLP (86 weights), integer PRNG and
    Irwin–Hall Gaussians, float32 candidates; ~5.5 min on one core, seed 5.
    Two runs gave byte-identical files. It writes to `out/line-follower/`
    unless given `--write-fixture`. `--check` re-runs the checked-in
    weights; `--policy-ref <hf-user>/<repo> <commit>` prints the recipe's
    `PolicyRef` for the uploaded file.
  - Files (PROTECTED): `tests/fixtures/policies/line-follower/`
    `model.safetensors`, `io.json`, `claim.json`, `README.md` (the model
    card; the same layout as the Hugging Face repo, so A6's mocked fetch can
    serve this folder at `/<user>/<repo>/resolve/<commit>/…`).
  - Claims: `src/policy/claim.ts` `measureClaim()` is THE definition A6's
    "Check it on this device" must re-run (don't re-implement it): each seed
    runs until the arithmetic-only lap watcher (`src/policy/score.ts`, no
    `Math.*`) says lap or off-track, or the time limit; claim trace hash =
    SHA-256 of `paya/claim v1\n` + `<seed> <trace hash>\n` per seed; score =
    mean lap time in seconds (lower is better, `CLAIM_SCORES.line`), only
    when every seed finishes a clean lap. Claims exist only for the line
    track so far (each `CLAIM_SCORES` entry brings its own watcher).
    `rollout()` gained `stopWhen`.
  - For A6: the claimed lap time ends at the start line, so it runs a few
    hundredths of a second shorter than the page's "Lap complete! Time:"
    (and a clockwise lap gets no claim): label it as the claim's own.
    `ClaimedResult` doesn't record the claim rules (`CLAIM_FORMAT`); if they
    ever change, old claims will just fail to verify, so consider an
    optional `format` field (A3's link format) before A6 ships. A link may
    carry 64 seeds × 90 s: run `measureClaim` in a worker that can be
    terminated. The policy laps seeds 0–7 but not every start (seed 37
    leaves the track), so a physics change will likely need a retrain.
  - Line follower: average lap 12.26 s over seeds 0–7 (the example program
    takes ~28 s). Same score and claim hash in Node, Chromium
    (`tests/e2e/linePolicy.spec.ts`, `__paiSim.policyClaim`) and Bun/JSC
    (`bun scripts/policy-crosscheck.ts`); WebKit is an **(owner)** check.
- 2026-11-19 (A9, part 3): done: the card editor for the traditional
  upload (STL, or an MJCF `.xml` / `.mjz`, from "Add an ingredient" or an
  `.stl` / `.mjz` dropped on the page). Box 2 stays unticked until an
  uploaded part can be attached to a rover and driven (its acceptance e2e).
  Left in A9: attaching an ingredient to a robot (+ the full acceptance e2e:
  upload, card, attach, drive, reload) and sharing. Notes:
  - `src/ui/cardEditorModel.ts` (pure + engine, unit-tested): `startDraft()`
    gives the defaults (name from the file, units guessed (mm first),
    plastic, fixed, an automatic collision shape, one point on the bottom,
    CC BY 4.0); `partMass()` / `partBounds()` / `openPreview()` measure the
    part with MuJoCo; `draftPackage()` makes the package, which goes through
    My ingredients' normal import (the A3 gate). `src/ui/cardEditor.ts` is the
    modal (loaded with `import()` on first use); `src/render/partPreview.ts`
    the 3D view (draws on demand, tap → surface point + outward normal,
    `dispose()` frees the WebGL context). The side picker does everything a
    tap does (keyboard, no WebGL).
  - MuJoCo fits a box/cylinder/ball/capsule to a mesh along the mesh's own
    inertia axes, so for a disc (the fixture wheel, or any flat drum) a
    "cylinder" comes out standing up across it (axis z, 3.6 cm wide for the
    6 cm wheel). `fitProblem()` compares the fitted shape's box with the
    mesh's; the editor only suggests a shape that lines up, and says so when
    a person picks one that doesn't. The `wheel-stl.json` fixture's card
    (collision "cylinder") has this problem: whoever attaches ingredients to
    robots should check it (an explicit `fromto`/`quat` or the hull).
  - Attachment axes: a tapped point's axis is the surface's outward normal;
    side points point out of that side. The default "bottom" point's axis is
    −z, so a hinge there spins like a turntable: the attach step should
    explain or let people pick the spin axis.
  - MJCF parts store `collision: "box"` (the gate wants a primitive); the
    editor doesn't offer the choice since they collide as their own geoms.
- 2026-11-19 (A9, part 4): done: putting your own ingredient on a robot,
  which finishes box 2 (its e2e: upload an STL, fill the card with taps,
  put it on the rover, drive it, reload, find it in My ingredients). Left in
  A9: only sharing (box 4). While a home-made part is on the robot, "Share
  recipe" already refuses with "Share the ingredient first…" instead of
  making a link that would break. Notes:
  - `RobotSpec.ingredients?: { id, spot, point }[]` (id = the package's
    SHA-256, spot = `top` | `front` | `back`, point = index into the card's
    attachments; one part per spot). Left out when empty, so robots without
    parts keep their links and hashes. `decodeShare` accepts it through
    `validateSpec`; box 4 must add the matching `IngredientRef`s.
  - `src/robot/mount.ts` (pure): `mountParts(spec, lookup)` →
    `MountedParts` for `compile()`'s new `mounted` option (compile throws
    a plain SpecError when a spec's parts weren't fitted, rather than
    leaving them off). `envScene(env, spec, mounted?)` passes it through.
    The chosen point goes on the spot with its axis pointing into the
    chassis; "hinge" spins there, "slide" moves up to 1 cm outwards only;
    parts never collide with the robot's wheels; an STL part that would
    touch the ground is refused (MJCF parts aren't ground-checked yet).
    The robot model stays in degrees (the environments' tape uses degree
    `euler`), so an MJCF part's angles are converted (`fragmentInDegrees`).
  - Only the page passes `mounted` so far: policy rollouts, claims and the
    `.mjz` export (`src/policy/rollout.ts`, `src/share/mjz.ts`) refuse a
    robot with home-made parts with that SpecError. A6 / box 4 must thread
    the checked parts through when links carry ingredients.
  - UI: "Put on robot" in My ingredients; "On your robot" (`builder.mountsSection`,
    placed after My ingredients) with Where / Touches at / Take off. Stored
    parts pass the gate again before their first use in a session
    (`checkedParts` in main.ts). Removing a part from My ingredients takes it
    off the robot.
- 2026-11-20 (A9, part 5): done: sharing your own ingredient (box 4), which
  finishes A9. "Share" next to a part in My ingredients opens a dialog that
  says sharing publishes it (by you, on Hugging Face), shows the license,
  downloads the exact file and takes the published link back; the page
  downloads that link once and keeps it only if its SHA-256 is the part's
  id. Recipes then carry an `IngredientRef` per part on the robot; a part
  that isn't shared still blocks the link ("Share the ingredient first",
  now saying how). Opening a recipe downloads every part (in parallel, 20 s
  limit each), checks the hash, runs the A3 gate, then builds; any failure
  opens the default scene with a plain reason. Notes:
  - `src/ui/shareIngredientModel.ts` (pure): only Hugging Face hosts
    (`huggingface.co`, `hf.co` and subdomains) are accepted for part links,
    so opening a recipe never contacts a site the sharer picked or the
    opener's own network. The page CSP still allows any `https:` in
    `connect-src` (`src/app/csp.ts`, share lane): it could narrow to those
    hosts. It duplicates `isPrivateHost`/`readCapped` from #52's
    `src/policy/fetch.ts`; once that merges the two could share one module.
  - Received parts aren't added to the receiver's My ingredients; they live
    for the page (`checkedParts` + `linkRefs` in main.ts) and travel on
    when the recipe is re-shared. Policy rollouts and `.mjz` export still
    refuse robots with home-made parts (A6 / A3 follow-up).
  - The receiver sees a part's license only under the remix bar's Details.
- 2026-11-19 (A3 replay + A4 control tick, core lane): done: both boxes,
  so A3 and A4 are complete apart from their (owner) checks. Notes for A6:
  - "Watch it drive itself" (remix bar, robot recipes with a policy):
    downloads the brain only when tapped (nothing is fetched on open), via
    `src/policy/fetch.ts` `fetchPolicyWeights()` (pure, takes a `fetch`):
    https only, no credentials, refuses localhost/private-network IPs and
    pickle names before fetching, stops reading past 8 MB whatever the
    server says, and checks the SHA-256 before anything parses it
    (`HASH_MISMATCH` is A6's plain message). Then `parsePolicyInWorker()`.
    Browser glue: `src/policy/watch.ts` (lazy-loaded).
  - `src/policy/live.ts` `startLivePolicy(sim, spec, policy, mlp)`: refuses
    a policy whose `robot` hash isn't this body's (`OTHER_BODY`), resets
    the sim, and `LivePolicy.beforeStep()` goes in the page loop where the
    program's does. It hashes its first 5,000 steps: the e2e
    (`watchPolicy.spec.ts`) checks the page's live run gives exactly the
    headless `rollout()` hash for seed 0, so what plays is the shared run.
  - It plays only the recipe's own robot in its own world (seed 0, from the
    start, and keeps driving past the claimed run). Reset restarts it; a
    scene or world change, a new robot body, running a program, "Stop
    watching" or dismissing the remix bar stops it; a brain that outputs
    NaN/infinity is stopped with a message. Test hook: `__paiSim.policy()`.
  - Left for A6: the SHA-256 of an 8 MB file is computed on the main thread
    (pure JS); move it into the parse worker (hash first, then parse) if it
    stutters on phones. Redirects are followed (Hugging Face's CDN needs
    it), so a redirect to a LAN address can't be blocked here; its answer
    is unreadable without CORS and fails the hash anyway.
  - A6 box 2 is built (fetch + hash check before parsing) but stays
    unticked: A6 says "on open"; this fetches on tap. Decide in A6 whether
    a tap is enough (it avoids fetching from a link without asking).
- 2026-11-20 (A6 boxes 3 and 6, core lane): "Check it on this device" in
  the remix bar for recipes with a policy and a claim. Notes:
  - Tapping it downloads the brain (same fetch + fingerprint check as
    "Watch it drive itself", reused if it's already playing), then
    `src/policy/check.ts` runs `checkClaim()` (`src/policy/verify.ts`,
    pure) in `verifyWorker.ts`, which loads its own MuJoCo. Progress per
    run; "Stop checking" or 5 minutes gives "didn't finish". It always runs
    the recipe's own robot and world, whatever is on screen.
  - `verifyOutcome()` now also takes the measured score: the trace hash
    doesn't cover the score, so a link could pair a real run with a made-up
    score. Both must match for "verified". New reason `cant-run` (brain
    refused, other body, world without a score).
  - Details has two groups. Only `deviceDetails()` (values measured here)
    goes under "Checked on this device"; every link row is "The sharer
    says". Engine labels that aren't version-shaped, or that say
    verified/checked, show as "a version label we don't recognise". The
    claimed score reads "Average lap time: 12.26 s over 8 runs" (#61), the
    exact value in its own row. The bar shows the claim in one line, which
    becomes the progress and then the verdict.
  - Left for A6: box 1 (attach a policy by URL / local file), box 2 (the
    owner decides "on open" vs "on tap"; the critic recommends on tap,
    which is what both buttons do now), box 4 (remix keeps the policy;
    other body), box 5 (custom policies). The full acceptance flow
    (remix → share → reopen) needs box 4. Not done for #53: narrowing the
    decoder's license text and the robot name in the bar's headline.
- 2026-11-20 (A8, experience lane): Offerings, the curated gallery. Notes:
  - `src/ui/offerings.json` is generated (`npm run offerings`): six recipes
    built from what ships with the site (line program, maze, sumo, Scout
    playground, reaching arm) plus the A5 line follower's brain, which stays
    a draft (not listed) until its Hugging Face address exists. The JSON is
    a lazy chunk (4 KB), loaded when the gallery first opens; preview
    pictures are 480×240 JPEGs (~7 KB each) in `public/offerings/`,
    re-taken with `npm run offerings -- --previews` after `npm run build`.
  - The start screen gets a link ("Offerings: robots people made to share")
    under its four choices; A2's "four choices + skip" stays as it is.
    Closing the gallery goes back to the start screen. `?offerings` opens it
    directly. Opening an entry counts as leaving the start screen (it
    doesn't come back on its own).
  - Each card's title is the link (its name is the title, its sentence the
    description) and covers the whole card as the tap target.
  - Back from an opened entry returns to the gallery; closing `?offerings`
    drops it from the address (and shows the start screen on a first visit).
  - Left (why box 1 stays unticked): the humanoid entry (after A7), and the
    owner's --policy-ref step, which lists the rover brain. The pictures
    zoom in a little from each scene's default camera; Scout still looks
    small.
  - Separate commit: tests/e2e/a11y.spec.ts on `main` ran A6's "Check it on
    this device" step after opening `?scene=reach` (a merge put the reaching
    arm's block in between), so the check button never appeared and all
    four a11y tests timed out. The reach block now runs after it.
- 2026-11-20 (A6 box 4, core lane): remix keeps the brain; a changed body
  marks it. Notes:
  - `src/policy/fit.ts` (pure): `madeForThisBody(policy, spec)` and the
    plain notes. A robot with home-made parts is never a brain's own body,
    because `hashRobotSpec` doesn't cover ingredients (no brain can be made
    for such a robot yet: rollouts refuse it). `startLivePolicy` uses the
    same test. If brains for robots with home-made parts are ever allowed,
    the body hash must cover ingredients first (a golden-data change).
  - The remix bar gets a polite live line (`.remix-fit`, announced): after a body
    change, "This recipe's brain was made for the body you opened, so it
    won't drive this one. Change the body back to watch it."; Watch and
    Check are hidden (a running check keeps its Stop). A link whose own body
    doesn't fit its brain opens marked the same way ("…made for a different
    body…", pointing at the recipe it was remixed from when that one fits),
    and changing the body back to the brain's offers it again.
  - `tests/e2e/policyRemix.spec.ts` is the A6 acceptance flow at 390×844
    touch (open → watch → check → verified → remix → share → fresh page,
    brain drives) plus the body cases. The tampered / couldn't-verify /
    older-engine / pickle cases are in `checkOnDevice.spec.ts`.
  - Left for A6: box 1 (attach a policy by URL or local file), box 2 (the
    owner decides "on open" vs "on tap"), box 5 (custom policies, which
    needs box 1). The env isn't part of the mark: in another world Watch
    still shows and explains on tap.
- 2026-11-21 (A6 box 1, core lane): "Give it a brain (trained policy)", a
  collapsed section at the end of the builder. Notes:
  - A brain is two files side by side: the weights (.safetensors / .onnx)
    and its `io.json` (the `PolicyIO` contract, read by the link's own
    `parsePolicyIO`). The license comes from the safetensors `paya.license`
    metadata or a `"license"` entry in io.json; a file naming its body
    (`paya.robot`) only goes on that body. `src/policy/attach.ts` (pure).
  - Addresses: a Hugging Face file must be at a 40-character commit
    (`/blob/` becomes `/resolve/`, its query is dropped); a branch like
    `main` is refused in plain words. Any other public https address works
    if it has no query (a signed address would leak its access code into
    public links). Same https / private-network / pickle refusals as
    receivers; weights capped at 8 MB, io.json at 64 KB.
  - The weights' SHA-256 is taken on attach, so the link pins the bytes; the
    receiver's path is unchanged (fingerprint checked before reading).
  - Files from this device (pick the brain file and io.json together) can be
    tried; the panel says links won't include them and how to share. A brain
    without a license can also be tried but stays out of links.
  - A brain attached here replaces an opened link's brain in the shared
    link; a remix never inherits the link's claim. Changing the body marks it
    (Watch hidden) and links leave it out until the body is changed back.
    Reset starts it over. Robots with home-made parts are refused (#69).
  - Left for A6: box 2 (owner: "on open" vs "on tap"), box 5 (custom brains
    have the same hash check and limits now, but no claim yet, so no
    "Check it on this device": next step is "measure a claim" for an
    attached brain in the worker, `checkOnDevice` already returns score +
    trace hash). The 8 MB hash runs on the main thread on attach (as for
    receivers); move it into the parse worker if phones stutter. **(owner)**:
    check that the iPhone file picker lets you pick a .safetensors file and
    io.json together.
- 2026-11-21 (fix #65, experience lane): phones show the hint over the 3D
  view. It shows when a scene opens (and whenever its words change: another
  scene, a program or a brain starts or stops driving), sits above the drive
  pad (and above "Find my robot" when that's showing), stops short of the
  Lift slider, lets touches through to the view, and steps aside after the
  first touch on the view, the pad or Lift (`src/ui/hint.ts`). Desktop and
  landscape are unchanged. It's now a polite live region, so screen readers
  hear each scene's instruction (a small part of #45). `tests/e2e/hint.spec.ts`.
- 2026-11-21 (A6 box 5, share lane): "Time its laps" in "Give it a brain".
  - For a brain links can include (an https address and a license), on the
    body it was made for, on the line track: it runs the brain over A5's 8
    seeds in the check worker (`measureClaim()`, the same code the receiver's
    check re-runs), with progress and "Stop timing". When every run is a
    clean lap, the panel shows "Average lap time: … measured on this device"
    and links carry that claim (`result`); otherwise it says why, in plain
    words, and links claim nothing. Timing the A5 brain on the Sensor bot
    gives exactly A5's checked-in claim (unit test).
  - A claim belongs to the exact brain, body and world: change any of them
    and links leave it out (the panel says so); timing stops if the body or
    world changes meanwhile. Other worlds say laps can only be timed on the
    line track. Brains from files on this device aren't offered timing (links
    can't include them). Robots with mounted parts can't be timed and drop
    any lap time: the claim runner and body fingerprint ignore parts (#69),
    so a claim would describe a different robot from the one that drives.
    Running out of time says "didn't finish in time", apart from "stopped".
  - Whoever opens such a link gets the same "Check it on this device" and
    the same three outcomes as any shared brain (e2e: time → share → fresh
    page → verified). `tests/unit/ownClaim.test.ts`,
    `tests/e2e/ownClaim.spec.ts`, axe steps in `a11y.spec.ts` (own tests,
    so the every-screen walk keeps its time budget).
  - Left for A6: box 2 (owner: "on open" vs "on tap"). Then A7.
- 2026-11-24 (fix #78, experience lane): the maze Offering's program now gets
  out. It used the generic "Avoid obstacles" example, which never finds the
  exit. With one forward sensor, a wall-follower escaped at only 6 of 18
  tunings tried (chaotic), so the entry ships a program that knows the way:
  drive until a wall is close, then take the next turn on its list
  (`MAZE_PROGRAM` in `scripts/offerings-lib.ts`; escapes in ~22 s, and still
  escapes with its quarter-turn time off by ±3%). The card says so in plain
  words. `tests/unit/offerings.test.ts` now runs every Offering that comes
  with a program in its environment and requires success; `offerings.spec.ts`
  taps "Run its program" on a phone and waits for "You escaped the maze!".
- 2026-11-24 (fix #89, share & policy lane): a shared brain is the star of
  its link. The editor's untouched starter (JavaScript, Python or the
  starter blocks) isn't the sharer's program: links leave it out, and older
  links that carry it get no "Run its program" (`isStarterProgram()` in
  `src/control/starters.ts`, pure; the starters moved there from
  `main.ts`). In the Remix bar a brain leads: "Check it on this device"
  when there's a claim, else "Watch it drive itself"; a real program
  follows as "Run its program instead" (`src/ui/remixActions.ts`), and
  leads again while the brain is hidden because the body changed.
  `tests/unit/starters.test.ts`, `tests/e2e/brainLeads.spec.ts` (with axe,
  phone + desktop, light + dark).
- 2026-11-25 (fix #79, experience lane): opening an Offering says what was
  picked. The gallery opens a card at `?offering=<id>#s=…`; the page shows
  that entry's title, sentence and a next step in the bar instead of
  "Remixed from …", but only when the entry is listed and its recipe is
  exactly the page's link (`offeringFor()` in `offeringsModel.ts`, pure), so
  a hand-made address can't put a curated title on another recipe. Focus
  moves to the bar's text (no more focus on `<body>`), and "Run its program"
  reads "Stop the program" while a program runs. Links someone sent still
  say "Remixed from". `tests/unit/offeringOpen.test.ts`, new tests in
  `offerings.spec.ts`, and an axe step in `a11y.spec.ts` (phone + desktop,
  light + dark). A8 box 1 still waits on A7 and the owner's upload.
- 2026-11-24 (share lane): Fix #95 (critic, security): a claim's seeds now belong to the world (`CLAIM_SCORES.line.seeds` = 0..7). A link that repeats one start or lists only some starts is never "verified": the remix bar says it can't be checked and offers no check; `checkOutcome` refuses repeated starts or a list without seed 0 on every path. If a world's standard starts ever change, bump `CLAIM_FORMAT`.
- 2026-11-25 (A7 part 1, share & policy lane): brains can read the inputs
  walking policies use (critic #75, first half). No A7 box is ticked yet.
  - The brain contract (`io.json` / links) has two new observation sources
    (`src/policy/io.ts`):
    - `command` (1 to 3 numbers): forward, sideways and turning speed, in
      that fixed order, from the drive pad (keyboard or arrow pad). The
      optional `io.command.max` sets full-stick values (default 1). The pad
      has no sideways axis, so that one is always 0.
    - `phase:<seconds>` (2 numbers): a gait clock, [sin, cos] of
      time / period, from `fsincos2pi` (`fmath.ts`, + - * / only). Its exact
      bits are locked by a golden hash in `walkInputs.test.ts`.
  - Claims and checks never steer: the command reads zeros on every device
    (`measureClaim` passes no steering).
  - While a brain that reads a command drives, the pad stays up, also on a
    robot without wheels. The hint says how to steer it, and the toast
    says a steered run isn't the shared run.
  - `tests/unit/walkInputs.test.ts`, `tests/e2e/steerBrain.spec.ts`, plus
    steering steps in `a11y.spec.ts`.
  - Left for A7:
    - The rest of #75:
      - a walking score (for example "distance walked in 20 s while
        upright") and the world it belongs to;
      - a fixed command schedule for that world's claims. With zero
        steering, a velocity policy only stands, so the world should own
        its command, as it owns its seeds;
      - optionally, folding `Sub`/`Div` normalisation in ONNX graphs.
    - The humanoid model and its policy. From this sandbox:
      - Hugging Face can't be reached.
      - The pretrained humanoid policies that can be fetched from GitHub
        (`unitree_rl_gym` `deploy/pre_train/g1/motion.pt`, BSD-3) are
        TorchScript, which is pickle, so we never load them. The G1 one is
        also recurrent (LSTM).
      - An MLP checkpoint as `.onnx` or `.safetensors` is needed. The owner
        may need to pick one, or export one from a pickle on their own
        machine (see the PR).
    - Robots: a humanoid isn't parts-built. It needs to come in as an MJCF
      ingredient (A9) or a bundled model, and the body fingerprint must
      cover it.
- 2026-11-26 (fix #45, experience lane): the 3D view in words, for screen
  readers. No milestone box was open in this lane (A8 box 1 waits on A7 and
  the owner's upload) and no `sev:high` issue was open, so this fixes the
  oldest `sev:medium` one. The canvas is a labelled image ("3D view: Scout,
  1.2 m ahead of where it started, …", updated at most once a second).
  "Describe the scene" is visually hidden until a keyboard or screen-reader
  user reaches it (right before the drive pad), and speaks where the robot
  is, the challenge, and how it's moved right now. When a person lets go of
  the drive controls, one polite sentence says what the drive did
  ("Stopped. Moved 1.4 m forward."); programs and brains driving are silent.
  Wording is pure (`src/ui/sceneWords.ts`, `tests/unit/sceneWords.test.ts`,
  including a real MuJoCo rover check that forward is said as forward);
  `tests/e2e/describeScene.spec.ts`; a step in `a11y.spec.ts`. Left: nearest
  obstacle ahead (the distance sensor) in the description.
- 2026-11-26 (A7 part 2, share & policy lane): a world with a walking
  score, and the steering its claims use (the rest of critic #75 apart from
  ONNX `Sub`/`Div`). No A7 box is ticked yet.
  - The walkway (`src/envs/walk.ts`, id `walk`, last in the picker): a
    straight lane with a finish line 3 m ahead. Falling over (the body's
    centre below half its height at the first step) or leaving the lane
    (more than 0.75 m to either side) fails. Wheeled robots can race it too.
  - Its claim score is the time to the finish line (`walkWatcher`,
    `CLAIM_SCORES.walk`, score.ts, arithmetic only), lower is better, over
    the standard starts 0..7. It is a time, not "distance in 20 s", so the
    number matches the page's goal, as the lap time does on the line track.
    A walker that never reaches the line has no claim.
  - Each world owns its claim command (`claimCommand()`): zeros on the line
    track, so line claims and their golden hashes don't change. On the
    walkway it is full speed ahead. Claims and checks always use it.
    "Watch it drive itself" uses it too until the person touches the pad,
    so a run left alone is the shared run; once they steer, the pad is
    theirs. If a world's command ever changes, bump `CLAIM_FORMAT`.
  - Timing a home-made brain ("Time its laps") stays line-only.
  - The page's goal gets an optional `beforeStart(view)` hook
    (`src/envs/types.ts`): the walkway uses it to note the starting height
    at the first step, as the claim does.
  - Tests: `tests/unit/walkway.test.ts` (golden walkway claim) and
    `tests/e2e/walkway.spec.ts`. In the browser, "Check it on this device"
    verifies the claim Node measured. There is also a step in `a11y.spec.ts`.
  - Left for A7:
    - The humanoid model and its policy. From this sandbox Hugging Face
      still can't be reached. `ttktjmt/mjswan` on GitHub (Apache-2.0)
      carries only obs and termination graphs, not policy weights; its G1
      checkpoints live on Hugging Face. The owner needs to fetch a candidate
      `.onnx` (critic #75: `RabiatS/g1-walking-web`).
    - ONNX `Sub`/`Div` folding, if that candidate needs it.
    - A bundled MJCF humanoid named so the body fingerprint and
      `ROBOT_BODY` cover it.
- 2026-11-26 (A7 part 3, share & policy lane): ONNX brains can carry
  their input normaliser, and the owner gets a one-command check for a
  candidate brain. No A7 box is ticked yet.
  - ONNX graphs may start with up to 4 `Sub` / `Div` by stored constants
    (one number, or one per input) before the first layer: an exported
    `(obs - mean) / std`. They run as the network's fixed input steps
    (`Mlp.input`, `src/policy/mlp.ts`), one float64 operation per number
    per step, in the file's order. A `Sub` / `Div` anywhere else, by a live
    value, by zero or by a number that isn't finite is refused in plain
    words, and so is an observation declared narrower than the first layer
    (ONNX Runtime would widen it by broadcasting; we won't read it
    differently). A contract that also has `normalization` is refused, so
    inputs are never scaled twice. safetensors brains keep normalisation in
    `io.json` as before.
    The A4 fixtures and goldens are unchanged.
  - Reference files from the official `onnx` package with ONNX Runtime's
    outputs (`reference-normalized.onnx`, `reference-sub-midway.onnx`,
    appended to `scripts/policy-reference-onnx.py` with their own random
    generator, so the older reference files stay byte-identical).
  - `npm run policy-check -- <file.onnx | file.safetensors>`
    (`scripts/policy-check.mjs`, `scripts/policy-check-lib.ts`): runs the
    page's own loader on a downloaded candidate and prints whether it fits
    the exact runner, its layers, every ONNX operation it uses, its
    SHA-256, and what only a person can check (the license, what each input
    is). Pickles are refused by name without being opened.
  - Tests: `tests/unit/onnxInputScaling.test.ts`,
    `tests/unit/policyCheck.test.ts`, `tests/e2e/onnxInputScaling.spec.ts`
    (the policy worker's parse and the network's output equal Node's bits).
  - Left for A7: the humanoid model and its policy (Hugging Face still
    can't be reached from this sandbox; the owner fetches a candidate and
    runs `npm run policy-check` on it), and a bundled MJCF humanoid that the
    body fingerprint and `ROBOT_BODY` cover.
- 2026-11-27 (fix #49, experience lane): the card editor says a part is too
  heavy before Add, and shows any refusal right above Add. No milestone box
  was open in this lane (A8 box 1 waits on A7 and the owner's upload) and no
  `sev:high` issue was open, so this fixes the oldest `sev:medium` one. The
  weight line warns as soon as the part passes the gate's own limits, with
  what to change ("Try a lighter material, or check the file's units"; MJCF
  parts are told to check the masses in the model), and Add refuses the same
  up front (`massProblem`, `src/ui/cardEditorModel.ts`). On phones the
  refusal sits in the sticky footer with Add; on larger screens it's
  scrolled into view. Changing the card clears it. Refusals name the part,
  not an invented "<name>.json". Tests: `tests/unit/cardEditor.test.ts`
  (agrees with the gate), a phone regression in
  `tests/e2e/cardEditor.spec.ts`, a step in `a11y.spec.ts`. Left: the
  gate's "too light" check is on the root body only, so a many-body MJCF
  part with a weightless root still learns it at Add (above Add, in sight).
- 2026-11-28 (fix #54, experience lane): an MJCF part that would reach into
  the ground is refused when it's put on the robot, as mesh parts already
  were, so the robot is never spawned inside the floor and kicked. No
  milestone box was open in this lane (A8 box 1 waits on A7 and the owner's
  upload) and no `sev:high` issue was open, so this fixes the oldest
  `sev:medium` one. `fragmentLowestZ` (`src/robot/mount.ts`, pure) finds the
  part's lowest point from its geoms (box, sphere, capsule, cylinder,
  ellipsoid, `fromto`, nested bodies, every rotation form), checked against
  MuJoCo's own floor distances. The builder says `"Ruler" would touch the
  ground at the front. Try it on top, or pick another attachment point.` and
  keeps the last robot that worked. A part on top that reaches down past the
  robot is told to pick another point instead. A second check on the built
  model (`fittedGroundProblems`, `src/robot/mountCheck.ts`, run by
  `loadBuild` and when a recipe opens) measures every shape that collides,
  so a mesh part whose fitted collision box reaches lower than the mesh is
  refused too. Tests: `tests/unit/mountGround.test.ts`
  (agreement with MuJoCo; the issue's ruler and heavy bar; a settle check:
  every fixture part on every spot, point and wheel size is refused or moves
  the robot under 2 cm in 0.5 s with no input) and
  `tests/e2e/mountGround.spec.ts` (phone), plus a step in `a11y.spec.ts`
  (phone and desktop, light and dark). Left: hinge parts are checked only
  where they start, and nested bodies of a part aren't excluded from the
  wheels (older behaviour). The goal clock still starts
  on any motion rather than driver input (the issue's last suggestion; not
  needed once nothing kicks the robot, so left for the owner to decide).
- 2026-11-28 (fix #129, experience lane): the Remix bar's "Dismiss" is now
  "Hide", which folds the bar to one line instead of removing it. The folded
  line keeps the claim or the verdict ("✓ Verified on this device: …", still
  the bar's status line, never cut) and a "Show" button (`aria-expanded`);
  with no claim it shows the recipe's name. Nothing is stopped or forgotten:
  a driving brain or a running check keeps its Stop button in the folded
  line, and a check's verdict arrives there. No milestone box was open in
  this lane (A8 box 1 waits on A7 and the owner's upload) and no `sev:high`
  issue was open, so this fixes the oldest `sev:medium` one. Tests: new
  folded-bar tests in `tests/e2e/verifiedAgrees.spec.ts` (phone, desktop,
  phone on its side), an axe step in `a11y.spec.ts`; label changes and one
  rewritten test (Hide no longer stops the brain) listed in the PR.
- 2026-11-28 (A7 part 4, share & policy lane): the humanoid's body, the
  brain contract of the G1 walking policies, and a one-command trial for a
  downloaded candidate. No A7 box is ticked yet (still no brain).
  - `src/robot/humanoid.ts`: a Unitree G1 (29 joints) as mjlab trains it.
    - From mjlab's `g1.xml` at `a982b21` (Unitree's model: BSD-3-Clause;
      mjlab: Apache-2.0). Both license texts are next to it, and a
      `/*! @license */` note keeps the credit in the built site.
    - Collision shapes only, so there are no meshes to download. The root
      body is `ROBOT_BODY`. Joint limits are in degrees, like the rest of a
      Paya model.
    - mjlab's position servos (stiffness, damping, torque limits, rotor
      armature, from `g1_constants.py`), its 5 ms step and 50 Hz policy
      rate, and its knees-bent standing pose as the `paya_start` keyframe.
    - Sensors: `imu_ang_vel`, `imu_lin_vel`, and `projected_gravity`.
    - `G1_MJLAB_IO` is mjlab's flat-ground velocity-task contract: 99
      inputs, 29 outputs, actions scaled around the standing pose.
  - `Sim` starts from, and resets to, a model's `paya_start` keyframe.
    Models without one, including any other keyframe in a loaded model,
    start as before.
  - New observation source `qpos_rel:<a>-<b>`: joint angles measured from
    the starting pose (mjlab's `joint_pos_rel`). When a brain is let go, its
    motors get their `offset` (0 for wheels, as before), so the humanoid
    holds its pose instead of snapping straight.
  - `npm run policy-check -- --humanoid g1 <file>` also tries a fitting
    brain on the walkway: 20 s standing still and 20 s told to walk.
    - It passes only if the humanoid stays up in both runs and crosses the
      finish line when told to walk.
    - Everything it prints from a file goes through `printable()` (critic
      #127), and the verdict line comes last.
  - Tests:
    - `tests/unit/humanoid.test.ts`: the model matches mjlab's numbers. It
      also checks the keyframe, inputs, steering, release, the falling
      case on the walkway, and a golden physics hash.
    - `tests/unit/policyCheckHumanoid.test.ts`.
    - `tests/e2e/humanoid.spec.ts`: physics, inputs and a non-zero brain
      give Node's exact bits in Chromium. WebKit is an owner check.
  - With no brain, the G1 falls in about 1.5 s; that is expected with
    mjlab's soft servos.
  - Left for A7:
    - The brain itself. The owner downloads the candidate (for example
      `RabiatS/g1-walking-web`) and runs the trial.
    - A recipe and share link for a humanoid. The body fingerprint and the
      link format cover rovers only: `RobotSpec` needs a humanoid kind.
    - The page showing it, and box 4's real-time measurements.
  - Open question for whoever wires the brain: brains read sensors as they
    were before the last physics step. The A5 line follower was trained
    that way, and its goldens depend on it. mjlab may read them fresh
    (after `forward`). If the trial fails with a correct-looking contract,
    this is the first thing to check.
- 2026-11-29 (fix #133, experience lane): a part that moves the robot when
  it's left alone is refused, so a joint that starts outside its range can
  no longer snap into the floor and launch the rover. No milestone box was
  open in this lane (A8 box 1 waits on A7 and the owner's upload) and no
  `sev:high` issue was open, so this fixes the only `sev:medium` one. A
  settle check (`settle`/`fittedProblems`, `src/robot/mountCheck.ts`, pure)
  runs after the #54 ground check whenever a robot has fitted parts: 0.5 s
  with no input, refused if the robot moves 2 cm or more or the physics
  breaks, then the sim is reset bit for bit. The words name the cause: a
  joint that jumps (named as in the file: "Change the range to include 0"),
  a part so heavy the robot tips, broken physics, or plain "moves on its
  own"; with several parts they don't guess which one. Shared recipes are
  refused only for a real kick (10 cm or more), so older links with a heavy
  part that just leans keep opening. A harmless joint outside its range (a
  knee in the air) still fits. `docs/agents/ingredient-skill.md` says joint
  ranges should include 0. Tests: `tests/unit/mountSettle.test.ts`,
  `tests/e2e/mountSettle.spec.ts` (phone: refusal, a knee that fits, a
  shared recipe), a step in `a11y.spec.ts`. Left: the gate (A3's
  `validateIngredient`) could warn about such ranges up front, so the
  headless checker catches it too; that's the other lane's module.
- 2026-11-29 (A7 part 5, share & policy lane): a humanoid recipe. A link can
  now carry the G1, and the page opens it. No A7 box is ticked yet: there is
  still no walking brain (the owner's download and trial).
  - Link format: a third kind of robot, `humanoid`, beside `robot` and
    `scene` (`{ kind: "humanoid", version: 1, body: "g1", name }`,
    `src/robot/humanoidSpec.ts`). Still `SHARE_VERSION` 2: the slot is
    optional and v1 links ignore it. A build from before this reads a
    humanoid link as broken.
    - Humanoids go on the walkway only for now. A humanoid link with a
      program or home-made parts is refused in plain words.
  - Body fingerprint: `hashHumanoidSpec()` (tag `paya/humanoid`, name
    ignored; golden in `tests/unit/humanoidRecipe.test.ts`). `hashBody()`
    picks the rover or humanoid hash. A G1 brain never fits a rover, and a
    rover brain never fits the G1.
  - Runs, claims, checks and live driving take any body (`AnyRobotSpec`):
    `rollout()`, `measureClaim()`, `checkClaim()` and `startLivePolicy()`.
    A humanoid scene is exactly the model `policy-check --humanoid` tries.
    Golden trace hashes for a humanoid rollout and claim are checked in.
  - Page: a humanoid link opens the G1 standing on the walkway, with its
    name ("Humanoid: <name>" in the scene picker). Its brain plays with
    "Watch it drive itself", steered with the pad. "Check it on this
    device" runs the claim's seeds on it. Share keeps the humanoid and its
    brain. Details name the body's source and licenses.
  - Left for A7:
    - The brain. Then a recipe link with its claim, made with
      `npm run policy-check -- --humanoid g1 <file>` and `measureClaim`.
    - Box 4's real-time measurements (needs the brain walking).
    - A humanoid Offering (A8, experience lane).
- 2026-11-29 (fix #147, share & policy lane): a humanoid recipe no longer
  falls over on its own before anyone can do anything. No milestone box was
  open in this lane that an agent can finish (A6 box 2 waits on the owner's
  "on open" vs "on tap" call; A7 waits on a walking brain) and no `sev:high`
  issue was open, so this fixes the critic's newest `lane:core` finding.
  - The G1 stands still (physics waits: `SimLoop.standby`, not the person's
    pause) while no brain drives it. When a brain stops or fails, it goes
    back to standing at the start instead of freezing mid-fall.
  - The hint says what to do: "Tap “Watch it drive itself” to see its brain
    walk it", "Getting its brain…" while it downloads, or, with no brain for
    it, "This humanoid needs a brain (a trained program) to walk, and this
    recipe has none for it yet" (`humanoidWaitingHint()`).
  - The camera frames the humanoid (it was ~50 px tall on a phone).
  - Tests: `tests/unit/loop-standby.test.ts`,
    `tests/unit/humanoidWaiting.test.ts`, a case in
    `tests/e2e/humanoidRecipe.spec.ts` (3 s after open it still stands, goal
    not failed; Reset; brain moves it; Stop stands it back up), a step in
    `a11y.spec.ts`. Left: the walkway's goal banner still shows its goal
    while a brainless humanoid waits (an existing test expects it; the
    owner may want it hidden).
- 2026-12-01 (fix #53, share & policy lane): a link's own words can't pass
  for this device's verdict. No milestone box was open in this lane that an
  agent can finish (A6 box 2 waits on the owner's "on open" vs "on tap"
  call; A7 waits on a walking brain) and no `sev:high` issue was open, so
  this finishes the oldest open `lane:core` security issue.
  - Licenses (`licenseLabel()`, `src/share/outsideText.ts`, pure): shown as
    written only when every id is a well-known SPDX license (a short list;
    `AND`/`OR`/`WITH` and parentheses allowed). A `LicenseRef-…` reads "a
    custom license"; anything else "a license name we don't recognise",
    and Details adds "(see the brain file's source)". Links are never
    refused for it, so older links keep opening.
  - Names (`sharedName()`): the remix bar and the brain panel drop check
    marks; a name that still says "verified", "checked" or "this device"
    reads "Untitled robot" / "Untitled brain".
  - Tests: `tests/unit/outsideText.test.ts`, a phone case in
    `tests/e2e/shareV2.spec.ts`. Left: #85 (right-to-left tricks in names).
- 2026-12-02 (fix #53 follow-up, share & policy lane): QA on #157 found the
  link's name still shown as written in the scene picker and the 3D view's
  label, and humanoid names unfiltered. A name an opened link brought is now
  filtered wherever the app shows or says it (picker, 3D view label, move
  guide, remix bar, builder's "is in the scene", goal banner's confirm); a
  name the person types stays as written. A humanoid falls back to
  "Untitled humanoid". The check folds maths-bold/full-width letters,
  accents, Cyrillic/Greek/Lisu look-alikes, blank fillers and dots, and the
  shown name drops direction overrides (part of #85). Left: the Build
  panel's editable Name field shows the link's name as written; part
  (ingredient) names from a link aren't filtered (follow-up issue).
- 2026-12-02 (fix #84, share & policy lane): a program from a share link
  can't keep unlimited memory. No milestone box was open in this lane that
  an agent can finish (A6 box 2 waits on the owner's "on open" vs "on tap"
  call; A7 waits on a walking brain) and no `sev:high` issue was open, so
  this fixes the oldest-filed open `sev:medium` security issue that has a
  clear, local fix.
  - Budget: 256 MB per program (`PROGRAM_MEMORY_BUDGET_BYTES`). Over it, the
    program stops with "Your program kept too much memory…",
    and the page and the robot carry on. Catching the error doesn't help:
    the runner checks the meter after every tick.
  - JavaScript (`src/control/memoryBudget.ts`, pure): buffers are counted
    as they're made (ArrayBuffer, typed arrays, copies such as `slice`,
    `map`, `toSorted`, `transfer`, `TextEncoder.encode`), refused before
    they're made where the size is known, and given back when the garbage
    collector frees them. The worker also loses WebAssembly and the APIs
    that copy memory out of sight (`structuredClone`, `MessageChannel`,
    `Response`, decompression, images, `crypto.subtle`).
  - Python: Pyodide's heap may not grow past the budget (one huge
    allocation is refused), it's read after every tick, and modules that
    bring their own WebAssembly memory are refused.
  - Tests: `tests/unit/memoryBudget.test.ts`,
    `tests/unit/memoryBudgetGc.test.ts` (unit tests now run with
    `--expose-gc`), `tests/e2e/memoryBudget.spec.ts` (phone: the issue's
    link, a caught error, `.buffer`, Python slow and all at once; a
    program that makes and drops 8 MB a tick keeps running).
  - Left (a known gap, written in the module's header): plain arrays
    (`concat`, `fill`), strings, objects and `Blob`s aren't counted. The
    lasting fix is an interpreter with a hard limit (QuickJS, the issue's
    longer-term idea). Whether a program that makes and drops nearly the
    whole budget every tick is stopped depends on the garbage collector.
- 2026-12-02 (fix #33, share & policy lane): a program from a share link
  can't touch the device's storage or leave a device ID for another link's
  program. No milestone box was open in this lane that an agent can finish
  (A6 box 2 waits on the owner's "on open" vs "on tap" call; A7 waits on a
  walking brain) and no `sev:high` issue was open, so this fixes the oldest
  open `sev:medium` security issue (the critic's top change 3).
  - The program workers keep an **allow-list** of globals
    (`src/control/workerSafety.ts`, pure): the language's own globals, timers,
    `console`, text encoding, `atob`/`btoa`, `location`, `URL`/`Blob`, and
    nothing else, on the global and on every prototype above it. Gone:
    `navigator.storage` (the private file system), `locks`, devices,
    `indexedDB`, `caches`, the network, events, and any API a browser adds
    later. `navigator`, `performance` and `crypto` are frozen plain objects
    (`userAgent`/`language`/`languages`; `now`/`timeOrigin`;
    `getRandomValues`/`randomUUID`), so `crypto.subtle` and
    `performance.mark` can't be reached through their prototypes (#84).
    `onmessage` reads as undefined. Neither worker answers a tick until the
    lockdown has finished.
  - Tests: `tests/unit/workerSafety.test.ts` (a real V8 context with
    browser-style prototypes), `tests/e2e/workerSafety.spec.ts` (phone: the
    issue's 400 MB repro writes nothing, link B can't read link A's ID, and a
    walk of everything a JS or Python program can reach finds only allowed
    names).
  - Left (known gaps, in the module's header): a program can still
    `import()` files from our own site, which lands them in the browser's HTTP
    cache (readable back only by timing now); `Blob` memory isn't counted.
    Only Chromium runs the e2e walk: a global Safari won't let us remove would
    stay reachable there (owner check on the iPhone).
- 2026-12-03 (fix #116, share & policy lane): the accessibility audits no
  longer flake on colour fades. No milestone box was open in this lane that
  an agent can finish (A6 box 2 waits on the owner's "on open" vs "on tap"
  call; A7 waits on a walking brain) and no `sev:high` issue was open, so
  this fixes the oldest open `sev:medium` lane issue with a clear, local
  fix (it made `npm run check` red for every builder about once a run).
  - Every axe audit first calls `settled(page)` (`tests/e2e/settle.ts`): it
    waits for the page's CSS transitions and animations to finish, and
    throws, naming what's still moving, after 10 s. The walkway's fixed
    300 ms sleep uses it too. `tests/e2e/settle.spec.ts` pins it down.
  - Left: #174 (plain arrays escape a program's memory budget) needs an
    owner call: a real limit means running JavaScript programs in a metered
    interpreter (for example QuickJS), a new dependency and a change to how
    every program runs.
- 2026-12-04 (fix #41, share & policy lane): a claim made on other physics
  says so instead of blaming the sharer. No milestone box was open in this
  lane that an agent can finish (A6 box 2 waits on the owner's "on open" vs
  "on tap" call; A7 waits on a walking brain) and no `sev:high` issue was
  open, so this fixes the oldest open `sev:medium` lane issue with a clear,
  local fix (#174, newer, needs an owner call).
  - Claims can record Paya Sim's physics generation, `engine.world`
    (`WORLD_GENERATION = "paya-world/1"`, `src/share/version.ts`). A claim
    without one was made on the first generation, and this site leaves it
    out while it's the first, so every existing link and golden claim stays
    byte-identical. `compareEngine` counts it (programs too), so a mismatch
    on other physics reads "Made with an older/newer version of Paya Sim".
    Details shows "parts and worlds version N" when a claim records one.
  - The world fingerprint (`src/envs/fingerprint.ts`, Node only): every
    numeric field of each compiled built-in scene except visual ones, plus
    which geoms the sensors' rays can see, plus the scoring rules sampled
    on a grid. `tests/share/world-fingerprints.json` pins it scene by scene;
    a changed scene needs a new generation, a new part or world just adds
    scenes. Not covered (bump by hand): lap-counting code, mounting of
    home-made parts (claims on those wait on #69).
  - Tests: `tests/unit/worldGeneration.test.ts`,
    `tests/e2e/worldGeneration.spec.ts` (phone and desktop).
- 2026-12-04 (fix #69, share & policy lane): a robot's own parts are part
  of the body a brain is made for. No milestone box was open in this lane
  that an agent can finish (A6 box 2 waits on the owner's "on open" vs "on
  tap" call; A7 waits on a walking brain) and no `sev:high` issue was open,
  so this fixes the oldest open `sev:medium` lane issue with a clear, local
  fix.
  - The body fingerprint (`hashRobotSpec`) covers mounted parts: each one's
    id (its file's SHA-256), spot and point, in order. A robot without
    parts leaves them out, so its fingerprint, every existing link and
    every golden hash are unchanged.
  - Runs fit the parts: `bodyScene(env, spec, parts)`, `rollout`,
    `measureClaim`, and `checkClaim` (the page sends the gated parts to the
    check worker as `[id, ingredient]` pairs). A part that can't be fitted
    reads "this robot's own parts couldn't be built for the check", not a
    broken brain.
  - The stopgaps are gone: a brain can be given to, watched on, timed on
    and checked on a robot with parts, bound to that exact body; taking a
    part off (or adding one) is "made for a different body" and drops the
    lap time.
  - A stored part edited by hand (its text no longer matches its id) is
    refused before it goes on a robot, since the id is what the fingerprint
    covers. The ground check rounds the part's lowest point to a nanometre,
    so a part at the limit fits the same in every browser.
  - Tests: `tests/unit/partsBody.test.ts` (fingerprint, runs, timing and
    checking with a part, and a golden claim trace for the A5 brain on a
    Sensor bot with the L bracket, which pins how parts are fitted: a change
    there needs a new `WORLD_GENERATION`), `tests/e2e/partsBrain.spec.ts`
    (phone: #69's repro refused, a brain made with the part verified and its
    live run bit-identical to Node's, timing with a part, an edited part
    refused; axe on each state). Three unit tests that pinned the old
    refusal were updated in a separate commit.
  - Left: the fingerprint doesn't hash the fitted model itself (as the
    humanoid's does), so only the golden trace catches a change to
    `mount.ts`.
- 2026-12-04 (fix #174, JavaScript part, share & policy lane): a program
  from a link can no longer crash the page with plain arrays, objects or
  strings. No milestone box was open in this lane that an agent can finish
  (A6 box 2 waits on the owner's "on open" vs "on tap" call; A7 waits on a
  walking brain) and no `sev:high` issue was open, so this fixes the open
  `sev:medium` lane issue that does the most harm (the critic showed the
  page crashing in ~10 s).
  - JavaScript programs (and Blocks) run inside QuickJS
    (`quickjs-emscripten` 0.32.0, MIT, 503 KB wasm, 236 KB gzipped, loaded
    only when a program runs) in a WebAssembly memory capped at the 256 MB
    budget + 25% (`src/control/quickProgram.ts`). A failed growth stops the
    program with the existing memory message, even if it caught the error.
  - Same robot API, replies and allow-listed globals (timers now run on
    `robot.time`, so they are deterministic). Not there: `Intl`,
    `location`, `isSecureContext`. Beginner error wording is kept ("x is
    not a function" names x via acorn).
  - Nothing big crosses to the page: logs and error text are built and cut
    inside the interpreter with saved built-ins in prototype-free objects
    (also closes the log-cap bypass in #177 for JavaScript).
  - `src/control/program.ts` (the browser-engine runner) stays for Node
    tests and tools; a parity test drives the examples and Blocks examples
    through both over their full test durations.
  - Tests: `tests/unit/quickProgram.test.ts`,
    `tests/e2e/memoryPlain.spec.ts` (the critic's crash repro, the issue's
    repro, objects, strings; `page.on("crash")` never fires).
  - Left (#174 stays open): Python can still make JavaScript objects
    through Pyodide's `js` module. Closing that means cutting `js` off from
    Python programs, which three protected tests use to prove isolation:
    an owner decision.
- 2026-12-05 (fix #60, share & policy lane): a shared brain file is never
  downloaded from a website the person hasn't seen named. No milestone box
  was open in this lane that an agent can finish (A6 box 2 waits on the
  owner's "on open" vs "on tap" call; A7 waits on a walking brain), no
  `sev:high` issue was open, and the only `sev:medium` one (#75) waits on the
  same brain, so this fixes the oldest open `lane:core` security issue.
  - Hugging Face downloads as before; the progress line now says "from
    huggingface.co". A brain on any other website the link chose: "Watch it
    drive itself" and "Check it on this device" first ask, in a plain
    confirm that names the site (in its `xn--` form for non-Latin names) and
    says what it learns. No sends nothing and changes nothing but the
    message; Yes is remembered for that site for this visit only.
  - Such a download may not redirect (`redirect: "error"`), so the Yes
    covers only the site named; Hugging Face may still send files on to its
    own servers. Helpers in `src/policy/fetch.ts` (pure): `brainHost`,
    `isKnownBrainHost`, `HUGGING_FACE_HOSTS` (moved from `attach.ts`).
  - Tests: `tests/unit/brainHost.test.ts`, `tests/e2e/brainHost.spec.ts`
    (phone: Hugging Face unasked; Watch No/Yes/not asked again; Check No
    leaves no verdict), a step in `a11y.spec.ts`.
  - Left (owner calls): narrowing the page CSP `connect-src` to Hugging Face
    would stop A6 box 1's "any HTTPS address"; the question is the browser's
    own OK/Cancel box, not a styled dialog.
- 2026-12-05 (fix #70, share & policy lane): a link, or its part file, can't
  put its maker's words into Paya Sim's error banner. No milestone box was
  open in this lane that an agent can finish (A6 box 2 waits on the owner's
  "on open" vs "on tap" call; A7 waits on a walking brain), no `sev:high`
  issue was open, and the only `sev:medium` ones wait on the owner (#75 on
  the brain, #174's Python half on the runtime call), so this fixes the
  oldest open `lane:core` security issue.
  - A shared part that fails the ingredient gate opens to one fixed
    sentence (`PART_UNUSABLE`); the gate's own reasons (which can quote an
    unknown field, MJCF text or MuJoCo's error) stay for the maker's card
    editor and `npm run ingredient -- check`.
  - A link's values are named back only when they look like one of our ids
    (`quotedId()`, `src/robot/spec.ts`: at most 20 letters, digits, `-`,
    `_`, and none of the verdict's words), otherwise described ("an environment that doesn't exist", "no
    chassis like that"). Covers environment, scene, chassis, wheels, motor,
    caster, sensors, colour and robot version (the humanoid already did
    this). Unknown sensors are one sentence ("The robot lists 16 sensors
    that don't exist"); a colour is quoted only when it's hex-like.
  - A link's part names go through `sharedName(…, "Untitled part")` in every
    refusal the page builds, on open and on later rebuilds (`partShown()`;
    `mountParts` takes how to show a name).
  - Tests: `tests/unit/linkWords.test.ts` (every quoting path with a spoofed
    verdict and with 10,000 characters), `tests/e2e/linkWords.spec.ts`
    (phone: the issue's repro, the critic's spoofed and 900,000-character
    environments, a part named "✓ Verified on this device"; axe).
  - Left: a link's brain I/O labels and brain-file errors can still reach
    the "Watch it drive itself" toast unfiltered (the check path already
    uses `ownReason`; same class, its own fix). #187 (a link's part name as
    written in the builder's lists); a
    fitted part's joint name (an id of letters, digits, `-`, `_`) is still
    named in the settle refusal; #30 (MuJoCo's own words when a link's robot
    can't be built).
- 2026-12-06 (fix #203, share & policy lane): "Watch it drive itself" never
  puts a link's words in Paya Sim's toast. No milestone box was open in this
  lane that an agent can finish (A6 box 2 waits on the owner's "on open" vs
  "on tap" call; A7 waits on a walking brain) and no `sev:high` issue was
  open, so this fixes the newest `lane:core` link-words issue, the one #70
  left.
  - A link's brain that can't start (its I/O labels name a source, sensor or
    motor we don't have) or whose file can't be read (its metadata can quote
    its maker) now shows one fixed sentence, "This robot's brain couldn't run
    here.", through `watchReason()` (`src/policy/verify.ts`), the same filter
    as the check path's `ownReason()`. Our own fixed reasons pass as before,
    plus the ones only Watch meets (`BAD_OUTPUT`, reading too slow, over a
    phone's limits, not a brain file we read). The filter fails closed if the
    brain module isn't loaded.
  - Your own attached brain still shows its full reasons (you made it, and
    the details help you fix it).
  - Tests: `tests/unit/watchReason.test.ts` (the runner's real refusals and
    the safetensors reader's real refusal quote the spoof; what Watch shows
    doesn't), `tests/e2e/watchWords.spec.ts` (phone: the issue's three
    repros, a brain file quoting its maker; axe).
  - Left: the link's website name is still shown on purpose (#60:
    "Getting the brain from …"); #187, #30 as before.
- 2026-12-06 (fix #209, share & policy lane): a link that arrives whole but
  holds something this page can't read no longer tells people to check
  their copying. No milestone box was open in this lane that an agent can
  finish (A6 box 2 waits on the owner's "on open" vs "on tap" call; A7
  waits on a walking brain), no `sev:high` issue was open, and the
  `sev:medium` ones wait on the owner (#75, #174's Python half), so this
  fixes the critic's newest `lane:core` issue, on how links age.
  - Receiving (`parseState`, `src/share/link.ts`): after a clean decode,
    every refusal that used the copy-blaming sentence now says "This link
    is broken: it came through whole, but this version of Paya Sim can't
    read its program." (or its brain, its home-made parts, the score it
    claims, its version, which robot it's for, what it holds), then "If
    this page is out of date, reloading may help; otherwise ask whoever
    sent it for a new link." The part is named in our words only (#70).
    Damage on the way (base64, deflate, JSON) keeps the copy advice.
  - Sending: `shareProblem()` / `makeShareLink()` refuse a state a
    receiver would reject (same JSON + `parseState` path, plus its size
    limits), with a plain reason. The app's Share uses it, a remix's
    parent link is offered only if it would open, and the Offerings
    script refuses to build a bad entry. `encodeShare`/`shareUrl` stay
    raw encoders (protected tests build hostile links with them).
  - Tests: `tests/unit/linkUnreadable.test.ts`,
    `tests/e2e/linkUnreadable.spec.ts` (phone: the critic's repro, an
    unreadable brain, a cut link; axe).
  - Left: "This link is broken: it came through whole" keeps "broken"
    because protected tests match it; an owner may prefer dropping it.
- 2026-12-07 (fix #187, share & policy lane): a link's part can't call
  itself "✓ Verified on this device" in the builder. No milestone box was
  open in this lane that an agent can finish (A6 box 2 waits on the owner's
  "on open" vs "on tap" call; A7 waits on a walking brain), and no
  `sev:high` issue was open. The one new `sev:medium` issue (#213, a flaky
  recursion e2e) needs the owner to choose how deep programs may recurse
  (findings on the issue), so this fixes the oldest open `lane:core`
  security issue.
  - "On your robot" shows a part that came with the link (and isn't in My
    ingredients) through `sharedPartWords()` (`src/share/outsideText.ts`,
    pure). Its name goes through `sharedName(…, "Untitled part")` and its
    point names through `sharedName(…, "Point N")`, in the text shown and in
    the controls' screen-reader labels. Your own parts keep your words.
  - Tests: `tests/unit/partWords.test.ts`, `tests/e2e/partWords.spec.ts`
    (phone: the issue's repro, a point named `Verified_on_this_device`;
    axe).
  - Left: #213 (owner's call); #163 (look-alike letter forms).
- 2026-12-07 (fix #104, share & policy lane): a claim no check could ever
  match is decided from the link alone. No milestone box was open in this
  lane that an agent can finish (A6 box 2 waits on the owner's "on open" vs
  "on tap" call; A7 waits on a walking brain), no `sev:high` issue was open,
  and the `sev:medium` ones wait on the owner (#75, #174's Python half,
  #213), so this fixes the oldest open `lane:core` security issue.
  - `claimProblem()` (`src/policy/score.ts`, pure): `no-score` (the world
    has no claim score: maze, playground, sumo, the default world, unknown
    ids), `not-standard` (#95), `impossible-score` (a time at or below zero).
  - The bar (`claimHeadline()`, `src/share/details.ts`): "This recipe claims
    a score, but this world has no score that can be checked yet." / "This
    recipe claims a score that isn't possible in this world, so it can't be
    checked." No number headlined, no "Check it on this device", nothing
    downloaded. Details: "(can't be checked on this device)" and a "Can this
    score be checked" row; a same-version claim from other starts also says
    "can't be checked" instead of "not checked yet".
  - `uncheckableClaim()` (`src/policy/verify.ts`): `checkOutcome()` with the
    world named gives the real reason instead of "this robot's brain
    couldn't run here".
  - Kept on purpose: a claim from other starts that names another version
    is still offered Check (A6's protected version-message e2e needs it);
    nothing is downloaded and its verdict is the version message.
  - Tests: `tests/unit/uncheckableClaim.test.ts`,
    `tests/e2e/uncheckableClaim.spec.ts` (phone: maze claim, -1 s lap; axe),
    a step in `a11y.spec.ts`.
  - Left: while the shared brain drives, the hint and toast still say "not
    checked on this device yet" for a claim that can't be checked (older,
    same class of wording; its own small fix).
- 2026-12-08 (fix #27, share & policy lane): the site is served
  compressed. No milestone box was open in this lane that an agent can
  finish (A6 box 2 waits on the owner's "on open" vs "on tap" call; A7
  waits on a walking brain) and no `sev:high` issue was open, so this
  fixes the critic's top-3 lane item: a first visit on Slow 4G took 58 s
  because `vite preview` sent the 10.9 MB engine raw.
  - `scripts/compressed-lib.ts` (Node only): after `vite build`, `.br`
    (quality 9) and `.gz` copies sit next to every WASM, JS, CSS and JSON
    file in `dist/`; a `vite preview` middleware (`compressedPlugin()` in
    `vite.config.ts`) sends them by `Accept-Encoding`, with
    `immutable` caching for hashed `assets/`. Range requests, stale or
    missing copies and odd paths fall through to Vite's own server.
  - First visit: about 11.2 MB → 2.5 MB (brotli, localhost/HTTPS) or
    3.0 MB (gzip: what a phone gets from `http://<laptop-ip>`, since
    browsers only offer brotli on secure contexts). Slow 4G at 390×844
    with 4× throttle: about 14 s to ready (was 57.8 s). Python's runtime
    9.6 MB → 3.1 MB brotli / 3.6 MB gzip.
  - Tests: `tests/unit/compressed.test.ts`, `tests/e2e/compressed.spec.ts`
    (phone first visit under a 3.5 MB budget on both paths; Pyodide
    decodes to the built bytes).
  - Left: `npm run dev` still serves raw files (phones should use the
    preview path); `dist/tools/` (the agent checker) isn't compressed;
    what the person sees while it loads is #221 (experience lane).
- 2026-12-08 (fix #158, share & policy lane): a brain too costly for a
  phone is refused before it runs. No milestone box was open in this lane
  that an agent can finish (A6 box 2 waits on the owner's "on open" vs "on
  tap" call; A7 waits on a walking brain) and no `sev:high` issue was open,
  so this fixes the oldest open `lane:core` security issue.
  - `src/policy/cost.ts` (pure): a brain's work = (multiply-adds + each
    output's activation, `ACTIVATION_WORK`: tanh counts as 60, sigmoid 50,
    elu 16, measured with `forward()`) per thought × how often it really
    thinks (`controlHz`, capped at the physics rate as
    the driver runs it). Over 25 million per second of robot time
    (`MAX_BRAIN_WORK_PER_SECOND`) it's refused with one fixed sentence
    (`TOO_MUCH_WORK`). At 50 Hz that caps a brain at roughly 500k weights,
    below `POLICY_LIMITS.maxParameters` (1M), on purpose. Taking a cheap phone as 150 million a second, that's
    at most a sixth of a core while it drives, and the longest check any
    world allows (8 starts to the time limit) is ≤ 2 minutes, inside the
    5-minute `CHECK_TIMEOUT_MS` (now in `limits.ts`; a unit test keeps the
    two in step).
  - Checked in `rollout()` (claims, "Check it on this device", "Time its
    laps"), `startLivePolicy()` (Watch) and `attachBrain()` ("Give it a
    brain"); `npm run policy-check -- --humanoid` refuses such a candidate
    too instead of trying it. The check now answers in seconds with "Couldn't verify on this
    device: This brain needs more computing than a phone can give…" instead
    of 5 minutes of full CPU and "Didn't finish".
  - Passes: the A5 line follower (50 Hz), an mjlab-sized G1 brain
    (99→512→256→128→29 at 50 Hz), a 1M-weight brain at 20 Hz.
  - Tests: `tests/unit/brainWork.test.ts`, `tests/e2e/brainWork.spec.ts`
    (phone, light and dark: check, watch, attach; axe).
  - Left: the brain is still downloaded before it's refused (its size is
    only known from the file; ≤ 8 MB by `POLICY_LIMITS`); a `controlHz`
    above the physics rate is still run at the physics rate without saying
    so; "Didn't finish" after a timeout still doesn't name a cause.
- 2026-12-09 (fix #159, share & policy lane): `npm audit` is back to 0. No
  milestone box was open in this lane that an agent can finish (A6 box 2
  waits on the owner's "on open" vs "on tap" call; A7 waits on a walking
  brain) and no `sev:high` issue was open, so this fixes the oldest open
  `lane:core` security issue.
  - `npm audit fix`: a lockfile-only bump of `ws` 8.22.1 → 8.23.2
    (GHSA-37g9-w4hg-h9qr), which comes in through pyodide's Node path only
    (pyodide maps `ws` to `false` in the browser). pyodide and the pinned
    `@mujoco/mujoco` 3.17.0 are untouched.
  - Tests: `tests/unit/dependencyFloor.test.ts` checks the lockfile, with
    no network: every installed `ws` is at or above the patched version, and
    the engine is pinned at exactly 3.17.0.
  - Left: `npm audit` itself needs the network, so it isn't in
    `npm run check`; a CI step would catch the next advisory on the day it
    appears (owner, `.github/workflows/`).
- 2026-12-10 (fix #233, share & policy lane): one request can no longer
  stop `npm run dev -- --host`. No milestone box was open in this lane that
  an agent can finish (A6 box 2 waits on the owner's "on open" vs "on tap"
  call; A7 waits on a walking brain) and no `sev:high` issue was open, so
  this fixes the oldest open `lane:core` security issue.
  - The dev server's own file routes (`tools/`, `pyodide/`) moved to
    `scripts/dev-serve-lib.ts`. A name must be one segment not starting
    with a dot (so not `.`, `..` or a hidden file); only regular files are
    served (no folders, no symlinks); every read stream has an error
    handler, so a bad request gets a 404 instead of ending the process.
  - `npm run dev -- --host` now prints that it serves the project's source
    to the network, and names `npm run build && npm run preview -- --host`
    for phones.
  - Tests: `tests/unit/devServe.test.ts` (the issue's `tools/..` request,
    folders, symlinks, encoded paths, 50 bad requests in a row, downloads
    dropped halfway, Pyodide files that can't be read, the warning).
  - Left: making preview the only documented way to host for other devices
    is the owner's call (`CLAUDE.md`). #234 (preview's `q=` regex) is next.
- 2026-12-10 (fix #234, share & policy lane): one crafted `Accept-Encoding`
  header can no longer stall `vite preview` for everyone. No milestone box
  was open in this lane that an agent can finish (A6 box 2 waits on the
  owner's "on open" vs "on tap" call; A7 waits on a walking brain) and no
  `sev:high` issue was open, so this fixes the oldest open `lane:core`
  security issue.
  - `parseQValue()` (`scripts/compressed-lib.ts`): RFC 9110's `qvalue`
    grammar (0 to 1, at most three decimals), space/tab trimmed by index
    walks, anything over 5 characters refused before the regex runs. The
    issue's 16 KB weight now costs ~0.01 ms instead of ~0.3 s. Weights the
    RFC doesn't allow (`.5`, `0.1234`) now count as "not acceptable", as
    other malformed weights already did; real browsers' headers pick the
    same encoding as before.
  - Tests: `tests/unit/compressed.test.ts` (qvalue cases, six 16 KB header
    shapes timed, and the issue's request over HTTP followed by a normal
    visitor).
- 2026-12-11 (fix #205, share & policy lane): a brain address that
  redirects gets the same answer for the sharer and every receiver. No
  milestone box was open in this lane that an agent can finish (A6 box 2
  waits on the owner's "on open" vs "on tap" call; A7 waits on a walking
  brain), no `sev:high` issue was open, and the `sev:medium` ones wait on the
  owner (#75, #174's Python half, #213), so this fixes the oldest open
  `lane:core` critic issue that an agent can finish without the owner.
  - One rule (`brainRedirect()`, `src/policy/fetch.ts`, pure): only Hugging
    Face may send a brain download on. "Give it a brain" now downloads the
    weights with it too (`downloadBrainAddress()`, `src/policy/attach.ts`);
    io.json never goes in a link and may still follow.
  - A refused redirect looks like a network error to the page, so the same
    address is asked once more with `redirect: "manual"` (never followed,
    nothing sent to where it points). The sharer sees "This address passes
    the brain file on from another address, so links can't include it…" at
    Add brain; receivers' Watch and Check say the website "tried to send us
    to a different address… Ask whoever shared the recipe for a new link"
    instead of "Check your connection".
  - Tests: `tests/unit/brainRedirect.test.ts`,
    `tests/e2e/brainRedirect.spec.ts` (phone, light and dark: attach,
    Watch, Check; axe), a step in `a11y.spec.ts`.
  - Left: a redirect sent without CORS headers still reads as a network
    failure (to sharer and receiver alike, as before; the browser hides it).
- 2026-12-11 (fix #30, share & policy lane): a part the physics engine
  won't build is refused in plain words. No milestone box was open in this
  lane that an agent can finish (A6 box 2 waits on the owner's "on open" vs
  "on tap" call; A7 waits on a walking brain), no `sev:high` issue was open,
  and no `lane:core` security issue an agent can finish was open, so this
  fixes the oldest open `lane:core` issue.
  - `partCompileProblem()` (`src/robot/compileError.ts`, pure) maps MuJoCo
    3.17.0's compile refusals (too small or light, zero size, two ends at one
    point, fromto on the wrong shape, repeated name, impossible inertia,
    negative density, wrong number of numbers) to one plain sentence, with a
    plain fallback. The gate (`dropTest`) and the card editor use it.
  - The engine's own words stay as an optional `details` on the refusal:
    `npm run ingredient -- check` prints them as "The physics engine said: …"
    and adds them to `--json`. The "Element …, line N" part is dropped (it
    points into the gate's test scene, not the maker's file).
  - The checker strips control characters from every line it prints, since
    a reason can quote a value from the file (an escape sequence in `pos=`
    reached the terminal before).
  - Tests: `tests/unit/compileError.test.ts`, `tests/e2e/plainPartErrors.spec.ts`
    (phone light and dark, desktop; axe).
  - Left: the browser shows no "Details" for the engine's words (UI is the
    experience lane's); robot-level builds (`main.ts`) still use
    `friendlyLoadError`, unreachable for a part that passed the gate.
- 2026-12-12 (fix #257, share & policy lane): a running program keeps real
  time when the browser's own drawing work starves messages. No milestone
  box was open in this lane that an agent can finish (A6 box 2 waits on the
  owner's "on open" vs "on tap" call; A7 waits on a walking brain), no
  `sev:high` issue was open, so this fixes the newest `sev:medium`
  `lane:core` issue that an agent can finish without the owner (#75, #174's
  Python half and #213 wait on the owner).
  - Cause: on a 2-CPU machine with SwiftShader, frames came every 33–50 ms,
    so `SimLoop`'s "drawing is slow" test (next frame > 50 ms) never fired,
    but a message posted after a drawn frame waited ~57 ms (the worker
    answered at once; the main thread was 95% busy in the browser's own
    work). A program got one control tick per frame: ~0.5× real time, alone
    or under load (reproduced here, not just in the full suite).
  - `src/app/loop.ts`: after each drawn frame the loop posts itself a
    message (`ChannelProbe`, a MessageChannel) and times the wait.
    `messagesStarved()`: over 20 ms and at least 75% of the frame, taking
    the shorter of the last two samples, counts as slow drawing, so the
    existing "skip drawing while held and behind, draw at least every
    250 ms" path applies. Physics stepping is unchanged (determinism).
  - Measured here: the three program real-time gates went from failing alone
    (0.52–0.74) to 9/9 passing, and 6/6 with a CPU hog alongside; drawn fps
    25 → 23.
  - Tests: `tests/unit/loop-message-delay.test.ts`.
  - Left: #80 (the product's real-time factor on a throttled phone) may
    improve too; not re-measured with the critic's 4× throttle.
