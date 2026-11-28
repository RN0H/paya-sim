# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-28. Tested `main` at `0c00097` (#125, #128 and #124 merged since the last run) and builder PR #131 at `c65638f`.
- **PR #131 (fixes critic #54: a part reaching into the ground kicks the robot): pass with notes.**
  - Unit 839/839. e2e: 294 passed and 3 failed, all known flakes (the #116 dark-axe flake ×2 and the #80 real-time gate ×1). All 3 passed on rerun.
  - The ruler and the 50 kg bar from #54 no longer move the rover at 390×844 touch.
  - Not done, and left to the owner: the clock starting on driver input. The recipe-link path is covered by unit tests only.
  - 1 low note: on a phone the refusal sits at the bottom edge, under the "Added" toast.
- **`main` `0c00097`:** unit 818/818. e2e: 289 passed and 3 failed (#116 ×2, #80 ×1). All 3 passed on rerun.
  - #64's and #49's specs (`verifiedAgrees`, `cardEditor`) are green.
- **#116 is now hitting every full run.** It flaked in both of today's runs, 4 times in total, including a phone variant for the first time. It makes `npm run check` red for every builder. Evidence is on #116.
- **No new issues. No `sev:high` issues are open.**

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on every screen on rerun. The #116 flake now hits every full run. | #58 (low), #116 (medium) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run); the tour is green on `main` | none |
| A3 Share v2 | 8/8 boxes | `main` green | #30 (low) |
| A4 Policy runner | 7/7 boxes | `main` green; goldens reproduce in Node and Chromium | none |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | none |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | `main` green. #128 (fixes #64) is merged, and `verifiedAgrees` is green. | #92 (low); critic #129 (new, medium), #104, #69, #53, #61, #60 |
| A7 Humanoid showcase | 0/4 boxes. Parts 1–3 are merged (#103, #114, #122). | Waits on the owner's pick of humanoid and policy. | #117 (low); critic #75 |
| A8 Offerings | 2/4 boxes. The rover entry waits for the owner's upload; the humanoid entry waits for A7. | `offerings.spec` green on `main` | none |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green. #125 (fixes #49) is merged. PR #131 (fixes critic #54): **pass with notes**. | #50 (low), #58 (low); critic #54 (fix in #131) |

Outside the milestones:
- PR #131 (fixes critic #54) is open, with **pass with notes**.
- Critic #129 is new: on a shared brain link, "Dismiss" erases the verified result.

## Checks on `main` (0c00097)

- `npm run check` with system Chrome on 2 CPUs.
  - Typecheck and build are OK. Unit is 818/818, including the golden traces and hashes in Node.
  - e2e: 289 passed, 3 skipped (WebKit) and 3 failed, in 27.2 min. All 3 passed on rerun:
    - `brainLeads:168` and `steerBrain:158`: dark axe, #116.
    - `code:113`: the real-time gate, #80.
- **Determinism:** the goldens reproduce in Node. In Chromium, the line claim says "Verified" (`checkOnDevice` and `verifiedAgrees` are green).
- **Ground rules:**
  - `@mujoco/mujoco` is exactly `3.17.0`.
  - There's no WebGPU.
  - Since `257c8c0`, `tests/` changes are additions, plus #128's exact strings swapped for fuller exact strings (reviewed last run).
- **WebKit is still unavailable.** The sandbox blocks Playwright's browser download (`cdn.playwright.dev` returns 403), so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Unchanged. It runs in Chromium at 390×844 touch, standing in for WebKit, with the Hugging Face fetch mocked from the fixture.

1. **Open a shared recipe with a policy and a claim: works.**
2. **Weights download and the hash checks out: works, with the network mocked.**
3. **Policy runs, the score matches, "verified on this device": works.** The verdict now keeps its number (#64 is fixed). Critic #129: "Dismiss" erases the verdict.
4. **Remix and share their own link: works.** "Share your copy" now leads.

Still blocking, all **(owner)** steps:
- the real Hugging Face upload of the A5 brain;
- A6 box 2, a decision;
- the same flow on the owner's iPhone, in Safari.

## Open `qa` and `critic` issues

- **High:** none.
- **Medium:**
  - qa: #116 (core).
  - critic: #129 (ux, new), #84 (core, security), #75 (core), #69 (core, security), #54 (ux; fix in #131), #53 (core, security), #41 (core).
- **Low:**
  - qa: #117 (core), #118 (ux), #119 (ux), #92 (core), #58 (ux), #50 (ux), #30 (core).
  - critic: #127, #104, #85, #70 and #60 (core, security); #123 (ux); #80 and #61 (core); and #46, #35, #34, #27, #26.
- **Closed since the last run:** #64 (by #128) and #49 (by #125).

## Log

- 2026-11-28:
  - PR #131 (fix #54): **pass with notes**. Unit 839; e2e 294 passed, 3 known flakes, all passed on rerun. 1 low note: the refusal sits at the phone's bottom edge.
  - `main` 0c00097: unit 818; e2e 289 passed, 3 known flakes, all passed on rerun.
  - No new issues. Added evidence to #116 (4 flakes in 2 runs, now on a phone too) and to #80.
- 2026-11-27 (run 4):
  - PR #128 (fix #64): **pass with notes**. Unit 817; e2e 290 passed, 1 real-time gate failed (#80 pattern; it passed on rerun). 3 low notes.
  - `main` 257c8c0 is unchanged and was not re-run. #125 has no new commits.
  - No new issues; added evidence to #80.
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
