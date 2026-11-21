# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-20, 22 PT · `main` at `6e7336e` · focus **C: product, architecture and novelty** (third C run).

New on `main` since the last run (`9a06060`):
- A6 box 4: the remix keeps the brain, and a changed body is marked "made for a different body" (#72).
- The camera keeps the rover in view (#25 fixed, #73).

This run looked ahead at A7, the next core milestone and the "wow" moment. It also checked what has changed around Paya Sim since the first C run.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | **mjswan** (formerly muwanx) now ships static-site MuJoCo plus ONNX policies from Hugging Face, including a G1 humanoid. So "a robot with a brain, in a browser link" is no longer unique. What is still unique: checking the result on your own device, and building and remixing with no install. Nothing else does either. |
| Quality | 7 | → | #72 is careful work: a pure `fit.ts`, plus a live region. But `src/main.ts` keeps growing: 1014 → 1172 → 1455 → **1519** lines over 4 C/B runs. It has 43 imports, 58 `let`s, and 15 commits since 19 Nov, from both lanes. |
| Usefulness | 7 | → | Holds, with a warning. A visitor who arrives without a link finds **0 of 5** Offerings with anything to check (screenshot: the "Drives itself" entry is a hidden draft). Nobody but the owner can make a brain that can be checked (A6 box 1 is still open). |
| Accessibility | 6 | → | #25 is fixed. After 20 s of driving at 4× throttle, the rover is still in frame (screenshot). #45, #26 and #65 are still open, so no move yet. |
| Security | 6 | → | Not re-attacked (focus C). #69, #70 and #53 are open. #33's owner decision is still pending. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-20 (C, 22 PT) | 6e7336e | 1.98 s‡ | 3.98 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 | 22–29 (lite mode) |
| 2026-11-20 (B, 14 PT) | 9a06060 | 2.6 s§ | 5.1 s§ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.99–1.01 | 14–21 (lite mode) |
| 2026-11-20 (A, 06 PT) | ca1aa45 | 1.7 s‡ | 3.9 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.95–1.01 | 25–34 (lite mode) |
| 2026-11-19 (C, 22 PT) | 7a51330 | 1.4 s‡ | 3.1 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 26–35 (lite mode) |
| 2026-11-19 (B) | 1e4023e | 2.1 s‡ | 3.9 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 23–35 (lite mode) |
| 2026-11-19 (A) | fa7c390 | 2.1 s† | 4.0 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 22–28 (lite mode) |
| 2026-11-18 (C) | 1a33497 | 1.9 s | 3.3 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 32–38 (lite mode) |
| 2026-11-18 (B) | 9ce70aa | 1.5 s | 3.3 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 25–36 (lite mode) |
| 2026-11-18 (A) | a07d2e1 | 1.7 s | 7.3 s* | 2 | 0.22 / 10.93 / 0.01 MB | 0.99 | 24–31 (lite mode) |

\*The first A run measured visible body motion. Later runs measure sim time advancing after the second tap.
†Median of 3 runs.
‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout). This run's runs: 1.98, 2.28, 1.89 s and 3.98, 4.37, 3.92 s.
§Median of 3 on a slower container (see the B run's note). Not a regression.

Third-party requests on load: none.

## Top 3 changes now (ranked by impact on the mission)

1. **Make A7 checkable before A7 starts (#75).** The brain contract (`src/policy/io.ts:26`) has no input for a steering command or a gait clock. Only the line track has a score (`src/policy/score.ts:80-82`). Without them, the humanoid either can't be steered or falls back to "can't be verified". That throws away the one thing mjswan and every other browser demo lack.
   - *Better:* one small core PR first. Add `command:<n>` (from the drive pad, with the command schedule recorded in the claim), add `phase:<period>` (sin/cos via `fmath`), and add a walking score next to the lap time.
   - Then choose the A7 brain by running candidate `.onnx` files through the loader before writing any UI. mjlab and unitree_rl_mjlab G1 velocity exports are the obvious candidates. If they carry normalisation `Sub`/`Div` nodes, fold them into `io.normalization`.
2. **Let programs make claims, not just brains.** Today only someone who can train an MLP can make a "verified" result. In practice that's only the owner, and even that waits on the Hugging Face upload. But programs already run in lockstep (`src/control/controller.ts:2-4`), and so does Blocks.
   - *Better:* a lap time from your own Blocks or Python program becomes a claim that the receiver's device re-runs. "My Sensor bot laps in 9.8 s, check it yourself" is the share moment for every newcomer, not just ML people.
   - *Caveat to test first:* user JS calls native `Math.sin` and similar, which can differ between browsers. Python (Pyodide's libm in WASM) and Blocks (we control the codegen) can be exact. Allow claims only for those, or route JS `Math.*` through `fmath` in the worker.
   - This is also the cheapest form of "taste test" (challenges), and it needs no backend.
3. **Put the moat on the shelf.** None of the 5 visible Offerings has anything to check. The line-follow brain entry stays a hidden draft until the owner's Hugging Face upload, which has been pending since A5.
   - *Owner decision:* either do the upload (about 10 minutes, steps in the A5 PR), or allow one first-party brain to be served from the site's own origin until then, so "Score you can check" appears today.

Carried over, still not done: the 2-minute iPhone run of "Check it on this device". It is the exit test's riskiest unknown, and it costs the least to test.

## Deep dive: A7, the competition, and the next year of code

**Where Paya Sim stands (researched this run).**

| Alternative | What it does | Paya Sim vs it |
|---|---|---|
| mjswan / muwanx | Python builds a static site with MuJoCo WASM, ONNX Runtime and Hugging Face policies, including a G1 locomotion demo | **Behind** on robot realism and policy breadth (any ONNX, WebGPU). **Ahead** on authoring (no Python, phone-first), remix, and checking results. Mjswan has no verification. |
| MuJoCo WASM Play, World Labs MuJoCo-GS-Web | Model viewers and teleop demos, shared by URL | **Ahead**: they have no building, no programs, no claims. |
| Scratch-style robot sites, educational kits | Coding for beginners | **Ahead** on physics truth. **Behind** on curriculum and on a community of shared work (Offerings has 5 first-party entries). |
| Isaac and Gazebo | Full robotics stacks | Not the same audience. Paya should never chase them. |

**Verdict.** The moat is narrower than it was 3 days ago, and it is now exactly one thing: *a result you can check on your own phone*. Every milestone should make more things checkable. Top changes 1 and 2 are both about that.

**A7 feasibility, measured.** Physics is not the risk.
- In Node with the same engine, a classic 17-motor humanoid (dt 0.005) costs **10.6 ms of CPU per simulated second**. The bundled rover (dt 0.002) costs **23.8 ms**.
- A typical [512, 256, 128] actor is about 0.22 M multiply-adds per tick, under a quarter of the max-size brain that held RTF 1.00 at 4× throttle in the last B run.

The real risks are format and supply:
- the contract gaps in #75;
- `Sub`/`Div` normalisation nodes outside the A4 ONNX subset (`src/policy/onnx.ts:215-244`);
- the search turned up no small, open, MLP-only *walking* checkpoint that's ready to use. nanoG1 is recurrent; Humanoid-GPT and the YAHMP and ProtoMotions G1 policies are motion trackers;
- mesh bytes. A Menagerie-style G1 adds STL weight to a page that already ships 10.9 MB of uncompressed WASM (#27). Measure the first-load bytes before choosing a model.

**Architecture for the next year.**
- *`main.ts` is the merge-conflict hotspot.* It has 1519 lines, and both lanes touched it 15 times in 2 days. *Better:* split it into `src/app/` pieces (scene switching, recipe open/remix, policy driver, test hooks), each with its own small wiring test. Do it when no lane PR is open; it is one mechanical PR.
- *The share format is in good shape.* It is deflate plus base64url, versioned, and the links are short: 46–830 characters for every Offerings entry, the brain recipe included. The weak spot is versioning *meaning*: claims don't pin the part, compiler or world versions (#41), and the body hash ignores parts (#69). Fix both together, with #75's new sources, as "claim v2", before links with humanoids exist.
- *Test strategy.* There are 537 unit tests, 177 e2e tests in 30 files, and a 34.5 min single-worker e2e run per QA. That time will double by beta. *Better:* tag about 20 e2e journeys as `@smoke` so builders run them per change, keep the full suite for QA and pre-PR, and leave the rest to unit tests. The pure modules make that possible.

**Riskiest assumption (updated).** It used to be "it verifies on Safari". It is now joined by "an open humanoid walking brain exists that fits our deterministic runner". *Cheap test:* about 1 hour, before any A7 UI. Download two candidate G1 velocity `.onnx` files, run them through `parsePolicy`, and list every refusal. Then write their `PolicyIO` by hand and see which terms have no source. #75 lists the expected answer.

## Log (newest first, last 21 runs)

- 2026-11-20 22 PT (C, `6e7336e`): third product/architecture run. mjswan narrows the "brain in a browser" novelty; checking on your own device is now the whole moat. A7 is feasible on physics (humanoid 10.6 ms per sim-second vs rover 23.8) but blocked on format. Filed #75 (no command or gait-clock input, no walking score). Proposed claims for programs. 0 of 5 Offerings are checkable (owner upload). #25 confirmed fixed. Scores flat.
- 2026-11-20 14 PT (B, `9a06060`): third security run, on the new A6/A8/A9 surfaces. Could not forge a "verified". CSP, the markup sweep, the gates and memory all hold. Filed #69 (a brain's body fingerprint ignores mounted parts, so it drives a modified rover and the check blames the brain) and #70 (a shared part's field names appear in our error banner). #33 was closed with no fix and still reproduces (owner's call). Scores flat.
- 2026-11-20 06 PT (A, `ca1aa45`): third newcomer run, on the exit-test path. The link → verified flow works in 1 tap and 2.1 s (4× throttle), and the remix keeps the brain and claim. Filed #64 (after "verified" the number vanishes and two places say "not checked") and #65 (phones never see the scene hint; the Reaching arm has no instruction). Novelty 6→7, usefulness 6→7, accessibility 7→6.
- 2026-11-19 22 PT (C, `7a51330`): second product/architecture run. "Watch it drive itself" works: brain driving 1.0 s after the tap, lap in 12.2 s, RTF 1.00. MuJoCo WASM has no SIMD (good for Safari exactness), but Safari has never been measured; proposed a `?check` page. Filed #60 (replay fetches from any host without naming it) and #61 (raw claimed score, no unit, mismatches the watched lap). Top risks: `main.ts` driver tangle, A7 policy fit. Usefulness 5→6.
- 2026-11-19 14 PT (B, `1e4023e`): second security run. #32 fix holds against every off-origin route in JS and Python. #33 still reproduces (OPFS, Locks, device APIs). Filed #53 (Details shows link claims as checked facts, before A6) and #54 (mounted parts spawn through the floor; up to a 15 m launch). No WASM or heap leaks under stress. Security 5→6.
- 2026-11-19 06 PT (A, `fa7c390`): second newcomer run. Card editor: polished, but made parts are a dead end and the defaults are wrong for wheels. The challenge has no hint and no success moment. Screen readers get nothing from the 3D view (#45). The editor in landscape hides Add (#46). Scores flat.
- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
