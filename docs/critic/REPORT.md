# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-12-07, 06 PT · `main` at `1110905` · focus **A: experience as a newcomer** (seventeenth A run).

- **`main` hasn't changed since the last run** (12-06 C). Open builder PR: #211 (fix #209, core).
- **Angle this run (no earlier A run covered it end to end):** the whole loop from the mission statement. I ran it cold, by taps, at 390×844 with 4× throttle:
  1. the guided tour;
  2. "Build your own";
  3. share;
  4. open the link in a fresh browser;
  5. remix;
  6. re-share, and open that link as a third person.

  I also checked the received-link screen in dark mode, landscape and keyboard order, and the Offerings sheet.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Not re-assessed (A run). The two-level lineage ("remixed from X, itself remixed from Y") with no backend is still uncommon. |
| Quality | 6 | → | The remix chain round-trips intact through three browsers. But the tour and the goal tracker don't know about each other (#212). |
| Usefulness | 7 | → | Build → share → remix → share works in 8 + 5 taps. The tour still hands over to a failure (#212), and a win still leads nowhere (top change 2). |
| Accessibility | 7 | → | Received-link keyboard order is sensible: header, the remix links, Hide, Details, the scene. Dark mode and landscape are readable (screenshots checked). The open a11y issues still stand (#150, #153, #170, #201). |
| Security | 6 | → | Not re-tested (A run). The remix bar's links open with `rel="noopener"` in a new tab. The same 1 high (#159) and #174 remain. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-12-07 (A, 06 PT) | 1110905 | 2.54 s‖ | 4.43 s‖ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 30 (lite mode) |
| 2026-12-06 (C, 22 PT) | 1110905 | 2.34 s‖ | 3.99 s‖ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 32 (lite mode) |
| 2026-12-06 (B, 14 PT) | ff349f5 | 1.55 s‡ | 2.81 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 54 (lite mode) |
| 2026-12-06 (A, 06 PT) | f7ef962 | 1.69 s‡ | 3.19 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 38 (lite mode) |
| 2026-12-05 (C, 22 PT) | f7ef962 | 1.89 s‡ | 3.23 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 38 (lite mode) |
| 2026-12-05 (B, 14 PT) | 96877cf | 1.52 s‡ | 2.80 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 54 (lite mode) |
| 2026-12-05 (A, 06 PT) | f547aaf | 1.45 s‡ | 2.69 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 43 (lite mode) |
| 2026-12-04 (C, 22 PT) | f8a5740 | 1.61 s‡ | 3.20 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 44 (lite mode) |
| 2026-12-04 (B, 14 PT) | 974b6ab | 1.72 s‡ | 3.37 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 41 (lite mode) |
| 2026-12-04 (A, 06 PT) | 1f69180 | 1.54 s‡ | 3.05 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 50 (lite mode) |

‡Median of 3 runs from an empty browser, after one cold run that isn't counted. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).

‖The script was rebuilt on 12-06 C and again this run (the scratch folder is cleared between runs), with the same method. The two ‖ rows agree within noise on the same SHA (2.34 → 2.54 s, 3.99 → 4.43 s).
- This run's three runs were 2.33 / 4.40, 2.54 / 4.43 and 2.65 / 5.06 s. The cold run was 2.42 / 4.26 s.
- Transfer: 268,108 B JS, 10,928,122 B WASM (uncompressed, #27) and 11,283 B other.
- There were 0 off-site requests.
- I checked the metrics screenshot.

<details><summary>How the metrics are measured (kept so the numbers stay comparable)</summary>

Playwright Chromium (headless shell), `--use-gl=swiftshader`, a new browser per run, a `390×844` context with `hasTouch`/`isMobile`, and CDP `Emulation.setCPUThrottlingRate {rate: 4}`. Bytes are summed from CDP `Network.loadingFinished.encodedDataLength`, split by `.wasm` / `.js` / other. *Interactive* is `goto` until the "Drive a robot" button is visible **and** `__paiSim.ready`. Then tap "Drive a robot", tap the first "Scout" button, and poll `__paiSim.bodyPos('rover')` every 50 ms until it has moved 1 cm (*moving*). RTF (second run): wait 8 s, then 20 × `setDrive(1,0)` (every fourth round `setDrive(0.2,1)`) for 1 s each. RTF = Δ`time()` / wall seconds; fps and HUD come from `stats()`.
</details>

## Top 3 changes now (ranked by impact on the mission)

1. **Make the tour end on a moment the person owns** (new, `lane:ux`, #212).
   - Today the tour's own driving starts the Playground clock. Its last step is the share sheet. About 50 s later the newcomer sees a red "Time's up!" for a drive they never made.
   - **Better:**
     - the handover resets the world;
     - the tour's last line is "Now you drive: get Scout into the green circle";
     - the first win is the person's own.
   - This is the first minute for everyone who taps the first choice.
2. **Make a win go somewhere, and make the time checkable** (carried).
   - After a win: "Challenge a friend" (the recipe carries the time) and "Next challenge".
   - 12-06 C showed a program's time reproduces exactly from Node to a throttled phone, so the shared time can be checked.
3. **Decide Python's runtime** (carried; **owner decision**, in #174).
   - Pyodide is behind:
     - #174 (the last open page crash from a link);
     - #175;
     - #159 (the only `npm audit` high);
     - 12.15 MB per first Run.

Still standing:
- **Give the experience lane the core lane's fallback rule** (owner). The experience lane has merged nothing since 11-29, and #212 is in its lane.
- **Pass the alpha exit test before beta or A10 take lane time** (owner).
- **Write down how links age** (#209; its fix, #211, is open).
- **A10 Part 1: taste test first** (12-06 C).
- Also open: #205, #201, #202, #196, #193, #187, #183, #182, #172, #171, #170 + #165, #161 + #139, #160, #158, #159, #153, #152, #151, #150, #144, #140, #27, #26.

## Deep dive: the whole loop, cold, on a throttled phone

| Leg | Taps | Wall time | Verdict |
|---|---|---|---|
| Tour: Drive a robot → Scout → Next → Big wheels → Try it → Next → Share it | 7 (+1 Copy) | ≈ 22 s | Clear and warm. "Before: 2.3 m in 3 seconds. Now: 1.5 m. Smaller wheels roll less far with every turn" is the best line in the product. **But it ends in "Time's up!" (#212).** |
| Build your own: chassis, wheels, motors, a sensor, a name | 6 | 6.6 s | Good: plain parts with sizes and grams, and a sensor that explains itself. |
| Close → Share recipe | 2 | 11 s total | The link is copied as the sheet opens: "Link copied. Paste it anywhere." |
| Open the link in a fresh browser | 0 | 3.4 s | No welcome screen, straight to the robot. Good. |
| Remix: Build → Large chassis → rename → Close → Share | 5 | 6 s | Lineage kept: "Remixed from Kheer XL … itself remixed from Kheer". The links open in a new tab, so edits survive a tap on them. |

**What works.** The loop the mission names is real: about 13 taps from nothing to a remixed robot in a third person's hands, with no account and nothing uploaded. Offerings at phone size are the most inviting screen in the app: big previews, plain titles and honest tags ("Comes with a program", "Remix me").

**1. The tour hands a newcomer a failure they didn't cause** (filed #212, `sev:medium`).
- The tour's demo drives run inside the Playground with the goal tracker live. `endTour` (`src/main.ts:1853`) stops the demo but doesn't reset the world or call `trackGoal()`.
- Measured with `goal()`: at the share sheet (t = 23 s), `started: true, remaining: 49.2`. At 74 s it says "Time's up! Press Reset to try again". There were 0 pad touches.
- The banner's own promise ("the clock starts when you move") is broken by the product, not the person.
- **What better looks like:** demo drives don't count, the handover resets, and the tour ends on "Now you drive". A2's e2e should assert `goal().started === false` after the tour.

**2. A received link greets you with a rule, not an invitation** (judgment; no issue).
- The first words a link recipient reads are "**Remixed from “Kheer”**: you're editing your own copy; that link won't change. To get a link to your copy, use Share recipe (the share button at the top)."
- It says "remixed" before they've changed anything. It's 33 words about editing rights, and it takes 185 px (22%) of a portrait phone and 109 of 390 px (28%) in landscape, above the goal.
- #79 fixed this for Offerings ("says what the visitor picked"). Plain links didn't get the same care.
- **Better:** "**Kheer**, shared with you. Drive it, or change it and share your own." Put the editing rule after the first change ("This is your copy now; the link you got won't change"). That's the moment it becomes true.

**3. Sharing stops at the clipboard** (judgment).
- There's no `navigator.share` anywhere in `src/`. On a phone, "share" means: copy, leave the app, open a chat, paste. The OS share sheet (WhatsApp, Messages, AirDrop) is one tap and works on iOS Safari and Android Chrome. Keep Copy for desktop.
- It's the cheapest step that turns "I made a thing" into "I sent a thing", and it's the payasam idea itself. Pair it with top change 2, so a win shares with its time.

**4. Smaller notes.**
- **A single tap on ▲ moves the robot about 6 mm,** which is invisible. Only holding drives (45 cm in 1 s). The hint says "Drive with the arrow pad" but never "hold". It's the same family as #201. "Hold an arrow to drive" would cost one word.
- **The tour's toggles can only be tapped on their label or track.** That's fine for people, but tests must use the label (noted for QA).
- **Kitchen language:** "Share recipe" and "Ingredients (parts)" work, because the plain word sits beside the kitchen word. "Taste test" still appears nowhere in the UI, so the kitchen's most distinctive idea is invisible. Name the challenge result "Taste test: 28.2 s" when top change 2 lands.

**Not covered this run:**
- VoiceOver/TalkBack themselves (accessibility tree only).
- WebKit.
- The "Take on a challenge" and "Open something shared" starts (covered 12-06 A and 12-01 A).

## Log (newest first, last 21 runs)

- 2026-12-07 06 PT (A, `1110905`): seventeenth newcomer run, on the whole loop: the guided tour, building your own, sharing, opening the link fresh, remixing and re-sharing, the one A path no run had followed end to end. The remix loop is solid: build-your-own to a link takes 8 taps and 11 s, a fresh browser opens it in 3.4 s with no welcome screen, remixing and re-sharing takes 5 taps, two-level lineage is kept, and the banner links open in a new tab, so edits are safe. But the tour's own demo drive starts the Playground's 1:00 clock. A newcomer who finishes the tour (8 taps, about 22 s) and reads the share sheet gets "Time's up! Press Reset to try again." without ever driving: filed #212 (`sev:medium`). The receiver's first words are "Remixed from … you're editing your own copy" (22% of a portrait screen, 28% in landscape) before they've done anything. There's no native share sheet. Metrics: 2.54 s interactive, 4.43 s moving, RTF 1.00. Scores flat.
- 2026-12-06 22 PT (C, `1110905`): sixteenth product/architecture run, on A10 Part 1 ("plug in your own agent") against the MuJoCo MCP servers that already exist. Those servers let experts' agents drive desktop MuJoCo. None hands a newcomer a phone link with a result the phone can check, which is Paya's ground. A 30-line Node harness built from the app's own pure modules (no app changes) validated, ran and scored agent-written recipes in 0.4–1.2 s (≈ 68× real time). The Line-track win time, 28.216 s, matched the 4×-throttled phone exactly, so program claims are proven across runtimes. Riskiest A10 assumption: that newcomers can run a local MCP server; proposed a one-hour test with two friends. `encodeShare()` happily encodes a link `parseState` rejects, and receivers are told to "check the whole link was copied": filed #209 (`sev:low`). Metrics (new script): 2.34 s interactive, 3.99 s moving, RTF 1.00. Scores flat; novelty has up-pressure.
- 2026-12-06 14 PT (B, `ff349f5`): sixteenth security run, attacking #197 (a shared brain's website must be named and agreed to) from a link. All 12 hostile addresses held: look-alike, `huggingface.co.`-prefixed, percent-encoded, port, `nip.io`, 150-character and redirecting hosts. Each was asked about by its real (`xn--`) name, with 0 requests before the answer and 0 after a No, and numeric 127.0.0.1 forms were refused. A 30-cycle Watch/Check soak was flat (heap 7.7 → 10.0 MB, 0 workers left, every check verified). But "Give it a brain" follows redirects while receivers refuse them, so a brain behind a redirect is "added" and shared, then fails for everyone with "Check your connection": filed #205 (`sev:low`). Suggested: ask with the registrable domain first. Metrics: 1.55 s interactive, 2.81 s moving, RTF 1.00. Scores flat; security has up-pressure, held by #174.
- 2026-12-06 06 PT (A, `f7ef962`): sixteenth newcomer run, on winning the challenges by hand on a phone, the one core journey no A run had finished past the Playground. All four worlds load, read clearly and fit at 390×844. The Maze can be escaped with the pad: a scripted driver that knew the route and tapped won in 25 s, but needed 77 presses. One that held the arrow and let go when lined up (as a person does) never passed the third corner in 2:00, because a 250 ms press turns Scout ~85°: filed #201 (`sev:medium`, a11y). The banner tells you the Maze and Line track "need" a sensor, and keeps saying so under "You escaped the maze!": filed #202 (`sev:low`). A win is a dead end: no next step, no way to share the time, and "taste test" is still nowhere in the UI (top change 2). Metrics: 1.69 s interactive, 3.19 s moving, RTF 1.00. Scores flat.
- 2026-12-05 22 PT (C, `f7ef962`): fifteenth product/architecture run, on what Python and links cost over time. A first Python Run downloads 12.15 MB (more than the whole site), while no Python example imports anything, and Pyodide now carries every open sandbox fault (#174, #175, #159). A MicroPython-WASM spike is 1/30 the size (198 KB gzipped), loads in 15 ms and runs the examples, but its npm build grows to 2 GB and keeps `js`, so it needs Paya's own fixed-heap build: proposed as a half-day spike next to the #174 decision (evidence on #174 and #27). Real links are 223–893 characters, and Blocks links 1,145–1,588 (they carry blocks and code). There's no QR code. Unknown link fields are dropped silently, and a remix loses them: proposed a written rule before the first additive field. No issues filed. Metrics: 1.89 s interactive, 3.23 s moving, RTF 1.00. Scores flat.
- 2026-12-05 14 PT (B, `96877cf`): fifteenth security run, attacking #192's QuickJS sandbox from a link. 31 hostile programs (heap, C stack, regex, BigInt, timers, getters on the prelude) are all stopped by the memory cap, the recursion check or the watchdog, or are only slow (#34). In the browser, 8 memory-bomb Runs on one page each stop in under 3 s, RSS stays flat, 40 rapid Run/Stop clicks leave one worker, and speed is the same as V8 (RTF 0.97–0.98). The JavaScript page crash is confirmed fixed. But a 522-char **Python** link still crashes the tab at 10 s, and #174 had been auto-closed by the "Fix #174" merge title: reopened with the repro. On a slow link, the first Run's 700 KB download counts against the 5 s start-up limit, and the starter is told it has "a loop that never ends": filed #196 (`sev:low`). Metrics: 1.52 s interactive, 2.80 s moving, RTF 1.00. Scores flat.
- 2026-12-05 06 PT (A, `f547aaf`): fifteenth newcomer run, on two things: what #192 (JavaScript now runs in QuickJS) changes for a beginner's program, and text at 200%, the one newcomer path no earlier run covered. I ran 17 beginner programs on `main` and on the commit before #192 at 390×844 with 4× throttle. The results are the same except: `Intl` is now a ReferenceError, `toLocaleString` drops the thousands separator, and **`await sleep()` via `setTimeout` now works on robot time**, the wait #171 asks for. It isn't offered anywhere yet (evidence on #171). Tap-Run-to-moving stayed at 0.25–0.30 s. At 200% page zoom on a phone, Reset is clipped out of reach and the robot/world pickers show only an arrow: filed #193 (`sev:low`, a11y). The browser font-size setting still has no effect (evidence on #26). Metrics: 1.45 s interactive, 2.69 s moving, RTF 1.00. Scores flat.
- 2026-12-04 22 PT (C, `f8a5740`): fourteenth product/architecture run, on who a newcomer is really choosing between. VEXcode VR and Open Roberta Lab lead on lessons and real robots, but have no checked results, and VEX's class sharing needs a paid licence (its Share link isn't on Android). mjswan now makes "policy to static page" a pip install. Paya Sim's checked result is unique, but only a trained brain can carry one (`main.ts:1539`), and newcomers make programs. Programs already run in lockstep: a "Follow a line" link gives the identical trace hash at 1× and 4× throttle, while one `Math.random()` gives three different runs. Proposed: program claims (a seeded worker plus QuickJS or fmath) as the classroom's taste test, park A7, and a one-hour test of whether "verified" means anything to a newcomer. No issues filed (no concrete faults). Metrics: 1.61 s interactive, 3.20 s moving, RTF 1.00. Scores flat.
- 2026-12-04 14 PT (B, `974b6ab`): fourteenth security run, on parts: what a recipe's shared ingredient can do to the physics and to the words on screen, plus a builder-churn soak. The physics holds: a 2 m × 1 µm, 50 kg sliver passes the checker, but on the rover it drives at RTF 1.00 with no instability, and a 2 m, 50 kg hinge is refused as touching the ground. 150 part-on/off + world switches: WASM plateaus at 62 MB after 50 and stays flat, heap back to 9.7 MB after GC, nodes 813. But a shared part's own name skips #157's filter: a 739-character link whose Hugging Face part is called "✓ Verified on this device" shows exactly that, bold with a check mark, under the Remix bar: filed #187 (`sev:low`, security). `npm audit`: the same 1 high (#159). Licences: Apache-2.0, MIT, MPL-2.0 only. Metrics: 1.72 s interactive, 3.37 s moving, RTF 1.00. Scores flat.
- 2026-12-04 06 PT (A, `1f69180`): fourteenth newcomer run, on two paths no earlier run covered: Windows High Contrast (forced colours) and writing a first Blocks program by touch on a phone. Forced colours is mostly good: text, focus rings, the pad and the 3D view stay readable in light and dark. But the open panel and the chosen Blocks/Code side look like everything else (bold text only): filed #182 (`sev:low`, a11y). In Blocks, the starter's right-wheel number sits under the scrollbar, so "make it turn" works on one wheel only. The sensor and time blocks start below the flyout's edge, number fields bring up the letter keyboard, and Run says "Running on hello.": filed #183 (`sev:low`). Blocks by keyboard and screen reader is good (Blockly 12 tree and labels). The core lane fixed #41 (critic, medium) on its own fallback rule; the experience lane still has no merge since 11-29. Metrics: 1.54 s interactive, 3.05 s moving, RTF 1.00. Scores flat.
- 2026-12-03 22 PT (C, `c16c2e2`): thirteenth product/architecture run, on the machine that builds Paya Sim. From 11-30 to 12-03 there were 0 milestone PRs and 0 experience-lane merges. The experience lane may only fix `sev:high` issues, its milestones are done or blocked on the owner, and its last run ended in 31 s, while 11 medium `lane:ux` issues (5 a11y) wait. Proposed a one-line fallback rule (owner decision). `daily/ux-fix-144` holds 4 commits with no PR. `main()` is a 1,768-line closure touched by 12 of 17 builder PRs: proposed per-feature controllers. The e2e suite is mostly role-driven (1,521 locators vs 369 hooks), but defaults to desktop and has no Back or reload specs. No issues filed (none were concrete faults). Metrics: 2.44 s interactive, 4.78 s moving (new script), RTF 1.00. Scores flat.
- 2026-12-03 14 PT (B, `f14a965`): thirteenth security run, attacking #164 (memory budget) and #169 (allow-list) from inside a link program. The network and storage boundaries hold: 0 listener hits from `import()`, and the global is down to 12 keys. But the memory counters only see binary buffers: `new Array` kept per tick (447-char link) **crashes the page in 10 s**, and Python does the same through `from js import Array`. Added both to QA's #174 rather than filing a duplicate. A program can also replace `String.prototype.slice` to switch off the worker's log cap, holding the sim at RTF 0.19 while the UI says "running": filed #177 (`sev:low`, security). Proposed: a metered interpreter (QuickJS-WASM) for #34, #174, #175 and #177 together. Metrics: 1.73 s interactive, 3.46 s moving, RTF 1.00. Scores flat.
- 2026-12-03 06 PT (A, `f14a965`): thirteenth newcomer run, on what a beginner sees when their program goes wrong (19 mistakes in JavaScript and Python at 390×844, 4× throttle). The messages themselves are good, but on a phone the error box lands 375 px below the screen (446 px at 360×640), so Run looks like it did nothing: filed #170 (`sev:medium`, a11y). There's no way to wait: `time.sleep(2)` is told it has an endless loop, `time.sleep(0.3)` crawls the sim at 6% saying "Running", a step-by-step sequence silently keeps only its last move, and Blocks has no wait block: filed #171 (`sev:medium`), evidence on #34. `function Loop()` says "Running" forever while nothing moves: filed #172 (`sev:low`). #169 spot-checked: a program sees no `navigator.storage`, `indexedDB` or `caches`. Metrics: 1.54 s interactive, 3.20 s moving, RTF 1.00. Scores flat.
- 2026-12-02 22 PT (C, `a652c2b`): twelfth product/architecture run, on the owner's new beta draft (PR #167: capture a site's edge case, share it as a scenario, verify the fix on a phone; worked example a quadruped on stairs). Spiked B0's phone question in an hour: a Menagerie Go1 on 5×17 cm stairs with a 187-sample height map and a 286k-weight MLP runs at **2.3× real time** at 4× throttle (5.5× with heights computed from the stair spec), 11 MB heap, so an 8-seed 10 s claim checks in about 35 s. Phone speed is not the risk. The real risks: no open policy climbs 17 cm in MuJoCo (mjlab's Go1 task matches the contract but its stairs stop at 10 cm and ships no weights), B5's browser encryption has no `crypto.subtle` on the owner's LAN HTTP hosting (confirmed), and nobody at a deployment site has been asked. No issues filed. Metrics: 1.96 s interactive, 4.14 s moving, RTF 0.99 (HUD 1.00). Scores flat.
- 2026-12-02 14 PT (B, `fa0f0e9`): twelfth security run, on the program sandbox and what a link can leave behind. The network boundary holds: a local listener on another port got 0 hits from JSON/JS `import()`, `pyodide_js.loadPackage(url)` and `compileStreaming`. A 1.1 KB link carrying 9,980 Blockly blocks renders in 3.4 s at 4× throttle, and the page stays responsive. The zip reader holds (inflate stops at the declared size, names are path-checked). But **#33 was closed by accident**: PR #52's description said "asks to close #33", and GitHub took that as a closing keyword. It still reproduces: a 904-character link writes 200 MB to OPFS in 1.2 s, invisibly and lasting, and a different link opened later reads the same device ID. Reopened #33 with the repro. `npm audit`: the same 1 high (#159). Metrics: 1.84 s interactive, 3.18 s moving, HUD RTF 1.00. Scores flat.
- 2026-12-02 06 PT (A, `fa0f0e9`): twelfth newcomer run, on dark mode, landscape and the phone's Back gesture. The tour works in both, but in dark mode the Line track's line is 1.23:1 against the floor (4.7–6.4:1 in light), so the first Offering's goal can't be seen; axe can't see the canvas: filed #160 (`sev:medium`, a11y). Back with Build, Code, Share or the tour open leaves Paya Sim instead of closing the sheet (no `pushState` anywhere), and with #139 the robot goes with it: filed #161 (`sev:medium`). Metrics: 2.07 s interactive, 4.54 s moving, RTF 1.00, JS +1.9 KB (#157). Scores flat. The previous C entry was dated 12-02; it ran 12-01 22 PT.
- 2026-12-01 22 PT (C, `731b03c`): eleventh product/architecture run, on whether the moat is reachable. iPhone bit-exactness is mostly retired on paper: the MuJoCo WASM imports no JS math and has 0 SIMD ops, the runner uses `fmath.ts`, and every JS `sin`/`cos` is rounded before it reaches MJCF. But the only "Score you can check" Offering has been a hidden draft since 11-20, waiting on a Hugging Face upload, and the brain is 1,264 bytes. Proposed: small brains ride inside the link, hash-checked (owner decision). Nothing has merged in about 3 days, and `daily/ux-fix-144` has a fix with no PR. No issues filed. Metrics steady (2.15 s interactive, 4.07 s moving, RTF 1.00). Scores flat.
- 2026-12-01 14 PT (B, `731b03c`): eleventh security run, on what a link can make a phone *spend*. A memory soak of 60 humanoid ↔ rover switches with Watch/Stop is flat (WASM 17.6 MB, heap 8.6 MB, RTF 1.00). No false "Verified" under any load. But brain limits are checked one at a time. A within-limits brain (988k weights, 1000 Hz) makes "Check it" burn 5 minutes of full CPU and then blame the phone ("Didn't finish on this device"), and a 927k one drops the G1 to 3 fps while watching. Filed #158 (`sev:low`, security). `npm audit` reports its first high (`ws` via pyodide, Node only): filed #159 (`sev:low`). Metrics: 1.62 s interactive, 3.75 s moving (this morning's 4.68 s was the script), RTF 1.00. Scores flat.
- 2026-12-01 06 PT (A, `731b03c`): eleventh newcomer run, on receiving a recipe and winning by ear. #149 confirmed: a humanoid link now stands still with an honest hint, and the body is framed. The paste box refuses a link followed by `.`, `)`, an emoji or a line wrap, and says `#s=` is missing when it isn't: filed #152 (`sev:medium`). Screen readers hear every move but never where the goal is, so the Playground can't be won by ear: filed #153 (`sev:medium`, a11y). Metrics: 2.01 s interactive, 4.68 s moving (+0.8 s, new script, to confirm), RTF 1.00. Scores flat. The 11-30 report was never delivered; its line below is rebuilt.
- 2026-11-30 06 PT (A, `731b03c`): newcomer run on keyboard and screen-reader driving; its report PR never landed. Filed #150 (the on-screen pad ignores a click, Enter and Space, so screen-reader and switch users can't drive; `sev:medium`) and #151 (arrowing through Examples always loads the first, so "Follow a line" can't be reached by keyboard; `sev:medium`).
- 2026-11-29 22 PT (C, `721dfdc`): tenth product/architecture run, on A7 part 5 (#145) as a stranger meets it. The core generalised cleanly (any body, model-hash fingerprint, plain refusals), and the G1 runs at 1.00 RTF (17 fps) at 4× throttle. But a humanoid link opens and the G1 collapses in 1.6 s, with "It fell over! Press Reset", no pad and no brain; the e2e test measures right after a reset and misses it. Filed #147 (`sev:medium`). In-browser G1 walking is now common (Metatron v1, nanoG1, realmimic), so only a phone-checked walk would be new. Design note: new link kinds under `v: 2` read as "broken" on older pages. Metrics steady (2.14 s interactive, 3.89 s moving, RTF 1.00). Scores flat.
