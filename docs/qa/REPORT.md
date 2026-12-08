# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-12-08. `main` is `b1ec6b6`, which adds #220 (fix #104, critic). #220 merged before QA saw it as an open PR, so this run tested it on `main`. No builder PRs are open.
- **#220 (fix #104) works on `main`.**
  - Maze, sumo and playground claims, and lap times of 0 or below, are no longer headlined, offered a check or downloaded. Each says why in plain words.
  - The real A5 claim still checks as **Verified**.
  - Evidence is on #104.
- **`main` is green apart from the known flake.** Unit 1107/1107. e2e: 368 passed, 4 WebKit skips, and 1 failure, #213's flaky test, which then passed 3/3 when rerun.
- **New issue:** #223 (low, core), two leftovers from #104:
  - a 0.000001 s or 10¹² s lap is still headlined and downloaded;
  - one Details case still says "not checked yet".
- **New critic issue since the last run:** #221 (medium, ux, a11y): a first visit on mobile data shows about a minute of loading, with no progress.
- **Closed since the last run:** #104 (by #220).
- **No `sev:high` issues are open.**

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on every screen | #58 (low); critic #150, #151, #153 (medium, a11y), #182 and #193 (low, a11y) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run). The tour is green on `main`. | critic #212 (medium: the tour's demo drive starts the Playground's clock), #214 (medium, a11y, new: the goal tip covers the builder's Close after a link) |
| A3 Share v2 | 8/8 boxes | `main` green. #70 is closed by #200. | #30 (low); critic #152 (medium, pasting a link), #161 (medium, the phone's Back gesture leaves the app) |
| A4 Policy runner | 7/7 boxes | `main` green. The goldens and claim traces reproduce in Node and Chromium. No claim or hash changed. | #185 (low) |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | critic #160 (medium, dark mode: the line is nearly invisible) |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | `main` green. #104 is closed by #220 and confirmed. | #92, #163, #189 and #223 (low, new); critic #205, #61 and #158 (low) |
| A7 Humanoid showcase | 0/4 boxes. Parts 1–5 and #149 are merged. | `main` green. Every box waits on a walking brain **(owner)**. | #117 (low), #155 (low); critic #75 (medium) |
| A8 Offerings | 2/4 boxes. The rover entry waits for the owner's upload; the humanoid entry waits for A7. | `offerings.spec` green on `main` | none |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green. A link's part names are filtered (#215). | #50, #58 and #217 (low); critic #144 (medium), #139 (medium), #140 (low) |

Outside the milestones:
- Program sandbox:
  - JavaScript: memory is capped (#192), and the log cap and `import()` hold.
  - Python: #174 (medium) and #175 (low) are still open. Both wait on the owner's call on Python's `js` module.
- Blocks on a phone: critic #183 (low) and #171 (medium).
- The drive pad on a phone: #207 (low, new: a long toast hides it) and critic #201 (medium).
- The real-time gates (#80) passed in this run's full e2e suite.
- A first visit on mobile data: critic #221 (medium, a11y, new).
- Test flake: #213 (medium), `memoryPlain.spec:82`. It flaked again in this run and passed 3/3 when rerun.

## Checks on `main` (`b1ec6b6`)

- A full `npm run check` with system Chrome on 2 CPUs:
  - Typecheck and build are OK.
  - Unit tests are 1107/1107, including the golden traces, the hashes and the claim traces, all in Node.
  - e2e: 368 passed, 4 skipped (WebKit) and 1 failed (#213's flake), in 38 minutes. The axe checks (including #220's new claim screen), the performance test and the real-time gates all passed.
- **Determinism:** the goldens reproduce in Node and Chromium.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`. There's no WebGPU, and the network is mocked.
  - Since `8eaf8b6`, `tests/` only gained two new files and a new `a11y.spec` step. Nothing was weakened.
- **WebKit is still unavailable.** `npx playwright install webkit` fails in this sandbox, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Unchanged since 12-04 (re-run on `main` `b1ec6b6`). The rover runs in Chromium at 390×844 touch, standing in for WebKit, with the Hugging Face fetch mocked from the fixture. A humanoid link runs the same open, check, run and share flow, and waits for a brain.

1. **Open a shared recipe with a policy and a claim: works.**
2. **Weights download and the hash checks out: works, with the network mocked.**
3. **Policy runs, the score matches, "verified on this device": works.**
4. **Remix and share their own link: works.**

Still blocking, all **(owner)** steps:
- the real Hugging Face upload of the A5 brain;
- A6 box 2, a decision;
- the same flow on the owner's iPhone, in Safari.

Related: critic #152 (a pasted link with a trailing period is refused) affects how a stranger *receives* step 1. Since #188, steps 1–4 also work for a recipe whose robot carries its own part. Since #220, a link whose claim can't be checked is never downloaded.

## Open `qa` and `critic` issues

- **High:** none.
- **Medium:**
  - qa: #213 (core: a flaky test); #174 (core; the JavaScript half is fixed, Python is the owner's call); #165 (ux).
  - critic: #221 (ux, a11y, new); #214 (ux, a11y); #212 (ux); #201 (ux, a11y: a quarter-second press on the pad turns the robot about 85°); #170 and #171 (ux; #170 is a11y); #160 and #161 (ux; #160 is a11y); #150, #151, #152 and #153 (ux; #150, #151 and #153 are a11y); #144 (ux, security); #139 (ux); #75 (core).
- **Low:**
  - qa: #223 (core, new); #217 (ux); #207 (ux); #189, #185 and #175 (core; #175 is fixed for JavaScript but still open from Python); #166 (ux); #163, #155, #117, #92 and #30 (core); #118, #119, #58 and #50 (ux).
  - critic: #205 (core); #202 (ux); #196 (core); #193 (ux, a11y); #182 (ux, a11y) and #183 (ux); #172 (ux); #140 and #123 (ux); #158 and #159 (core, security); #80 and #61 (core); and #46, #35, #34, #27 and #26.
- **Closed since the last run:** #104 (fixed by #220).

## Log

- 2026-12-08:
  - No open builder PRs. On `main` `b1ec6b6` (#220 merged): unit 1107/1107; e2e 368 passed + 4 WebKit skips + 1 flake (`memoryPlain.spec:82`, which passed 3/3 when rerun; evidence on #213).
  - #104 confirmed fixed by #220: 11 hostile and control claim links at 390×844 (evidence on the issue).
  - Filed #223 (low): a tiny or huge positive lap is still headlined and downloaded, and one Details row disagrees with the headline.
- 2026-12-07 (evening):
  - No open builder PRs. `main` `8eaf8b6` (#211 and #215 merged) is fully green. Unit 1094/1094; e2e 363 passed + 4 WebKit skips, with no retries.
  - #187 confirmed fixed by #215: 13 hostile part names and point names at 390×844, and none reached the page (evidence on the issue).
  - Filed #217 (low: "Your own parts" above a part from a link).
- 2026-12-07:
  - PR #211 (fix #209): **pass with notes**. Unit 1090/1090; e2e 361 passed + 4 WebKit skips + 1 flake (`memoryPlain.spec:82`, which passed 3/3 on rerun).
  - 19 hostile links at 390×844: each names the right part or keeps its old message, and none quotes the link. 2 low notes: the sender's fallback wording is reachable from the app, and "reloading may help" is offered for a bad version.
  - Filed #213 (medium: `memoryPlain.spec:82` flaked in a second separate run).
  - `main` `1110905` (the same code as #204's head) wasn't re-run separately.
- 2026-12-06 (evening):
  - PR #204 (fix #203): **pass with notes**. Unit 1061/1061; e2e 359 passed + 4 WebKit skips, with no retries.
  - The hostile brain files and labels all quote nothing. 1 low note: NaN weights lose our own message, and "couldn't run here" reads as a device problem.
  - Filed #207 (low: a long toast hides the drive pad on a phone).
  - `main` `ff349f5` (the same code as #200's head) wasn't re-run separately.
- 2026-12-06:
  - PR #200 (fix #70): **pass with notes**. Unit 1053/1053; e2e 355 passed + 4 WebKit skips, with no retries.
  - 3 low notes: short ids are still quoted; plain part names are #187's scope; a long banner of choice lists.
  - Filed #203 (low): the Watch toast quotes a link's brain I/O labels.
  - `main` `f7ef962` (the same code as #197's head) wasn't re-run separately.
- 2026-12-05 (evening):
  - PR #197 (fix #60): **pass with notes**. Unit 1020/1020; e2e 351 passed + 4 WebKit skips + 1 flake (`memoryPlain.spec:82`, which passed 3/3 on rerun).
  - 2 low notes: a refused redirect says "check your connection", and the `xn--` name is hard to read.
  - `main` `96877cf` (docs only since `f547aaf`) wasn't re-run separately. No new issues.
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
