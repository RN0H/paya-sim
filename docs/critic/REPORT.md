# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-12-03, 06 PT · `main` at `f14a965` · focus **A: experience as a newcomer** (thirteenth A run).

- **`main` since the last A run (`fa0f0e9`):** #164 (a program's memory budget), #169 (a program from a link can't touch storage), the beta draft (#167), and the critic and QA reports.
- **New angle this run:** the "program it" journey when it goes wrong. A beginner learns to program by making mistakes, so I made 19 of the commonest ones, cold, on a throttled phone, and watched what the page said back.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Not re-researched (A run). The checkable result is still the moat, and it's still unshipped. |
| Quality | 6 | → | The error *words* are good: `setWheels("fast","fast")` gets "needs two numbers from -1 to 1, like robot.setWheels(0.5, 0.5)", and Python indentation errors point at the right line. But 4 of 19 mistakes get no message or the wrong one (#171, #172). |
| Usefulness | 7 | → | On the edge. Programming is half the mission, and a beginner's first idea ("forward 2 s, then turn") can't be written step by step in Blocks, JavaScript or Python (#171). |
| Accessibility | 7 | → | Screen readers hear every error (`role="alert"`), but sighted phone users see none of them: the box is 375 px below the screen (#170). #150, #151, #153, #160 and #161 are still open. |
| Security | 6 | → | Spot check only: since #169, a program sees `navigator.storage`, `indexedDB` and `caches` as `undefined`. The next B run will attack it properly before the score moves. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-12-03 (A, 06 PT) | f14a965 | 1.54 s‡ | 3.20 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 39–50 (lite mode) |
| 2026-12-02 (C, 22 PT) | a652c2b | 1.96 s‡ | 4.14 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 0.99† (HUD 1.00) | 29 (lite mode) |
| 2026-12-02 (B, 14 PT) | fa0f0e9 | 1.84 s‡ | 3.18 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 0.96† (HUD 1.00) | 40 (lite mode) |
| 2026-12-02 (A, 06 PT) | fa0f0e9 | 2.07 s‡ | 4.54 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 21 (lite mode) |
| 2026-12-01 (C, 22 PT) | 731b03c | 2.15 s‡ | 4.07 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (B, 14 PT) | 731b03c | 1.62 s‡ | 3.75 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (A, 06 PT) | 731b03c | 2.01 s‡ | 4.68 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 22 (lite mode) |
| 2026-11-29 (C, 22 PT) | 721dfdc | 2.14 s‡ | 3.89 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-11-29 (B, 14 PT) | 742fbc3 | 2.17 s‡ | 3.91 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–26 (lite mode) |
| 2026-11-29 (A, 06 PT) | 3bb2b72 | 2.12 s‡ | 3.97 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |

‡Median of 3 runs from an empty browser. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: interactive in 1.45, 1.54 and 1.63 s; moving in 3.18, 3.26 and 3.20 s. That's about 0.4 s and 0.9 s faster than the last two runs, with no app change that explains it. The script was rewritten this run, so treat the drop as a measurement change, not a speed-up.
- Transfer is the encoded bytes on the wire: 266,881 B JS, 10,928,122 B WASM (still uncompressed, #27), 11,282 B other. Every request went to `localhost:4173`.
- RTF is sim time over 20 one-second round trips of driving through the test hook. The HUD said 1.00 at 50 fps in lite mode.
- †Earlier runs: the same measure, where it differed from the HUD.

## Top 3 changes now (ranked by impact on the mission)

1. **Let a beginner wait: `robot.wait(seconds)` in sim time, and a "wait" block** (new; ux lane, #171).
   - "Drive forward 2 s, then turn" is everyone's first robot program (Scratch, micro:bit, LEGO, VEX all start there). Paya Sim only offers a 50 Hz `loop()`, so even the square example needs `Math.floor(robot.time / leg)` and a state machine.
   - A wait counted in *sim* time keeps runs deterministic, so it fits the checkable-results moat. Keep `loop()` for reactive programs; make the first example a sequence.
   - Cheap first step: catch `time.sleep`, `setTimeout` and busy waits, and say what they do, instead of "Is there a loop inside it that never ends?".
2. **Pass the alpha exit test before beta takes lane time, and ask 3 field people before building B0** (carried over from 12-02 C; **owner decision**). The A5 brain upload and A6 box 2 still block the exit test.
3. **Let small brains travel inside the link** (carried over from 12-01 C; **owner decision**). A 1,264-byte brain is about 1.7 KB of link, checked by the hash with no network. This unblocks the exit test and beta's private links.

Still standing:
- #170 + #165: a program's error is seen wherever the person is looking (next to Run, and on the main screen when the panel is closed). Small, high value.
- #161 + #139: Back closes sheets, and nothing made is lost.
- #160: scene colours become tokens with a 3:1 check.
- #153 + #150 + #151: the screen-reader path to a win.
- #163: draw "Verified on this device" in a fixed slot no link text can reach.
- #152: forgive trailing junk in pasted links.
- #158: one cost budget for brains as well as programs.
- #144: judge a part by its rest state.
- #41: keep claims checkable across engine versions.
- #61 and #123: lead with what the robot did.
- #85 and #70: one `printable()` for every outside string.
- #159: `npm audit fix`, plus an audit gate in `npm run check`.
- Decide where recipes live off the owner's Wi-Fi (brotli also fixes #27), and HTTPS for beta's B5.
- **Process (owner):** report and PR descriptions must not write "close #N", "fix #N" or "resolve #N" about issues they don't fix.

## Deep dive: a beginner's program goes wrong

**Setup.** Fresh browser, 390×844 touch, 4× CPU throttle, Sensor playground, **Skip** → **Code**. I typed 13 JavaScript and 6 Python programs, each a common first mistake, tapped **Run**, waited 4–10 s, and read the page, the panel and `__paiSim.program()`.

**1. The messages are good. A phone user never sees them** (#170).

| Mistake | What the page says | Verdict |
|---|---|---|
| `robot.setWheels("fast", "fast")` | "Line 2: robot.setWheels(left, right) needs two numbers from -1 to 1, like robot.setWheels(0.5, 0.5). It got (fast, fast)." | Excellent: names the rule and shows an example |
| `robot.setWheels(1)`, `setWheels(0/0, 1)` | The same, "It got (1, undefined)" / "(NaN, 1)" | Excellent |
| Python: body not indented, `def loop()` with no colon | "Line 2: This code can't be read: expected an indented block…", "Line 1: … expected ':'" | Good |
| `while (true) {}` in `loop()` | "…Is there a loop inside it that never ends? (loop() is already called 50 times a second…)" | Good: teaches the model |
| `robot.setwheels(1, 1)` | "Line 2: TypeError: robot.setwheels is not a function" | Jargon; should suggest `setWheels` (#172) |
| `robot.setWheels(100, 100)` | Runs at full speed, clamped, no word | Fine; a one-time note would teach the range |
| Python `robot.setWheels(1, 1)` (the JS name) | Runs | Kind: forgiving is right here |

- On the phone, every one of those error boxes sits 375 px below the screen (446 px at 360×640). After **Run**, the screen is the same as before: the robot doesn't move, Run says "Run", Stop is grey, the status is cleared. I checked by eye: the screenshot after a failed Run shows no sign of failure.
- **What better looks like:** the error box sits right under Run/Stop in the sticky footer, with **Show line** one tap away; Run's status says "Stopped: Line 2". An e2e check with `toBeInViewport()` at 390×844 (today's tests use `toBeVisible()`, which passes off screen).

**2. The silent failures are the ones about time** (#171, #172, #34).

| Mistake | What happens | What the person sees |
|---|---|---|
| Python `time.sleep(2)` in `loop()` | Stopped after 1 s | "Is there a loop inside it that never ends?" There is no loop: wrong diagnosis |
| Python `time.sleep(0.3)` in `loop()` | Sim runs at **6%** speed, forever | "Running on Sensor playground." and a crawling robot |
| JS `setTimeout(() => robot.setWheels(0, 0), 1000)` in `loop()` | The timer's wheel command is ignored | The robot never stops; no word |
| A sequence at the top level (what "when the program starts" + "repeat" makes in Blocks) | Runs instantly; only the last command counts | The robot spins on the spot forever; no word |
| `function Loop()` / `def Loop():` | Never called | "Running…" while the robot sits still, forever |

- These share one root: the only model of time is "your function is called 50 times a second". That is how real controllers work, and Paya should teach it. But it should be the *second* lesson. A newcomer's mental model is a recipe (fitting the kitchen language): do this, wait, do that.
- **What better looks like:** `await robot.wait(2)` (JS), `robot.wait(2)` (Python, run as a coroutine) and a "wait" block, all counted in sim time so a run is still bit-exact and checkable. The tick then advances physics while the program is parked, instead of stalling it (today's lockstep stall is exactly why `sleep(0.3)` gives 6%). Then a near-miss check for `loop` and `robot.*` names.

**3. What delighted.**
- Python forgives the JavaScript name (`robot.setWheels` works), and `print` output shows up in the panel as it runs (kept to the latest lines).
- The endless-loop message teaches the right idea in one sentence. That's the tone the rest should match.

**4. The kitchen language here.** The Code panel says "Program your robot", "Examples", "Run": plain, and right. The recipe metaphor never appears in programming, and it doesn't need to. But a "recipe" is a list of steps with waits ("bake 20 minutes"), which is exactly what a program can't be today. A wait would make the metaphor true.

**Not covered this run:** Blocks by touch (drag) for these mistakes (the Blocks starter's generated code was tested instead), WebKit, and real-device screen readers.

## Log (newest first, last 21 runs)

- 2026-12-03 06 PT (A, `f14a965`): thirteenth newcomer run, on what a beginner sees when their program goes wrong (19 mistakes in JavaScript and Python at 390×844, 4× throttle). The messages themselves are good, but on a phone the error box lands 375 px below the screen (446 px at 360×640), so Run looks like it did nothing: filed #170 (`sev:medium`, a11y). There's no way to wait: `time.sleep(2)` is told it has an endless loop, `time.sleep(0.3)` crawls the sim at 6% saying "Running", a step-by-step sequence silently keeps only its last move, and Blocks has no wait block: filed #171 (`sev:medium`), evidence on #34. `function Loop()` says "Running" forever while nothing moves: filed #172 (`sev:low`). #169 spot-checked: a program sees no `navigator.storage`, `indexedDB` or `caches`. Metrics: 1.54 s interactive, 3.20 s moving, RTF 1.00. Scores flat.
- 2026-12-02 22 PT (C, `a652c2b`): twelfth product/architecture run, on the owner's new beta draft (PR #167: capture a site's edge case, share it as a scenario, verify the fix on a phone; worked example a quadruped on stairs). Spiked B0's phone question in an hour: a Menagerie Go1 on 5×17 cm stairs with a 187-sample height map and a 286k-weight MLP runs at **2.3× real time** at 4× throttle (5.5× with heights computed from the stair spec), 11 MB heap, so an 8-seed 10 s claim checks in about 35 s. Phone speed is not the risk. The real risks: no open policy climbs 17 cm in MuJoCo (mjlab's Go1 task matches the contract but its stairs stop at 10 cm and ships no weights), B5's browser encryption has no `crypto.subtle` on the owner's LAN HTTP hosting (confirmed), and nobody at a deployment site has been asked. No issues filed. Metrics: 1.96 s interactive, 4.14 s moving, RTF 0.99 (HUD 1.00). Scores flat.
- 2026-12-02 14 PT (B, `fa0f0e9`): twelfth security run, on the program sandbox and what a link can leave behind. The network boundary holds: a local listener on another port got 0 hits from JSON/JS `import()`, `pyodide_js.loadPackage(url)` and `compileStreaming`. A 1.1 KB link carrying 9,980 Blockly blocks renders in 3.4 s at 4× throttle, and the page stays responsive. The zip reader holds (inflate stops at the declared size, names are path-checked). But **#33 was closed by accident**: PR #52's description said "asks to close #33", and GitHub took that as a closing keyword. It still reproduces: a 904-character link writes 200 MB to OPFS in 1.2 s, invisibly and lasting, and a different link opened later reads the same device ID. Reopened #33 with the repro. `npm audit`: the same 1 high (#159). Metrics: 1.84 s interactive, 3.18 s moving, HUD RTF 1.00. Scores flat.
- 2026-12-02 06 PT (A, `fa0f0e9`): twelfth newcomer run, on dark mode, landscape and the phone's Back gesture. The tour works in both, but in dark mode the Line track's line is 1.23:1 against the floor (4.7–6.4:1 in light), so the first Offering's goal can't be seen; axe can't see the canvas: filed #160 (`sev:medium`, a11y). Back with Build, Code, Share or the tour open leaves Paya Sim instead of closing the sheet (no `pushState` anywhere), and with #139 the robot goes with it: filed #161 (`sev:medium`). Metrics: 2.07 s interactive, 4.54 s moving, RTF 1.00, JS +1.9 KB (#157). Scores flat. The previous C entry was dated 12-02; it ran 12-01 22 PT.
- 2026-12-01 22 PT (C, `731b03c`): eleventh product/architecture run, on whether the moat is reachable. iPhone bit-exactness is mostly retired on paper: the MuJoCo WASM imports no JS math and has 0 SIMD ops, the runner uses `fmath.ts`, and every JS `sin`/`cos` is rounded before it reaches MJCF. But the only "Score you can check" Offering has been a hidden draft since 11-20, waiting on a Hugging Face upload, and the brain is 1,264 bytes. Proposed: small brains ride inside the link, hash-checked (owner decision). Nothing has merged in about 3 days, and `daily/ux-fix-144` has a fix with no PR. No issues filed. Metrics steady (2.15 s interactive, 4.07 s moving, RTF 1.00). Scores flat.
- 2026-12-01 14 PT (B, `731b03c`): eleventh security run, on what a link can make a phone *spend*. A memory soak of 60 humanoid ↔ rover switches with Watch/Stop is flat (WASM 17.6 MB, heap 8.6 MB, RTF 1.00). No false "Verified" under any load. But brain limits are checked one at a time. A within-limits brain (988k weights, 1000 Hz) makes "Check it" burn 5 minutes of full CPU and then blame the phone ("Didn't finish on this device"), and a 927k one drops the G1 to 3 fps while watching. Filed #158 (`sev:low`, security). `npm audit` reports its first high (`ws` via pyodide, Node only): filed #159 (`sev:low`). Metrics: 1.62 s interactive, 3.75 s moving (this morning's 4.68 s was the script), RTF 1.00. Scores flat.
- 2026-12-01 06 PT (A, `731b03c`): eleventh newcomer run, on receiving a recipe and winning by ear. #149 confirmed: a humanoid link now stands still with an honest hint, and the body is framed. The paste box refuses a link followed by `.`, `)`, an emoji or a line wrap, and says `#s=` is missing when it isn't: filed #152 (`sev:medium`). Screen readers hear every move but never where the goal is, so the Playground can't be won by ear: filed #153 (`sev:medium`, a11y). Metrics: 2.01 s interactive, 4.68 s moving (+0.8 s, new script, to confirm), RTF 1.00. Scores flat. The 11-30 report was never delivered; its line below is rebuilt.
- 2026-11-30 06 PT (A, `731b03c`): newcomer run on keyboard and screen-reader driving; its report PR never landed. Filed #150 (the on-screen pad ignores a click, Enter and Space, so screen-reader and switch users can't drive; `sev:medium`) and #151 (arrowing through Examples always loads the first, so "Follow a line" can't be reached by keyboard; `sev:medium`).
- 2026-11-29 22 PT (C, `721dfdc`): tenth product/architecture run, on A7 part 5 (#145) as a stranger meets it. The core generalised cleanly (any body, model-hash fingerprint, plain refusals), and the G1 runs at 1.00 RTF (17 fps) at 4× throttle. But a humanoid link opens and the G1 collapses in 1.6 s, with "It fell over! Press Reset", no pad and no brain; the e2e test measures right after a reset and misses it. Filed #147 (`sev:medium`). In-browser G1 walking is now common (Metatron v1, nanoG1, realmimic), so only a phone-checked walk would be new. Design note: new link kinds under `v: 2` read as "broken" on older pages. Metrics steady (2.14 s interactive, 3.89 s moving, RTF 1.00). Scores flat.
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
