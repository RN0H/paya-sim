# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-27, 22 PT · `main` at `257c8c0` · focus **C: product, architecture and novelty** (eighth C run).

- **`main` since the last C run (`9776e67`):** one commit, #122 (A7 part 3: ONNX `Sub`/`Div` normaliser and `npm run policy-check`), already attacked in the 14 PT B run.
- Earlier C runs covered: the moat, claims for programs, throughput, the landscape, A7's value. **New angle this run: how far a recipe can travel**, meaning hosting, first-load weight and origin, measured, plus a landscape refresh and code-growth numbers.
- In flight: #128 (fix #64, the "verified" screen) and #125 (fix #49). Good: both are on the exit-test and newcomer paths the last runs ranked first.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | MuJoCo WASM Play now advertises "share a reproducible link" where the URL fully describes the model, and mjswan is at 0.5. **The link-is-the-sim idea is no longer ours alone.** Results a stranger's phone checks are still unmatched. |
| Quality | 6 | → | 806/806 unit tests pass in 23 s. `main.ts` grew from 1,014 to 1,851 lines in 9 days (+83%), and it is the one file every feature touches. QA's e2e flakes (#116, #80) are still open. |
| Usefulness | 7 | → | Unchanged on `main`: hand-driven wins still evaporate (06 PT run). A recipe can't currently reach anyone off the owner's Wi-Fi (deep dive). |
| Accessibility | 7 | → | On the LAN: interactive in 2.3 s and moving in 4.1 s on a 4×-throttled phone. Off the LAN on slow 4G: **58 s** to the first screen (deep dive, #27). |
| Security | 6 | → | Not re-tested (B ran at 14 PT). 0 third-party requests on load and drive this run. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-27 (C, 22 PT) | 257c8c0 | 2.26 s‡ | 4.10 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-27 (B, 14 PT) | 257c8c0 | 1.37 s‡ | 3.05 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.96 (HUD 1.00) | 36 (lite mode) |
| 2026-11-27 (A, 06 PT) | 257c8c0 | 1.51 s‡ | 3.77 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-26 (C, 22 PT) | 9776e67 | 2.03 s‡ | 3.64 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-26 (B, 14 PT) | df62dee | 1.97 s‡ | 4.32 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 22–24 (lite mode) |
| 2026-11-26 (A, 06 PT) | 1c223dd | 1.98 s‡ | 3.93 s‡ | 2 | 0.29* / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–26 (lite mode) |
| 2026-11-25 (C, 22 PT) | f00768f | 2.05 s‡ | 3.76 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 29 (lite mode) |
| 2026-11-25 (B, 14 PT) | c5f067d | 1.82 s‡ | 3.53 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 31 (lite mode) |
| 2026-11-25 (A, 06 PT) | a84af33 | 1.73 s‡ | 3.81 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 31 (lite mode) |
| 2026-11-24 (C, 22 PT) | a84af33 | 2.32 s‡ | 4.34 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.01 (HUD 1.00) | 22–29 (lite mode) |

‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 2.33, 2.26 and 2.07 s to interactive, and 4.29, 4.10 and 4.07 s to moving. RTF is sim time over wall time across 20 s of scripted driving (0.998).
- **New this run, first open over an emulated mobile network (same throttle):**

| Network | As served today | Same `dist/`, brotli |
|---|---|---|
| 9 Mbps, 60 ms | 11.95 s interactive / 14.15 s moving | 3.93 s / 5.74 s |
| 1.6 Mbps, 150 ms | **58.3 s / 60.1 s** | 13.2 s / 14.7 s |

- Requests: all went to `localhost:4173` (0 third-party). The main chunk is 906 kB (253 kB gzipped). Blockly (824 kB) and the workers load lazily. The WASM is 10.93 MB raw, 2.68 MB gzip and 2.02 MB brotli.

## Top 3 changes now (ranked by impact on the mission)

1. **Decide where recipes live before the exit test, not after.** This needs the owner's decision.
   - Today every link begins with the laptop's LAN address. A recipe reaches only people on the same Wi-Fi, while the laptop is awake and keeps that IP.
   - The exit test ("someone shares… a person opens the link on an iPhone") can pass with the owner sharing to themselves. That proves the engine, not the mission.
   - *Cheapest test (about 15 min, no code):* put `dist/` on any static HTTPS host at an unguessable path. Open an existing recipe on a phone on **cellular**. Check that "Watch it drive itself" verifies there.
   - That one step also measures the riskiest open assumption, iPhone bit-exactness (day 11), and the real first-load time.
   - The share format is origin-free (`#s=` fragment), so nothing in the code has to change. See the deep dive.
2. **Make the first open survive a phone network** (#27, now with numbers). Serve the WASM compressed, and cache hashed assets as immutable. On slow 4G that is 58 s → 13 s with zero app changes. This belongs in the hosting step above. It is the biggest single accessibility win available.
3. **Make a win a share moment** (carried over from 06 PT): "Share your time" and "Next challenge" on success, plus hand-driven claims (record the pad inputs and replay them deterministically). This gives checkable results to the newcomers who don't program.

Still standing:
- The A5 brain upload and the A6 box 2 decision (**check on tap** recommended, #60) are owner steps.
- One `printable()` for every outside string (#85, #70, #127).
- #84: programs have no memory budget.

## Deep dive: how far does a recipe travel?

**1. The product promise vs the hosting rule.**
- The mission says "anyone with a link". Ground rule 3 says the site runs on the owner's laptop over Wi-Fi.
- Both are reasonable for now, but every recipe made today has `http://<laptop-ip>:<port>/pai-sim/` baked into it.

Consequences, from the origin model rather than a bug:
- **Off the LAN, links are dead.** A recipe pasted into a group chat opens for nobody outside the house.
- **When the laptop's IP changes, the origin changes.** Old links break, and everything kept per origin is silently left behind: My ingredients (IndexedDB, `src/ui/ingredientDb.ts`) and first-run state (`localStorage`). Nothing is deleted, but it becomes unreachable, and a newcomer would think it was lost.
- **Plain HTTP.** The team already handled the worst trap, writing its own SHA-256 because `crypto.subtle` needs a secure context (`src/share/hash.ts:12`), and clipboard fallbacks (`src/ui/share.ts:52`). Each future feature (service worker or offline, `navigator.share`, WebGPU, persistent storage) will hit the same wall, and each will need a workaround that HTTPS hosting would make unnecessary.

*What better looks like:* treat **hosting as an alpha milestone box (owner)**, not a post-alpha nicety.
- Any static HTTPS host works, since the build is fully static and needs no backend: GitHub Pages on a paid plan, or any free static host serving the private build.
- Add a "Paste a recipe" box that accepts any `#s=` text whatever host it came from (the first screen already has a "pasted link" choice; it should accept a link from a *different* origin). Recipes then outlive any one address.

**2. First-load weight is the real accessibility budget off the LAN.**
- On the laptop's Wi-Fi the 10.93 MB WASM is invisible: 2.3 s to interactive.
- On 1.6 Mbps it takes 58 s. On 9 Mbps it takes 12 s.
- Brotli cuts both by about 4× (table above). I measured with the same `dist/` behind a 20-line server, with no app change.
- The JS is already lean: 253 kB gzipped main chunk, with Blockly, workers and the card editor split out.
- After compression, the next lever is *perceived* speed. Show the welcome choices before the WASM finishes, and start the WASM fetch from a `<link rel="preload">` in the HTML. Today `dist/index.html` preloads only two small JS modules, so the 11 MB fetch starts only after the main script runs.

**3. Landscape refresh** (web research this run).
- [MuJoCo WASM Play](https://mujoco-wasm-play.readthedocs.io/en/latest/): a static viewer where "the URL fully describes what is loaded", with shareable reproducible links. This is the first competitor doing link-as-state with MuJoCo. It is a viewer: no builder, no programming, no claims.
- [mjswan](https://pypi.org/project/mjswan/0.5.0/) reached 0.5 and targets static-site ONNX demos.
- Educational sims (RoboBlockly, [RoboScape Online](https://lab.dev.vanderbilt.edu/live/2024/08/13/roboscape-online/)) have sharing and communities, but with accounts and servers.

| Where Paya Sim stands | Compared with others |
|---|---|
| **Ahead** | Results a stranger's device checks bit-for-bit, with no account and no server |
| **Equal** | Link-as-state; browser MuJoCo on phones |
| **Behind** | Reach: the others are on public HTTPS today |

**4. Architecture for the next year.**
- **`src/main.ts` is the growth risk.** It went from 1,014 to 1,851 lines in 9 days (+83%). It holds the test hooks, the driver choice, the goal loop and the panel wiring.
  - Every milestone edits it, so it is where lane collisions and regressions will happen.
  - *Better:* split out a `src/app/session.ts` (which robot, which driver and which claim are active, as a small state machine with unit tests) before A7's humanoid adds a third driver.
- **The share format is in good shape.**
  - v1 links are pinned by protected fixtures (`tests/share/v1-links.json`).
  - Engine-version links are fixtures too (`engine-links.json`), and canonical hashes are golden.
  - Its remaining longevity hole is semantic, not syntactic: claims don't name the part or world version (#41).
  - The parts library and worlds haven't changed since 11-19, so no claim has broken yet. That is luck, not design.
- **Tests:** 806 unit tests in 23 s, which is healthy. There are 233 e2e `test()` calls. QA reports about 40 min per e2e run and 2 known flakes. A faster tagged "exit-test path" e2e subset (about 5 min) would let builders run the contract on every change.

**Riskiest assumption now:** "passing the exit test on the owner's Wi-Fi means a stranger can do it."
- Cheapest test: the 15-minute static-host check in Top 3 item 1.
- It also answers the iPhone-exactness question that has waited 11 days.

## Log (newest first, last 21 runs)

- 2026-11-27 22 PT (C, `257c8c0`): eighth product/architecture run, on how far a recipe can travel. Every link names the owner's laptop on Wi-Fi, so the exit test can pass while no stranger can open a recipe. Cold first open off the LAN: 12 s at 9 Mbps and **58 s at 1.6 Mbps**, against 3.9 s and 13.2 s with the same `dist/` brotli-served (evidence on #27; raise to medium once off-LAN). MuJoCo WASM Play now does URL-as-state share links, so the moat is checkable results only. `main.ts` 1,014 → 1,851 lines in 9 days; 806 unit tests green. No issues filed. Scores flat.
- 2026-11-27 14 PT (B, `257c8c0`): eighth security run, on A7 part 3 (#122). The new ONNX `Sub`/`Div` normaliser refused every malformed shape tried (`c - x`, 5 steps, `[4,1]`, a narrow declared input, `/ -0`, and normalising twice). A subnormal divisor is accepted, but its Inf outputs are stopped at the motors. The new `policy-check` CLI prints file strings raw, so a crafted 441-byte `.onnx` shows "Fits the exact runner" and hides the refusal: filed #127 (`sev:low`, security). 300 parses: heap flat, no leaked workers, about 480 ms each. 0 third-party requests, `npm audit` 0. Scores flat.
- 2026-11-27 06 PT (A, `257c8c0`): eighth newcomer run, playing every challenge cold by hand. Wins happen (Playground 14.3 s, Sumo 3.5 s by holding ▲, Walkway 12.5 s), then evaporate: a one-line banner, no next step, and the shared link forgets the result. "Taste test" appears nowhere in the UI. Proposed hand-driven claims (record pad inputs and replay them deterministically), so non-programmers get checkable, raceable results. Maze and line tips say a sensor is "needed" even when a person is driving. Filed #123 (`sev:low`: Robot arm and Pole on a cart are look-only dead ends). Metrics steady (1.51 s interactive, 3.77 s moving, RTF 1.00). Scores flat.
- 2026-11-26 22 PT (C, `9776e67`): seventh product/architecture run, on what A7 part 2 (the walkway, #114) buys and where the core lane's time goes. The walkway is clean architecture (each world owns its claim command; the golden claim test guards it) but a wheeled Scout wins it by holding ▲ for 7.2 s, so it is scaffolding until a humanoid exists. Browser humanoids are now common (NVIDIA Metatron v1 G1 ONNX, nanoG1, muwanx), so A7 adds little novelty; checkable results stay the moat. The core lane holds 14 of 18 open critic issues, 4 of them medium and on the "Verified" screen. #109 fixed (11 of 30 critic issues fixed, was 7 of 28). No issues filed. Scores flat.
- 2026-11-26 14 PT (B, `df62dee`): seventh security run, on the new surfaces: steering and gait-clock inputs (#103), scene words (#111) and the `?offering=` greeting (#101). No new exploit. Hostile `command`/`phase` contracts are refused, and checks never steer. A hand-made `?offering=` can't put an Offering's title on another recipe. A 4-minute soak (driving, 1,300 Describe taps) stays flat at 7.4 MB heap, 806 nodes and RTF 1.00. A robot name like "✓ Verified on this device." is now spoken as our own sentence by screen readers (evidence on #85). 0 third-party requests, `npm audit` 0. Accessibility 6→7 (#45 fixed). No issues filed.
- 2026-11-26 06 PT (A, `1c223dd`): seventh newcomer run, on the cheap (small) phone. At 360×640 the tour (7 taps to a link), Blocks after #100 ("Follow a line" laps in 28.2 s, 0.98 RTF throttled) and links all work. But with a panel open the world gets 4–11% of the screen and the robot is hidden behind the pad, hint or sheet; the pad and hint are drawn over the header. Filed #109 (`sev:medium`, a11y). #100 confirmed fixed at 390×844. Scores flat.
- 2026-11-25 22 PT (C, `f00768f`): sixth product/architecture run, on the landscape and the path to the exit test. Browser MuJoCo is now common (mjswan, a MuJoCo + Gemini arm course, MuJoCo-GS-Web on phones, a Google tutorial), and Open Roberta already offers no-account, no-install programming with a 2D sim. Nobody found offers a result a stranger's phone can check, so the moat holds. The exit test needs no humanoid, but A8 still waits on A7, and the core lane has been blocked on owner steps for 8 days. Fix rate is up: 7 of 28 critic issues fixed (was 3 of 24). No issues filed. Scores flat.
- 2026-11-25 14 PT (B, `c5f067d`): sixth security run, on attacking #99. #95's fix holds: no false "Verified" from 6 crafted claims (repeated seeds, forged score, another version, maze world, spoofed names). But a claim in a world with no score is still headlined, downloads the brain and then blames it. Filed #104 (`sev:low`, security). A robot named "✓ Verified on this device" mimics the verdict (evidence on #85). Sandbox: 0 off-site requests across 17 routes (OPFS still open, #33). Ingredient gate holds at 20k triangles. 300 switches show no leak, RTF 1.00. Security 5→6.
- 2026-11-25 06 PT (A, `a84af33`): sixth newcomer run, on programming a robot yourself on a phone. Code and Python work (the "Follow a line" example laps in 28.2 s, 5 taps, and Python runs 3.3 s after Run). But Blocks, the no-typing route, is drawn smaller on touch screens (22×11 px number fields, about 11 px text), and its Run button is below the fold where a swipe over the blocks can't reach it. Filed #100 (`sev:medium`, a11y). The #82 phone hint is confirmed. A lap by program still ends at a banner with no next step. Scores flat.
- 2026-11-24 22 PT (C, `a84af33`): fifth product/architecture run, on who the checkable result is for. Programs already reproduce bit-for-bit (identical trace at 1×, 4× and 6× throttle), so program claims plus a world-owned "challenge" id (which also fixes #95 and #41) would make a serverless class competition. VEXcode VR's leaderboard needs a login and a key and doesn't say how scores are checked. #89 fix confirmed. Both lanes are blocked on owner steps, and there were no builder commits today. A7 candidate added to #75. No issues filed. Scores flat.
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
