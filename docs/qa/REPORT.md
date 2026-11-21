# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-20 (run 3). `main` is at `6e7336e`.
- There were no open `daily/` PRs. Two PRs merged before QA saw them: A6 box 4, remix keeps the brain (#72), and the follow camera with "Find my robot" (#73, fixes #25). Both were checked on `main`.
- **`main` is green.** No new bugs were found. The user-facing repro of critic #69 no longer reproduces; see the comment on #69.

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main` green. The #25 follow camera was checked at 390×844 touch: driving in a circle for 20 s, the rover stayed on screen. A one-finger orbit keeps following. A two-finger pan shows "Find my robot" (44 px tall), and tapping it re-frames the rover. | #58 (low) |
| A2 First-run experience | 4/4 boxes (#13) | #13: **pass with notes** (earlier run) | none |
| A3 Share v2 | 8/8 boxes | `main` green | #30 (low) |
| A4 Policy runner | 7/7 boxes | `main` green | none |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | none |
| A6 Policy share + verify | 3/6 boxes ("Check it on this device", remix keeps the brain (#72), and Details split) | `main` green. #72 at 390×844: changing the chassis hides Watch, and a polite live region says why. Changing it back offers Watch again, and the brain then drives with the rover in view. A link whose brain was made for another body, or a robot carrying a part, is marked "made for a different body" and the brain is never fetched. Note: the bar still shows the sharer's lap time next to that mark. The check gives "verified" in 2.0 s at 390×844, and a tampered file, a changed claim, an older engine, a pickle address and a cancel each give their honest outcome. The acceptance e2e doesn't yet cover remix → share → reopen; QA ran it by hand and it works. | none (critic #64, #53, #61, #60) |
| A7 Humanoid showcase | not started | none | none |
| A8 Offerings | 2/4 boxes (#67). The rover policy entry is a hidden draft until the owner's Hugging Face upload; the humanoid entry waits for A7. | `main` green. On a phone, the gallery and each of its 4 shown entries opened with no console errors, and Back returns to the gallery. Each whole card is a ≥ 44 px tap target. Bad links next to `?offerings` show the broken-link message. | none |
| A9 Bring your own ingredient | 4/4 boxes (#56 merged) | `main` green | #49 (medium), #50 (low), #58 (low) |

## Checks on `main` (6e7336e)

- **`npm run check`:** typecheck OK, unit 675/675, build OK. e2e: 220 passed and 2 skipped (WebKit hashes). Run in system Chrome, 33.6 min, 1 worker.
  - That run includes axe on every screen (phone and desktop, light and dark, now including "Find my robot" and both "different body" states), the 44 px checks and the performance budget. No flakes.
- **Determinism:** goldens reproduce in Node. In Chromium, the A4 rollout hash, the A5 claim, the live control-tick trace and the A6 on-device check all match the headless runner.
- **Ground rules:**
  - `@mujoco/mujoco` is exactly `3.17.0`.
  - No WebGPU in `src/`. Network is mocked in tests.
  - `tests/` changes since `68bc798` are additions, plus one rewritten case in `watchPolicy.spec.ts` (`863e31d`). It came in its own "Test changes" commit. It asserts stronger behaviour: the brain is marked, Watch and Check are not offered, and nothing is fetched. The runner's own `OTHER_BODY` refusal is still covered in `tests/unit/livePolicy.test.ts`.
- **WebKit is still unavailable.** The sandbox proxy blocks Playwright's WebKit download (`cdn.playwright.dev` and `playwright.download.prss.microsoft.com` both return 403), so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Run in Chromium at 390×844 touch, standing in for WebKit, which is unavailable. Re-run at `6e7336e` with the same result. `policyRemix.spec.ts` (#72) now covers the full acceptance flow: open → replay → check → verified → remix → share → reopen in a fresh page. The Hugging Face fetch is mocked from the fixture.

1. **Open a shared recipe with a policy and a claim: works.** The claim reads in plain words.
2. **Weights download and the hash checks out: works, with the network mocked.** Only the one brain file is fetched, after a tap.
3. **Policy runs, the score matches, and the page says "verified on this device": works.** It takes 2.0 s for 8 runs.
   - Rough edges (critic #64, still open): after "verified" the lap time leaves the bar, and the hint and Details still say "not checked on this device yet".
4. **Remix and share their own link: works.** The shared link keeps the brain address, its fingerprint and the claim. Reopened in a fresh browser, it verifies again.

Still blocking: the real Hugging Face upload of the A5 brain, and the same flow on the owner's iPhone (both **(owner)**).

## Open `qa` and `critic` issues

- **High:** none.
- **Medium:**
  - qa: #49 (ux).
  - critic: #69 (core, security; user-facing repro fixed, see the QA comment), #65 (ux), #64 (core), #54 (ux), #53 (core, security; partly fixed), #45 (ux, a11y), #41 (core).
- **Low:**
  - qa: #58 (ux), #50 (ux), #30 (core).
  - critic: #70 (core, security), #61 (core), #60 (core, security), #46, #35, #34, #27, #26.
- Closed since the last run: #25 (follow camera, #73), confirmed on `main`.

## Log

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
- 2026-11-18 (run 2): PR #29 (A9 agent route): pass with notes. Its `npm run check` is green (522 unit, 155 e2e); 20 hostile files were refused by the built checker. `main` a07d2e1 is green (499 unit, 154 e2e + 1 WebKit skip). A4 (#23) was checked on `main`: the Chromium policy hash matches Node's. Filed #30 (low).
- 2026-11-18: PR #21 (A9 import): pass with notes. 147/147 e2e, 431 unit; merged onto `main` also green. 12 hostile files all refused. `main` 4e4c0be green (453 unit, 144 e2e); determinism reproduces in Node and Chromium. No new issues.
- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
