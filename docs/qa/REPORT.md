# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-21. `main` is at `5f9f025`. Since the last run (`6e7336e`), only the QA and critic reports changed; there is no app-code change.
- Two open builder PRs were reviewed, and both got **pass with notes**:
  - #77: A6 box 1, give your robot a brain by address or from files;
  - #82: fixes critic #65, phones show the hint.
- The two PRs conflict with each other in `src/main.ts` (the hint text) and in `MILESTONES.md`. Whichever merges second needs a rebase.
- **`main` is green.** No new issues.

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main` green. PR #82 (fix for critic #65, the phone hint): **pass with notes**. The hint shows at 390×844 for drive and reach scenes, never overlaps the pad, Find my robot or Lift, and steps aside after the first touch. Earlier run: the #25 follow camera was checked at 390×844 touch: driving in a circle for 20 s, the rover stayed on screen. A one-finger orbit keeps following. A two-finger pan shows "Find my robot" (44 px tall), and tapping it re-frames the rover. | #58 (low) |
| A2 First-run experience | 4/4 boxes (#13) | #13: **pass with notes** (earlier run) | none |
| A3 Share v2 | 8/8 boxes | `main` green | #30 (low) |
| A4 Policy runner | 7/7 boxes | `main` green | none |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | none |
| A6 Policy share + verify | 3/6 boxes on `main` ("Check it on this device", remix keeps the brain (#72), and Details split); box 1 in PR #77 | PR #77 (box 1): **pass with notes**. Hugging Face at a fixed commit, any https address, and local files all work. 20+ hostile addresses and downloads were refused in plain words. Notes (low): a `huggingface.co.` host skips the fixed-version rule, and an oversized io.json is called "missing". `main` green. #72 at 390×844: changing the chassis hides Watch, and a polite live region says why. Changing it back offers Watch again, and the brain then drives with the rover in view. A link whose brain was made for another body, or a robot carrying a part, is marked "made for a different body" and the brain is never fetched. Note: the bar still shows the sharer's lap time next to that mark. The check gives "verified" in 2.0 s at 390×844, and a tampered file, a changed claim, an older engine, a pickle address and a cancel each give their honest outcome. The acceptance e2e doesn't yet cover remix → share → reopen; QA ran it by hand and it works. | none (critic #64, #53, #61, #60) |
| A7 Humanoid showcase | not started | none | none |
| A8 Offerings | 2/4 boxes (#67). The rover policy entry is a hidden draft until the owner's Hugging Face upload; the humanoid entry waits for A7. | `main` green. On a phone, the gallery and each of its 4 shown entries opened with no console errors, and Back returns to the gallery. Each whole card is a ≥ 44 px tap target. Bad links next to `?offerings` show the broken-link message. | none |
| A9 Bring your own ingredient | 4/4 boxes (#56 merged) | `main` green | #49 (medium), #50 (low), #58 (low) |

## Checks on `main` (5f9f025)

- **App code is identical to `6e7336e`**, which QA ran in full last run: unit 675/675, e2e 220 passed + 2 skipped.
- **This run:**
  - Typecheck and build OK; unit 675/675.
  - Targeted e2e in system Chrome (policy, line policy, check on device, the exit-test flow, smoke and the performance budget): 19 passed, 2 skipped (WebKit hashes). No flakes.
- **PR heads:** the full e2e suite also ran on both: #77 224 passed in 30.4 min, and #82 225 passed in 30.2 min. Both include axe on every screen and the performance budget.
- **Determinism:** goldens reproduce in Node. In Chromium, the A4 rollout hash, the A5 claim and the A6 on-device check match the headless runner.
- **Ground rules:**
  - `@mujoco/mujoco` is exactly `3.17.0` on `main` and on both PRs.
  - No WebGPU. Network is mocked in tests.
  - Neither PR changes an existing test beyond adding steps and a comment.
- **WebKit is still unavailable.** The sandbox proxy blocks Playwright's WebKit download, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Run in Chromium at 390×844 touch, standing in for WebKit, which is unavailable. Re-run at `5f9f025` (`policyRemix.spec.ts`) with the same result. `policyRemix.spec.ts` (#72) now covers the full acceptance flow: open → replay → check → verified → remix → share → reopen in a fresh page. The Hugging Face fetch is mocked from the fixture.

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
  - critic: #79 (ux), #78 (ux), #75 (core), #69 (core, security), #65 (ux; fix in PR #82), #64 (core), #54 (ux), #53 (core, security), #45 (ux, a11y), #41 (core).
- **Low:**
  - qa: #58 (ux), #50 (ux), #30 (core).
  - critic: #80 (core), #70 (core, security), #61 (core), #60 (core, security), #46, #35, #34, #27, #26.
- New since the last run (critic): #75, #78, #79, #80. Closed since the last run: none.

## Log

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
- 2026-11-18 (run 2): PR #29 (A9 agent route): pass with notes. Its `npm run check` is green (522 unit, 155 e2e); 20 hostile files were refused by the built checker. `main` a07d2e1 is green (499 unit, 154 e2e + 1 WebKit skip). A4 (#23) was checked on `main`: the Chromium policy hash matches Node's. Filed #30 (low).
- 2026-11-18: PR #21 (A9 import): pass with notes. 147/147 e2e, 431 unit; merged onto `main` also green. 12 hostile files all refused. `main` 4e4c0be green (453 unit, 144 e2e); determinism reproduces in Node and Chromium. No new issues.
- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
