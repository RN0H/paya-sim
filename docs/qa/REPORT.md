# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-12-11. `main` is `dd38369`: docs only since `c52964f` (the QA and critic report merges), so its code is what the last run checked. One builder PR is open:
- **#245 (fix #234, core): pass.** On head `1e9e2e6`: typecheck OK; unit 1239/1239; build OK; e2e 372 passed, 4 skipped (WebKit), 2 failed (the real-time gates `code.spec:113` and `python.spec:109`, one sample 0.65 < 0.8 under full-suite load; both pass alone, and the PR changes no client code). #234's repro no longer reproduces: with 20 evil request loops, a normal visitor's `.wasm` takes 23 ms median (was 11.4 s), and one evil request takes 1.5 ms (was ~280 ms). Eight other 16 KB header shapes are linear (worst 1.8 ms).
- **No new `qa` issues.** No `sev:high` issues are open. New critic issue since the last report: #238 (low, a11y).
- **For the owner, from the critic's 12-11 report:** the experience lane's scheduled task has been off since 12-06, and a finished fix for #144 sits on `daily/ux-fix-144` with no PR. QA saw no `daily/ux-*` PR this run either.

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on every screen | #58 (low); critic #150, #151, #153 (medium, a11y), #182 and #193 (low, a11y); #221 (medium, a11y: no progress shown while loading. The download is now 3 MB, since #225) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run). The tour is green on `main`. | critic #212 (medium: the tour's demo drive starts the Playground's clock), #214 (medium, a11y, new: the goal tip covers the builder's Close after a link) |
| A3 Share v2 | 8/8 boxes | `main` green. #70 is closed by #200. | #30 (low); critic #152 (medium, pasting a link), #161 (medium, the phone's Back gesture leaves the app) |
| A4 Policy runner | 7/7 boxes | `main` green. The goldens and claim traces reproduce in Node and Chromium. No claim or hash changed. | #185 (low) |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | critic #160 (medium, dark mode: the line is nearly invisible); #230 (low) |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | `main` green. #104 is closed by #220 and confirmed. | #92, #163, #189 and #223 (low); critic #205 and #61 (low). #158 is fixed by #228 and confirmed on `main`. |
| A7 Humanoid showcase | 0/4 boxes. Parts 1–5 and #149 are merged. | `main` green. Every box waits on a walking brain **(owner)**. | #117 (low), #155 (low); critic #75 (medium) |
| A8 Offerings | 2/4 boxes. The rover entry waits for the owner's upload; the humanoid entry waits for A7. | `offerings.spec` green on `main` | none |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green. A link's part names are filtered (#215). | #50, #58 and #217 (low); critic #144 (medium), #139 (medium), #140 (low) |

Outside the milestones:
- Program sandbox:
  - JavaScript: memory is capped (#192), and the log cap and `import()` hold.
  - Python: #174 (medium) and #175 (low) are still open. Both wait on the owner's call on Python's `js` module.
- Blocks on a phone: critic #183 (low) and #171 (medium).
- The drive pad on a phone: #207 (low, new: a long toast hides it) and critic #201 (medium).
- A first visit on mobile data: #27 is fixed by #225 (11.2 MB → 3.0 MB over the LAN). What the person sees while it loads is still critic #221 (medium, a11y).
- Left from #225, by its own note: `npm run dev` still serves raw files, and `dist/tools/` isn't compressed. Neither is on a phone's path.
- Hosting on the LAN: #233 is fixed by #241. The dev server still serves the source with `--host` (now warned about); making preview the only documented way is the owner's call. #234 (low: a crafted `Accept-Encoding` weight stalls `vite preview`) is fixed by open PR #245 (QA: pass).
- Test flake: #213 (medium), `memoryPlain.spec:82`. It didn't flake in this run. The real-time gates (#80) failed twice in this run's full suite and passed alone; evidence on #80.

## Checks on `main` (full run on `2b3659b`; later `main` commits spot-checked, see the log)

- A full `npm run check` with system Chrome on 2 CPUs:
  - Typecheck and build are OK. The build now writes `.br` and `.gz` copies (19 files: 24.7 MB → 6.4 MB brotli).
  - Unit tests are 1158/1158, including the golden traces, the hashes and the claim traces, all in Node.
  - e2e: 371 passed and 4 skipped (WebKit), in 34 minutes, with no failures. The axe checks, the new `compressed.spec`, the performance test and the real-time gates all passed.
- **Determinism:** the goldens reproduce in Node and Chromium.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0` (now also checked by `tests/unit/dependencyFloor.test.ts`). There's no WebGPU, and the network is mocked. `npm audit` is 0 again since #237; it needs the network, so it isn't in `npm run check`.
  - Since `b1ec6b6`, `tests/` only gained new files (`compressed.test.ts`, `compressed.spec.ts`, and `devServe.test.ts` in #241). Nothing was weakened.
- **WebKit is still unavailable.** `npx playwright install webkit` fails in this sandbox, so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Unchanged since 12-04 (re-run on `main` `2b3659b`). The rover runs in Chromium at 390×844 touch, standing in for WebKit, with the Hugging Face fetch mocked from the fixture. A humanoid link runs the same open, check, run and share flow, and waits for a brain.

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
  - critic: #229 (ux: a link greets its receiver with version-control words); #221 (ux, a11y); #214 (ux, a11y); #212 (ux); #201 (ux, a11y: a quarter-second press on the pad turns the robot about 85°); #170 and #171 (ux; #170 is a11y); #160 and #161 (ux; #160 is a11y); #150, #151, #152 and #153 (ux; #150, #151 and #153 are a11y); #144 (ux, security); #139 (ux); #75 (core).
- **Low:**
  - qa: #223 (core); #217 (ux); #207 (ux); #189, #185 and #175 (core; #175 is fixed for JavaScript but still open from Python); #166 (ux); #163, #155, #117, #92 and #30 (core); #118, #119, #58 and #50 (ux).
  - critic: #238 (ux, a11y: welcome card buttons drop focus); #234 (core, security: a crafted `Accept-Encoding` stalls `vite preview`; fixed by open PR #245); #230 (ux); #205 (core); #202 (ux); #196 (core); #193 (ux, a11y); #182 (ux, a11y) and #183 (ux); #172 (ux); #140 and #123 (ux); #80 and #61 (core); and #46, #35, #34 and #26.
- **Closed since the last run:** none.

## Log

- 2026-12-11:
  - PR #245 (fix #234): **pass**. Unit 1239/1239; e2e 372 passed + 4 WebKit skips + 2 real-time gates failed under load (`code.spec:113`, `python.spec:109`), both passed alone. #234's repro over HTTP: 11.4 s → 23 ms. `main` `dd38369` is docs only since `c52964f`, so it wasn't re-run. No new qa issues.
- 2026-12-10 (late):
  - No open builder PRs. `main` `c52964f` (#241 merged, dev server only): unit 1205/1205; 109 e2e passed + 1 WebKit skip (compressed, python, sandbox, brainWork, a11y, smoke/perf, exit-test path). #241 reviewed on `main`: pass. #233 confirmed fixed. No new qa issues.
- 2026-12-10:
  - No open builder PRs. `main` `845f7f4` (#237 merged, lockfile only): `npm audit` 0; unit 1172/1172; 107 e2e passed + 1 WebKit skip (python, sandbox, brainWork, a11y, smoke/perf, exit-test path). #237 reviewed on `main`: pass. #159 confirmed fixed. No new qa issues.
- 2026-12-09 (evening):
  - No open builder PRs. `main` `a8edd87` (#228 merged) spot-checked: unit 1169/1169; 93 e2e passed + 1 WebKit skip (brainWork, a11y, smoke/perf, exit-test path). #158 confirmed fixed. No new qa issues.
- 2026-12-09:
  - PR #228 (fix #158): **pass with notes**. Unit 1169/1169; e2e 374 passed + 4 WebKit skips, with no retries.
  - #158's repro was refused on the rover and the G1. The cost boundary at 500 Hz holds (169 wide runs, 170 wide is refused), and an mjlab G1 brain still runs. 3 low notes.
  - `main` `f1590ab` is docs-only since `2b3659b`, so it wasn't re-run. No new issues.
- 2026-12-08 (evening):
  - No open builder PRs. On `main` `2b3659b` (#225 merged): unit 1158/1158; e2e 371 passed + 4 WebKit skips, with no retries.
  - #27 confirmed fixed by #225: 2.99 MB first visit over the LAN, gzip copies byte-identical, hostile requests fall through safely (evidence on the issue). No new issues.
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
