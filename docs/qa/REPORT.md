# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-19 (run 2). `main` at `8f160f5`. No open builder PRs. #43 (fix #32) and #48 (A9 attach) were merged before QA saw them, so they were checked on `main`.

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main` green | none |
| A2 First-run experience | 4/4 boxes (#13) | #13: **pass with notes** (earlier run) | none |
| A3 Share v2 | 7/8 boxes. Open: replay before run (waits on A6) | `main` green | #30 (low, still reproduces) |
| A4 Policy runner | 6/7 boxes (#23). Open: policies on the control tick | `main` green; Chromium hash matches Node | none |
| A5 Line-follow policy | 4/4 boxes (#36) | `--check` reproduces in Node (score 12.25975, trace `80a9132d…`); Chromium matches. Hugging Face upload is an **(owner)** step | none |
| A6 Policy share + verify | not started. #32, the blocker, is fixed (#43) | none | none |
| A7 Humanoid showcase | not started | none | none |
| A8 Offerings | not started | none | none |
| A9 Bring your own ingredient | 3/4 boxes (#21, #29, #38, #48). Open: box 4, sharing an ingredient | Checked on `main`: STL → card → put on rover → drive → reload works on a phone, and "Share the ingredient first" shows. The remaining acceptance (fixture at a Hugging Face path, tampered file refused) is box 4 | #49 (medium), #50 (low) |

## Checks on `main` (8f160f5)

- **`npm run check`:** typecheck OK, unit 589/589, build OK. e2e: 168 passed and 2 skipped (the WebKit hashes) in Playwright's Chromium, 25.7 min, 1 worker. That includes axe on every screen (phone + desktop, light + dark), the 44 px checks and the performance budget. No flakes.
- **Determinism:** goldens reproduce in Node (unit suite). The A5 claim reproduces exactly in Node (`train-line-policy.mjs --check`) and in Chromium (`linePolicy.spec`); the A4 rollout hash and share goldens match in Chromium.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`; `tests/` changes since `1a33497` are additions only; no WebGPU; new tests route off-origin requests locally.
- **#32 (critic, high) confirmed fixed** in Chromium: the CSP and sandboxed worker frame block all three import routes in JS and Python. Owner check on iPhone: programs still start (the frame fails closed if Safari ignores its policy).
- **WebKit is still unavailable.** The sandbox proxy blocks Playwright's WebKit download, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

The stand-in is Chromium at 390×844 touch, because WebKit is unavailable. No change since the last run.

1. **Open a shared recipe with a policy and a claim: works** (`shareV2.spec`, phone).
2. **Weights download from Hugging Face, hash checks out: blocked** on A6 (now unblocked by the #32 fix) and on the owner's Hugging Face upload of the A5 weights.
3. **Policy runs, score matches, "verified on this device": partly there.** The A5 claim reproduces in Chromium through test hooks only. Missing: the in-app run and badge (A6), A4's control-tick box, WebKit (owner).
4. **Remix and share their own link: works for robots and programs.** Not yet for policies, or for robots with your own ingredients (A9 box 4).

## Open `qa` and `critic` issues

- **High:** none. #32 was closed by #43 and confirmed here.
- **Medium:**
  - #49 (qa, ux): card editor's refusal is shown off-screen on a phone; Add seems to do nothing.
  - #45 (critic, ux, a11y): 3D view is silent to screen readers.
  - #41 (critic, core): claims don't version parts or worlds.
  - #33 (critic, core, security): OPFS storage from programs.
  - #25 (critic, ux): on a phone, the rover drives out of view.
- **Low:** #50 (qa, ux) tiny MJCF dead end; #30 (qa, core) raw MuJoCo error; #46, #35, #34, #27, #26 (critic).

## Log

- 2026-11-19 (run 2): no open builder PRs. `main` 8f160f5 is green (589 unit, 168 e2e + 2 WebKit skips). #32 fix confirmed in Chromium. A9 attach checked on `main` at 390×844: works end to end. Filed #49 (medium: off-screen refusal in the card editor) and #50 (low: tiny MJCF dead end, from the #38 review). #30 still reproduces.
- 2026-11-19: PR #38 (A9 card editor): pass with notes. Its `npm run check` is green (552 unit, 162 e2e). The card editor refused 19 hostile files in plain words. The 3 low findings are a dead end for a too-small MJCF part, the `.mjb` reason, and the wording "bottom on the bottom". `main` 1a33497 is green (536 unit, 156 e2e + 2 WebKit skips). A5 (#36) was checked on `main`: its claim reproduces in Node and Chromium. No new issues; #30 still open.
- 2026-11-18 (run 2): PR #29 (A9 agent route): pass with notes. Its `npm run check` is green (522 unit, 155 e2e); 20 hostile files were refused by the built checker. `main` a07d2e1 is green (499 unit, 154 e2e + 1 WebKit skip). A4 (#23) was checked on `main`: the Chromium policy hash matches Node's. Filed #30 (low).
- 2026-11-18: PR #21 (A9 import): pass with notes. 147/147 e2e, 431 unit; merged onto `main` also green. 12 hostile files all refused. `main` 4e4c0be green (453 unit, 144 e2e); determinism reproduces in Node and Chromium. No new issues.
- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
