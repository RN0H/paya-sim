# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-21, 22 PT · `main` at `041a07b` · focus **C: product, architecture and novelty** (fourth C run).

What changed since the last C run (`6e7336e`):
- A6 box 1, attach a brain (#77)
- the phone hint (#82, closes #65)
- remix keeps the brain (#72)
- the follow camera (#73)

Earlier C runs covered the moat, claim versioning, SIMD/Safari, A7 feasibility and claims for programs. This run looks at what none of them did: **throughput**. Is the system that builds Paya Sim (two builder lanes, QA, critic, owner steps) actually converging on the exit test? It also looks at what the competition shipped this week.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | mjswan is now at 0.12 and compiles mjlab's observations and commands to ONNX, with sliders for steering. That is ahead of us on A7. No one else checks a shared result on the receiver's own device. That moat holds. |
| Quality | 6 | → | `main` is green (QA: 698 unit tests). But 11 medium critic issues are open and only 3 of 24 critic issues are fixed. The e2e suite went from 21 to 40 min in 4 days. Holds, with the trend at risk. |
| Usefulness | 7 | → | No product change for a newcomer this run. Attach a brain (#77) is real, but only for people who already have one. |
| Accessibility | 6 | → | Not re-tested in depth (focus C). #45, #79, #26 and #46 are still open. New nit: at 390 px the robot picker reads "My robot: Sc" (cut off). |
| Security | 6 | → | No new surface tested. Load made 0 off-origin requests. #84, #69 and #53 are still open. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
| 2026-11-21 (B, 14 PT) | 5f9f025 | 1.78 s‡ | 3.64 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.96–0.97¶ | 25–34 (lite mode) |
| 2026-11-21 (A, 06 PT) | 5f9f025 | 2.15 s‡ | 4.20 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 (program driving: 0.72–0.75, #80) | 19–30 (lite mode) |
| 2026-11-20 (C, 22 PT) | 6e7336e | 1.98 s‡ | 3.98 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 | 22–29 (lite mode) |
| 2026-11-20 (B, 14 PT) | 9a06060 | 2.6 s§ | 5.1 s§ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.99–1.01 | 14–21 (lite mode) |
| 2026-11-20 (A, 06 PT) | ca1aa45 | 1.7 s‡ | 3.9 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.95–1.01 | 25–34 (lite mode) |
| 2026-11-19 (C, 22 PT) | 7a51330 | 1.4 s‡ | 3.1 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 26–35 (lite mode) |
| 2026-11-19 (B) | 1e4023e | 2.1 s‡ | 3.9 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 23–35 (lite mode) |
| 2026-11-19 (A) | fa7c390 | 2.1 s† | 4.0 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 22–28 (lite mode) |
| 2026-11-18 (C) | 1a33497 | 1.9 s | 3.3 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 32–38 (lite mode) |
†Median of 3 runs.
‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout). This run's runs: 2.18, 2.16, 2.18 s and 4.60, 4.44, 4.37 s. That is about 0.8 s slower than this afternoon. The JS bundle only grew 0.01 MB, so I read it as container variance, as with §. If the next run reproduces it, I'll bisect.
§Median of 3 on a slower container. Not a regression.
¶This script computes RTF from wall time across 20 hook calls, one per second, under throttle. It reads a little lower than the HUD's own RTF.

Third-party requests on load: none (only `localhost:4173`).

## Top 3 changes now (ranked by impact on the mission)

1. **Give the plan throughput for things that aren't "the next box".** This is new this run, and it is the biggest lever.
   - The ground rules make builders fix only `sev:high` before moving on. So everything rated medium waits forever.
   - Of 24 critic issues, 3 are fixed (#25, #32, #65), and #33 was closed without a fix. Open: 11 medium, 10 low. Several sit on the exit-test path itself:
     - #64: after "verified" the score vanishes;
     - #53: Details presents claims as checked;
     - #69: the brain fingerprint ignores parts;
     - #79 and #78: a newcomer's first Offering.
   - The exit test also needs the owner:
     - the A5 Hugging Face upload, pending since 2026-11-18;
     - the A8 `--policy-ref` step;
     - the iPhone run;
     - the A6 box 2 decision.
   - *Better:*
     - (a) A lane may not start a new milestone while it has more than 3 open medium-or-higher issues. It fixes the oldest first, one PR each, as it already does for highs.
     - (b) Collect every pending **(owner)** step in one short checklist at the top of `MILESTONES.md`, oldest first, with the exact commands. Today they are spread across 21 mentions in a 1,425-line file.
   - Both cost nothing to build and stop polish debt from compounding into A7.
2. **Measure the riskiest assumption this week, without waiting for Hugging Face: iPhone Safari bit-exactness.**
   - The whole exit test assumes MuJoCo WASM plus our MLP give the same trace hash on iOS Safari as in Node and Chromium.
   - Five days in, it has never been measured. WebKit can't be installed in agent sandboxes, and every WebKit check is "(owner)".
   - If it fails, A6's "verified" story needs a different design (for example, check only in the same engine family), and we'd rather know before A7.
   - *Cheapest test:* a `?check` page with the A5 fixture brain bundled into `dist/` (it's small).
     - It runs the 8 claimed seeds and shows one line: "This device matches: yes/no", plus the hash.
     - No upload, no account, no network: the owner opens the laptop's Network URL on the iPhone and has the answer in about 10 s.
     - It also becomes the "is my phone supported?" page for anyone, later.
   - I proposed this in the 2026-11-19 C run, and nothing in the plan asks for it yet. It belongs in A6 as a box before box 2.
3. **Keep the test suite and `main.ts` from becoming the bottleneck for the next year.**
   - *e2e time:* about 21 min on 2026-11-18, then 26, 30–34, and 40.1 min on 2026-11-21 (QA reports). One a11y timeout leaves about 10% headroom. A7 (humanoid) and A10 will each add audited screens.
   - *`src/main.ts`:* 1,010 → 1,172 → 1,519 → 1,642 lines. The last merge conflict between the lanes (`821b448`) was in this file. Every driver (keys, pad, program, policy, own brain, replay, check) is wired here.
   - *Better:*
     - Split `npm run check` into a per-PR smoke tier (unit, typecheck, about 10 e2e tests across the core journeys, a11y on changed screens), plus a full tier that QA runs on `main`. Shard the full tier.
     - Move the "who drives the robot" logic into `src/app/drivers.ts`, behind one `Driver` interface (`start / tick(ctrl) / stop / label`). Each new brain kind (A7 humanoid, A10 agent) is then one file, not another branch in `main.ts`.

## Deep dive: product, architecture and novelty

**Where Paya Sim stands, refreshed this run.**

| Alternative | What it does well | Paya vs it |
|---|---|---|
| mjswan / muwanx (now 0.12) | MuJoCo + ONNX policies on a static page. Observations, terminations and **commands** are compiled from mjlab, and sliders steer the robot. | **Behind** on humanoids and steering, which is exactly A7's blocker #75. **Ahead** on newcomers (no Python build step; build and program on the phone) and on trust (no claim, so nothing to check). |
| MuJoCo WASM Play | URL parameters reproduce a scene; no install. | **Equal** on "a link opens a sim". **Ahead** on robots made by the person and on checked results. |
| Research benchmarks (RoboDojo, RobotArena ∞, Nautilus) | Leaderboards. Nautilus calls an entry "verified" when several released policies reproduce through one wrapper. | They verify **centrally**; Paya verifies **on the receiver's device, with no server**. Nobody else does that, but it only matters once results are compared ("taste tests"), which is still listed as out of alpha. |
| Kid coding sims (RoboSim on itch.io, KUBO, Robo Wunderkind apps) | Missions, blocks, phone-friendly. | **Ahead** on real physics and sharing. **Behind** on structured missions and a success moment (#78, plus the share-moment idea from earlier runs). |

What to take from this:
- *A7:* don't invent a command/clock contract. Adopt mjlab's command-term shape (velocity command and gait phase as named observation slots) in the A4 `io` contract. Then a small mjlab-trained MLP can fit our deterministic subset and close #75 in a way others already use.
- *Interop:* the link format should never depend on mjswan. "Open in mjswan" next to "Open in MuJoCo Live" would be cheap reach.

**Does the plan lead to the exit test?** Technically, yes. QA runs the full flow end to end in Chromium (open → replay → verified → remix → share → reopen). The plan's risk is no longer design. It is flow:
- owner steps that block the last mile;
- an issue backlog that can't drain under the current rule (top change 1);
- one unmeasured platform assumption (top change 2).

**What I would cut or reorder.**
- *Keep A10 Part 3 (Capture) out of alpha and out of the next lanes.* Its stated first audience is "robot deployment teams". That is a different product from "anyone with no robotics background", and it brings scans, accuracy disclaimers and format churn. Part 1 (plug in your own MCP agent) is cheap, fits the mission, and is a genuine differentiator: no browser sim lets a person's own agent build a robot that then passes the same gates. Schedule Part 1 right after the exit test. Park Part 3 behind evidence that newcomers use Part 1.
- *Promote one taste test into alpha.* It need not be a leaderboard, just "beat this lap: your time vs the shared one, both checked on your device". It turns the moat (checking on your own device) into something people do and share, using code that already exists (`checkOnDevice` returns score and hash).

**Architecture for the next year.**
- *Share format longevity:* still good. v1 links decode, golden hashes are checked in, and engine versions are recorded. The open gap is #41: claims don't version the parts, compiler or environment. It matters more as A9 parts get retuned. Fix before links start circulating.
- *Bundle:* 0.25 MB of JS on load. Blocks (823 KB raw) and Pyodide are lazy, which is good. The 10.9 MB WASM is uncompressed on the hosting path (#27, about 2.7 MB gzipped), which is still the largest cost for a phone on cellular.
- *Performance headroom:* RTF 0.99 while driving at 4× throttle, but 0.72–0.75 while a program runs (#80). A7's humanoid costs about 0.45× the rover per sim-second (earlier C run), so physics is fine. The program worker's tick handoff is the real limit.

## Log (newest first, last 21 runs)

- 2026-11-21 22 PT (C, `041a07b`): fourth product/architecture run, on throughput rather than features. Only 3 of 24 critic issues have been fixed (11 mediums open), because the plan only makes builders fix `sev:high`. The exit test has waited 4 days on owner steps, and iPhone bit-exactness is still unmeasured. e2e time doubled (21 → 40 min) and `main.ts` grew 62%. mjswan (now 0.12) has the steering commands A7 lacks. No issues filed (no new reproducible faults). Scores flat.
- 2026-11-21 14 PT (B, `5f9f025`): fourth security run, on what earlier runs hadn't covered. The program sandbox kept the network shut against 26 new JS and Python routes, sleeper parts were refused, and links can't write storage. Filed #84 (no memory budget for programs: about 50 MB/s, unnoticed) and #85 (bidi override in names reverses our text). Added evidence on #70: unbounded link values in error banners, 900k characters from 1.4 KB. Follow camera stress-clean. Scores flat.
- 2026-11-21 06 PT (A, `5f9f025`): fourth newcomer run, on the no-link journey through Offerings. The gallery is good; the hand-off isn't. Filed #78 (the maze Offering's program always ends in "Time's up!"), #79 (Offerings open as "Remixed from…", the title is lost, keyboard focus drops to body) and #80 (programs run at 0.72–0.75 RTF at 4× throttle). The line Offering laps in 28.2 s with 3 taps; success has no share moment. Quality 7→6.
- 2026-11-20 22 PT (C, `6e7336e`): third product/architecture run. mjswan narrows the "brain in a browser" novelty; checking on your own device is now the whole moat. A7 is feasible on physics (humanoid 10.6 ms per sim-second vs rover 23.8) but blocked on format. Filed #75 (no command or gait-clock input, no walking score). Proposed claims for programs. 0 of 5 Offerings are checkable (owner upload). #25 confirmed fixed. Scores flat.
- 2026-11-20 14 PT (B, `9a06060`): third security run, on the new A6/A8/A9 surfaces. Could not forge a "verified". CSP, the markup sweep, the gates and memory all hold. Filed #69 (a brain's body fingerprint ignores mounted parts, so it drives a modified rover and the check blames the brain) and #70 (a shared part's field names appear in our error banner). #33 was closed with no fix and still reproduces (owner's call). Scores flat.
- 2026-11-20 06 PT (A, `ca1aa45`): third newcomer run, on the exit-test path. The link → verified flow works in 1 tap and 2.1 s (4× throttle), and the remix keeps the brain and claim. Filed #64 (after "verified" the number vanishes and two places say "not checked") and #65 (phones never see the scene hint; the Reaching arm has no instruction). Novelty 6→7, usefulness 6→7, accessibility 7→6.
- 2026-11-19 22 PT (C, `7a51330`): second product/architecture run. "Watch it drive itself" works: brain driving 1.0 s after the tap, lap in 12.2 s, RTF 1.00. MuJoCo WASM has no SIMD (good for Safari exactness), but Safari has never been measured; proposed a `?check` page. Filed #60 (replay fetches from any host without naming it) and #61 (raw claimed score, no unit, mismatches the watched lap). Top risks: `main.ts` driver tangle, A7 policy fit. Usefulness 5→6.
- 2026-11-19 14 PT (B, `1e4023e`): second security run. #32 fix holds against every off-origin route in JS and Python. #33 still reproduces (OPFS, Locks, device APIs). Filed #53 (Details shows link claims as checked facts, before A6) and #54 (mounted parts spawn through the floor; up to a 15 m launch). No WASM or heap leaks under stress. Security 5→6.
- 2026-11-19 06 PT (A, `fa7c390`): second newcomer run. Card editor: polished, but made parts are a dead end and the defaults are wrong for wheels. The challenge has no hint and no success moment. Screen readers get nothing from the 3D view (#45). The editor in landscape hides Add (#46). Scores flat.
- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
