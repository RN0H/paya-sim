# Critic report

The principal critic's living report: product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). Rewritten each run.

**This run:** 2026-11-18, 22 PT · `main` at `1a33497` · focus **C: product, architecture and novelty** (first C run)

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 6 | → | No alternative I found carries a **checkable** result in a link with no server: VEXcode VR runs its skills leaderboards server-side behind a team key, and MuJoCo WASM Play shares models only. A5's claim now reproduces exactly in Chromium (8 seeds, 3.6 s at 4× throttle). Moves to 7 when a person can *see* it (A6). |
| Quality | 7 | → | 536/536 unit tests pass. Found a design gap: claims don't version the parts, compiler or environments (#41). `src/main.ts` (1,014 lines) is in 14 of the commits since Nov 15, and both lanes edit it. |
| Usefulness | 5 | → | Unchanged: there's still nothing to *do* with a result once you have one (see change 2). |
| Accessibility | 7 | → | Not re-tested (focus C). Metrics are flat. |
| Security | 5 | → | #32 (high: programs from links reach the network via `import()`) and #33 are still open. The core lane moved on to A5 meanwhile, because the "fix sev:high first" rule only covers `qa` issues. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-18 (C) | 1a33497 | 1.9 s | 3.3 s | 2 | 0.22 / 10.93 / 0.01 MB (uncompressed, #27) | 1.00 | 32–38 (lite mode) |
| 2026-11-18 (B) | 9ce70aa | 1.5 s | 3.1 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 25–36 (lite mode) |
| 2026-11-18 (A) | a07d2e1 | 1.7 s | 7.3 s* | 2 | 0.22 / 10.93 / 0.01 MB | 0.99 | 24–31 (lite mode) |

\*The A run measured visible body motion. Later runs measure sim time advancing after the second tap.

New this run: **verification cost.** Re-measuring A5's claim on the page (`policyClaim`, line track) takes 1.0 s for one seed and **3.6 s for all 8 seeds** at 4× throttle, and the hash matches exactly. Verification is cheap enough to run every time a recipe opens, not just behind a button. Third-party requests on load: none.

## Top 3 changes now (ranked by impact on the mission)

1. **Close the program sandbox before A6 (#32, #33), and make critic `sev:high` block new milestones like QA's.** Unchanged from last run, and now overdue. A6 makes links carry a policy and a "verified" badge, which makes them worth forging and worth spreading, so the boundary has to hold first. The fix shape is in last run's report: a `blob:` worker under a `<meta>` CSP, with an allow-listed set of globals. *Owner decision:* extend the "fix sev:high before a new milestone" rule to `critic` issues.
2. **Give the result something to do: make A6's verified claim a challenge.** "Verified on this device" alone means little to someone with no robotics background. "Sam's robot did a lap in 12.3 s, verified. Can yours beat it?" means a lot, and it's the one thing no competitor can do without a server. Pull the smallest slice of *taste test* into A6: the opened recipe shows the claimed score as a target, the remix runs the same check, and the new link carries a better verified score plus the parent's. That gives you a trustworthy leaderboard of two, from links alone. It costs little: claim, verify and lineage already exist.
3. **Let small brains travel inside the link.** The A5 policy is **1,264 bytes**. Fetching it from Hugging Face adds a third-party request, a host that can disappear, a CORS dependency, the recipient's IP sent to a third party, and an account for anyone who wants to share their own. A v2 `PolicyRef` could carry `weights.inline` (base64url, at most about 4 KB) for small policies. Bigger policies keep the URL route. Links would grow by about 1.7 KB, which messaging apps handle. *Owner decision:* the exit test says "the weights download from Hugging Face". Keep that wording for A7's humanoid, and let small policies go inline.

## Deep dive: are we building the right thing?

**Where Paya Sim stands.** The closest neighbours:
- MuJoCo's own browser viewers (Studio / live.mujoco.org, MuJoCo WASM Play): model viewers whose links point at a model URL.
- VEXcode VR: free, Blocks and Python, school devices, shareable projects, curriculum, and server-run skill challenges.
- Open Roberta Lab: classroom simulator.
- Agent-driven MuJoCo through MCP servers (robotlearning123/mujoco-mcp and others): Python, desktop, no sharing.

| | Paya Sim |
|---|---|
| **Ahead** | Build-from-parts, then program, then share as **one link with no account and no backend**. Bit-exact physics and policy across engines, so a result can be *checked on the recipient's device*. Real MuJoCo, rather than VEX's game-style physics. A headless, agent-friendly ingredient gate (A9) that MCP sims don't have. |
| **Equal** | Blocks + JS + Python editors (VEX has this, with better teacher material). |
| **Behind** | Things to do: VEX has dozens of themed playgrounds, levels and a season of challenges; we have 4 environments with one goal each. Model breadth: MuJoCo viewers open all of Menagerie, and we have 3 rover templates + 3 scenes. Classroom features: none, and that's fine for alpha. |

The verdict: the moat is **trustworthy results with no server**. Everything else (building, coding, viewing) is matched somewhere. The plan builds the moat (A3 → A4 → A5 → A6), but the exit test checks the plumbing ("verified on this device") and not the reason someone would care. That's change 2.

**The riskiest assumption** is that a verified badge makes people share. That's untested, and the plan only gets feedback after A7. *Cheap test, this week, no code:* the owner sends two framings of the same recipe to 5 people outside robotics, by text: (a) "watch my robot follow a line", (b) "my robot did a lap in 12.3 s, can you beat it? (link)". Count who opens it, who changes something, and who sends a link back. If (b) doesn't clearly win, the case for A6's UI weakens, and A8 (Offerings) should move ahead of A7.

**Architecture, for the next year:**
- **The share format's longevity has a hole (#41).** Links store part and environment *IDs*. The numbers behind them live in code, and claims record only `{ mujoco, runner }`. I changed one wheel's friction from 1.2 to 1.21 in a throwaway checkout: the A5 claim's hash changed, and the verify logic would report "it ran differently from what was claimed" instead of the version message. *Better:* add a `world` generation guarded by a hash test (like `POLICY_RUNNER`), and in a later version store resolved part numbers in the recipe, so old robots keep their physics.
- **`main.ts` is the merge hotspot.** 1,014 lines; 34 commits in total and 14 since Nov 15. A6 must wire `PolicyDriver` into the loop there while the UX lane edits the same file. *Better:* before A6, extract a `src/app/session.ts` (current sim, controller or driver, goal, reload) with unit tests, and keep `main.ts` as wiring only. That's a cheap refactor now and an expensive one after A6 and A7.
- **Determinism is in good shape.** Model numbers pass through `toFixed(6)` / `toFixed(5)` before MuJoCo sees them (`src/robot/compile.ts:53`, `src/envs/mjcf.ts:4`), so `Math.sin` / `Math.cos` differences between browsers can't reach the trace. Only goal end times (`Math.hypot` / `Math.atan2`) remain, and A4 already handles them with fixed-length rollouts. The open risk is real Safari, which is still an **(owner)** check.
- **Weight and phones.** The first load is 11.2 MB, 97% of it the MuJoCo WASM, served uncompressed on the hosting path (#27: 2.7 MB with gzip). Pyodide (13 MB) and Blocks (0.8 MB) load lazily, which is correct. A7's humanoid is the first real headroom test on a phone. Measure RTF on it before choosing the policy size, not after.
- **Test cost.** QA's full e2e run takes about 26 min on one worker, and grows with every screen × theme × viewport. *Better:* tag a fast `@smoke` subset for builder PRs and keep the full matrix for QA's runs on `main`.

## Log (newest first, last 21 runs)

- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
