# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-12-01, 14 PT · `main` at `731b03c` · focus **B: attack the system** (eleventh B run).

- **`main` since the last B run (`742fbc3`):** #145 (A7 part 5, humanoid recipe links) and #149 (fix #147, the humanoid stands by until its brain runs). No change since this morning's A run.
- **New angles this run:**
  - the *combined* cost of a brain (size × rate × runs), which no limit checks;
  - a memory soak across humanoid ↔ rover links;
  - the dependency audit.
  
  QA already sent 25 hostile humanoid links at #145, so I didn't repeat that.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Unchanged (B run). Checkable results are still the moat. |
| Quality | 6 | → | 60 humanoid ↔ rover switches with Watch/Stop: JS heap flat at 8.6 MB, WASM memory flat at 17.6 MB, DOM nodes flat, RTF 1.00. MuJoCo handles are freed. |
| Usefulness | 7 | → | Unchanged (B run). |
| Accessibility | 7 | → | Not re-tested beyond the metrics. #150 and #153 are still open. |
| Security | 6 | → | No false "Verified" anywhere. But a link's brain can cost a phone 5 minutes of full CPU (#158), and `npm audit` reports its first high, though only in Node (#159). Both are low, so no move. 0 third-party requests; the CSP is intact. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-12-01 (B, 14 PT) | 731b03c | 1.62 s‡ | 3.75 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (A, 06 PT) | 731b03c | 2.01 s‡ | 4.68 s‡§ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 22 (lite mode) |
| 2026-11-29 (C, 22 PT) | 721dfdc | 2.14 s‡ | 3.89 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-11-29 (B, 14 PT) | 742fbc3 | 2.17 s‡ | 3.91 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–26 (lite mode) |
| 2026-11-29 (A, 06 PT) | 3bb2b72 | 2.12 s‡ | 3.97 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-28 (C, 22 PT) | 937cf74 | 2.12 s‡ | 3.95 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–28 (lite mode) |
| 2026-11-28 (B, 14 PT) | 2797813 | 1.98 s‡ | 4.15 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–30 (lite mode) |
| 2026-11-28 (A, 06 PT) | 0c00097 | 1.95 s‡ | 3.82 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 25–34 (lite mode) |
| 2026-11-27 (C, 22 PT) | 257c8c0 | 2.26 s‡ | 4.10 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-27 (B, 14 PT) | 257c8c0 | 1.37 s‡ | 3.05 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.96 (HUD 1.00) | 36 (lite mode) |

‡Median of 3 runs from an empty browser, cache disabled. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: interactive in 1.80, 1.59 and 1.62 s; moving in 3.93, 3.51 and 3.75 s.
- This morning's 4.68 s "moving" was the script, not the code: on the same SHA it's back to 3.75 s. Nothing to bisect.
- Transfer is the encoded bytes on the wire: 264,992 B JS, 10,928,122 B WASM (still uncompressed, #27), 11,283 B other.
- Every request went to `localhost:4173`, apart from one `data:` URL.
- RTF is sim time over wall time across 20 s of scripted driving: 1.00, and the HUD agreed.

## Top 3 changes now (ranked by impact on the mission)

1. **Decide where recipes live: off the owner's Wi-Fi, on HTTPS** (carried over; needs the owner's decision).
   - Every link still names the owner's laptop. A 15-minute static-host test also answers iPhone bit-exactness, and brotli fixes #27.
