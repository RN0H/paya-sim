# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-27 (run 3). `main` is at `257c8c0`. #122 (A7 part 3: the ONNX input normaliser and `npm run policy-check`) was merged without a QA review, so it was checked on `main`.
- **PR #125 (fix #49, card editor weight warning): pass with notes.** At its head:
  - Unit 807/807. e2e: 287 passed and 2 failed, both the #116 axe flake (they passed on rerun).
  - #49's repro is gone: the weight warns before Add, and the refusal shows in view, above Add.
  - One low note: at 360×640, a two-part refusal makes the sticky footer 145 px tall, and it covers the units select it tells you to change.
- **`main` 257c8c0 is fully green:** unit 806/806; e2e 288 passed, 3 skipped (WebKit), including the real-time gates.
- **#122 on `main`:** `npm run policy-check` refused 8 hostile files in plain words, with exit 1:
  - a pickle, and pickle bytes named `.onnx`;
  - a bit-flipped ONNX, a truncated one and an empty one;
  - a 70 MB file, a `.mjb` file, and `/dev/zero`.

  It also refused a `Sub` after a layer, with a plain reason. The normalised fixture fits, and the worker's output equals Node's bit for bit in Chromium.
- **No new issues.** The #116 flake hit a second spec, `brainLeads.spec:168` (evidence on #116).
- **No `sev:high` issues are open.**

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on every screen, including the new 360×640 and walkway steps. One flake remains (#116). | #58 (low), #116 (medium) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run); the tour is green on `main` | none |
| A3 Share v2 | 8/8 boxes | `main` green | #30 (low) |
| A4 Policy runner | 7/7 boxes | `main` green; goldens reproduce in Node and Chromium | none |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | none |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | `main` green | #92 (low); critic #104, #64, #69, #53, #61, #60 |
| A7 Humanoid showcase | 0/4 boxes. Parts 1 (#103), 2 (#114, the walkway) and 3 (#122, the ONNX normaliser and `policy-check`) are merged. | #122 checked on `main`: green, and `policy-check` refuses hostile files. The humanoid and its policy wait on the owner's pick (#122, owner step 1). | #117 (low); critic #75 |
| A8 Offerings | 2/4 boxes. The rover policy entry waits for the owner's upload; the humanoid entry waits for A7. | `offerings.spec` green on `main` | none |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green. PR #125 (fixes #49): **pass with notes**. | #49 (medium; fix in #125), #50 (low), #58 (low) |

Outside the milestones:
- #125 (fix #49) is open, with **pass with notes**.
- Critic #123 is new: two scene-picker entries are dead ends.

## Checks on `main` (257c8c0)

- `npm run check` with system Chrome on 2 CPUs.
  - Typecheck and build are OK. Unit is 806/806.
  - e2e: 288 passed, 3 skipped (WebKit), 0 failed, in 26.5 min. That includes the real-time gates and every axe step.
- **Determinism:**
  - The goldens reproduce in Node (unit).
  - In Chromium, the line and walkway claims say "Verified".
  - The normalised ONNX brain's worker output equals Node's bit for bit (`onnxInputScaling.spec`).
- **Ground rules:**
  - `@mujoco/mujoco` is exactly `3.17.0`.
  - There's no WebGPU.
  - The new specs make no network calls.
  - #122 changed `tests/` by additions only.
- **WebKit is still unavailable.** The sandbox blocks Playwright's browser download, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Unchanged. It runs in Chromium at 390×844 touch, standing in for WebKit, with the Hugging Face fetch mocked from the fixture.

1. **Open a shared recipe with a policy and a claim: works.**
2. **Weights download and the hash checks out: works, with the network mocked.**
3. **Policy runs, the score matches, "verified on this device": works.** Critic #64 and #104 are rough edges.
4. **Remix and share their own link: works.**

Still blocking, all **(owner)** steps:
- the real Hugging Face upload of the A5 brain;
- A6 box 2, a decision;
- the same flow on the owner's iPhone, in Safari.

## Open `qa` and `critic` issues

- **High:** none.
- **Medium:**
  - qa: #116 (core), #49 (ux; fix in #125).
  - critic: #84 (core, security), #75 (core), #69 (core, security), #64 (core), #54 (ux), #53 (core, security), #41 (core).
- **Low:**
  - qa: #117 (core), #118 (ux), #119 (ux), #92 (core), #58 (ux), #50 (ux), #30 (core).
  - critic: #123 (ux, new), #104, #85, #80, #70, #61, #60 (core; #104, #85, #70 and #60 are security), plus #46, #35, #34, #27, #26.
- No issues were closed since the last run.

## Log

- 2026-11-27 (run 3):
  - PR #125 (fix #49): **pass with notes**. Unit 807; e2e 287 passed, 2 failed (the #116 flake; both passed on rerun). 1 low note: at 360×640 the sticky refusal covers the units select.
  - #122 was checked on `main`: `policy-check` refused 8 hostile files.
  - `main` 257c8c0 is fully green: unit 806; e2e 288 passed + 3 WebKit skips.
  - No new issues. Added evidence to #116.
- 2026-11-26/27 (run 2):
  - PR #114 (A7 walkway): **pass with notes**.
  - PR #115 (fix #109): **pass with notes**.
  - Both merged during the run. `main` 9776e67: unit 790; e2e 284 passed, 3 failed (2 real-time gates, #80; 1 axe flake).
  - Filed #116 (medium), #117, #118 and #119 (low). Added evidence on #104.
- 2026-11-26:
  - No open builder PRs.
  - `main` df62dee (#103, #106 and #111 merged): unit 765; e2e 263 passed, 1 real-time gate failed (#80, container).
  - #45 was confirmed fixed on `main` at 390×844 and 360×640. No new issues; the #106 notes are now tracked as critic #109.
- 2026-11-25 (run 2):
  - PR #106 (fix #100, Blocks on a phone): **pass with notes**. Unit 735; e2e 252 passed. It meets all of #100 at 390×844. 2 medium notes: on short phones the pad and hint cover the top bar, and at 360 px the zoom control covers "0.5".
  - PR #103 (A7 part 1, steering and gait-clock inputs): **pass with notes**. Unit 748; e2e 255 passed. The `fsincos2pi` bits match in Node and Chromium. 2 low notes.
  - `main` f00768f (#101 merged): unit 735; e2e 248 passed. 1 real-time gate failed and 1 passed on retry; both fail on and off on this container (evidence on #80).
  - No new issues; #79 closed by #101's merge.
- 2026-11-25:
  - PR #101 (fix #79): **pass with notes**. Unit 726; e2e 247 passed, 1 flaky axe failure that passed 3 of 3 reruns.
  - `main` 6736cc0 is fully green: unit 729; e2e 242 passed + 2 WebKit skips, including the real-time gates.
  - #95 confirmed fixed (evidence on the issue). No new QA issues.
- 2026-11-24 (run 2):
  - No open builder PRs. #94 (fix #89) merged unreviewed by QA, so it was checked on `main` a84af33.
  - Unit 720; e2e 238 passed + 2 WebKit skips; 2 "program keeps real time" gates fail on this container (same cause as #80).
  - #89 confirmed fixed at 390×844 (evidence on the issue). No new QA issues; critic #95 (high) is open.
- 2026-11-24:
  - No open builder PRs. #88 (A6 box 5) and #91 (fix #78) merged unreviewed by QA, so they were checked on `main` 55f84da.
  - Unit 711; e2e 234 passed + 2 WebKit skips; 3 "program keeps real time" gates fail on this container, at the old `main` too (evidence on #80).
  - #78 confirmed fixed. #89 (high) reproduces. Filed #92 (low).
- 2026-11-21 (run 2):
  - No open builder PRs. #82 and #77 merged; `main` eb4bd22 is green: 698 unit, 228 e2e + 2 WebKit skips; one a11y desktop timeout passed on two clean reruns (~10 % headroom).
  - Merge resolution checked at 390×844: own-brain hint shows correctly. #65 confirmed fixed (closed by #82). No new issues.
- 2026-11-21:
  - PR #77 (A6 box 1, attach a brain): **pass with notes**. 696 unit, 224 e2e. Two low notes: the trailing-dot HF host, and an oversized io.json reported as missing.
  - PR #82 (fix #65, phone hint): **pass with notes**. 675 unit, 225 e2e; the #65 repro is fixed. Low note: the hint floats above an open builder sheet.
  - The two PRs conflict with each other in `src/main.ts`.
  - `main` 5f9f025 has no code change since the last run: unit and targeted e2e are green. No new issues.
- 2026-11-20 (run 3):
  - No open builder PRs. `main` 6e7336e is green: 675 unit, 220 e2e + 2 WebKit skips.
  - #72 (A6 box 4) and #73 (#25 follow camera) were checked on `main` at 390×844 touch. Commented on #69: its user-facing repro is fixed, and the fingerprint gap remains. No new issues.
- 2026-11-20 (run 2):
  - No open builder PRs. `main` 68bc798 is green: 661 unit, 214 e2e + 2 WebKit skips.
  - A6, A8, A9 box 4 and the Reaching arm were checked on `main`. The exit test now runs end to end in Chromium with the network mocked.
  - Commented on #53 (partly fixed: the license text and the robot name can still say "checked" or "verified") and #61 (formatting fixed). No new issues.
- 2026-11-20:
  - PR #56 (A9 share ingredient): **pass with notes**. Head check green: 603 unit, 170 e2e. It conflicts with `main`; QA's local merge passes 612 unit and 53 targeted e2e.
  - 10 hostile receiver links were all refused with plain reasons, with 0 off-allow-list requests except via an HF 302 (low).
  - `main` 7a51330 is green: 598 unit, 181 e2e + 2 WebKit skips. #52 was checked on `main`: the live-tick hash matches in Chromium. Exit-test step 2 now runs with the network mocked.
  - Filed #58 (low: the card editor's close X is invisible).
- 2026-11-19 (run 2): no open builder PRs. `main` 8f160f5 is green (589 unit, 168 e2e + 2 WebKit skips). #32 fix confirmed in Chromium. A9 attach checked on `main` at 390×844: works end to end. Filed #49 (medium: off-screen refusal in the card editor) and #50 (low: tiny MJCF dead end, from the #38 review). #30 still reproduces.
- 2026-11-19: PR #38 (A9 card editor): pass with notes. Its `npm run check` is green (552 unit, 162 e2e). The card editor refused 19 hostile files in plain words. The 3 low findings are a dead end for a too-small MJCF part, the `.mjb` reason, and the wording "bottom on the bottom". `main` 1a33497 is green (536 unit, 156 e2e + 2 WebKit skips). A5 (#36) was checked on `main`: its claim reproduces in Node and Chromium. No new issues; #30 still open.
