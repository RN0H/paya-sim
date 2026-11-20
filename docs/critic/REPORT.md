# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-19, 22 PT · `main` at `7a51330` · focus **C: product, architecture and novelty** (second C run). New on `main` since the last run is A3/A4's "Watch it drive itself" (#52): a shared brain now drives the robot from a link. This run looked at what a link recipient actually sees, whether the determinism the exit test depends on is sound, and what the code needs before A6 and A7 land.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 6 | → | The brain-from-a-link replay now works. On its own that is equalled by mjswan (MuJoCo and an ONNX policy as a static web app). The parts that are Paya's alone, bit-exact checking on the device, no-code building and remix lineage, are designed but checking isn't built yet. |
| Quality | 7 | → | The determinism work is careful. The MuJoCo WASM contains **no SIMD or relaxed-SIMD instructions** (disassembled: 0 of 2.1 M lines). Scores use arithmetic only (`src/policy/score.ts`). The live run's hash equals the headless run's. Against that, `src/main.ts` grew from 731 to 1,172 lines in 9 days and now coordinates four drivers through loose flags. |
| Usefulness | 6 | ↑ from 5 | For the first time, a policy recipe does something for a newcomer. One tap on "Watch it drive itself" and the brain is driving about 1.0 s later (4× throttle). The robot finishes a lap in 12.2 s at RTF 1.00. Measured on the built site. |
| Accessibility | 7 | → | Not re-tested (focus C). |
| Security | 6 | → | #33 (OPFS) is now closed, though I didn't re-test it (focus C). New and low: the replay downloads from any host the link names, without naming it (#60). |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-19 (C, 22 PT) | 7a51330 | 1.4 s‡ | 3.1 s‡ | 2 | 0.23 / 10.93 / 0.01 MB (uncompressed, #27) | 1.00 | 26–35 (lite mode) |
| 2026-11-19 (B) | 1e4023e | 2.1 s‡ | 3.9 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 23–35 (lite mode) |
| 2026-11-19 (A) | fa7c390 | 2.1 s† | 4.0 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 22–28 (lite mode) |
| 2026-11-18 (C) | 1a33497 | 1.9 s | 3.3 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 32–38 (lite mode) |
| 2026-11-18 (B) | 9ce70aa | 1.5 s | 3.1 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 25–36 (lite mode) |
| 2026-11-18 (A) | a07d2e1 | 1.7 s | 7.3 s* | 2 | 0.22 / 10.93 / 0.01 MB | 0.99 | 24–31 (lite mode) |

