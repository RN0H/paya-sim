# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-12-04. No open builder PRs. `main` is `1f69180`. Since `c16c2e2`, #181 (fix #41) merged directly, plus the QA and critic reports. This run is #181's first QA pass. It's green apart from one real-time flake (#80) that passed on rerun.
- **#181 (fix #41), checked after merge:** a claim can now record Paya Sim's physics generation (`paya-world/N`), and a pinned fingerprint covers every built-in scene.
  - Unit tests: 976/976. `worldGeneration.spec` passes on phone and desktop. In the phone screenshot, the rows sit behind Details with no overflow.
  - The `tests/` diff only adds files.
  - Hostile `world` values in a link were tried: `""`, numbers, `null`, objects, arrays, spaces, a zero-width character, 65+ characters, `verified/2`, `paya-world/-1` and `paya-world/1000000`. Each was refused as a broken link or shown as "a version label we don't recognise". A mismatch is never "verified"; a hash match still is.
  - One low finding: `paya-world/01` shows "version 1" next to "a different version" (#185).
- **New issues:** #185 (low, core).
- **No `sev:high` issues are open.**

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on every screen | #58 (low); critic #150, #151, #153 (medium, a11y), #182 (low, a11y, new) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run). The tour is green on `main`. | none |
| A3 Share v2 | 8/8 boxes | `main` green | #30 (low); critic #152 (medium, pasting a link), #161 (medium, the phone's Back gesture leaves the app) |
| A4 Policy runner | 7/7 boxes | `main` green. The goldens reproduce in Node and Chromium. #181 leaves every existing claim byte-identical. | #185 (low, new) |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | critic #160 (medium, dark mode: the line is nearly invisible) |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | `main` green. Names of parts (ingredients) that arrive in a link still aren't filtered, and no issue has been filed for that. | #92 (low), #163 (low); critic #69 (medium); #104, #61, #60, #158 (low) |
| A7 Humanoid showcase | 0/4 boxes. Parts 1–5 and #149 are merged. | `main` green. Every box waits on a walking brain **(owner)**. | #117 (low), #155 (low); critic #75 (medium) |
| A8 Offerings | 2/4 boxes. The rover entry waits for the owner's upload; the humanoid entry waits for A7. | `offerings.spec` green on `main` | none |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green | #50 (low), #58 (low); critic #144 (medium), #139 (medium), #140 (low) |

Outside the milestones:
- The program sandbox gaps are still open: #174 (medium) and #175 (low), plus critic #177.
- Blocks on a phone: critic #183 (low, new) and #171 (medium).
- The real-time gates (#80) flaked once in the full run (`blocks.spec:128`, median 0.525), then passed alone. That ends three green runs in a row.

## Checks on `main` (1f69180)

- `npm run check` with system Chrome on 2 CPUs.
  - Typecheck and build are OK.
  - Unit tests are 976/976, including the golden traces, the hashes and the new world fingerprints, all in Node.
  - e2e: 335 passed, 4 skipped (WebKit) and 1 failed (the #80 real-time gate), in 30.3 min. That test and `worldGeneration.spec` then passed in a rerun (3/3). The axe checks and the performance test passed.
- **Determinism:** the goldens reproduce in Node. In Chromium, the e2e suite confirms the line follower's claim, `checkOnDevice` ("Verified") and the G1 Node/browser match.
- **Ground rules:**
  - `@mujoco/mujoco` is exactly `3.17.0`.
  - There's no WebGPU.
  - The network is mocked in the specs.
  - From `c16c2e2` to `1f69180`, `tests/` changes are additions: `worldGeneration.test.ts`, `worldGeneration.spec.ts` and `world-fingerprints.json`, a new golden with no edits to old ones.
- **WebKit is still unavailable.** `npx playwright install webkit` fails in this sandbox, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Unchanged. The rover runs in Chromium at 390×844 touch, standing in for WebKit, with the Hugging Face fetch mocked from the fixture. A humanoid link runs the same open, check, run and share flow, and waits for a brain.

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
  - qa: #174 (core); #165 (ux).
  - critic: #170 and #171 (ux; #170 is a11y); #160 and #161 (ux; #160 is a11y); #150, #151, #152 and #153 (ux; #150, #151 and #153 are a11y); #144 (ux, security); #139 (ux); #69 (core, security); #75 (core).
- **Low:**
  - qa: #185 (core, new); #175 (core); #166 (ux); #163, #155, #117, #92 and #30 (core); #118, #119, #58 and #50 (ux).
  - critic: #182 (ux, a11y, new) and #183 (ux, new); #172 (ux); #140 and #123 (ux); #177 (core, security); #158 and #159 (core, security); #104, #70 and #60 (core, security); #80 and #61 (core); and #46, #35, #34, #27 and #26.
- **Closed since the last run:** #41 (critic, by #181; confirmed on `main`).

## Log

- 2026-12-04:
  - No open builder PRs. `main` 1f69180 (#181 fix #41 merged directly): unit 976/976; e2e 335 passed + 4 WebKit skips, 1 real-time gate failed (#80, `blocks.spec:128`) and passed on rerun.
  - #41 confirmed fixed (evidence on the issue). Filed #185 (low: `paya-world/01` makes Details contradict itself). Added evidence to #80.
- 2026-12-03 (evening):
  - No open builder PRs. `main` c16c2e2 (#178 fix #116 merged, tests only): fully green. Unit 953/953; e2e 334 passed + 4 WebKit skips; axe green in a second run too.
  - #116 confirmed fixed (evidence on the issue). No new issues.
- 2026-12-03:
  - No open builder PRs. `main` f14a965 (#164 and #169 merged): fully green. Unit 953/953; e2e 331 passed + 4 WebKit skips.
  - #33 confirmed fixed (evidence on the issue). Filed #174 (medium: plain arrays still unbounded after #84 closed) and #175 (low: same-origin `import()` cache marker).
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
