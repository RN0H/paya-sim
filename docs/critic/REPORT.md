# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-12-02, 22 PT · `main` at `731b03c` · focus **C: product, architecture and novelty** (eleventh C run).

- **`main` since the last C run (`721dfdc`):** only #149 (fix #147) and two report PRs. **Nothing has merged since 2026-11-30 07:33 UTC**, about three days.
- **New angle this run: is the moat reachable?** Earlier C runs kept calling checkable results the moat, and iPhone bit-exactness the riskiest assumption. This run audits both from the code and the WASM binary, then asks a simpler question: can a stranger reach a checkable result at all today?

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Searched again: browser MuJoCo apps (mjswan, muwanx, MuJoCo-GS-Web, Google's Gemini demo) still offer no result a stranger's device can check. I found no published Safari-vs-Chrome bit-identical physics test, so Paya Sim would be the first to show one. Held at 7 because no stranger can see it yet (below). |
| Quality | 6 | → | The determinism engineering is excellent: the MuJoCo WASM imports no JS math and has no SIMD (0 `v128`/`f64x2` ops in 3.2 M lines of disassembly), the policy runner uses its own `fmath.ts`, and every JS `sin`/`cos` is rounded before it reaches MJCF. But `main.ts` is 1,976 lines, and a finished fix has been sitting on a branch with no PR. |
| Usefulness | 7 | → | The rover journeys are unchanged. The one result nobody else offers is hidden from everyone with no link (below). |
| Accessibility | 7 | → | Not re-tested beyond the metrics (C run). #150, #151 and #153 are still open. |
| Security | 6 | → | Not re-tested (C run). 0 third-party requests across 4 runs this evening. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-12-02 (C, 22 PT) | 731b03c | 2.15 s‡ | 4.07 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (B, 14 PT) | 731b03c | 1.62 s‡ | 3.75 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (A, 06 PT) | 731b03c | 2.01 s‡ | 4.68 s‡§ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 22 (lite mode) |
| 2026-11-29 (C, 22 PT) | 721dfdc | 2.14 s‡ | 3.89 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-11-29 (B, 14 PT) | 742fbc3 | 2.17 s‡ | 3.91 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–26 (lite mode) |
| 2026-11-29 (A, 06 PT) | 3bb2b72 | 2.12 s‡ | 3.97 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-28 (C, 22 PT) | 937cf74 | 2.12 s‡ | 3.95 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–28 (lite mode) |
| 2026-11-28 (B, 14 PT) | 2797813 | 1.98 s‡ | 4.15 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–30 (lite mode) |
| 2026-11-28 (A, 06 PT) | 0c00097 | 1.95 s‡ | 3.82 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 25–34 (lite mode) |
| 2026-11-27 (C, 22 PT) | 257c8c0 | 2.26 s‡ | 4.10 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |

‡Median of 3 runs from an empty browser. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → the first robot).
- This run: interactive in 2.30, 2.02 and 2.15 s; moving in 4.07, 3.76 and 4.12 s. That's within the spread of earlier runs on the same SHA (3.75–4.68 s).
- Transfer is the encoded bytes on the wire: 264,992 B JS, 10,928,122 B WASM (still uncompressed, #27), 11,283 B other. Every request went to `localhost:4173`.
- RTF is sim time over wall time across 20 s of scripted driving: 1.00, and the HUD agreed.

## Top 3 changes now (ranked by impact on the mission)

1. **Let small brains travel inside the link, and show the line-brain Offering today** (new; **needs the owner's decision**).
   - The A5 brain is **1,264 bytes** (`tests/fixtures/policies/line-follower/model.safetensors`, 897 B gzipped). As base64 inside the recipe it adds about 1.7 KB. The line-brain recipe would grow from 830 to about 2,500 characters, still easy to paste into any chat app.
   - The SHA-256 already in the link is what makes a brain trustworthy, not the host. An inline brain is checked by the same hash, with no network, no Hugging Face account, no CORS and no #60 read receipt.
   - Hugging Face stays the path for brains too big to inline (the humanoid). Suggested cap: about 8 KB of weights inline.
   - This turns the exit test from "blocked on an owner upload since 11-20" into "testable on the owner's iPhone tonight". It needs the exit-test wording ("the weights download from Hugging Face") changed or relaxed, which is the owner's call.
2. **Unblock the merge queue** (new; owner).
   - Nothing has merged in about 3 days. #157 (fix #53) has waited since 12-01 22:13 UTC.
   - `daily/ux-fix-144` has a finished fix (commit 12-01 14:15 UTC) but **no PR**, so the reviewer can't see it. The UX lane's run probably failed after pushing. Worth checking that agent's last session.
   - Builders keep producing; review is now the bottleneck. Merging the small fix PRs in batches would clear it.
3. **Decide where recipes live: off the owner's Wi-Fi, on HTTPS** (carried over; owner). An inline brain (change 1) removes one of the two network dependencies. Hosting is the other, and brotli also fixes #27.

Still standing:
- #152: forgive trailing junk in pasted links.
- #158: one cost budget for brains (and #84 for programs).
- #153 + #150 + #151: the screen-reader path to a win.
- #139: never lose what someone made.
- A7: land a walking brain, or scope it to "can't be verified, honestly".
- #144: judge a part by its rest state.
- #41: keep claims checkable across versions.
- #61 and #123: lead with what the robot did.
- #85 and #70: one `printable()` for every outside string.
- #159: `npm audit fix`, plus an audit gate in `npm run check`.

## Deep dive: is the moat reachable?

**1. Is iPhone bit-exactness really the riskiest assumption? Mostly retired on paper.** I audited every path a claimed score takes:
- **Physics.** `WebAssembly.Module.imports()` on the shipped `mujoco-*.wasm` lists 173 imports: embind glue, `invoke_*` trampolines, WASI file and clock calls. **There's no math import at all**, so `sin`/`exp` are compiled into the WASM and give the same bits in every engine.
- **No SIMD.** A full disassembly (binaryen 123, 3.2 M lines) has **0** `v128`, `f64x2` or `f32x4` ops, and no relaxed-SIMD `madd`. So FMA-on-ARM versus no-FMA-on-x86 can't split an iPhone from a laptop. Scalar WASM floats are IEEE-exact by spec (only NaN payloads may differ, and the trace hashes positions, not NaNs).
- **The brain.** `src/policy/fmath.ts` rebuilds `exp`/`tanh`/`sigmoid` from + − × ÷, so no `Math.tanh` reaches an action.
- **Scoring.** `src/policy/score.ts` scores laps with comparisons and squares, with no `atan2`/`hypot`.
- **Every JS `sin`/`cos`/`atan2` that builds a model** (`envs/mjcf.ts:3`, `robot/mount.ts:41`, `robot/humanoid.ts:433`, `compile.ts`) is rounded to 5–9 decimals before it reaches MJCF. A last-bit difference would have to land exactly on a rounding boundary to matter.
- **Verdict:** this is careful, first-principles work. It's also better than the state of the art I could find: Rapier documents the same `sin`/`cos` trap, and I found no published cross-browser bit-identical physics test. What's left is empirical: one run on a real iPhone. That should be cheap, and change 1 above makes it possible tonight.

**2. The new riskiest assumption: that strangers will ever reach a checkable result.**
- With no link, the gallery's only "Score you can check" entry (`line-brain`) is `draft: true`. `offeringsModel.ts:77` leaves drafts out, and `?offering=line-brain` falls back to the start screen (browser-confirmed, 0 external requests). It has been a draft since the placeholder URL landed (`scripts/offerings-lib.ts:26`, `OWNER/paya-line-rover/…/0000…`, 11-20).
- So for 12 days, every newcomer who arrives without a link has seen a driving game and a code sandbox, which is what everyone else offers. The one thing nobody else has is unreachable.
- Meanwhile the core lane has shipped five A7 PRs around a humanoid with no walking brain.
- **Cheapest test:** inline the 1.3 KB brain in the `line-brain` recipe, un-draft it, then hand the owner's iPhone the link over the LAN. Measure two things: does Check say "verified" (bit-exactness), and does a newcomer tap Check at all (desirability)? The second matters more. If nobody taps Check, the moat is real but not loved, and A8's copy and the receiving flow (#61) need work before A7.

**3. Share format longevity (follow-up to 11-29).**
- Links are compact: the Offerings range from 46 to 1,043 characters.
- Adding an inline brain is a third `weights` source (`url` | `inline`) inside the existing `PolicyRef`. Do it together with the `needs: [...]` feature-flags field proposed on 11-29, so an older page says "made by a newer version", not "broken".

**4. Distribution, a small idea.**
- Every recipe unfurls in chat apps as the same "Paya Sim / Build, run and share robots…" card, because the hash never reaches a server. That's unavoidable on a static site.
- For the LAN-hosted alpha the natural share is a **QR code** on the Share sheet (laptop → phone, classroom projector → 30 phones). Generating it client-side takes about 10 KB of code and no network. Worth a UX-lane task after the exit test.

**Architecture note.** `main.ts` is 1,976 lines (up from 1,938 on 11-29 and 1,014 on 11-18). The per-body "recipe kind" split proposed on 11-29 still stands.

Sources: [mjswan](https://pypi.org/project/mjswan/0.5.0/), [muwanx](https://muwanx.readthedocs.io/), [MuJoCo-GS-Web](https://www.worldlabs.ai/labs/showcase/mujoco-gs-web), [Gemini MuJoCo WASM demo](https://dev.to/googleai/building-a-gemini-powered-robotics-simulator-in-the-browser-with-mujoco-wasm-hjj), [Rapier determinism](https://rapier.rs/docs/user_guides/javascript/determinism), [WASM float determinism test](https://wasm-float-determinism-test.pages.dev).

## Log (newest first, last 21 runs)

- 2026-12-02 22 PT (C, `731b03c`): eleventh product/architecture run, on whether the moat is reachable. iPhone bit-exactness is mostly retired on paper: the MuJoCo WASM imports no JS math and has 0 SIMD ops, the runner uses `fmath.ts`, and every JS `sin`/`cos` is rounded before it reaches MJCF. But the only "Score you can check" Offering has been a hidden draft since 11-20, waiting on a Hugging Face upload, and the brain is 1,264 bytes. Proposed: small brains ride inside the link, hash-checked (owner decision). Nothing has merged in about 3 days, and `daily/ux-fix-144` has a fix with no PR. No issues filed. Metrics steady (2.15 s interactive, 4.07 s moving, RTF 1.00). Scores flat.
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
