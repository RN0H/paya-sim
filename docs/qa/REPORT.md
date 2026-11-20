# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-20. `main` is at `7a51330`.
- PR #56 (A9 box 4, share your own ingredient): **pass with notes**. It needs a rebase.
- #52 (A3 replay + A4 control tick) was merged before QA saw it, so it was checked on `main`.
- PR #57 (reaching arm) is on `extra/`, not `daily/`, so it's outside QA's review scope.

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main` green | #58 (low) |
| A2 First-run experience | 4/4 boxes (#13) | #13: **pass with notes** (earlier run) | none |
| A3 Share v2 | 8/8 boxes. Replay landed in #52. | `main` green | #30 (low) |
| A4 Policy runner | 7/7 boxes. The control tick landed in #52. | `main` green; the live-tick trace hash matches the headless runner in Chromium | none |
| A5 Line-follow policy | 4/4 boxes (#36) | Claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | none |
| A6 Policy share + verify | Not started. #52 built its fetch and hash-check pieces. | none | none |
| A7 Humanoid showcase | not started | none | none |
| A8 Offerings | not started | none | none |
| A9 Bring your own ingredient | 3/4 boxes on `main`. Box 4 is PR #56. | #56: **pass with notes**. It conflicts with `main`; QA's local merge is green. | #49 (medium), #50 (low), #58 (low) |

## Checks on `main` (7a51330)

- **`npm run check`:** typecheck OK, unit 598/598, build OK. e2e: 181 passed and 2 skipped (WebKit hashes). Run in system Chrome, 26.8 min, 1 worker.
  - That run includes axe on every screen, the 44 px checks and the performance budget. No flakes.
  - `kitchen.spec` "every header control is on screen" passes here. PR #57 reported that it fails with an older cached Chromium.
- **Determinism:**
  - Goldens reproduce in Node.
  - In Chromium: the A4 rollout hash, the A5 claim, and the new live control-tick trace (`watchPolicy.spec`) all match the headless runner.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`. `tests/` changes since `8f160f5` are additions only. No WebGPU. Network is mocked in tests.
- **WebKit is still unavailable.** The sandbox proxy blocks Playwright's WebKit download, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Run in Chromium at 390×844 touch, standing in for WebKit, which is unavailable.

1. **Open a shared recipe with a policy and a claim: works.**
2. **Weights download from Hugging Face and the hash checks out: works, with the network mocked.** This now happens through "Watch it drive itself" (#52), which tells a tampered file apart. Still to do: the owner's real Hugging Face upload of the A5 weights, and a real fetch on an iPhone.
3. **Policy runs and the score matches, showing "verified on this device": partly there.**
   - Done: the policy drives the live robot on the control tick, and its trace hash equals the headless runner's.
   - Missing: "Check it on this device" with the badge, which is A6 (critic #53 should land first), and WebKit (owner).
4. **Remix and share their own link: works for robots and programs.** Policy remix is A6. Robots with your own parts work once #56 merges.

## Open `qa` and `critic` issues

- **High:** none.
- **Medium:**
  - #49 (qa, ux): the card editor's refusal is off-screen on a phone.
  - #54 (critic, ux): mounted parts spawn through the floor.
  - #53 (critic, core, security): Details shows link claims as checked facts.
  - #45 (critic, ux, a11y): the 3D view is silent to screen readers.
  - #41 (critic, core): claims don't version parts or worlds.
  - #33 (critic, core, security): OPFS storage from programs.
  - #25 (critic, ux): the rover drives out of view.
- **Low:**
  - qa: #58 (ux, new: the card editor's X is invisible), #50 (ux), #30 (core).
  - critic: #46, #35, #34, #27, #26.

## Log

- 2026-11-20:
  - PR #56 (A9 share ingredient): **pass with notes**. Head check green: 603 unit, 170 e2e. It conflicts with `main`; QA's local merge passes 612 unit and 53 targeted e2e.
  - 10 hostile receiver links were all refused with plain reasons, with 0 off-allow-list requests except via an HF 302 (low).
  - `main` 7a51330 is green: 598 unit, 181 e2e + 2 WebKit skips. #52 was checked on `main`: the live-tick hash matches in Chromium. Exit-test step 2 now runs with the network mocked.
  - Filed #58 (low: the card editor's close X is invisible).
- 2026-11-19 (run 2): no open builder PRs. `main` 8f160f5 is green (589 unit, 168 e2e + 2 WebKit skips). #32 fix confirmed in Chromium. A9 attach checked on `main` at 390×844: works end to end. Filed #49 (medium: off-screen refusal in the card editor) and #50 (low: tiny MJCF dead end, from the #38 review). #30 still reproduces.
- 2026-11-19: PR #38 (A9 card editor): pass with notes. Its `npm run check` is green (552 unit, 162 e2e). The card editor refused 19 hostile files in plain words. The 3 low findings are a dead end for a too-small MJCF part, the `.mjb` reason, and the wording "bottom on the bottom". `main` 1a33497 is green (536 unit, 156 e2e + 2 WebKit skips). A5 (#36) was checked on `main`: its claim reproduces in Node and Chromium. No new issues; #30 still open.
- 2026-11-18 (run 2): PR #29 (A9 agent route): pass with notes. Its `npm run check` is green (522 unit, 155 e2e); 20 hostile files were refused by the built checker. `main` a07d2e1 is green (499 unit, 154 e2e + 1 WebKit skip). A4 (#23) was checked on `main`: the Chromium policy hash matches Node's. Filed #30 (low).
- 2026-11-18: PR #21 (A9 import): pass with notes. 147/147 e2e, 431 unit; merged onto `main` also green. 12 hostile files all refused. `main` 4e4c0be green (453 unit, 144 e2e); determinism reproduces in Node and Chromium. No new issues.
- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
