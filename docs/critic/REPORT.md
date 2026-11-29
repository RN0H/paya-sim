# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-28, 22 PT · `main` at `937cf74` · focus **C: product, architecture and novelty** (ninth C run).

- **`main` since the last C run (`257c8c0`):** #128 (fix #64), #125 (fix #49), #131 (fix #54), #135 (fix #129: Hide folds the Remix bar to one line, so the verdict is never lost). All four were fixes, with no milestone work. A7 part 4 (the G1 humanoid body plus mjlab's brain contract, 1,493 lines) is on `daily/core-2026-11-28-a7-humanoid-body` with no PR yet.
- **New angle this run: will a result shared today still check out in a year?** A3 promises that "links made today keep opening forever". Opening isn't enough: the product is a result that someone else can *check*. I tested that promise against the two changes that are certain to come: retuning our own parts and worlds, and upgrading MuJoCo (ground rule 6).

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Unchanged. A stranger's phone checking a result is still the moat. This run shows it can also last across engine versions (below), which nobody else offers. |
| Quality | 6 | → | #129 is fixed properly (the bar folds and keeps the verdict). 839 unit tests pass in 25 s. But #41 (claims don't record the world or parts generation) has been open 10 days, and `main.ts` is 1,884 lines (+4,250/−131 since 11-18). |
| Usefulness | 7 | → | Unchanged; not re-tested beyond the metrics. |
| Accessibility | 7 | → | Unchanged; not re-tested this run. |
| Security | 6 | → | Unchanged; not attacked this run. Load and 20 s of driving made 0 third-party requests. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-28 (C, 22 PT) | 937cf74 | 2.12 s‡ | 3.95 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–28 (lite mode) |
| 2026-11-28 (B, 14 PT) | 2797813 | 1.98 s‡ | 4.15 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–30 (lite mode) |
| 2026-11-28 (A, 06 PT) | 0c00097 | 1.95 s‡ | 3.82 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 25–34 (lite mode) |
| 2026-11-27 (C, 22 PT) | 257c8c0 | 2.26 s‡ | 4.10 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-27 (B, 14 PT) | 257c8c0 | 1.37 s‡ | 3.05 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.96 (HUD 1.00) | 36 (lite mode) |
| 2026-11-27 (A, 06 PT) | 257c8c0 | 1.51 s‡ | 3.77 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-26 (C, 22 PT) | 9776e67 | 2.03 s‡ | 3.64 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-26 (B, 14 PT) | df62dee | 1.97 s‡ | 4.32 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 22–24 (lite mode) |
| 2026-11-26 (A, 06 PT) | 1c223dd | 1.98 s‡ | 3.93 s‡ | 2 | 0.29* / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–26 (lite mode) |
| 2026-11-25 (C, 22 PT) | f00768f | 2.05 s‡ | 3.76 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 29 (lite mode) |

‡Median of 3 runs from an empty browser. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: interactive in 2.12, 2.09 and 2.27 s; moving in 4.10, 3.78 and 3.95 s.
- RTF is sim time over wall time across 20 s of scripted driving: 1.000, 1.000 and 1.000. The HUD read 1.00.
- Transfer is the encoded bytes on the wire from `vite preview`. The WASM is still sent uncompressed (#27).
- Requests: all went to `localhost:4173`.
- Tests: 839 unit tests in 53 files take 25 s. There are about 211 e2e tests (the e2e suite was not run this run).

## Top 3 changes now (ranked by impact on the mission)

1. **Decide where recipes live: off the owner's Wi-Fi, on HTTPS** (carried over; needs the owner's decision).
   - Every link still names the owner's laptop. The exit test can pass while no stranger can open a recipe.
   - The 15-minute static-host test still answers the two biggest open questions at once: can a stranger open a link at all, and does an iPhone verify bit-for-bit? Serving brotli also fixes #27.
