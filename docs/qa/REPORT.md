# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-12-05. `main` is `f547aaf`: #192 merged into it directly, with no open PR for QA to review. #192 fixes #174 for JavaScript: JavaScript and Blocks programs now run in QuickJS with a hard memory cap. `main` was fully green: unit 1013/1013; e2e 345 passed + 4 WebKit skips, with no retries (the #80 real-time gates passed too).
- **No open builder PRs.**
- **#174 (medium), JavaScript half: confirmed fixed on `main`.** I left the issue open for the Python half, which is an owner decision (see #192).
  - The critic's crash link, objects and strings each end with the plain memory message, and the page never crashes.
  - Extra hostile programs all held:
    - a 1 GB `repeat`;
    - thrown getters or Proxies that return 50 MB strings;
    - huge logs;
    - a lookup of extra globals, and `(0,eval)("this")`;
    - replacing `robot.setWheels`;
    - a body that tries to step outside the wrapper.
- **#177's repro (closed): the log cap holds for JavaScript.** Lines arrive cut to 200 characters.
- **#175 (low): fixed for JavaScript, but it still reproduces from Python** through `run_js` `import()`. The issue has the new evidence and stays open.
- **New issues:** none. **No `sev:high` issues are open.**

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on every screen | #58 (low); critic #150, #151, #153 (medium, a11y), #182 and #193 (low, a11y) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run). The tour is green on `main`. | none |
| A3 Share v2 | 8/8 boxes | `main` green | #30 (low); critic #152 (medium, pasting a link), #161 (medium, the phone's Back gesture leaves the app) |
| A4 Policy runner | 7/7 boxes | `main` green. The goldens reproduce in Node and Chromium, including #188's new golden claim trace for a robot with a part. No existing claim or hash changed. | #185 (low) |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | critic #160 (medium, dark mode: the line is nearly invisible) |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | `main` green. A robot with its own parts can now be given a brain, watched, timed and verified (#188, **pass with notes**). | #92, #163 and #189 (low; #189 is new); critic #187 (low, part names aren't filtered), #104, #61, #60 and #158 (low) |
| A7 Humanoid showcase | 0/4 boxes. Parts 1–5 and #149 are merged. | `main` green. Every box waits on a walking brain **(owner)**. | #117 (low), #155 (low); critic #75 (medium) |
| A8 Offerings | 2/4 boxes. The rover entry waits for the owner's upload; the humanoid entry waits for A7. | `offerings.spec` green on `main` | none |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green | #50 (low), #58 (low); critic #144 (medium), #139 (medium), #140 (low) |

Outside the milestones:
- Program sandbox:
  - JavaScript: memory is capped (#192), and the log cap and `import()` hold.
  - Python: #174 (medium) and #175 (low) are still open. Both wait on the owner's call on Python's `js` module.
- Blocks on a phone: critic #183 (low) and #171 (medium).
- The real-time gates (#80) passed in this run's full e2e suite, as they did in the last one.

## Checks on `main` (`f547aaf`)

- `npm run check` with system Chrome on 2 CPUs.
  - Typecheck and build are OK.
  - Unit tests are 1013/1013, including the golden traces, the hashes, the world fingerprints, the parts claim trace and #192's QuickJS parity suite, all in Node.
  - e2e: 345 passed and 4 skipped (WebKit), in 39.8 min, with no retries. The axe checks, the performance test and the real-time gates all passed.
- **Determinism:** the goldens reproduce in Node. In Chromium, the e2e suite confirms:
  - the line follower's claim, and `checkOnDevice` ("Verified");
  - the G1 Node/browser match;
  - the parts claim.
- **Ground rules:**
  - `@mujoco/mujoco` is exactly `3.17.0`.
  - There's no WebGPU.
  - The network is mocked in the specs.
  - From `3bba26f` to `f547aaf`, `tests/` only gained files (`quickProgram.test.ts`, `memoryPlain.spec.ts`), and nothing existing changed.
  - The new dependencies are pinned exactly, with the reason given in #192: `quickjs-emscripten-core` and `@jitl/quickjs-wasmfile-release-sync` 0.32.0.
- **Exploratory, at 390×844 touch in Chromium:**
  - `await sleep(2000)` on `setTimeout` now runs on robot time ("done at 2.50").
  - A typo error reads as before ("robot.setwheels is not a function").
  - A missing `)` now reads "This code can't be read: Unexpected token". That's QuickJS/acorn wording, and the critic's deep dive covers it.
  - `Intl` is gone, as #192 says.
  - The error is still below the fold on a phone (#170, already open).
- **WebKit is still unavailable.** `npx playwright install webkit` fails in this sandbox, so every WebKit check is an **(owner)** check. That includes #192's iPhone check.

## Alpha exit test progress

Unchanged since 12-04. The rover runs in Chromium at 390×844 touch, standing in for WebKit, with the Hugging Face fetch mocked from the fixture. A humanoid link runs the same open, check, run and share flow, and waits for a brain.

1. **Open a shared recipe with a policy and a claim: works.**
2. **Weights download and the hash checks out: works, with the network mocked.**
3. **Policy runs, the score matches, "verified on this device": works.**
4. **Remix and share their own link: works.**

Still blocking, all **(owner)** steps:
- the real Hugging Face upload of the A5 brain;
- A6 box 2, a decision;
- the same flow on the owner's iPhone, in Safari.

Related: critic #152 (a pasted link with a trailing period is refused) affects how a stranger *receives* step 1. Since #188, steps 1–4 also work for a recipe whose robot carries its own part.

## Open `qa` and `critic` issues

- **High:** none.
- **Medium:**
  - qa: #174 (core; the JavaScript half is fixed, Python is the owner's call); #165 (ux).
  - critic: #170 and #171 (ux; #170 is a11y); #160 and #161 (ux; #160 is a11y); #150, #151, #152 and #153 (ux; #150, #151 and #153 are a11y); #144 (ux, security); #139 (ux); #75 (core).
- **Low:**
  - qa: #189, #185 and #175 (core; #175 is fixed for JavaScript but still open from Python); #166 (ux); #163, #155, #117, #92 and #30 (core); #118, #119, #58 and #50 (ux).
  - critic: #193 (ux, a11y, new); #187 (core, security); #182 (ux, a11y) and #183 (ux); #172 (ux); #140 and #123 (ux); #158 and #159 (core, security); #104, #70 and #60 (core, security); #80 and #61 (core); and #46, #35, #34, #27 and #26.
- **Closed since the last run:** #177 (critic; for JavaScript, QA saw the log cap hold on `main`).

## Log

- 2026-12-05:
  - No open builder PRs. `main` f547aaf (#192 fix #174 for JavaScript, merged directly) was fully green. Unit 1013/1013; e2e 345 passed + 4 WebKit skips, with no retries.
  - #174's JavaScript half was confirmed with hostile programs (evidence on the issue). It stays open for Python.
  - #175 still reproduces from Python's `run_js` (evidence on the issue). No new issues.
- 2026-12-04 (evening):
  - PR #188 (fix #69): **pass with notes**. It merged as `ef75985` during the run. Unit 986/986; e2e 340 passed + 4 WebKit skips, with no retries.
  - #69 confirmed fixed (evidence on the issue). Filed #189 (low: "made for a different body" gives no hint when only a part changed).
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
