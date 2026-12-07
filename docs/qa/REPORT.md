# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-12-07. `main` is `1110905`, which is PR #204's head (tested last run) merged, plus the critic report. One builder PR is open:
- **PR #211 (fix #209): pass with notes.**
  - The fix works. A link that arrives whole but holds something this page can't read now names the part ("its program", "its brain", "its version"…) instead of blaming copying. Links damaged on the way still get the copying advice, and spoofed text is never quoted.
  - Share now refuses to hand out a link the receiver would refuse.
  - Two low notes. The sender's fallback ("The page opening it would say: …") can be reached from the app with a program over 200,000 characters, and it reads oddly. "Reloading may help" is offered for a bad version number, where reloading can't help.
- **New issue:** #213 (medium, core). `memoryPlain.spec:82` flaked in a second separate run (12-05 and 12-07). The program's early timer output is lost under load.
- **New critic issues since the last run:** #209 (low, core; PR #211 fixes it) and #212 (medium, ux: the tour's demo drive starts the Playground clock).
- **No `sev:high` issues are open.**

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on every screen | #58 (low); critic #150, #151, #153 (medium, a11y), #182 and #193 (low, a11y) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run). The tour is green on `main`. | critic #212 (medium, new: the tour's demo drive starts the Playground's clock) |
| A3 Share v2 | 8/8 boxes | `main` green. #70 is closed by #200. | #30 (low); critic #152 (medium, pasting a link), #161 (medium, the phone's Back gesture leaves the app) |
| A4 Policy runner | 7/7 boxes | `main` green. The goldens reproduce in Node and Chromium, including #188's new golden claim trace for a robot with a part. No existing claim or hash changed. | #185 (low) |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | critic #160 (medium, dark mode: the line is nearly invisible) |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | `main` green. #203 is closed by #204. | #92, #163 and #189 (low); critic #209 (low; PR #211 **pass with notes** fixes it), #205 (low, a redirecting brain address), #187 (low, part names aren't filtered), #104, #61 and #158 (low) |
| A7 Humanoid showcase | 0/4 boxes. Parts 1–5 and #149 are merged. | `main` green. Every box waits on a walking brain **(owner)**. | #117 (low), #155 (low); critic #75 (medium) |
| A8 Offerings | 2/4 boxes. The rover entry waits for the owner's upload; the humanoid entry waits for A7. | `offerings.spec` green on `main` | none |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green | #50 (low), #58 (low); critic #144 (medium), #139 (medium), #140 (low) |

Outside the milestones:
- Program sandbox:
  - JavaScript: memory is capped (#192), and the log cap and `import()` hold.
  - Python: #174 (medium) and #175 (low) are still open. Both wait on the owner's call on Python's `js` module.
- Blocks on a phone: critic #183 (low) and #171 (medium).
- The drive pad on a phone: #207 (low, new: a long toast hides it) and critic #201 (medium).
- The real-time gates (#80) passed in this run's full e2e suite, as they did in the last one.
- Test flake: #213 (medium, new), `memoryPlain.spec:82`.

## Checks on `main` (`1110905`)

- I didn't run a separate full run on `main`. Its code is #204's head, which the last run tested. This run's full run on #211 (`main` plus the fix) covered it:
  - `npm run check` with system Chrome on 2 CPUs.
  - Typecheck and build are OK.
  - Unit tests are 1090/1090, including the golden traces, the hashes and the claim traces, all in Node.
  - e2e: 361 passed and 4 skipped (WebKit), in 36 minutes. 1 flake, `memoryPlain.spec:82`, passed 3/3 on rerun; it's now #213. The axe checks, the performance test and the real-time gates all passed.
- **Determinism:** the goldens reproduce in Node and Chromium, the same as the last run.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`. There's no WebGPU, and the network is mocked.
- **WebKit is still unavailable.** `npx playwright install webkit` fails in this sandbox, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Unchanged since 12-04 (re-run on #211's build). The rover runs in Chromium at 390×844 touch, standing in for WebKit, with the Hugging Face fetch mocked from the fixture. A humanoid link runs the same open, check, run and share flow, and waits for a brain.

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
  - qa: #213 (core, new: a flaky test); #174 (core; the JavaScript half is fixed, Python is the owner's call); #165 (ux).
  - critic: #212 (ux, new); #201 (ux, a11y: a quarter-second press on the pad turns the robot about 85°); #170 and #171 (ux; #170 is a11y); #160 and #161 (ux; #160 is a11y); #150, #151, #152 and #153 (ux; #150, #151 and #153 are a11y); #144 (ux, security); #139 (ux); #75 (core).
- **Low:**
  - qa: #207 (ux); #189, #185 and #175 (core; #175 is fixed for JavaScript but still open from Python); #166 (ux); #163, #155, #117, #92 and #30 (core); #118, #119, #58 and #50 (ux).
  - critic: #209 (core, new; PR #211 fixes it); #205 (core); #202 (ux); #196 (core); #193 (ux, a11y); #187 (core, security); #182 (ux, a11y) and #183 (ux); #172 (ux); #140 and #123 (ux); #158 and #159 (core, security); #104 (core, security); #80 and #61 (core); and #46, #35, #34, #27 and #26.
- **Closed since the last run:** #203, fixed by #204.

## Log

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
- 2026-12-01:
  - No open builder PRs. `main` 731b03c (#145 and #149 merged): fully green. Unit 889/889; e2e 316 passed + 4 WebKit skips, with the real-time gates and axe included.
  - #147 (critic) confirmed fixed by exploratory runs at 390×844. Filed #155 (low): with no brain, the goal banner still offers a countdown "when you move".
- 2026-11-29 (late):
  - PR #145 (A7 part 5, a humanoid recipe): **pass with notes**. Unit 885; e2e 314 passed, 1 failed (the #116 flake). Hostile links and brains were all refused. 4 low notes.
  - `main` 742fbc3 (#142 merged): unit 871; e2e 308 passed, 1 real-time gate failed (`code:113`; #80).
  - No new issues; added evidence to #80 and #116.
