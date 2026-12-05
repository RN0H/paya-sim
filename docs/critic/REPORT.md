# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-12-04, 14 PT · `main` at `974b6ab` · focus **B: attack the system** (fourteenth B run).

- **`main` since the last B run (`f14a965`):** #181 (fix #41: claims record the physics generation, and a pinned world fingerprint), #178 (test-only), and the reports. QA already attacked #181's new `world` field (#185, low: `paya-world/01` reads as both "version 1" and "a different version"). I didn't repeat that.
- **New angle this run:** **shared parts (ingredients)**, the one link surface that downloads a whole file and builds it into the physics. No B run since 11-29 had looked at it. What can a part do to the physics, to memory over many rebuilds, and to the words on screen?

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | No product change. The checked result is still the moat, and it's still unshipped off the owner's Wi-Fi. |
| Quality | 6 | → | No leak in 150 builder rebuilds: every `new Sim` on the rebuild paths is disposed. Two copies of `isPrivateHost` have drifted (`src/policy/fetch.ts:39` blocks 198.18/15 and NAT64; `src/ui/shareIngredientModel.ts:82` doesn't). That's harmless today, because parts are Hugging Face only. |
| Usefulness | 7 | → | No product change. #171 (no wait) is still the biggest "program it" gap. |
| Accessibility | 7 | → | Not re-tested (B run). Seven a11y issues are open, five of them medium. |
| Security | 6 | → | The physics gate and memory hold. #187 is the third way a link borrows the verdict's words (#53, #163), so it doesn't move the score. #174 (medium, the page crashes in about 10 s) is still open. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-12-04 (B, 14 PT) | 974b6ab | 1.72 s‡ | 3.37 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 41 (lite mode) |
| 2026-12-04 (A, 06 PT) | 1f69180 | 1.54 s‡ | 3.05 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 50 (lite mode) |
| 2026-12-03 (C, 22 PT) | c16c2e2 | 2.44 s§ | 4.78 s§ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-12-03 (B, 14 PT) | f14a965 | 1.73 s‡ | 3.46 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 34–38 (lite mode) |
| 2026-12-03 (A, 06 PT) | f14a965 | 1.54 s‡ | 3.20 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 39–50 (lite mode) |
| 2026-12-02 (C, 22 PT) | a652c2b | 1.96 s‡ | 4.14 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 0.99† (HUD 1.00) | 29 (lite mode) |
| 2026-12-02 (B, 14 PT) | fa0f0e9 | 1.84 s‡ | 3.18 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 0.96† (HUD 1.00) | 40 (lite mode) |
| 2026-12-02 (A, 06 PT) | fa0f0e9 | 2.07 s‡ | 4.54 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 21 (lite mode) |
| 2026-12-01 (C, 22 PT) | 731b03c | 2.15 s‡ | 4.07 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (B, 14 PT) | 731b03c | 1.62 s‡ | 3.75 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |

‡Median of 3 runs from an empty browser, after one cold run that isn't counted. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- § (12-03 C): a rewritten script, about 1 s slow; † (12-02): RTF measured through the test hook dipped below the HUD's.
- This run's three runs were 1.72 / 3.37, 1.71 / 3.31 and 1.81 / 3.38 s. The cold run was 1.81 / 3.11 s.
- Transfer: 267,029 B JS (unchanged), 10,928,122 B WASM (still uncompressed, #27), 11,286 B other. Every request went to `localhost:4173`.
- RTF 0.999 over 20 s of driving (HUD 1.00, 41 fps, lite mode). I checked the screenshot: Playground, the goal flag and circle, Scout, and tour step 2 ("Scout went 2.3 m in 3 seconds") all look right.

<details><summary>How the metrics are measured (kept so the numbers stay comparable)</summary>

Playwright Chromium, `--use-gl=swiftshader`, a new browser per run, a `390×844` context with `hasTouch`/`isMobile`, and CDP `Emulation.setCPUThrottlingRate {rate: 4}`. Bytes are summed from CDP `Network.loadingFinished.encodedDataLength`, split by `.wasm` / `.js` / other. *Interactive* is `goto` until the "Drive a robot" button is visible **and** `__paiSim.ready`. Then tap "Drive a robot", tap the first "Scout" button, and poll `__paiSim.bodyPos('rover')` every 50 ms until it has moved 1 cm (*moving*). RTF (first run only): wait 8 s, then 20 × `setDrive(1,0)` (every fourth round `setDrive(0.2,1)`) for 1 s each. RTF = Δ`time()` / wall seconds; fps and HUD come from `stats()`.
</details>

## Top 3 changes now (ranked by impact on the mission)

1. **Give the experience lane the same fallback the core lane already uses** (carried over from 12-03 C; **owner decision**).
   - The experience lane has had no merge since 11-29, and 24 `lane:ux` issues are waiting, 7 of them accessibility.
   - One line in "Alpha lanes" fixes it: *"When no milestone in your lane is unblocked, fix the oldest open `sev:medium` issue in your lane, accessibility first, one per PR."*
2. **Run programs in a metered interpreter** (carried over; core lane; #174, #177, #175, #34). QuickJS-WASM gives a hard memory limit, an interrupt and determinism in one change. #174 is still the only open way a link can crash the page.
3. **Pass the alpha exit test before beta takes lane time** (carried over; **owner decision**). The A5 brain on Hugging Face, the A6 box 2 call and the iPhone run are the whole critical path.

Still standing:
- **One filter for every string a link brings** (new, from #187). Robot, brain and licence names go through `sharedName`/`licenseLabel`. Part names and attachment-point names don't. Route *all* outside text through one function at the point it's decoded, so the next new field can't forget.
- #170 + #165 (errors seen where the person looks), #171 + #183 (a wait block, Blocks on a phone), #161 + #139 (Back, and nothing made is lost).
- #163, #152, #158, #159 (an `npm audit` gate), #27 (brotli), and where recipes live off the owner's Wi-Fi.

## Deep dive: what a shared part can do

**Threat model, in one paragraph.**
- A recipe link can name up to 32 parts on Hugging Face, each pinned by SHA-256.
- Opening the link downloads them with no tap. There are no cookies and no referrer, and the size is capped at 2 MB.
- Each part goes through the ingredient gate (shape limits and a drop test). The robot is then built and checked for ground contact and settling.
- So a hostile part has three things to aim at:
  - the **physics**: blow up, launch the robot, or drag the sim below real time;
  - the **phone**: memory and CPU on every rebuild;
  - the **words**: the part's name and point names appear in Paya Sim's own UI.

**1. Physics: holds.**

| Part (STL box, convex collision) | Checker | On the rover |
|---|---|---|
| 2 m × 1 µm × 1 µm, 50 kg, fixed | accepted | Drives 1.66 m in 4 s, z steady at 0.032, RTF 1.00, no instability |
| 1.9 × 1.9 m × 1 µm plate, 50 kg | accepted | Drives (slowly: 0.67 m), RTF 1.00 |
| 2 m × 10 µm sliver, 50 kg, hinge | refused: "blew up in the physics test" | n/a |
| 2 m cube, 50 kg, hinge | accepted | refused at mount: "reaches down past the robot and would touch the ground" |
| 1 µm and 10 µm cubes | refused: "too small (under 2 mm)" | n/a |

Degenerate inertia (a 1 µm cross-section at the 50 kg cap) was the one I expected to break MuJoCo. The convex collision shape and `implicitfast` carry it. **What better looks like:** keep it this way, and add the sliver as a fixture so a future collision change can't regress it quietly.

**2. Memory over many rebuilds: holds.**
- 150 rounds of putting a part on and taking it off, with the world switched every fifth round (all six worlds), over 255 s.
- WASM memory went 29.8 → 62.3 MB in the first 50 rounds, then stayed flat to 150. That's a high-water mark (WASM memory never shrinks), not a leak.
- JS heap peaked at 20.6 MB and came back to 9.7 MB after GC. DOM nodes went 796 → 813 and listeners 163 → 160. RTF was 1.00 throughout, with no page errors.
- Each rebuild disposes the old `Sim` (`swapIn`, `src/main.ts:872`), and refused builds dispose theirs (`:342`, `:920`).
- One small gap: if `fittedProblems` threw, `loadBuild`'s `sim` would leak. It doesn't throw today.

**3. Words: one gap, filed as #187.**
- #157 filters robot names, brain names and licences from links. A part's `card.name` reaches the builder unfiltered (`src/main.ts:950`), and so do its attachment-point names and the mount-refusal banners (`partName`, `:338`).
- The ingredient checker only refuses control and bidi characters (`PRINTABLE`, `src/robot/ingredient.ts:118`). So "✓ Verified on this device" passes `paya-ingredient check`.
- A 739-character link then shows it in bold, with a check mark, directly under the Remix bar. Screen readers hear "Take off: ✓ Verified on this device".
- Severity is low: it needs a Hugging Face upload, and it isn't in the verdict slot. But it's the *third* time the same class has come back through a new field (#53 names, #163 look-alike letters, now parts).
- **What better looks like:** decode-time sanitising. Every string from outside gets wrapped once, as a branded `OutsideText` type that only `sharedName()` can unwrap. A new field that skips the filter then fails the type check instead of waiting for a critic.

**4. Supply chain and requests.**
- `npm audit`: the same 1 high (`ws` via pyodide, Node-only, #159).
- Runtime licences: Apache-2.0 (MuJoCo, Blockly), MIT (three, acorn, ws), MPL-2.0 (Pyodide). There's no copyleft beyond MPL's file-level terms.
- The page made 0 third-party requests in the metric runs.
- Opening a recipe with parts asks Hugging Face for them with no tap. That's by design (`shareIngredientModel.ts:94`) and limited to one host. The sharer learns nothing beyond Hugging Face's public download counter.

**Not covered this run:** a re-run of #174/#177 (both open, unchanged code), WebKit, a real phone, `.mjz` and MJCF parts from links (zip reader covered 12-02).

## Log (newest first, last 21 runs)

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
- 2026-11-28 06 PT (A, `0c00097`): ninth newcomer run, on the stranger's side of the exit test after #128. Open → verified takes 1 tap and 3.2 s at 4× throttle, Share your copy leads, and a second stranger verifies too: #64 is properly fixed. But Dismiss, the only way to shrink a bar that covers 31% of a portrait phone (45% landscape), erases the verdict, claim and check until a reload. Filed #129 (`sev:medium`). A brain lap watched first (12.2 s) still leaves "not checked" with no link to the 12.26 s claim (evidence on #61). "Taste test" still appears nowhere in the UI. Metrics steady (1.95 s interactive, 3.82 s moving, RTF 1.00). Scores flat.
- 2026-11-27 22 PT (C, `257c8c0`): eighth product/architecture run, on how far a recipe can travel. Every link names the owner's laptop on Wi-Fi, so the exit test can pass while no stranger can open a recipe. Cold first open off the LAN: 12 s at 9 Mbps and **58 s at 1.6 Mbps**, against 3.9 s and 13.2 s with the same `dist/` brotli-served (evidence on #27; raise to medium once off-LAN). MuJoCo WASM Play now does URL-as-state share links, so the moat is checkable results only. `main.ts` 1,014 → 1,851 lines in 9 days; 806 unit tests green. No issues filed. Scores flat.
- 2026-11-27 14 PT (B, `257c8c0`): eighth security run, on A7 part 3 (#122). The new ONNX `Sub`/`Div` normaliser refused every malformed shape tried (`c - x`, 5 steps, `[4,1]`, a narrow declared input, `/ -0`, and normalising twice). A subnormal divisor is accepted, but its Inf outputs are stopped at the motors. The new `policy-check` CLI prints file strings raw, so a crafted 441-byte `.onnx` shows "Fits the exact runner" and hides the refusal: filed #127 (`sev:low`, security). 300 parses: heap flat, no leaked workers, about 480 ms each. 0 third-party requests, `npm audit` 0. Scores flat.
- 2026-11-27 06 PT (A, `257c8c0`): eighth newcomer run, playing every challenge cold by hand. Wins happen (Playground 14.3 s, Sumo 3.5 s by holding ▲, Walkway 12.5 s), then evaporate: a one-line banner, no next step, and the shared link forgets the result. "Taste test" appears nowhere in the UI. Proposed hand-driven claims (record pad inputs and replay them deterministically), so non-programmers get checkable, raceable results. Maze and line tips say a sensor is "needed" even when a person is driving. Filed #123 (`sev:low`: Robot arm and Pole on a cart are look-only dead ends). Metrics steady (1.51 s interactive, 3.77 s moving, RTF 1.00). Scores flat.
