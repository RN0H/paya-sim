# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-18 (run 2). `main` at `a07d2e1`; one open builder PR (#29, A9 agent route, head `d4e690f`).

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main` green | none |
| A2 First-run experience | 4/4 boxes (#13) | #13: **pass with notes** (earlier run) | none |
| A3 Share v2 | 7/8 boxes. Open: replay before run (waits on A6) | `main` green; ingredient gate leaks a MuJoCo error (#30) | #30 (low) |
| A4 Policy runner | 6/7 boxes (#23). Open: policies on the control tick | #23 merged before QA reviewed it. Checked on `main`: Chromium rollout matches Node's golden trace hash for both formats; worker refuses pickle and oversized files | none |
| A5 Line-follow policy | not started | none | none |
| A6 Policy share + verify | not started | none | none |
| A7 Humanoid showcase | not started | none | none |
| A8 Offerings | not started | none | none |
| A9 Bring your own ingredient | 1/4 on `main` (#21, import). #29 ticks box 3 (agent route) | #29: **pass with notes** (3 low findings) | none |

## Checks on `main` (a07d2e1)

- **`npm run check`:** typecheck OK, unit 499/499, build OK. e2e 154 passed and 1 skipped (the WebKit policy hash, because WebKit isn't installed), in system Chrome (25.6 min, 1 worker). That includes axe on every screen (phone + desktop, light + dark), the 44 px check and the performance budget. No flakes.
- **Determinism:** golden trajectories, hashes and the A4 policy golden reproduce in Node (unit suite). In Chromium, the policy rollout trace hash matches Node's for safetensors and ONNX (`policy.spec`), and the share goldens match too.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`; no WebGPU in the runner.
- **Exploratory (390×844 touch):** an ingredient file made by the #29 checker imports via **Open file** and is listed under My ingredients. A name containing markup renders as text. A tiny-mass part is refused with MuJoCo's raw error text (#30).
- **WebKit still unavailable:** the sandbox proxy blocks the Playwright browser download, so every WebKit check is an **(owner)** check, including A4's cross-engine hash.

## Alpha exit test progress

The stand-in is Chromium at 390×844 touch, because WebKit is unavailable.

1. **Open a shared recipe with a policy and a claim: works** (`shareV2.spec`, phone).
2. **Weights download from Hugging Face and the hash checks out: blocked.** The runner exists (A4). It still needs a policy (A5) and fetch + verify (A6).
3. **Policy runs, score matches, "verified on this device": blocked** on A4's control-tick box, A5 and A6. The runner is deterministic in Chromium only (owner: WebKit).
4. **Remix and share their own link: works for robots and programs.** There's no policy to run yet.

## Open `qa` and `critic` issues

- High: none
- Medium: #25 (critic, ux): on a phone, the rover drives out of view.
- Low: #30 (qa, core): raw MuJoCo error on ingredient import. #26 (critic, ux): px type scale. #27 (critic, core): uncompressed wasm.

## Log

- 2026-11-18 (run 2): PR #29 (A9 agent route): pass with notes. Its `npm run check` is green (522 unit, 155 e2e); 20 hostile files were refused by the built checker. `main` a07d2e1 is green (499 unit, 154 e2e + 1 WebKit skip). A4 (#23) was checked on `main`: the Chromium policy hash matches Node's. Filed #30 (low).
- 2026-11-18: PR #21 (A9 import): pass with notes. 147/147 e2e, 431 unit; merged onto `main` also green. 12 hostile files all refused. `main` 4e4c0be green (453 unit, 144 e2e); determinism reproduces in Node and Chromium. No new issues.
- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