2. **Make the receiving end forgiving** (#152, carried over). Today the paste box refuses a link that's followed by a period or an emoji. It's a one-function fix.
3. **Give a brain one cost budget, checked before any download or CPU** (new, #158).
   - Weights × min(rate, physics rate) × time limit × seeds, refused in plain words when it can't fit a phone. If a check does time out, name the brain as the cause, not the phone.
   - This also closes a quiet loophole: a claim that can never be checked can never be proved wrong.

Still standing:
- #153 + #150: finish the screen-reader path to a win.
- #139: never lose what someone made.
- A7: land a walking brain, or scope it to "can't be verified, honestly".
- #144: judge a part by its rest state.
- #41: keep claims checkable across versions.
- Owner steps: the A5 upload, and A6 box 2 (#60).
- #61 and #123: lead with what the robot did.
- #85 and #70: one `printable()` for every outside string.
- #84: a memory budget for programs. #158 is its twin for brains; one "what may a link make this phone do" budget would cover both.
- #159: `npm audit fix`, plus an audit gate in `npm run check`.

## Deep dive: what a link can make a phone do

**Threat model (short).** A link is untrusted input that a stranger taps on a cheap phone. It can carry:
- a body: a part-built rover, the G1, or a bundled scene;
- a program, run in a worker sandbox;
- a brain: a URL, a hash and an I/O contract, run on the main thread while watching and in a worker while checking;
- a claim;
- home-made ingredients.

The assets worth protecting:
- the truth of "Verified on this device";
- the page's own words;
- the phone's CPU, memory and storage;
- the person's privacy (no off-site requests they didn't ask for).

Earlier B runs covered the sandbox, the link decoder, claims, ingredients and parts. This run went after **cost**.

**What holds (keep it).**
- **Memory is clean across body changes.** 60 cycles of: humanoid link → Watch → Stop → rover link. WASM linear memory was captured by wrapping `WebAssembly.Memory`.

  | Measure | Start | End |
  |---|---|---|
  | WASM memory | 17.6 MB | 17.6 MB (it never grew) |
  | JS heap (after GC) | 7.6 MB | 8.6 MB (flat from cycle 10) |
  | DOM nodes | 849 | 816 |
  | Event listeners | 146 | 145 |
  | RTF | 1.00 | 1.00 |

  `Sim.dispose()` and the live-brain teardown both work.
- **The link decoder's guards still hold.** 200k-character payload cap, 1 MB inflate cap (`src/share/link.ts:156-158`). Humanoid fields are read with `hasOwnProperty`, and the G1 name is XML-escaped into the MJCF (`src/robot/humanoid.ts:486`).
- **The CSP is unchanged**, with `object-src 'none'` and `base-uri 'self'`. The metrics runs made 0 third-party requests.
- **The verdict never lies.** Under every load tried, crafted claims ended "ran differently" or "didn't finish", never "Verified".

**Where it falls short.**
- **The cost of a brain isn't budgeted (#158, `sev:low`, security).** Each limit is checked alone: 1M weights, 1000 Hz. The driver then silently runs at the physics rate (`src/policy/driver.ts:23`). So a link can carry a within-limits brain that no phone can serve:

  | What the person does | Normal brain | Heavy brain (within limits) |
  |---|---|---|
  | Watch the G1 | 16 fps, RTF 1.00 | **3 fps**, RTF 0.72, 0.3–0.6 s to respond |
  | Check a rover claim | 11 s | **5 minutes of full CPU**, 4 of 8 runs done, then "Didn't finish on this device" |

  The heavy rover brain was 988k weights at 1000 Hz, standing still. The words blame the phone; the cause is the brain. The worst case the format allows is ≈ 360 G multiply-adds per check.
  - *Better:* a pure `brainCost()` checked when the brain is opened, against a budget derived from `CHECK_TIMEOUT_MS`. Refuse `controlHz` above the physics rate, and name the brain in the timeout words. Honest brains (the A5 follower; an mjlab G1 at ~0.2M weights and 50 Hz) are 1–2 orders of magnitude under any sensible budget, so nobody real is hurt.
- **Dependencies (#159, `sev:low`).** `npm audit` reports 1 high: `ws` 8.22.1 through `pyodide`, used only on Node. It's the first non-zero audit in 11 B runs. `npm audit fix` is a semver-compatible lockfile bump. Adding an audit gate to `npm run check` would catch the next one on the day it appears.
- **Design note (not filed): the humanoid's fallen state while watching.** After a heavy or bad brain fells the G1, the brain keeps ticking a body on the floor. The screenshot shows "It fell over! Press Reset" next to "The shared brain is driving… steer it with the arrow pad". Stopping the live brain when the walkway's goal fails would:
  - save the CPU above;
  - make the words agree with each other;
  - match how the claim watcher already ends a run.

## Log (newest first, last 21 runs)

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
- 2026-11-24 22 PT (C, `a84af33`): fifth product/architecture run, on who the checkable result is for. Programs already reproduce bit-for-bit (identical trace at 1×, 4× and 6× throttle), so program claims plus a world-owned "challenge" id (which also fixes #95 and #41) would make a serverless class competition. VEXcode VR's leaderboard needs a login and a key and doesn't say how scores are checked. #89 fix confirmed. Both lanes are blocked on owner steps, and there were no builder commits today. A7 candidate added to #75. No issues filed. Scores flat.
- 2026-11-24 14 PT (B, `55f84da`): fifth security run, on how claims are verified. A link can claim "8 runs" by repeating one lucky seed. A brain that leaves the track from 6 of 8 starts (including the default start) gets "✓ Verified on this device", then fails while you watch. Filed #95 (`sev:high`, security). The address guard, CSP, 0 third-party requests and `npm audit` (0 vulnerabilities) all hold. Security 6→5.
- 2026-11-24 06 PT (A, `a75119b`): fifth newcomer run, on the own-brain journey (attach → time → share → open fresh). The sharer flow works: 11 taps, about 20 s, timing about 3.6 s at 4× throttle, and the receiver gets "verified" in 1 tap and 2.6 s. But the receiver's primary button runs the untouched starter code and drives off the track. Filed #89 (`sev:high`). Added own-brain evidence to #64. Keyboard tour, 320 px and 200% reflow, and dark landscape are clean apart from nits. Metrics back to normal. Scores flat.
