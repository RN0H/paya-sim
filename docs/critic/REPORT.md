# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-25, 14 PT · `main` at `c5f067d` · focus **B: attack the system** (sixth B run).

- **New on `main` since the last run:** #99 (the fix for #95: claims count only from the world's standard starts) and a QA report. #101 (the fix for #79) is open.
- This run attacked #99 directly, then re-ran the program sandbox, the ingredient gate at its limits and a memory stress test.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | No product change. Checking on your own device is still the moat. |
| Quality | 6 | → | #99 is well built: a unit and an e2e test, and nothing is downloaded for an off-standard claim. A world without a score still slips through (#104). 300 world and scene switches gave 0 console errors and stable memory. |
| Usefulness | 7 | → | No change for users. A finished lap still has no next step. |
| Accessibility | 6 | → | Not re-tested this run. #100, #45 and #26 are still open. |
| Security | 6 | ↑ | Up from 5: #95 (high) is fixed, and the fix held against 6 crafted claims. Only an honest A5 claim says "Verified". Programs from links made 0 off-site requests across 17 escape routes. The ingredient gate refuses flat and colinear meshes. `npm audit`: 0. Still open: one low (#104) and name impersonation (more evidence on #85). |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-25 (B, 14 PT) | c5f067d | 1.82 s‡ | 3.53 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 31 (lite mode) |
| 2026-11-25 (A, 06 PT) | a84af33 | 1.73 s‡ | 3.81 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 31 (lite mode) |
| 2026-11-24 (C, 22 PT) | a84af33 | 2.32 s‡ | 4.34 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.01 (HUD 1.00) | 22–29 (lite mode) |
| 2026-11-24 (B, 14 PT) | 55f84da | 2.20 s‡ | 4.16 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 24–27 (lite mode) |
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
| 2026-11-21 (B, 14 PT) | 5f9f025 | 1.78 s‡ | 3.64 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.96–0.97¶ | 25–34 (lite mode) |
| 2026-11-21 (A, 06 PT) | 5f9f025 | 2.15 s‡ | 4.20 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 (program driving: 0.72–0.75, #80) | 19–30 (lite mode) |
| 2026-11-20 (C, 22 PT) | 6e7336e | 1.98 s‡ | 3.98 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 | 22–29 (lite mode) |
| 2026-11-20 (B, 14 PT) | 9a06060 | 2.6 s§ | 5.1 s§ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.99–1.01 | 14–21 (lite mode) |

‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 2.02, 1.71 and 1.82 s to interactive, and 3.93, 3.53 and 3.37 s to moving.
- RTF is sim time over wall time across 20 s of scripted driving.

§Median of 3 on a slower container, not a regression. ¶RTF from wall time across 20 hook calls; reads a little lower than the HUD.

Third-party requests on load: none (only `localhost:4173` and one same-origin `blob:` worker).

**Stress (new this run):** 300 alternating world and scene switches, with driving, at 390×844:
- renderer RSS: 207 → 258–299 MB, flat after the first 60 switches;
- JS heap: 7.9 → 9.7 MB;
- 0 console errors, and RTF 1.00 afterwards.

No MuJoCo handle leak is visible.

## Top 3 changes now (ranked by impact on the mission)

1. **Make Blocks a phone-first tool (#100).** This is unchanged from the last run, and still the biggest gap for the people the mission names: Blocks is drawn smaller on touch screens, and Run is below the fold.
2. **Decide up front which claims can ever be checked, and only headline those (#104).**
   - #99 got the shape right: the verdict is decided from the link before anything is fetched.
   - Finish it: a world with no score (maze, sumo, playground) and an off-standard claim on another version should never be headlined or offered Check.
   - Then add the challenge name and version to the claim (`challenge: "line-lap@1"`, #41). That turns "standard starts" into a contract that will last.
3. **Make "Verified" look like something a link can't type (#85).**
   - Today the device verdict is plain text starting with "✓". A robot named `✓ Verified on this device` renders right above it, in bold.
   - *Better:* a token-coloured badge with an icon, in its own row, and names shown as a distinct chip. Small work, and it protects the one thing that makes Paya Sim different.

Still standing:
- iPhone Safari bit-exactness is still unmeasured. **This is the riskiest assumption** in the plan.
- The cheapest test: open the `checkOnDevice` fixture link on the owner's iPhone and tap Check.

## Deep dive: attacking the #99 fix, and the edges around it

**Threat model (short).**
- A link is attacker-controlled JSON. It can carry a robot, a program, a brain URL plus hash, a claim, ingredients and a parent.
- What we must protect:
  - the receiver's device (network, storage, CPU and memory);
  - the honesty of "Verified on this device";
  - our own words on screen.
- The attacker wins if the link makes a request we didn't ask for, gets a false "Verified", freezes or bloats the tab, or makes our UI say something false.

**Claim attacks** (6 crafted links, 390×844, the brain host mocked; script in this run's scratch folder):

| Link | Bar before Check | Verdict | Fetched |
|---|---|---|---|
| Honest A5 (standard seeds) | "Average lap time: 12.26 s over 8 runs, as the sharer says" | **verified** | brain |
| Same, score forged to 6.10 | the forged number, "as the sharer says" | different-result | brain |
| Seeds `[7×8]` and runner `paya-mlp/2` | **"9.90 s over 8 runs"**, headlined | version | nothing |
| Maze world, seeds `[0]`, score 3.2 | **"Score: 3.20 over 1 run"**, with Check | **cant-run: "brain couldn't run here"** | **brain** |
| Robot named `✓ Verified on this device` | "Remixed from **“✓ Verified on this device”**" | different-result | brain |
| Parent named `Lap 6.10 s ✓ verified` (with a claim) | "remixed from “Lap 6.10 s ✓ verified”"; no claim, no Check | none | nothing |

- **Holds:** no false "Verified" in any case. The parent's claim is never shown. #95's repeated-seed attack now says plainly that it can't be checked.
- **Gap (#104):** worlds without a score bypass the up-front decision. The phone downloads the brain, then blames it. Off-standard claims on another version are still headlined.
- **Impersonation (evidence added on #85):** a name can say "✓ Verified on this device". The real verdict is the same glyph, in plain text.

**Program sandbox regression** (a JS program from a link, the network routed and logged):
- Shut: `fetch` (off-site *and* same-origin), `import()` from https or data:, WebSocket, EventSource, `importScripts`, nested Worker, IndexedDB, Cache, BroadcastChannel, `sendBeacon`, and async-constructor `fetch`.
- Open: `import()` of a blob the program made itself (harmless: no new authority), `Function` and WebAssembly (computation only), and **OPFS `getDirectory()`**. That's #33, closed as the owner's call, and still true.
- 0 requests left localhost.

**Ingredient gate at its limits** (20,000-triangle STLs, 1.33 MB packages, headless checker):
- Flat and colinear meshes are refused ("needs some thickness") in about 0.4 s.
- A 1 m point-cloud hull and a 2 m × 2 mm needle at 50 kg or 0.001 kg pass, stable, in 1.1–1.7 s.
- What happens when they're mounted on a robot is the known #54 class.

**Advice on hosting, not filed:**
- `CLAUDE.md` suggests `npm run dev -- --host` for phone testing. That puts Vite's dev server, with `/@fs/` file serving, on the whole Wi-Fi network.
- Vite's defaults deny `.env` and `.git`, but the private source is readable by anyone on the same network, and dev servers have a history of path bugs.
- *Better:* use `npm run build && npm run preview -- --host` as the default way to host for phones. Keep `dev --host` for home networks only.

## Log (newest first, last 21 runs)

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
- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