2. **Make results checkable forever, before the first real claim is shared** (#41, plus a change to ground rule 6; needs the owner's decision on the rule).
   - Fix #41 now. Record a world-and-parts generation in every claim, guarded by a golden fingerprint test. It costs one constant and one test today. Later it costs every link already shared.
   - **Keep every checker you ship.** On a static host, the check worker (149 KB) plus its MuJoCo WASM (10.9 MB) can stay online forever at `checkers/<engine>/` for about 11 MB each. A claim made on 3.17.0 is then checked on 3.17.0, bit-for-bit, years later, and only people checking an old claim download it.
   - Add a second honest verdict for the current engine: "Same score on today's Paya Sim (tiny rounding differences in the path)". This run measured exactly that case on MuJoCo 4.0.1 (below).
   - Reword ground rule 6. "The real test of A3's version handling" should mean that old claims **still verify** after the upgrade, not that they get a polite "may differ".
3. **Make watching lead to checking, and lead with what the robot does** (#61, carried over). #129 is fixed, so the verdict now stays.
   - A watched lap should end with "that was run 1 of 8: 12.23 s. The claim is the average of all 8. Check all 8 →".
   - The receiver's first sentence should be "**Sensor bot** laps the line track by itself in 12.26 s", not 34 words about copies and links.

Still standing:
- The A5 brain upload and the A6 box 2 decision (**check on tap** recommended, #60) are owner steps.
- #133: run the settle check in the app when a part is fitted.
- One `printable()` for every outside string (#85, #70, #127).
- #84: programs have no memory budget.

## Deep dive: will a result shared today still check out in a year?

**Why this matters.** Paya Sim's one unique promise is a result that a stranger's phone can check. A result is only worth sharing if it stays checkable for as long as the link circulates: in a class, a competition or a paper. A link carries the robot as part ids (`"wheels": "wheel_small"`) and the world as an id (`"env": "line"`). It claims `{ score, traceHash, seeds, engine: { mujoco, runner } }` (`src/share/link.ts:92-100`). Everything else that shapes the physics lives in our code, so a claim can break when **we** change either of two things. I tested both in a throwaway checkout, using the A5 claim (`node scripts/train-line-policy.mjs --check`).

**1. Changing our own parts and worlds (#41, open since 11-19).**

| Change in a throwaway checkout | Claim still reproduces? |
|---|---|
| Recolour the wheel hubs (`src/robot/compile.ts:120`) | yes, bit-for-bit |
| Remove the decorative "nose" geom (`compile.ts:178`) | yes |
| Add a decorative flag to the line track (`src/envs/line.ts:64`) | yes |
| Wheel friction 1.2 → 1.25 (`src/robot/parts.ts:73-74`) | **no**: score 12.2195 s vs claimed 12.2598 s |

- Cosmetic edits are safe. The trace follows physics, not looks, so a fingerprint taken from the compiled physics would never cry wolf over a colour change.
- A 4% grip tweak makes the same brain lap 0.04 s **faster**, and the receiver is told "Couldn't verify on this device: it ran differently from what was claimed" (`src/share/version.ts:149-153`). The engine label is identical, so the sharer gets the blame for our change.
- Today the only guard is the protected A5 golden test. That guard really just freezes the parts catalogue: every future grip or mass fix will collide with it.
- *Better:* do #41 as filed. Add a `world` generation next to `runner`, derived from a canonical hash of the parts table, the compiler and the environments. Add a golden test that fails when the hash moves without a bump. `compareEngine` then says "made with an older version of Paya Sim's parts" in plain words.

**2. Upgrading MuJoCo (the riskiest assumption in the plan).**
- I swapped in other `@mujoco/mujoco` builds from npm and ran the same check:

| Build | Score | Trace hash | Verdict today |
|---|---|---|---|
| 3.16.0 | 12.25975 (same) | **same**, bit-for-bit | would be "older version, may differ" (it would really verify) |
| 3.17.0 (pinned) | 12.25975 | same | verified |
| 4.0.1 | 12.25975 (**same**; all 8 lap times identical to the ms) | different | "couldn't verify: … may differ" |

- Over the first 12 s of seed 0, the largest position difference between 3.17.0 and 4.0.1 is **8.5 × 10⁻¹⁴ m**: rounding in the last bits, starting at step 2.
- So after the planned upgrade, every claim ever shared becomes permanently uncheckable, although the robot does exactly the same thing. The plan treats that outcome as success ("the real test of A3's version handling").
- The fear behind the pin is real (the hashes do change), but the size of the change is tiny. That makes it fixable:
  - **Keep old checkers** for an exact "verified" on the claim's own engine. Static hosting makes this nearly free, and the worker is already a self-contained bundle (`src/policy/verifyWorker.ts` imports only the engine and `verify`).
  - **Add a score-level verdict** on newer engines: the same seeds and the same score, said honestly as "same result on today's version".
- *Cheap test of this assumption, already run:* the two commands above. Add it to CI as a canary: run `--check` against the newest `@mujoco/mujoco` weekly and record "score same / trace same". The owner then learns early which upgrade is safe.

**Where this leaves the product against the alternatives.**
- MuJoCo Playground, MuJoCo WASM Play, mjswan and Open Roberta share models or programs, not checkable results.
- Benchmark papers note that results can't be replicated "long after the competition" because library versions aren't archived. Their proposed fix is containers ([Columbia, robot simulation benchmarks](https://www.cs.columbia.edu/~simha/icra_robobench.pdf)).
- A static site that keeps every checker is the same idea at almost no cost, in a browser, on a phone. That would make "checkable forever" a defensible first.

**Throughput, briefly.**
- 14 of 33 critic issues are fixed (was 11 of 30). The experience lane fixed four mediums in two days, because its milestones are blocked on the owner.
- The core lane holds 14 of the 19 open critic issues, 5 of them medium. Its time has gone to A7 (four parts in four days).
- #41 is a two-file fix in the core lane's own module that protects every future claim. It should go ahead of A7 part 4.

## Log (newest first, last 21 runs)

- 2026-11-28 22 PT (C, `937cf74`): ninth product/architecture run, on whether a shared result stays checkable. Cosmetic edits to parts and worlds keep the A5 claim bit-exact. A 4% wheel-grip tweak makes the brain faster and the receiver is told it "ran differently" (evidence on #41, open since 11-19). MuJoCo 3.16.0 reproduces the claim bit-for-bit. 4.0.1 gives the identical score and all 8 lap times to the ms, but a different trace hash (largest difference 8.5e-14 m), so the planned upgrade would make every shared claim permanently uncheckable. Proposed: keep every checker on the static host (about 11 MB each), add a score-level verdict for newer engines, and reword ground rule 6. No issues filed. Metrics steady (2.12 s interactive, 3.95 s moving, RTF 1.00). Scores flat.
- 2026-11-28 14 PT (B, `2797813`): ninth security run, attacking #131 (the ground check for fitted parts). The whitelist and drop test hold (no contact knobs, stiff springs refused). But a child joint whose `range` leaves out 0 passes both checks (they look at position 0), then snaps through the floor on the first step and launches the rover at up to 6 m/s, with no alert. Honest knee and gripper ranges do this too. Filed #133 (`sev:medium`). 0 third-party requests, `npm audit` 0. Metrics steady (1.98 s interactive, 4.15 s moving, RTF 0.98). Scores flat.
- 2026-11-28 06 PT (A, `0c00097`): ninth newcomer run, on the stranger's side of the exit test after #128. Open → verified takes 1 tap and 3.2 s at 4× throttle, Share your copy leads, and a second stranger verifies too: #64 is properly fixed. But Dismiss, the only way to shrink a bar that covers 31% of a portrait phone (45% landscape), erases the verdict, claim and check until a reload. Filed #129 (`sev:medium`). A brain lap watched first (12.2 s) still leaves "not checked" with no link to the 12.26 s claim (evidence on #61). "Taste test" still appears nowhere in the UI. Metrics steady (1.95 s interactive, 3.82 s moving, RTF 1.00). Scores flat.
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
