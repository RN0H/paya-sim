# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-24 (run 2). `main` is at `a84af33`. #94 (the fix for critic #89: a shared brain leads its link) merged before QA could review it, so this run checked it on `main`.
- No open builder PRs.
- **`main`: unit and every feature e2e pass. 2 real-time gates fail on this machine.** Unit 720/720. e2e: 238 passed, 2 skipped (WebKit), 2 failed. The failures are the "a running program keeps real time" gates for code and blocks, with medians of 0.56 and 0.72 against a minimum of 0.8. The Python gate passed this time. This is the same machine-speed cause as last run and critic #80, not a regression. The performance budget passes.
- #89 is confirmed fixed and closed: on a timed-brain link, "Check it on this device" leads, and there's no starter "Run its program". New `sev:high` on the exit-test path: critic #95 (a link can repeat one lucky seed and still get "Verified").

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on phone and desktop, light and dark, including the new timing screens. Every visible control on a phone is ≥ 44 px. | #58 (low) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run) | none |
| A3 Share v2 | 8/8 boxes | `main` green; the engine-version e2e cases pass | #30 (low) |
| A4 Policy runner | 7/7 boxes | `main` green; goldens reproduce in Node and Chromium | none |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | none |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | #94 (fix #89) checked on `main` at 390×844 touch. An own-brain link leads with **Check it on this device**; Watch is secondary, and there's no Run button for the starter. Check gives verified. Watch drives the lap with no "Off the track". Once the code is edited, "Run its program instead" is added as a secondary button. All targets are 44 px, with no overflow and no console errors. `brainLeads.spec` (with axe) passes. | #92 (low); critic #95 (high), #64, #69, #53, #61, #60 |
| A7 Humanoid showcase | not started (blocked by critic #75) | none | none |
| A8 Offerings | 2/4 boxes. The rover policy entry waits for the owner's Hugging Face upload; the humanoid entry waits for A7. | #91 checked: the maze entry's program escapes (22.1 s) on a phone. Its card says what it does. All Offerings e2e and axe tests pass. | critic #79 |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green | #49 (medium), #50 (low), #58 (low) |

## Checks on `main` (a84af33)

- `npm run check` ran with system Chrome on 2 CPUs. Typecheck and build are OK. Unit is 720/720. e2e: 238 passed, 2 skipped (WebKit hashes), 2 failed, in 22.9 min.
  - The 2 failures are `code.spec.ts:113` and `blocks.spec.ts:128`: real time while a program drives (samples 0.54–1.05). Same cause as last run. Owner: please confirm these pass on the laptop.
- **Determinism:** the goldens reproduce in Node (unit). In Chromium, a link from a brain timed on the device (12.26 s, equal to `claim.json`) verifies in a fresh page.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`. There's no WebGPU. The new tests mock the network. Since `55f84da`, `tests/` only gained tests (`brainLeads.spec.ts`, `starters.test.ts`).
- **WebKit is still unavailable.** The sandbox blocks Playwright's browser download (`cdn.playwright.dev` returns 403), so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Run in Chromium at 390×844 touch, standing in for WebKit (unavailable), with the Hugging Face fetch mocked from the fixture. The shared-brain flow (`policyRemix`) and the own-brain flow (`ownClaim`: time → share → fresh page → verified) both pass.

1. **Open a shared recipe with a policy and a claim: works.** The brain now leads (#89 fixed): the first button is "Check it on this device".
2. **Weights download and the hash checks out: works, with the network mocked.**
3. **Policy runs, the score matches, "verified on this device": works.** Two problems remain:
   - The rough edges from critic #64: after "verified", the hint still says "not checked on this device yet".
   - **Critic #95 (high):** a sharer can pick the seeds, so a link that repeats one lucky seed still gets "Verified".
4. **Remix and share their own link: works.** It now also works for a person's own brain (A6 box 5).

Still blocking: critic #95, the real Hugging Face upload of the A5 brain, A6 box 2 (owner decision), and the same flow on the owner's iPhone (all **(owner)** except #95).

## Open `qa` and `critic` issues

- **High:** critic #95 (core, security, new).
- **Medium:**
  - qa: #49 (ux).
  - critic: #84 (core, security), #79 (ux), #75 (core), #69 (core, security), #64 (core), #54 (ux), #53 (core, security), #45 (ux, a11y), #41 (core).
- **Low:**
  - qa: #92 (core), #58 (ux), #50 (ux), #30 (core).
  - critic: #85 (core, security), #80 (core), #70 (core, security), #61 (core), #60 (core, security), #46, #35, #34, #27, #26.
- New since the last run: #95 (critic). Closed since the last run: #89 (fix confirmed).

## Log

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
- 2026-11-18 (run 2): PR #29 (A9 agent route): pass with notes. Its `npm run check` is green (522 unit, 155 e2e); 20 hostile files were refused by the built checker. `main` a07d2e1 is green (499 unit, 154 e2e + 1 WebKit skip). A4 (#23) was checked on `main`: the Chromium policy hash matches Node's. Filed #30 (low).
- 2026-11-18: PR #21 (A9 import): pass with notes. 147/147 e2e, 431 unit; merged onto `main` also green. 12 hostile files all refused. `main` 4e4c0be green (453 unit, 144 e2e); determinism reproduces in Node and Chromium. No new issues.
- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
