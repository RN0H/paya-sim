# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-12-06, 22 PT · `main` at `1110905` · focus **C: product, architecture and novelty** (sixteenth C run).

- **`main` since the last C run (`f7ef962`):**
  - #197 (fix #60): a shared brain's website is named and agreed to.
  - #200 (fix #70): a link's words never fill the error banner.
  - #204 (fix #203): Watch never quotes a link's brain labels.
  - QA and critic reports.
- No builder PR is open.
- **Angle this run (no earlier C run covered it):** A10 Part 1, "Plug in your own agent".
  - Is "cook with your own AI" new next to the MuJoCo MCP servers that already exist?
  - What is the cheapest true test of it?
  - Spiked: can an agent cook a recipe headlessly today, with the app's own modules, and does the phone agree with it?

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → (up-pressure) | Several MuJoCo MCP servers already let an agent drive a desktop sim (Python, 65 tools in one). None hands the result to a non-expert as a phone link, and none has a verdict the phone reproduces. Paya's does, exactly: a Node taste test said "Lap complete, 28.216 s", and the 4×-throttled phone said 28.216 s. It's held at 7 because none of this ships yet. |
| Quality | 6 | → | The pure modules (spec, envs, controller, share) composed into a headless taste test with zero app changes. That's good boundaries. But `encodeShare()` encodes a state its own `parseState` rejects, and the receiver blames copying (#209). |
| Usefulness | 7 | → | Not re-assessed beyond the spike. A win is still a dead end (top change 2). |
| Accessibility | 7 | → | Not re-tested (C run). The metrics screenshot (tour step 2, Playground) looks right. |
| Security | 6 | → | Unchanged. `npm audit` still shows the same 1 high (#159). Python can still crash the tab (#174). |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-12-06 (C, 22 PT) | 1110905 | 2.34 s‖ | 3.99 s‖ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 32 (lite mode) |
| 2026-12-06 (B, 14 PT) | ff349f5 | 1.55 s‡ | 2.81 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 54 (lite mode) |
| 2026-12-06 (A, 06 PT) | f7ef962 | 1.69 s‡ | 3.19 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 38 (lite mode) |
| 2026-12-05 (C, 22 PT) | f7ef962 | 1.89 s‡ | 3.23 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 38 (lite mode) |
| 2026-12-05 (B, 14 PT) | 96877cf | 1.52 s‡ | 2.80 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 54 (lite mode) |
| 2026-12-05 (A, 06 PT) | f547aaf | 1.45 s‡ | 2.69 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 43 (lite mode) |
| 2026-12-04 (C, 22 PT) | f8a5740 | 1.61 s‡ | 3.20 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 44 (lite mode) |
| 2026-12-04 (B, 14 PT) | 974b6ab | 1.72 s‡ | 3.37 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 41 (lite mode) |
| 2026-12-04 (A, 06 PT) | 1f69180 | 1.54 s‡ | 3.05 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 50 (lite mode) |
| 2026-12-03 (C, 22 PT) | c16c2e2 | 2.44 s§ | 4.78 s§ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |

‡Median of 3 runs from an empty browser, after one cold run that isn't counted. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).

‖**New script this run.** The earlier one lived in a scratch folder that was cleared. It follows the method below, but it isn't comparable to the ‡ rows until it has a few runs behind it (as with 12-03's §).
- This run's three runs were 3.01 / 4.69, 2.18 / 3.99 and 2.34 / 3.94 s. The cold run was 2.14 / 3.76 s.
- Transfer: 268,108 B JS (+519 B, #204), 10,928,122 B WASM (uncompressed, #27) and 11,283 B other.
- There were 0 off-site requests.
- I checked the screenshot.

<details><summary>How the metrics are measured (kept so the numbers stay comparable)</summary>

Playwright Chromium (headless shell), `--use-gl=swiftshader`, a new browser per run, a `390×844` context with `hasTouch`/`isMobile`, and CDP `Emulation.setCPUThrottlingRate {rate: 4}`. Bytes are summed from CDP `Network.loadingFinished.encodedDataLength`, split by `.wasm` / `.js` / other. *Interactive* is `goto` until the "Drive a robot" button is visible **and** `__paiSim.ready`. Then tap "Drive a robot", tap the first "Scout" button, and poll `__paiSim.bodyPos('rover')` every 50 ms until it has moved 1 cm (*moving*). RTF (second run): wait 8 s, then 20 × `setDrive(1,0)` (every fourth round `setDrive(0.2,1)`) for 1 s each. RTF = Δ`time()` / wall seconds; fps and HUD come from `stats()`.
</details>

## Top 3 changes now (ranked by impact on the mission)

1. **Decide Python's runtime** (carried; **owner decision**, in #174).
   - Pyodide is behind:
     - the last open way a link can crash the page (#174);
     - #175;
     - the only `npm audit` high (#159);
     - 12.15 MB per first Run.
   - The options:
     - keep `js`;
     - drop `js`;
     - a fixed-heap MicroPython build (12-05 C).
2. **Make a win go somewhere, and make the time checkable** (carried and sharpened by this run's spike).
   - After a win, offer "Challenge a friend", which shares the recipe with the time in it, and "Next challenge".
   - This run showed that a program's win time reproduces exactly from Node to a throttled phone. So the shared time can be a **program claim**: "Lap in 28.2 s, check it on your phone." Today only a trained brain can carry one.
   - It's the taste test the kitchen promises. It's also the loop that makes people send links, and the thing A10's agents would produce.
3. **When A10 Part 1 is scheduled, make the first tool a taste test, not a robot maker** (new; **owner decision** on when).
   - **The tool:** `taste_test(spec, program, world)` returns the verdict, the time and the link.
   - **Why it's first:** an agent that can check its own recipe before handing it over is what no existing MuJoCo MCP server offers a non-expert. See the deep dive.

Still standing:
- **Give the experience lane the core lane's fallback rule** (owner). The experience lane has merged nothing since 11-29.
- **Pass the alpha exit test before beta or A10 take lane time** (owner):
  - the A5 brain on Hugging Face;
  - the A6 box 2 call;
  - the iPhone run.
- **Write down how links age** (12-05 C §2). #209 is the first concrete symptom.
- **Stop accidental closes** with a "Part of #N" rule (#33, #174).
- Also open: #205, #201, #202, #196, #187, #170 + #165, #171, #161 + #139, #26 + #193, #158, #159, #27.

## Deep dive: is "cook with your own AI" new, and what's the cheapest real test?

**1. The landscape: agents can already drive MuJoCo, but only for experts.**
- Several MCP servers expose MuJoCo to Claude Desktop, Claude Code and other clients today:
  - [robotlearning123/mujoco-mcp](https://lobehub.com/nl/mcp/robotlearning123-mujoco-mcp): Python, loads Menagerie robots;
  - [mujoco-mcp-server](https://glama.ai/mcp/servers/Rongxuan-Zhou/mujoco-mcp-server): 65 tools, EGL/OSMesa rendering, video export.
- Research systems go further:
  - [SR-Platform](https://arxiv.org/pdf/2605.14700) generates a MuJoCo scene from a prompt and shows it in a browser;
  - [SceneSmith](https://robohub.org/ai-agents-create-virtual-playgrounds-to-help-robots-get-crucial-training-data/) generates indoor worlds;
  - [Text2Robot](https://pratt.duke.edu/news/text2robot/) designs bodies.
- All of them assume a Python install and an expert at the other end, and their output is a file, a video or a scene on one machine.
- **What none does:** hand the result to someone with no install as a link that opens on a phone, with a result the phone itself can check. That is Paya's ground (A3 + A4 + A6). So A10 Part 1 is only novel if it carries the *check* through. An agent that "makes a robot from a spec" is equal to the field, not ahead of it.

**2. Spike: an agent's taste test needs zero new app code, and the phone agrees with it to the millisecond.**

I wrote a 30-line harness in a scratch folder. It imports only `src/robot/spec`, `src/envs`, `src/control/controller`, `src/share/link` and `src/physics/engine`, and runs in Node with no DOM. It's what an MCP `taste_test` tool would do:
- validate the spec;
- build the world;
- run the program with `InlineBrain` and `GoalTracker`;
- encode the link.

| Recipe the "agent" wrote | Node verdict | Node wall time | Link | Opened on the phone (390×844, 4× throttle) |
|---|---|---|---|---|
| Sensor bot + "Follow a line" on Line track | **success, 28.216 s** | 0.42 s (≈ 68× real time) | 676 chars | one tap (**Run its program**) → **"Lap complete! Time: 28.2 s"**, `goal().time` = **28.21599999999513**, identical to Node |
| Drive straight in Playground | fail (time out) | 0.45 s | 302 chars | same course, still running at 28 s of 60 |
| "Avoid obstacles" in Maze | fail (time out) | 1.18 s | 762 chars | same, still running at 27 s of 120 |
| Wheels `tank_tread` | refused: *"There's no wheel size called "tank_tread". Choices: …"* | — | — | — |
| No sensors + line program | never starts | 0.76 s | 668 chars | Run → *"Line 8: There's no sensor called "line_left". This robot has no sensors (add some in the builder)."* |

*Screenshots checked:* the opened recipe shows "Run its program" over the Line track, and after the win the banner reads "Lap complete! Time: 28.2 s".

What this means:
- **The architecture has earned A10 Part 1.**
  - Module boundaries held: the pure modules compose headlessly as CLAUDE.md intends.
  - The spec validator's messages are already written so an agent can act on them.
  - A full challenge is judged in under 1.2 s, so an agent can iterate tens of times a minute on a laptop.
- **Programs are as deterministic as brains**, from Node V8 to Chromium's QuickJS worker under throttle. This backs 12-04 C's program-claims proposal with a cross-runtime number, not just 1× vs 4× in one browser.
- **The riskiest assumption in A10 is not technical.** It's that a person who can't build a robot can run a local MCP server. Part 1's audience is people who already use Claude Code or Cursor, which is not the newcomer the mission names.
- **Cheapest test (an hour, owner):** give two non-robotics friends the `ingredient-skill.md` checker route that already ships under `tools/`, and ask each to get one part into the app with their own AI. Count where each gets stuck. If the local-Node step stops them, Part 1's CLI/MCP shape is wrong for the mission. Part 2's in-browser path (or the agent writing the link directly, with the taste test done on the phone when it opens) matters more.

**3. A link the sender's code can produce, but no receiver can open (filed #209, `sev:low`, core).**
- My first spike run wrote `language: "js"`. `encodeShare()` encoded it without complaint.
- Every receiver got *"This link is broken or incomplete… check the whole link was copied"*, though it arrived whole. About 20 `parseState` exits after a clean decode give the same copy-blaming words. Only a newer `v` gets an honest message.
- Today the UI never produces such a link. But A10's CLI would, and so would any future added value opened on an older page (the 12-05 C link-ageing question).
- **What better looks like:**
  - "damaged in transit" and "arrived whole but unreadable" get different words;
  - `shareUrl()` round-trips through `parseState` before handing out a link.

**4. Plan and architecture notes for the next year.**
- **Order inside A10 Part 1:**
  1. the taste-test tool;
  2. the cooking skill;
  3. the MCP wrapper.

  The CLI and MCP are thin shells over (1).
- **The share format will gain writers other than this page:** agents, scripts, and later the owner's Python tools. Publish `parseState`'s rules as a JSON Schema generated from the code, so an agent validates before it shares. It's cheap, and it pins the format's longevity in a testable artifact.
- **Cut or defer:** A10 Part 2's in-app key box until the exit test passes, as drafted. Nothing here argues for moving it earlier.

**Not covered this run:**
- Running a real MCP client: that's an owner check per A10.
- WebKit.
- Bundle-weight changes (none since 12-05).

## Log (newest first, last 21 runs)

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
- 2026-11-29 14 PT (B, `742fbc3`): tenth security run, attacking #142 (the settle check that fixed #133). Fast kicks are all refused, with honest words, and the check re-runs on every rebuild. But a pre-loaded spring with heavy `damping` barely moves in the 0.5 s window, then lifts the rover 25 cm or flips it wheels-up within 6 s, in the builder and through a shared link (browser-confirmed). Filed #144 (`sev:medium`, security). `qpos_rel` is bounds-checked. 0 third-party requests, `npm audit` 0. Metrics steady (2.17 s interactive, 3.91 s moving, RTF 0.98). Scores flat.
