# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-12-05, 22 PT · `main` at `f7ef962` · focus **C: product, architecture and novelty** (fifteenth C run).

- **`main` since the last C run (`f8a5740`):** #192 (JavaScript and Blocks run in QuickJS under a hard memory cap), #197 (fix #60: a shared brain's website is named, and anything not on Hugging Face needs a yes first), and QA and critic reports.
- **Angle this run:** what a link and a program *cost* over time, two things no earlier C run measured:
  1. Python's runtime: what it costs a phone, what it buys, and whether there's a cheaper Python;
  2. the link format's future: how big real links are, and what an older or newer Paya Sim does with a link it doesn't fully understand.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Nothing new to compare against since 12-04. The checked result is still unique, and still only for trained brains. |
| Quality | 6 | → | Link handling is careful: v3, a robot `version: 2` and unknown parts all get plain refusals. But unknown fields are dropped silently, and a remix loses them (deep dive §2). |
| Usefulness | 7 | → | A first Python Run downloads 12.15 MB for programs that use only `math`, `json` and `random` (deep dive §1). That's fine on the owner's Wi-Fi and heavy anywhere else. |
| Accessibility | 7 | → | Not re-tested (C run). |
| Security | 6 | → | #197 closes #60 (a link can't make the phone fetch from any site without asking). #174 (a Python link crashes the page) is still open, so the score holds. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-12-05 (C, 22 PT) | f7ef962 | 1.89 s‡ | 3.23 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 38 (lite mode) |
| 2026-12-05 (B, 14 PT) | 96877cf | 1.52 s‡ | 2.80 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 54 (lite mode) |
| 2026-12-05 (A, 06 PT) | f547aaf | 1.45 s‡ | 2.69 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 43 (lite mode) |
| 2026-12-04 (C, 22 PT) | f8a5740 | 1.61 s‡ | 3.20 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 44 (lite mode) |
| 2026-12-04 (B, 14 PT) | 974b6ab | 1.72 s‡ | 3.37 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 41 (lite mode) |
| 2026-12-04 (A, 06 PT) | 1f69180 | 1.54 s‡ | 3.05 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 50 (lite mode) |
| 2026-12-03 (C, 22 PT) | c16c2e2 | 2.44 s§ | 4.78 s§ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-12-03 (B, 14 PT) | f14a965 | 1.73 s‡ | 3.46 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 34–38 (lite mode) |
| 2026-12-03 (A, 06 PT) | f14a965 | 1.54 s‡ | 3.20 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 39–50 (lite mode) |
| 2026-12-02 (C, 22 PT) | a652c2b | 1.96 s‡ | 4.14 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 0.99† (HUD 1.00) | 29 (lite mode) |

