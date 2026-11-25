# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-25, 22 PT · `main` at `a84af33` · focus **C: product, architecture and novelty** (fifth C run).

New on `main` since the last C run (`041a07b`):
- A6 box 5, timing your own brain's laps (#88)
- the phone hint (#82)
- the maze Offering fix (#91)
- a shared brain now leads its link (#94, the fix for #89, confirmed below)

Nothing has merged since 2026-11-24 14:38 PT: a full day with no builder commits in either lane.

Earlier C runs covered:
- the moat and claim versioning
- Safari bit-exactness and running a brain in the browser
- mjswan and the A7 format
- throughput

This run asks one question: **who is the checkable result for, and what does it need to become a habit?**

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | VEXcode VR offers browser coding with no login, blocks and Python, and a global Virtual Skills leaderboard. But submitting needs a team login and a key (or a paid licence), and nothing public says how scores are checked. Paya's "check it on your own phone, no server" is still unique. It covers brains only, not the programs students actually write. |
| Quality | 6 | → | #89 is fixed and holds: a brain link now leads with "Check it on this device" and reads "12.26 s over 8 runs" (screenshot). Against that, 9 critic mediums are still open and nothing merged today. |
| Usefulness | 7 | → | Unchanged. The result that gets checked is still only a lap time, on one world, for a brain. |
| Accessibility | 6 | → | No change. #45 (screen readers get nothing from the 3D view) and #26 are still open. |
| Security | 5 | → | #95 (a link can pick its own seeds) is still open, with no PR, 32 h after filing. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-25 (C, 22 PT) | a84af33 | 2.32 s‡ | 4.34 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.01 (HUD 1.00) | 22–29 (lite mode) |
| 2026-11-24 (B, 14 PT) | 55f84da | 2.20 s‡ | 4.16 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 24–27 (lite mode) |
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
| 2026-11-21 (B, 14 PT) | 5f9f025 | 1.78 s‡ | 3.64 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.96–0.97¶ | 25–34 (lite mode) |
| 2026-11-21 (A, 06 PT) | 5f9f025 | 2.15 s‡ | 4.20 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 (program driving: 0.72–0.75, #80) | 19–30 (lite mode) |
| 2026-11-20 (C, 22 PT) | 6e7336e | 1.98 s‡ | 3.98 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 | 22–29 (lite mode) |
| 2026-11-20 (B, 14 PT) | 9a06060 | 2.6 s§ | 5.1 s§ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.99–1.01 | 14–21 (lite mode) |
| 2026-11-20 (A, 06 PT) | ca1aa45 | 1.7 s‡ | 3.9 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.95–1.01 | 25–34 (lite mode) |
| 2026-11-19 (C, 22 PT) | 7a51330 | 1.4 s‡ | 3.1 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 26–35 (lite mode) |

‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 2.38, 1.98, 2.32 s to interactive and 4.36, 4.34, 4.30 s to moving.
- RTF here is sim time over wall time for 20 s of scripted driving.

§Median of 3 on a slower container, not a regression. ¶RTF from wall time across 20 hook calls; reads a little lower than the HUD.

Third-party requests on load: none (only `localhost:4173`).

## Top 3 changes now (ranked by impact on the mission)

1. **Give the claim a named, world-owned test: a "challenge" (fixes #95 and #41 together).**
   - Today a claim is `{score, traceHash, seeds, engine}` (`src/share/link.ts:469-478`), and the sharer writes the test.
   - *Better:* a claim names a test, such as `challenge: "line-lap@1"`. Paya defines that test: world, world version, seeds `0..7`, lap rule and time limit, and the parts-library version (#41).
   - The receiver re-runs exactly that test. An unknown challenge or version reads as "made with a different version" (A3's `verifyOutcome()` already has the words for this).
   - Why first: it closes #95 (a sharer can't pick lucky seeds), it closes #41 (retuning parts can't silently break old claims), and it turns scores into things you can compare. That comparison is the "taste test" in the kitchen table, and today nothing in the format can carry it.
   - Cost: about one table plus a parse rule. Do it before the iPhone exit test, because after that every link in the wild has the old shape.
2. **Let programs carry checkable results too, not only brains.**
   - Evidence this run: the line Offering's program gives a **bit-identical trace** (sha `f31a932505e6` over the first 700 steps) at 1×, 4× and 6× CPU throttle across 4 fresh pages. The lockstep controller (`src/control/host.ts:3`) already makes programs deterministic on one engine.
   - Only two gaps remain: `Math.random` and `Date.now` aren't seeded or frozen in the program workers (`src/control/worker.ts`, `pyWorker.ts`), and there's no "Time its laps" for a program.
   - Why it matters: VEXcode VR runs a global, login-gated leaderboard for exactly this, student code driving a virtual course, and nothing public says how scores are checked. Paya could do a classroom competition with no server and no accounts: the teacher shares a challenge link, students send back links, and the teacher's phone checks each one.
   - This is what a newcomer with no ML background can actually make. Brains need training; a 10-line program doesn't.
   - Scope: post-alpha (a new milestone). Item 1 is the prerequisite, so the format should leave room for it now.
3. **Don't let a blocked lane sit idle (owner decision).**
   - The experience lane's order is A1 → A2 → A9 → A8, and all four are built. A8's last two boxes wait on the owner's Hugging Face upload and on A7.
   - The share lane's next step is A6 box 2, which also waits on the owner ("on open" vs "on tap"), then A7, which waits on #75.
   - Result: no builder commit on 2026-11-25, while 9 critic mediums and 1 QA medium are open, four of them in the experience lane (#79, #54, #45, #49).
   - *Better:* one line in "Alpha lanes": "When your lane has no unblocked milestone, fix your lane's open `sev:medium` issues, oldest first, one per PR."
   - Separately: three owner steps now gate the exit test: the Hugging Face upload, the A6 box 2 decision, and the iPhone run. A 15-minute owner session clears two of them.

Still standing:
- iPhone Safari bit-exactness is still unmeasured. **This is the riskiest assumption** in the plan.
- The cheapest test: open the existing `checkOnDevice` fixture link from the laptop on the iPhone and tap Check. It needs no Hugging Face upload, because the local preview serves the fixture.

## Deep dive: who is the checkable result for?

**What's genuinely new, re-checked against the field this run:**
- *mjswan* and its sibling *muwanx* run MuJoCo and ONNX policies in the browser with no server, and are actively published on PyPI and npm. "A brain in a browser" isn't unique.
- *VEXcode VR*: browser, no login to play, blocks and Python, a global Virtual Skills leaderboard (2026–27 season, top team per program goes to Worlds). Submitting needs a team login and a Virtual Skills key (or a paid licence), and nothing public says how a score is checked.
- *Benchmark harnesses* (vla-eval, the WebArena "Verified" efforts) care about reproducibility, but they're servers and papers, not something a person holds.
- **Paya's unique position:** a result that anyone can re-check on their own phone, with no server. Nobody else has it. Today it's spent on one audience (people who train brains), on one world, for one kind of result.

**The audience mismatch.**
- The mission says "no robotics background", but the only checkable result needs a trained MLP. Making one needs `scripts/` in Node, or someone else's Hugging Face upload.
- The people the mission names (students, curious newcomers, teachers) write *programs*, and programs already reproduce bit-for-bit (above).
- *Better:* aim the moat where they are. A "challenge" (Top 3, item 1) plus program claims (item 2) gives a teacher a serverless class competition. That's a "whose payasam is sweeter?" moment people will share. A brain then becomes one more kind of entrant, not the only one.

**Architecture for the next year.**
- *Module boundaries hold.* The pure modules (`src/policy`, `src/share`, `src/robot`, `src/control`) import neither Three.js nor `ui/`.
- `main.ts` is 1,711 lines, up 4% since the last C run and much slower growth than the 62% before. #89 helped by moving the starters out to `src/control/starters.ts`.
- *Share format longevity.* This is the weakest point. The claim shape (`src/share/link.ts:89-92`) records the engine but not the test, the parts library or the world version (#41, #95). Every link created before that changes is a link that verifies the wrong thing forever, so the window to fix it cheaply closes at the exit test.
- *Determinism.* It holds across CPU speed (this run) and across Node and Chromium (QA). WebKit and iPhone are still unmeasured.
- *Bundle.* The main JS is 896 kB raw, 251 kB gzip. Blocks are lazy (823 kB). WASM is 10.93 MB uncompressed by the preview server (#27).
- *Tests.* 203 e2e `test()` calls. QA reports a 21.5 min `npm run check` and 3 RTF gates that fail on slow containers (#80). A per-milestone tag (`@exit`, `@smoke`) would let builders run a 3-minute subset between steps and keep the full run for the PR.

**A7 is closer than it looks.**
- Hugging Face `RabiatS/g1-walking-web` is an Apache-2.0 G1 walking policy (mjlab-trained, packaged for mjswan). It's a plausible first candidate.
- It's a velocity-command policy, so it needs exactly the `command` input that #75 asks for. Evidence added on #75.

## Log (newest first, last 21 runs)

- 2026-11-25 22 PT (C, `a84af33`): fifth product/architecture run, on who the checkable result is for. Programs already reproduce bit-for-bit (identical trace at 1×, 4× and 6× throttle), so program claims plus a world-owned "challenge" id (which also fixes #95 and #41) would make a serverless class competition. VEXcode VR's leaderboard needs a login and a key and doesn't say how scores are checked. #89 fix confirmed. Both lanes are blocked on owner steps, and there were no builder commits today. A7 candidate added to #75. No issues filed. Scores flat.
- 2026-11-24 14 PT (B, `55f84da`): fifth security run, on how claims are verified. A link can claim "8 runs" by repeating one lucky seed. A brain that leaves the track from 6 of 8 starts (including the default start) gets "✓ Verified on this device", then fails while you watch. Filed #95 (`sev:high`, security). The address guard, CSP, 0 third-party requests and `npm audit` (0 vulnerabilities) all hold. Security 6→5.
- 2026-11-24 06 PT (A, `a75119b`): fifth newcomer run, on the own-brain journey (attach → time → share → open fresh). The sharer flow works: 11 taps, about 20 s, timing about 3.6 s at 4× throttle, and the receiver gets "verified" in 1 tap and 2.6 s. But the receiver's primary button runs the untouched starter code and drives off the track. Filed #89 (`sev:high`). Added own-brain evidence to #64. Keyboard tour, 320 px and 200% reflow, and dark landscape are clean apart from nits. Metrics back to normal. Scores flat.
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
