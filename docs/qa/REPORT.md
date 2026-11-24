# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-24. `main` is at `55f84da`: #88 (A6 box 5, time your own brain's laps) and #91 (fix #78, the maze program) merged. Both merged before QA could review them, so this run checked them on `main`.
- No open builder PRs.
- **`main`: unit and every feature e2e pass; 3 real-time gates fail on this machine.** Unit 711/711; e2e 234 passed, 2 skipped (WebKit), 3 failed. The 3 failures are the "a running program keeps real time" gates (code, blocks, python), with a median real-time factor of 0.49–0.64 against a minimum of 0.8. They fail the same way at `eb4bd22` (the last green `main`), each run alone with one worker, so they're **not a regression**: this container is slower, and it's the same cause as critic #80 (evidence added there). The performance budget passes.
- #78 is confirmed fixed: the maze program escapes in 22.1 s at 390×844. Critic #89 (`sev:high`) still reproduces on the exit-test path (evidence added). Filed #92 (low).

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on phone and desktop, light and dark, including the new timing screens. Every visible control on a phone is ≥ 44 px. | #58 (low) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run) | none |
| A3 Share v2 | 8/8 boxes | `main` green; the engine-version e2e cases pass | #30 (low) |
| A4 Policy runner | 7/7 boxes | `main` green; goldens reproduce in Node and Chromium | none |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | none |
| A6 Policy share + verify | 5/6 boxes. Box 5 (custom brains) is done via #88. Left: box 2, which is the owner's "on open" vs "on tap" decision. | #88 checked on `main` at 390×844 touch: Time its laps gives "12.26 s … measured on this device" (the A5 claim, exactly) in 1.3 s. The link from it verifies in a fresh page. A world or body change drops the claim. Keyboard: Tab reaches Time its laps, Enter times it, and focus stays put. No console errors, no overflow, no targets under 44 px. Note #92 (low): with a part on, the panel says "Time it again" but there's no button. The exit-test e2e (`policyRemix`, `checkOnDevice`, `ownClaim`) passes. | #92 (low); critic #89 (high), #64, #69, #53, #61, #60 |
| A7 Humanoid showcase | not started (blocked by critic #75) | none | none |
| A8 Offerings | 2/4 boxes. The rover policy entry waits for the owner's Hugging Face upload; the humanoid entry waits for A7. | #91 checked: the maze entry's program escapes (22.1 s) on a phone. Its card says what it does. All Offerings e2e and axe tests pass. | critic #79 |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green | #49 (medium), #50 (low), #58 (low) |

## Checks on `main` (55f84da)

- `npm run check` with system Chrome (2 CPUs): typecheck and build OK; unit 711/711; e2e 234 passed, 2 skipped (WebKit hashes), 3 failed, in 21.5 min.
  - The failures: `code.spec.ts:113`, `blocks.spec.ts:128` and `python.spec.ts:109` (real time while a program drives). The samples swing between about 0.5 and 1.05. Rerun alone with one worker on `55f84da`, all 3 fail; on `eb4bd22`, 2 of 3 fail. The cause is this machine plus critic #80, not this week's merges. Owner: please confirm these pass on the laptop.
  - The a11y every-screen specs took 1.2 min on desktop (the budget is 180 s), so there's more headroom than last run.
- **Determinism:** goldens reproduce in Node (unit). In Chromium, the A4 rollout hash, the A5 claim, the A6 check and the A6 box 5 timing (12.26 s, equal to `claim.json`) all match.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`. No WebGPU. The network is mocked in the new tests. Since `eb4bd22`, `tests/` only gained tests and audit steps: one a11y comment line was reworded and duplicate imports were merged in `offerings.test.ts`.
- **WebKit is still unavailable.** The sandbox blocks Playwright's WebKit download, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Run in Chromium at 390×844 touch, standing in for WebKit (unavailable), with the Hugging Face fetch mocked from the fixture. The shared-brain flow (`policyRemix`) and the own-brain flow (`ownClaim`: time → share → fresh page → verified) both pass.

1. **Open a shared recipe with a policy and a claim: works**, but the first thing it offers is wrong (critic #89, high). On an own-brain link, the primary button is "Run its program", which runs starter code and goes "Off the track!" at 5.4 s, under the lap-time claim.
2. **Weights download and the hash checks out: works, with the network mocked.**
3. **Policy runs, the score matches, "verified on this device": works** (critic #64 rough edges remain).
4. **Remix and share their own link: works.** It now also works for a person's own brain (A6 box 5).

Still blocking: #89, the real Hugging Face upload of the A5 brain, A6 box 2 (owner decision), and the same flow on the owner's iPhone (all **(owner)** except #89).

## Open `qa` and `critic` issues

- **High:** critic #89 (core).
- **Medium:**
  - qa: #49 (ux).
  - critic: #84 (core, security), #79 (ux), #75 (core), #69 (core, security), #64 (core), #54 (ux), #53 (core, security), #45 (ux, a11y), #41 (core).
- **Low:**
  - qa: #92 (core, new), #58 (ux), #50 (ux), #30 (core).
  - critic: #85 (core, security), #80 (core), #70 (core, security), #61 (core), #60 (core, security), #46, #35, #34, #27, #26.
- New since the last run: #89 (critic), #92 (qa). Closed since the last run: #78 (fix confirmed).

## Log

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
- 2026-11-18 (run 2): PR #29 (A9 agent route): pass with notes. Its `npm run check` is green (522 unit, 155 e2e); 20 hostile files were refused by the built checker. `main` a07d2e1 is green (499 unit, 154 e2e + 1 WebKit skip). A4 (#23) was checked on `main`: the Chromium policy hash matches Node's. Filed #30 (low).
- 2026-11-18: PR #21 (A9 import): pass with notes. 147/147 e2e, 431 unit; merged onto `main` also green. 12 hostile files all refused. `main` 4e4c0be green (453 unit, 144 e2e); determinism reproduces in Node and Chromium. No new issues.
- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
