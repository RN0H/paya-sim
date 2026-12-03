# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-12-02 (late). PR #164 (fix #84) reviewed. `main` is still `fa0f0e9`, unchanged since the last run, so I didn't re-run it.
- **PR #164 (fix #84, a program's memory budget): pass with notes.**
  - Unit: 946/946.
  - e2e: 327 passed and 4 skipped (WebKit).
  - The JavaScript and Python programs that keep memory now stop with a plain message, and the page stays up.
  - Notes:
    - A tiny typed array now costs about 2 µs, which halves the speed of a program that makes 5000 of them a tick (low).
    - Plain arrays, `Blob`s and typed arrays of 64 bytes or less still grow the tab at about 50 MB/s, the gaps the PR documents. I suggested "Part of #84" (medium, scope).
- **New:**
  - #165 (medium, ux): a stopped program says nothing on screen while the Code panel is closed.
  - #166 (low, ux): the "Show line" button shows for errors that have no line.
  - Both are pre-existing on `main`.
- **No `sev:high` issues are open.**

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on every screen. #116 didn't flake this run. | #58 (low), #116 (medium); critic #150, #151, #153 (medium, a11y) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run). The tour is green on `main`. | none |
| A3 Share v2 | 8/8 boxes | `main` green | #30 (low); critic #152 (medium, pasting a link), #161 (medium, the phone's Back gesture leaves the app) |
| A4 Policy runner | 7/7 boxes | `main` green. The goldens reproduce in Node and Chromium. | none |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | critic #160 (medium, dark mode: the line is nearly invisible) |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | `main` green. #157 merged with the QA findings fixed. A link's name is now filtered wherever it's shown. Left, per the author: names of parts (ingredients) that arrive in a link aren't filtered yet, and no issue has been filed for that. | #92 (low), #163 (low, new); critic #69 (medium); #104, #61, #60, #158 (low) |
| A7 Humanoid showcase | 0/4 boxes. Parts 1–5 are merged (#103, #114, #122, #138, #145), plus #149 (it stands until a brain walks it). | `main` green. A link carries the G1, and open, check, run and re-share work at 390×844. Every box still waits on a walking brain **(owner)**. | #117 (low), #155 (low); critic #75 (medium) |
| A8 Offerings | 2/4 boxes. The rover entry waits for the owner's upload; the humanoid entry waits for A7. | `offerings.spec` green on `main` | none |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green | #50 (low), #58 (low); critic #144 (medium), #139 (medium), #140 (low) |

Outside the milestones:
- #164 (fix #84, the program sandbox) is open: **pass with notes**. Its new issues are #165 (medium) and #166 (low), both in the experience lane.
- The program real-time gates (#80) passed again this run, the second green run in a row on this runner.

## Checks on `main` (fa0f0e9)

These are from the previous run. `main` hasn't changed since, so this run didn't repeat them.

- `npm run check` with system Chrome on 2 CPUs.
  - Typecheck and build are OK.
  - Unit is 919/919, including the golden traces and hashes in Node.
  - e2e: 320 passed and 4 skipped (WebKit), in 31.0 min.
- **Determinism:**
  - The goldens reproduce in Node.
  - In Chromium, the line follower's claim, `checkOnDevice` ("Verified") and the G1 Node/browser match are all green in the e2e suite.
- **Exploratory (390×844 touch):**
  - I opened 11 hostile and benign link names: ✓/verified, maths-bold, full-width, spaced, leet, Arabic, a humanoid, and the #85 override.
  - Every verdict-like name reads "Untitled robot" or "Untitled humanoid" in the remix bar, the picker and the 3D label.
  - Arabic still shows correctly.
  - There were no console errors.
  - The exceptions are filed as #163.
- **Ground rules:**
  - `@mujoco/mujoco` is exactly `3.17.0`.
  - There's no WebGPU.
  - The network is mocked in the specs.
  - From `731b03c` to `fa0f0e9`, `tests/` changes are additions only: `outsideText.test.ts` is new, and `shareV2.spec.ts` gains 4 cases.
- **WebKit is still unavailable.** The sandbox blocks Playwright's browser download, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Unchanged for the rover. It runs in Chromium at 390×844 touch, standing in for WebKit, with the Hugging Face fetch mocked from the fixture. A humanoid link now runs the same open, check, run and share flow, and waits calmly for a brain. A walking G1 brain doesn't exist yet.

1. **Open a shared recipe with a policy and a claim: works.**
2. **Weights download and the hash checks out: works, with the network mocked.**
3. **Policy runs, the score matches, "verified on this device": works.**
4. **Remix and share their own link: works.**

Still blocking, all **(owner)** steps:
- the real Hugging Face upload of the A5 brain;
- A6 box 2, a decision;
- the same flow on the owner's iPhone, in Safari.

Related: critic #152 (a pasted link with a trailing period is refused) affects how a stranger *receives* step 1.

## Open `qa` and `critic` issues

- **High:** none.
- **Medium:**
  - qa: #165 (ux, new); #116 (core).
  - critic: #160 and #161 (ux, new; #160 is a11y); #150, #151, #152 and #153 (ux; #150, #151 and #153 are a11y); #144 (ux, security); #139 (ux); #84 and #69 (core, security); #75 and #41 (core).
- **Low:**
  - qa: #166 (ux, new); #163 (core); #155, #117 and #92 (core); #118, #119, #58 and #50 (ux); #30 (core).
  - critic: #140 and #123 (ux); #158 and #159 (core, security); #104, #70 and #60 (core, security); #80 and #61 (core); and #46, #35, #34, #27 and #26.
- **Closed since the last run:** none. #84 will close if #164 merges as `Fixes #84`.

## Log

- 2026-12-02 (late):
  - PR #164 (fix #84): **pass with notes**. Unit 946; e2e 327 passed + 4 WebKit skips.
  - 1 medium (scope) note: plain arrays, `Blob`s and typed arrays under 64 B still grow about 50 MB/s, so "Fixes #84" is premature. 1 low note: about 2 µs of overhead per typed-array `new` (A/B against `main`, 2 runs each).
  - `main` fa0f0e9 unchanged, not re-run. Filed #165 (medium) and #166 (low), both pre-existing on `main`.
- 2026-12-02:
  - No open builder PRs. `main` fa0f0e9 (#157 merged with its fixes, plus the critic report): fully green. Unit 919/919; e2e 320 passed + 4 WebKit skips.
  - The #157 QA findings are fixed on `main`. Closed #85 with evidence. Filed #163 (low): a few look-alike letter forms still get past the name check.
- 2026-12-01 (evening):
  - PR #157 (fix #53): **fail**. Unit 897; e2e 316 passed, 1 failed (#116 flake, 3/3 on rerun).
  - 2 medium findings: the shared name still shows verbatim in the scene picker and the 3D view label, and humanoid names are unfiltered. 1 low: look-alike letters get past the check.
  - `main` 731b03c unchanged, not re-run. No new QA issues; added evidence to #116.
- 2026-12-01:
  - No open builder PRs. `main` 731b03c (#145 and #149 merged): fully green. Unit 889/889; e2e 316 passed + 4 WebKit skips, with the real-time gates and axe included.
  - #147 (critic) confirmed fixed by exploratory runs at 390×844. Filed #155 (low): with no brain, the goal banner still offers a countdown "when you move".
- 2026-11-29 (late):
  - PR #145 (A7 part 5, a humanoid recipe): **pass with notes**. Unit 885; e2e 314 passed, 1 failed (the #116 flake). Hostile links and brains were all refused. 4 low notes.
  - `main` 742fbc3 (#142 merged): unit 871; e2e 308 passed, 1 real-time gate failed (`code:113`; #80).
  - No new issues; added evidence to #80 and #116.
- 2026-11-29:
  - PR #142 (fix #133): **pass with notes**. Unit 871; e2e 308 passed, 1 failed (the #80 gate). 1 medium note: a slow snap gets past the 10 cm link limit. 1 low note: the refusal sits below the fold.
  - `main` 3bb2b72 (#138 merged): unit 859; e2e 300 passed, 2 real-time gates failed (`code:113` and `blocks:128`; #80).
  - No new issues; added evidence to #80.
- 2026-11-28 (evening):
  - No open builder PRs. `main` 937cf74 (#131 and #135 merged): unit 839; e2e 299 passed, 2 real-time gates failed (#80 and `python:109`). Both also fail on `0c00097` on this runner.
  - #129 confirmed fixed (evidence on the issue). No new issues; added evidence to #80.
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
