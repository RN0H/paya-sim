# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-12-02, 14 PT · `main` at `fa0f0e9` · focus **B: attack the system** (twelfth B run).

- **`main` since the last B run (`731b03c`):** #157 (fix #53: a link's name and license can't pass for this device's verdict) and the critic report (#154). QA has since found a look-alike-letter bypass of #157 (#163).
- **New angle this run:** earlier B runs attacked claims, brains, parts and links. This one goes back to the **program sandbox**, which hadn't been re-attacked since 11-25. It asks two questions: what can a shared program still reach, and what can it leave behind on the phone after the tab is closed?

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Not re-researched (B run). The checkable result is still hidden behind a draft Offering (12-01 C run). |
| Quality | 6 | → | The sandbox's network layer, the Blockly limits and the zip reader all held under attack. But a `sev:medium` security issue sat closed for 12 days because of one sentence in a PR description, and two defences (worker globals, verdict words) are still deny-lists. |
| Usefulness | 7 | → | Not re-tested beyond the metrics. |
| Accessibility | 7 | → | Not re-tested (B run). #150, #151, #153, #160 and #161 are open. |
| Security | 6 | → | Network sandbox: 0 off-origin hits, re-proven with a real listener. Storage is still open (#33, reopened): 200 MB in 1.2 s, lasting, plus a cross-link device ID. The hole isn't new, only newly visible, so the score holds. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-12-02 (B, 14 PT) | fa0f0e9 | 1.84 s‡ | 3.18 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 0.96† (HUD 1.00) | 40 (lite mode) |
| 2026-12-02 (A, 06 PT) | fa0f0e9 | 2.07 s‡ | 4.54 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 21 (lite mode) |
| 2026-12-01 (C, 22 PT) | 731b03c | 2.15 s‡ | 4.07 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (B, 14 PT) | 731b03c | 1.62 s‡ | 3.75 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (A, 06 PT) | 731b03c | 2.01 s‡ | 4.68 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 22 (lite mode) |
| 2026-11-29 (C, 22 PT) | 721dfdc | 2.14 s‡ | 3.89 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-11-29 (B, 14 PT) | 742fbc3 | 2.17 s‡ | 3.91 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–26 (lite mode) |
| 2026-11-29 (A, 06 PT) | 3bb2b72 | 2.12 s‡ | 3.97 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-28 (C, 22 PT) | 937cf74 | 2.12 s‡ | 3.95 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–28 (lite mode) |
| 2026-11-28 (B, 14 PT) | 2797813 | 1.98 s‡ | 4.15 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–30 (lite mode) |

‡Median of 3 runs from an empty browser. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → the first robot).
- This run: interactive in 1.95, 1.67 and 1.84 s; moving in 3.54, 3.12 and 3.18 s.
- Transfer is the encoded bytes on the wire: 266,879 B JS, 10,928,122 B WASM (still uncompressed, #27), 10,860 B other. Every request went to `localhost:4173` (plus `data:`/`blob:`).
- †The 0.96 comes from a new script that times sim time across 20 Playwright round trips, so its overhead is in the number. The HUD said 1.00, at 40 fps in lite mode.

## Top 3 changes now (ranked by impact on the mission)

1. **Close the sandbox by allow-list, not deny-list** (new; core lane; #33 reopened).
   - Replace the worker's `navigator` with a frozen plain object, and keep only a fixed set of globals.
   - Add a test that lists everything a program can reach and fails on anything new. Then the next browser API (storage today; `locks`, `gpu`, `usb`, `serial` already reachable) is closed by default.
   - Apply the same thinking to the verdict, and stop chasing look-alike letters (#163). The "Verified on this device" line should be a component a link can't draw: its own token colour and badge, a fixed slot, and link text always shown as a quotation ("the sharer calls it …").
   - About half a day for the sandbox. It turns "a link is safe to tap" from a list of patches into a property.
2. **Let small brains travel inside the link, and show the line-brain Offering today** (carried over from 12-01; **needs the owner's decision**).
   - The 1,264-byte A5 brain adds about 1.7 KB to a link as base64, and the hash checks it with no network.
   - The exit test then becomes testable on the owner's iPhone.
3. **Make it behave like a phone app: Back closes things, and nothing made is lost** (carried over from 12-02 A; UX lane).
   - #161: push one history entry per open sheet and close it on `popstate`.
   - #139: keep the last robot and program.
   - `daily/ux-fix-144` still has a finished fix and no PR (checked this run). No builder PRs are open at all.

Still standing:
- #160: scene colours become tokens with a 3:1 check.
- #152: forgive trailing junk in pasted links.
- #153 + #150 + #151: the screen-reader path to a win.
- #158 and #84: one cost budget for brains and programs.
- #144: judge a part by its rest state.
- #41: keep claims checkable across versions.
- #61 and #123: lead with what the robot did.
- #85 and #70: one `printable()` for every outside string. A link's ingredient card name still reaches banners unfiltered (`main.ts:338`, `:916`).
- #159: `npm audit fix`, plus an audit gate in `npm run check`.
- Decide where recipes live off the owner's Wi-Fi (brotli also fixes #27).
- **Process (owner):** report and PR descriptions must not write "close #N", "fix #N" or "resolve #N" about issues they don't fix. GitHub acts on those words.

## Deep dive: the program sandbox, re-attacked

**Threat model, in one paragraph.** A link is untrusted input that runs code on tap. It carries a robot, a world, a program (JS or Python, run in a worker), an optional brain (hash-pinned, fetched over https) and optional ingredients. The attacker writes links and wants one of three things:
- (a) learn something about the viewer: their address, or that they're the same person who opened another link;
- (b) make the viewer's phone spend something: CPU, memory, storage, battery;
- (c) make the page say something it didn't measure, such as a false "Verified".

The defences are the page CSP, a stricter CSP on a hidden frame that makes the program workers, a deny-list of worker globals, limits in the link parser, and the verify path. This run tested (a) and (b) against the program path.

**1. Network: holds, now proven with a real listener.** Earlier runs counted requests in the browser, and Playwright *does* report CSP-blocked requests as requests. This run pointed every escape at a local listener on another port (a different origin). It received **0 hits** from:
- a program's `import(url, {with:{type:"json"}})` and plain `import(url)`;
- `pyodide_js.loadPackage(url)`, which fails because "fetch is not a function";
- `WebAssembly.compileStreaming`.

From Python, `js.fetch`, `XMLHttpRequest`, `importScripts`, `indexedDB`, `caches`, `BroadcastChannel` and `postMessage` are all `None`, including through `js.Function.new(…)` into raw JS. The two-layer CSP design in `src/control/sandbox.ts` is sound.

**2. Storage: open, and the issue was closed by accident** (#33, reopened).
- `navigator.storage` isn't on the deny-list (`src/control/workerSafety.ts:14`).
- A 904-character link wrote a device ID and then **200 MB to OPFS in 1.2 s** at 4× throttle, while the rover drove normally. The quota is about 11 GB.
- After that tab closed, a different robot's link, in a new tab, read the same ID.
- That is (a) and (b) together, with no network at all.
- No commit ever fixed #33. GitHub closed it because PR #52's description *talked about* closing it. I checked all 21 closed issues: this is the only false close.
- **What better looks like:** an allow-list (top change 1), or `sandbox="allow-scripts"` on the hidden frame so the workers get an opaque origin and storage throws by design.

**3. Blockly bomb: holds.**
- The parser's node limit (20,000) refuses a 9,000-block workspace with x/y positions, with the plain "broken or incomplete" banner.
- The worst case that fits is 9,980 bare blocks in a **1.1 KB** link. It renders in 3.4 s at 4× throttle, and the main thread stays responsive (a 28 ms timer lag).
- Good limits. A friendlier refusal ("this program is too big to show as blocks") would beat "broken", but that's cosmetic.

**4. `.mjz`/zip reader: holds (code review).**
- `readZip` (`src/share/zip.ts:144`) checks entry count and declared total before inflating.
- It inflates in 1 KB slices and stops past the declared size, so a bomb that lies about its size fails early.
- It also checks the CRC and refuses `..`, absolute paths, backslashes, control characters and duplicates.

**5. The verdict, as a design question.**
- #157 added a careful filter: NFKD, combining marks, Cyrillic and Greek folding, check-mark symbols. QA found more look-alikes within hours (#163), and ingredient card names never go through it at all.
- This is the deny-list pattern from point 2 again. Unicode has thousands of look-alikes, and the next filter will have a #164.
- The stronger move is to make the verdict something no text can imitate. Give it a fixed slot and a component that link text is never rendered into. Then a name can say anything, because it is always shown as a quotation.

**Not covered this run:**
- IndexedDB quota abuse: only user actions write to My ingredients, and workers have no `indexedDB`.
- A licence audit: running `license-checker` was blocked by the session's permission policy.
- A long-run memory soak: done on 12-01, and flat.

## Log (newest first, last 21 runs)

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
- 2026-11-25 14 PT (B, `c5f067d`): sixth security run, on attacking #99. #95's fix holds: no false "Verified" from 6 crafted claims (repeated seeds, forged score, another version, maze world, spoofed names). But a claim in a world with no score is still headlined, downloads the brain and then blames it. Filed #104 (`sev:low`, security). A robot named "✓ Verified on this device" mimics the verdict (evidence on #85). Sandbox: 0 off-site requests across 17 routes (OPFS still open, #33). Ingredient gate holds at 20k triangles. 300 switches show no leak, RTF 1.00. Security 5→6.
- 2026-11-25 06 PT (A, `a84af33`): sixth newcomer run, on programming a robot yourself on a phone. Code and Python work (the "Follow a line" example laps in 28.2 s, 5 taps, and Python runs 3.3 s after Run). But Blocks, the no-typing route, is drawn smaller on touch screens (22×11 px number fields, about 11 px text), and its Run button is below the fold where a swipe over the blocks can't reach it. Filed #100 (`sev:medium`, a11y). The #82 phone hint is confirmed. A lap by program still ends at a banner with no next step. Scores flat.