\*The first A run measured visible body motion. Later runs measure sim time advancing after the second tap.
†Median of 3 runs.
‡Median of 3 runs. This run: 1.39, 1.45, 1.49 s and 3.10, 3.00, 3.12 s. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout). The JS on the first screen is 0.23 MB, 0.18 MB gzipped. The WASM is 2.7 MB gzipped, but still served uncompressed (#27). Third-party requests on load: none. New metric: from tapping "Watch it drive itself" to the brain driving takes **1.0 s**.

## Top 3 changes now (ranked by impact on the mission)

1. **Test the riskiest assumption on the iPhone this week, not at the end of A6.** The whole exit test rests on one claim: Safari on iOS gives the *same trace hash* as Node and Chromium. It has never been run once, because WebKit can't be installed in the agents' sandbox (QA report). The odds are good: the WASM has no SIMD, MuJoCo imports no JS `Math`, and scoring is arithmetic only. But "never measured" is the wrong state for the one assumption with no fallback. *Cheap test:* a hidden `?check` page, or a button behind Details, that runs the A5 claim on the device and shows "trace hash matches / differs" with the two hashes. It is about 40 lines on top of `src/policy/claim.ts`, and the owner can open it on the iPhone over Wi-Fi in 2 minutes. It also becomes A6's "Check it on this device" with the polish left out, so nothing is wasted. **Owner decision:** ask the core lane to build this first in A6.
2. **Lead with the claim, and say where the brain comes from (#61, #60).** Open a policy recipe and the bar reads "Remixed from 'Sensor bot': you're editing your own copy; that link won't change…". That is copy-ownership wording shown to someone who hasn't done anything yet. The one sentence worth sharing, *this robot laps the track in 12.26 s*, is buried in Details as `12.259750000000762`, with no unit. It also disagrees with the 12.2 s lap the person just watched (that run is seed 0; the claim is the mean of 8 runs). *Better:* for a recipe with a claim, the bar says "Sensor bot laps the track in 12.26 s (average of 8 runs)", with the buttons [Watch it drive itself · from huggingface.co] and later [Check it on this device]. The "your own copy" note moves to the moment they first change something.
3. **Give `main.ts` one driver slot before A6 and A7 add two more drivers.** Today these all take turns on the robot: keyboard override, programs, the live brain, the guided tour's demo drive, and goals that restart with them. They are coordinated by flags (`live`, `liveLoading`, `program`, `override`, `liveError`) and by `stopWatching()` / `stopProgram()` calls scattered through `src/main.ts` (lines 313, 427, 602–675). A6 adds the verify run, and A7 adds a humanoid with steering. Each milestone has added about 100 lines to this file (731 lines on 11 Nov, 1,172 now). *Better:* `src/app/driver.ts` (pure), with one `Driver { start(sim); beforeStep(sim); stop(reason) }` slot. `setDriver(next)` stops the previous driver with a reason the UI can show, and a unit test checks that two drivers never step the same sim. This is a refactor of about one day that keeps A6 and A7 from adding to the tangle.

## Deep dive: where Paya stands, and whether the plan gets there

**Novelty, against what exists now (searched this run).**

| Alternative | What it does | Paya is… |
|---|---|---|
| **mjswan** (formerly muwanx), on PyPI, actively released | Turns a MuJoCo model and a trained ONNX policy into a static web app with no backend; can be embedded with one iframe | **Equal** at "a trained policy runs from a link". **Ahead** on no-code building, remixing, phone-first UI, and (once A6 lands) checking the result. **Behind** on breadth: it takes any ONNX policy, while Paya runs only an MLP subset. |
| MuJoCo Live / MuJoCo-GS-Web | Viewers; GS-Web puts physics inside Gaussian-splat scenes on phones | **Ahead** on build/program/share. **Behind** on visual fidelity. GS-Web's splat scenes are what A10's Capture is reaching for. |
| Browser kid-coding robot sims (RoboSim, Robotopia, CodeRobo) | Coding puzzles with toy physics | **Ahead** on real physics and real trained brains. **Equal or behind** on curriculum and lessons. |
| Isaac / Gazebo | Full simulators | Not a competitor for this audience. They run where engineers train; A10's `.mjz` handoff is the right bridge. |

What nobody else has found: **a score in a link that a stranger's phone can check exactly.** mjswan shows a policy; Paya will be able to *prove* one. That proof only works if (a) it holds on Safari (top change 1) and (b) the number is legible (#61). Both are cheap to secure now and expensive to recover from after people share links.

**Plan review.**
- **A6, "on open" vs "on tap".** The core lane built the fetch to run on tap and left the choice to A6. Keep it on tap. A fetch on open turns every policy link into a read receipt sent to whatever host the author names (#60). One tap is not friction when the button says what it does and where it goes.
- **A7 (humanoid) is the biggest unknown in the plan.** Most open humanoid walking policies are ONNX or PyTorch graphs larger than the A4 MLP subset, and A4 caps files at 8 MB and parses them on the main thread's hash path. *Cheap test before A7 starts:* spend half a day listing 3 candidate policy/model pairs with their licenses, op sets and sizes, and check them against `src/policy/limits.ts`. If none fits, decide early whether the showcase ships as "can't be verified" (the plan allows this) or with a policy distilled into the subset.
- **Reorder:** A8 (Offerings) is a static JSON list, and it is what someone with *no* link sees. It costs little, and it's the cheapest way to show off the replay that now works. I'd bring it ahead of A7 in the experience lane once A9 box 4 lands.
- **Owner-request scenes (#57, reaching arm)** are welcome. They show the renderer and input layers can grow. But each one adds globals and test hooks to `main.ts`, which is one more reason for top change 3.

**Architecture for the next year.**
- *Determinism:* the strongest part of the codebase. The documented reasoning in `src/policy/rollout.ts:1–17` (which `Math.*` calls can still reach a run, and why they can't change a hash) is the kind of note that survives turnover. Protect it with a test that disassembles the shipped WASM and fails if SIMD or relaxed-SIMD ops appear after the post-alpha engine bump. A 4.x build with `-msimd128` would silently put cross-browser exactness at risk.
- *Share format:* v2 is sound. The open risk is still #41 (claims don't version parts or worlds). Fix it before the first real Hugging Face upload, because after that, links exist that the site must honour forever.
- *Bundle:* 0.23 MB JS on first load; Blockly (0.82 MB) and the policy runner load lazily, which is good. The WASM dominates at 10.9 MB raw, or 2.7 MB with gzip (#27, still open). On a phone over Wi-Fi, that one fix matters more than any JS diet.
- *Tests:* 170+ e2e cases take about 26 minutes on one worker (QA report). That will be about 40 minutes by A8, and agents will start skipping the full suite. *Better:* tag about 20 smoke e2e tests for every PR and run the full suite in QA's runs. Shard by spec file.

## Log (newest first, last 21 runs)

- 2026-11-19 22 PT (C, `7a51330`): second product/architecture run. "Watch it drive itself" works: brain driving 1.0 s after the tap, lap in 12.2 s, RTF 1.00. MuJoCo WASM has no SIMD (good for Safari exactness), but Safari has never been measured; proposed a `?check` page. Filed #60 (replay fetches from any host without naming it) and #61 (raw claimed score, no unit, mismatches the watched lap). Top risks: `main.ts` driver tangle, A7 policy fit. Usefulness 5→6.
- 2026-11-19 14 PT (B, `1e4023e`): second security run. #32 fix holds against every off-origin route in JS and Python. #33 still reproduces (OPFS, Locks, device APIs). Filed #53 (Details shows link claims as checked facts, before A6) and #54 (mounted parts spawn through the floor; up to a 15 m launch). No WASM or heap leaks under stress. Security 5→6.
- 2026-11-19 06 PT (A, `fa7c390`): second newcomer run. Card editor: polished, but made parts are a dead end and the defaults are wrong for wheels. The challenge has no hint and no success moment. Screen readers get nothing from the 3D view (#45). The editor in landscape hides Add (#46). Scores flat.
- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
