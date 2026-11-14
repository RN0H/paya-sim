<p align="center">
  <img src="docs/paya-sim.jpeg" alt="Paya Sim" width="480">
</p>

*Pai-sim’s new name is paya-sim. Named after a south indian pudding made in batches especially during festivals and common celebrations. Offered to gods and distributed among devotees in temples. It is shared among everyone, making everyone happy. That is the objective.*

---

# Paya Sim

**Build, run and share robots in your browser. No install.**

Runs locally for now: see [Develop](#develop). The repository is private.

Paya Sim makes robotics simulation accessible to everyone: anyone with a link
and a cheap laptop or phone can build a robot, program it, and share it.
Physics runs locally in the browser with [MuJoCo](https://mujoco.org) compiled
to WebAssembly, and rendering uses [Three.js](https://threejs.org).

## Status

Phase 0, the rover MVP, is done: build a rover from parts, program it with
blocks, JavaScript or Python, run it in an environment, and share a link that
anyone can remix. Alpha, the product MVP, is next; see
[`MILESTONES.md`](MILESTONES.md).

Drive with the arrow keys or WASD (or the on-screen pad on phones). Drag to
orbit, scroll to zoom. Add `?quality=low` for slower devices.

## Develop

```sh
npm ci
npm run dev      # http://localhost:5173/pai-sim/  (add -- --host to open it from a phone on the same Wi-Fi)
npm run check    # typecheck, unit tests, build, browser tests
```

Contributors and agents: start with [`CLAUDE.md`](CLAUDE.md).

## License

MIT. MuJoCo is Apache-2.0; Three.js is MIT.