‡Median of 3 runs from an empty browser, after one cold run that isn't counted. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run's three runs were 1.63 / 2.72, 2.01 / 3.45 and 1.89 / 3.23 s; the cold run was 1.97 / 3.45 s. That's about 0.4 s slower than this afternoon on identical bytes except +308 B of JS (#197). That's within this sandbox's noise (12-03 C read 2.44 s), so re-check next run before calling it real.
- Transfer: 267,356 B JS, 10,928,122 B WASM (uncompressed, #27), 11,282 B other. All requests went to `localhost:4173`.
- **First Run (tracked since 12-05 B):**
  - **JavaScript:** moving 0.31–0.44 s after the tap. The worker and QuickJS were already cached.
  - **Python:** moving 2.3–2.5 s after the tap, after downloading **12.15 MB**: `pyodide.asm.wasm` 9.37 MB, `python_stdlib.zip` 2.49 MB, `pyodide.asm.mjs` 256 KB, the lock file 25 KB. RSS +70 MB.
- I checked the screenshots: the Playground, the goal flag, Scout and the Code panel with Python all render properly.

<details><summary>How the metrics are measured (kept so the numbers stay comparable)</summary>

Playwright Chromium (headless shell), `--use-gl=swiftshader`, a new browser per run, a `390×844` context with `hasTouch`/`isMobile`, and CDP `Emulation.setCPUThrottlingRate {rate: 4}`. Bytes are summed from CDP `Network.loadingFinished.encodedDataLength`, split by `.wasm` / `.js` / other. Worker downloads come from Playwright's `requestfinished` sizes. *Interactive* is `goto` until the "Drive a robot" button is visible **and** `__paiSim.ready`. Then tap "Drive a robot", tap the first "Scout" button, and poll `__paiSim.bodyPos('rover')` every 50 ms until it has moved 1 cm (*moving*). RTF (second run): wait 8 s, then 20 × `setDrive(1,0)` (every fourth round `setDrive(0.2,1)`) for 1 s each. RTF = Δ`time()` / wall seconds; fps and HUD come from `stats()`.
</details>

## Top 3 changes now (ranked by impact on the mission)

1. **Decide Python's runtime, not just its `js` module** (widened; **owner decision**, in #174).
   - Pyodide is now the source of the only page crash (#174), of #175, of the only `npm audit` high (#159), and of 12.15 MB per first Run. All of that buys CPython's standard library, and no Python example or starter imports anything.
   - **A third option alongside "keep `js`" and "drop `js`":** MicroPython-WASM. Spiked tonight: 450 KB (198 KB gzipped, **1/30 of Pyodide**), it loads in 15 ms in Node, runs the "Follow a line" loop at 10k ticks in 27 ms, and turns runaway recursion into a clean error.
   - **But it's not a drop-in.** The npm build grows its heap to 2 GB and then dies, and it ships a `js` module. Paya Sim would need its own build with a fixed heap and no `js`, and has to accept gaps: `deque()` needs `maxlen`, for one.
   - **Cheapest test:** a core-lane spike that builds MicroPython with a fixed 64 MB heap and no `js`, then runs the three Python examples and the 12-05 B hostile set. That's about half a day. It answers #174, #175 and #159 together, and lets Python load on a phone off the owner's Wi-Fi.
2. **Give the experience lane the same fallback the core lane uses** (carried over; **owner decision**).
   - The experience lane still has no merge since 11-29. #197 was core again.
   - 11 medium `lane:ux` issues are open, 5 of them accessibility.
3. **Pass the alpha exit test before beta takes lane time** (carried over; **owner decision**). The critical path is the A5 brain on Hugging Face, the A6 box 2 call and the iPhone run.

Still standing:
- **Stop accidental closes.** Add a ground rule: "Part of #N", never "Fix #N", for partial fixes (#33, #174).
- **Write down how links age** (new, deep dive §2). Add a ground rule saying which link changes must bump `SHARE_VERSION`, and how a remix carries fields this page doesn't know.
- #196, program claims (seeded `Math.random`, fixed clock), an interrupt handler for #34, #187, #170 + #165, #171, #161 + #139, #26 + #193, #158, #159, #27.

## Deep dive

### 1. Python: what it costs, what it buys

**Costs (measured on `f7ef962`, 390×844, 4× throttle):**
- **Download:** the first Python Run fetches 12.15 MB. The whole site's first load is 11.2 MB, so Python doubles it.
  - Served gzipped, that would be about 6.3 MB (`pyodide.asm.wasm` 3.54 MB, the stdlib 2.50 MB).
  - Over the 11-27 C link speeds that's roughly 6 s at 9 Mbit/s and 30 s+ at 1.6 Mbit/s, before a single line runs.
  - The QuickJS JavaScript runtime is 503 KB (231 KB gzipped).
- **Memory:** RSS +70 MB once loaded.
- **Risk:** every open program-sandbox fault left is Python's:
  - #174: a 522-character link crashes the tab;
  - #175: `import()` of the site's own files;
  - #159: `ws`, the only audit high, comes in with Pyodide;
  - #177-class tricks through `js`.

**What it buys:** CPython semantics and the standard library.
- Paya's Python runner imports `builtins`, `json`, `math`, `sys` and `traceback` (`src/control/python.ts:35`). It loads no packages (no `micropip`, no NumPy).
- The starters and the "Follow a line", "Square" and "Avoid" examples only need `if`, `def`, arithmetic and `robot.*`.
- Python is the language schools teach, so keeping *a* Python matters. Keeping *CPython* is the open question.

**Alternatives:**
- PyScript's own docs pitch MicroPython for "fast startup and minimal network transfer" (about 170 KB compressed), and Pyodide for "full Python compatibility" and PyPI packages ([PyScript architecture](https://docs.pyscript.net/2026.2.1/user-guide/architecture/)). Paya uses none of the latter.
- Spike with `@micropython/micropython-webassembly-pyscript` 1.29.0-6 in Node (scratch only, nothing in the repo):

| Probe | Result |
|---|---|
| Size | `micropython.wasm` 449,553 B (198,391 B gzipped) + 110 KB of JS |
| Load | 14–15 ms |
| `math.tanh`, `json.dumps`, a `class` | Correct |
| "Follow a line" loop, 10,000 ticks | 27 ms |
| Runaway recursion | Clean `RuntimeError` in 17 ms |
| 1M × 100-character strings | Kept (RSS 197 MB) |
| Unbounded list growth | Grows to the 2 GB wasm limit in 16 s, then `MemoryError`. **The instance stays full and every later call fails.** |
| `import js` | Present (`<JsProxy>`) in this variant |
| `collections.deque([...])` | `TypeError`: MicroPython wants `maxlen` |

- **Verdict:** a much better fit for Paya's Python on size and start-up, but only with Paya's own build. That build needs:
  - a **fixed heap** (no auto-growing split heap), so the memory bomb ends in `MemoryError` at the budget, as QuickJS does;
  - **no `js` module**, which also settles the #174 owner question;
  - a new instance per Run, so a bomb can't poison the next one.
- Expect a page of "MicroPython differs here" notes for learners. The examples don't hit any of the gaps found.

**What better looks like:** one small, metered interpreter per language, each loaded in under a second on a phone. Python then stops being the slow, crashable half of the Code panel.

### 2. How links age

**Size is fine today.** I encoded real states with the shipped `encodeShare`, using a 34-character LAN base URL:

| Recipe | Link characters |
|---|---|
| Scout, Playground, no program | 223 |
| + JS / Python starter | 444 / 436 |
| + JS / Python examples ("Square", "Avoid", "Follow a line") | 632–819 |
| + Blocks examples (blocks JSON + code) | 1,145–1,588 |
| Remix of "Follow a line" (carries its parent) | 700 |
| Offering "line-brain" (brain + claim) / its remix | 863 / 893 |

- Everything is under A3's 2,000-character target, and the Share dialog warns past `LONG_LINK`.
- Blocks links are about twice the size of the same program as code, because they carry both the blocks and the generated code. A Blocks program of a beginner's real size will be the first to hit 2,000.
  - **What better looks like:** carry blocks only, and regenerate the code on open. The generator is pure and already tested against the starters.
- There's no QR code anywhere (`grep -i qr src` finds nothing). A classroom (one projector, 30 phones) shares by QR, not by paste.
  - A 900-character link fits a QR code a phone can read off a projector. A 1,600-character Blocks link is near the limit of comfortable scanning, which is another reason to slim Blocks links.

**Compatibility is careful, with one gap.** I probed `parseState` on `main`:

| Link from a different Paya Sim | What this page does |
|---|---|
| `v: 3` | "made by a newer version of Paya Sim. Reload…" ✓ |
| Robot spec `version: 2` | "saved in format version 2, but only version 1 is supported" ✓ |
| A part or sensor this page doesn't have (`wheel_mecanum`, `lidar_360`) | "There's no wheel size called…": reads as the sender's mistake, not "made by a newer version". Fine while one site serves everyone; wrong once two copies exist. |
| An environment this page doesn't have | "…an environment that doesn't exist" (same) |
| **An unknown top-level or robot field** (`terrain`, `battery`) | **Opened, and the field is silently dropped.** A remix from this page loses it for good. |

- Today no such field exists, so nothing is broken and nothing is filed.
- The design needs to be written down before the first additive field lands. It can't be fixed afterwards: any link already sent can't be updated.
  - A field that changes what runs (physics, sensing, scoring) must bump `SHARE_VERSION`, or be listed in a `needs: [...]` array that older pages refuse with the "newer version" message.
  - A purely cosmetic field may be ignored, but a remix should carry unknown fields through unchanged rather than drop them.
- Ids are already well guarded: `tests/share/world-fingerprints.json` pins every world and template per generation, and `v1-links.json` pins old links. A retired part would fail a protected test.
- Pasting is robust: `sharedHash()` takes the `#s=` from a link to *any* host (`src/ui/firstRunModel.ts:133`), so a link to an old laptop address still opens in the paste box. #152 (a trailing `.` or `)`) is the remaining gap there.

**Not covered this run:** a real phone, WebKit, the accessibility checks (A run), and a MicroPython build with a fixed heap (that's the proposed spike).

Sources: [PyScript architecture docs](https://docs.pyscript.net/2026.2.1/user-guide/architecture/), [MicroPython WebAssembly on npm](https://www.npmjs.com/package/@micropython/micropython-webassembly-pyscript), [Simon Willison on PyScript and MicroPython](https://www.simonwillison.net/2022/Nov/9/pyscript-updates-bytecode-alliance-pyodide-and-micropython).

## Log (newest first, last 21 runs)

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
- 2026-11-29 06 PT (A, `3bb2b72`): tenth newcomer run, on "Build your own" cold. Build → drive → share → open fresh works: 7 taps, and a self-built robot reached the circle in 4.6 s. But nothing you make survives a reload, a phone tab discard, or a peek at an Offering (that one overwrites the history entry). Filed #139 (`sev:medium`). A template tap wipes the name, colour and parts with no undo: filed #140 (`sev:low`). Add an ingredient is a file picker only, a dead end on a phone. Metrics steady (2.12 s interactive, 3.97 s moving, RTF 1.00). Scores flat.
- 2026-11-28 22 PT (C, `937cf74`): ninth product/architecture run, on whether a shared result stays checkable. Cosmetic edits to parts and worlds keep the A5 claim bit-exact. A 4% wheel-grip tweak makes the brain faster and the receiver is told it "ran differently" (evidence on #41, open since 11-19). MuJoCo 3.16.0 reproduces the claim bit-for-bit. 4.0.1 gives the identical score and all 8 lap times to the ms, but a different trace hash (largest difference 8.5e-14 m), so the planned upgrade would make every shared claim permanently uncheckable. Proposed: keep every checker on the static host (about 11 MB each), add a score-level verdict for newer engines, and reword ground rule 6. No issues filed. Metrics steady (2.12 s interactive, 3.95 s moving, RTF 1.00). Scores flat.
- 2026-11-28 14 PT (B, `2797813`): ninth security run, attacking #131 (the ground check for fitted parts). The whitelist and drop test hold (no contact knobs, stiff springs refused). But a child joint whose `range` leaves out 0 passes both checks (they look at position 0), then snaps through the floor on the first step and launches the rover at up to 6 m/s, with no alert. Honest knee and gripper ranges do this too. Filed #133 (`sev:medium`). 0 third-party requests, `npm audit` 0. Metrics steady (1.98 s interactive, 4.15 s moving, RTF 0.98). Scores flat.
