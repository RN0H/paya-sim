# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-29, 14 PT · `main` at `742fbc3` · focus **B: attack the system** (tenth B run).

- **`main` since the last B run (`2797813`):** #131 (fix #54), #135 (fix #129), #138 (A7 part 4: the G1 humanoid body, the `qpos_rel` brain input, and a headless trial) and #142 (fix #133: the **settle check**).
- **New angle this run: attack the fix for my own last finding.** #142 refuses a fitted part if the robot moves 2 cm or more (10 cm for a shared link) in the **first 0.5 s** with no input. I asked whether a part can simply act *later*.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Unchanged. Checkable results are still the moat. A7 part 4 is headless, so nothing new to try in the UI. |
| Quality | 6 | → | #133 is fixed properly for fast kicks: a jack, a flipped arm and a tipping part are refused, with honest words for each. But #144 shows the check judges a time slice, not the outcome. |
| Usefulness | 7 | → | Unchanged; not re-tested beyond the metrics. |
| Accessibility | 7 | → | Unchanged; not re-tested this run. |
| Security | 6 | → | One medium closed (#133) and one opened (#144, the same harm through a slower route), so it nets flat. `qpos_rel` inputs are bounds-checked like `qpos`. 0 third-party requests. `npm audit` reports 0 vulnerabilities (both with and without dev). |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-29 (B, 14 PT) | 742fbc3 | 2.17 s‡ | 3.91 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–26 (lite mode) |
| 2026-11-29 (A, 06 PT) | 3bb2b72 | 2.12 s‡ | 3.97 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-28 (C, 22 PT) | 937cf74 | 2.12 s‡ | 3.95 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–28 (lite mode) |
| 2026-11-28 (B, 14 PT) | 2797813 | 1.98 s‡ | 4.15 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–30 (lite mode) |
| 2026-11-28 (A, 06 PT) | 0c00097 | 1.95 s‡ | 3.82 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 25–34 (lite mode) |
| 2026-11-27 (C, 22 PT) | 257c8c0 | 2.26 s‡ | 4.10 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-27 (B, 14 PT) | 257c8c0 | 1.37 s‡ | 3.05 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.96 (HUD 1.00) | 36 (lite mode) |
| 2026-11-27 (A, 06 PT) | 257c8c0 | 1.51 s‡ | 3.77 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-26 (C, 22 PT) | 9776e67 | 2.03 s‡ | 3.64 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-26 (B, 14 PT) | df62dee | 1.97 s‡ | 4.32 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 22–24 (lite mode) |

‡Median of 3 runs from an empty browser. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: interactive in 2.28, 2.17 and 1.97 s; moving in 4.46, 3.86 and 3.91 s.
- RTF is sim time over wall time across 20 s of scripted driving: 0.98, 1.00 and 0.98. The HUD read 1.00.
- Transfer is the encoded bytes on the wire from `vite preview` (258,519 B JS, 10,928,122 B WASM, 11,283 B other). The WASM is still sent uncompressed (#27).
- Requests: all went to `localhost:4173`.
- The test suites were not run this run (QA covers them).

## Top 3 changes now (ranked by impact on the mission)

1. **Decide where recipes live: off the owner's Wi-Fi, on HTTPS** (carried over; needs the owner's decision).
   - Every link still names the owner's laptop, so the exit test can pass while no stranger can open a recipe.
   - A 15-minute static-host test answers this, and also whether an iPhone verifies bit-for-bit. Serving brotli also fixes #27.
2. **Never lose what someone made** (#139, plus #140; from this morning's run).
   - Autosave a draft recipe, and offer "Continue *Rosie*" on the start screen.
3. **Judge a part by where the robot ends up, not by its first half second** (#144, new).
   - Refuse pre-loaded springs statically, and run the settle check until the robot is at rest (capped at about 5 s).
   - This closes the whole "slow kick" class, not just this variant. Do it before A2/A9 make parts something strangers pass around.

Still standing:
- Make results checkable forever (#41; keep old checkers; a "same score on today's version" verdict).
- Owner steps: the A5 brain upload, and the A6 box 2 decision (#60).
- Lead with what the robot did, and carry hand-driven wins in the link (#61, #123).
- One `printable()` for every outside string (#85, #70).
- #84: program memory budget.

## Deep dive: attacking the settle check (#142)

**Threat model, as it applies to parts.**
- A recipe link can name ingredients by URL and hash. Anyone can host a part file, and the receiver's phone builds it into the robot.
- The gate (`src/robot/ingredient.ts:431-437`) limits a part to a whitelist of elements and attributes. On joints, that whitelist includes `stiffness`, `springref`, `damping`, `armature` and `range`.
- The attacker wants the receiver's robot to misbehave on its own: lift, tip or launch. The receiver then blames Paya Sim, or the sharer, and a "checked" part means nothing.
- The harm is to integrity and trust, not data. A claim is still re-run honestly (the kick is deterministic), so verification itself isn't fooled.

**What holds (keep it).**
- Every fast variant I tried is refused, in both the builder and links: the #133 jack and arm, an undamped spring, and a heavy part that tips the robot.
  - The words fit the cause: "jumps … its joint "lift" starts outside the range", "too heavy there, so the robot tips over".
  - The check never blames one of several parts by guesswork (`src/robot/mountCheck.ts:142-143`).
  - It resets the sim bit-for-bit afterwards.
- It runs on every rebuild (`src/main.ts:860`), so switching worlds re-checks a part, not just fitting it.
- `qpos_rel:<a>-<b>` (A7 part 4) goes through the same bounds check as `qpos` (`src/policy/io.ts`), and a missing keyframe falls back to `qpos0`.

**Where it breaks: slow parts (#144, `sev:medium`).**
- The check looks at a fixed 0.5 s window (`SETTLE_SECONDS`, `src/robot/mountCheck.ts:63`). Any fixed window can be beaten by a part that acts more slowly.
- A pre-loaded spring with a large `damping` moves almost nothing in 0.5 s, then keeps pushing:

| Part | Fit check (2 cm) | Link check (10 cm) | Moved at 0.5 s → 6 s | End state |
|---|---|---|---|---|
| Slow jack on top (`damping` 8000) | passes | passes | 0.3 → 25.1 cm | lifted 25 cm |
| Slow arm on front (`damping` 1000) | passes | passes | 0.5 → 39.2 cm | on its side |
| Slow jack on front (`damping` 20000) | refused | passes | 6.5 → 29.2 cm | **upside down** |
| Slow arm on back (`damping` 400) | refused | passes | 4.8 → 19.7 cm | **upside down** |

- In the browser, both crafted links open with no refusal at 390×844. Within 6 s, with no input, one rover lies on its side and the other has rolled wheels-up. There are 0 instabilities, so `instabilityCount()` stays silent.
- **What better looks like:**
  - Judge the *rest state*. First, refuse a spring whose `springref` is far from where its joint starts. That is static, exact and free, and it covers every damping value.
  - Then step until the joint speeds stay near zero (capped at about 5 s). A normal part settles in a few dozen steps, so the usual cost stays as it is. Even the cap is under about 0.5 s on a 4×-throttled phone (the rover costs about 24 ms per simulated second).
  - Optionally cap `damping` and `armature` to plausible values for a hobby part, as the gate already does for size and mass.
  - The four parts above make ready-made unit tests.

**A smaller seam (not filed).** A link may lean the robot by up to 10 cm (`SETTLE_LIMIT_LINK`), but the builder allows only 2 cm. So a remixer who opens such a link and then changes the wheels or the world gets "*this part* makes the robot move on its own" for a part they never touched. That's honest but surprising. When the next fix touches this code, consider remembering that a part was accepted from a link and applying the link limit to it for the rest of the session.

## Log (newest first, last 21 runs)

- 2026-11-29 14 PT (B, `742fbc3`): tenth security run, attacking #142 (the settle check that fixed #133). Fast kicks are all refused, with honest words, and the check re-runs on every rebuild. But a pre-loaded spring with heavy `damping` barely moves in the 0.5 s window, then lifts the rover 25 cm or flips it wheels-up within 6 s, in the builder and through a shared link (browser-confirmed). Filed #144 (`sev:medium`, security). `qpos_rel` is bounds-checked. 0 third-party requests, `npm audit` 0. Metrics steady (2.17 s interactive, 3.91 s moving, RTF 0.98). Scores flat.
- 2026-11-29 06 PT (A, `3bb2b72`): tenth newcomer run, on "Build your own" cold. Build → drive → share → open fresh works: 7 taps, and a self-built robot reached the circle in 4.6 s. But nothing you make survives a reload, a phone tab discard, or a peek at an Offering (that one overwrites the history entry). Filed #139 (`sev:medium`). A template tap wipes the name, colour and parts with no undo: filed #140 (`sev:low`). Add an ingredient is a file picker only, a dead end on a phone. Metrics steady (2.12 s interactive, 3.97 s moving, RTF 1.00). Scores flat.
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
