# Does O9 keep moving through a running jump?

The trial uses the ground integrator throughout a committed gather.
A launch uses the last ground step before lift. A recovery that returns
to free running has one advance per step. The [motion fork](https://github.com/corrin/disc)
contains separate worktrees for the engine and the simulator integration.
The two local movement commits are in the development checkout and its
Git bundle. No pull request for these commits has been submitted.

## Versions and checks

| Checkout | Commit | Scope |
|---|---|---|
| [Upstream reference](https://github.com/gsiener/disc/tree/f514a47a996b1b49c5244d908ab157a2890c1673) | `f514a47` | Reference branch |
| [Combined fork](https://github.com/corrin/disc/tree/5a1853074076aaf2768f99a95d404efb41d3d00c) | `5a18530` | Contact order and cut support |
| Local `fix/gather-distance` | `b9bf2d3` | Gather and recovery on the upstream reference |
| Local `fix/simulator-gather` | `1a1ab8d` | Gather and recovery on the combined fork |
| [Import path](https://github.com/corrin/disc/commit/1fba48253069d6450c8dae0e3c1361754bf49ea5) | `1fba482` | File URL conversion for the Windows import test |
| Local `fix/simulator-windows` | `1bc984f` | Combined simulation with the Windows import test |

The [restore procedure](../SETUP.md#first-checkout) uses a separate Git
checkout. The local `artifacts/disc-simulator.bundle` has SHA-256
`0E8A23577EE0A31DEC08ACBEF53A88FC71F977EE99940216DDE7FCA4890D3789`.
The three local heads are incremental on the three linked commits. A clean
checkout of the fork with those objects accepts the bundle. Use Node
24.19.0 with a sibling test worktree. The engine has its own Vite and Three.js versions. Keeping those packages in the sibling checkout lets the simulator load its single copy of Three.js 0.186.1.

```powershell
git -C upstream/disc diff --exit-code 1a1ab8d 1bc984f -- src swift
git -C upstream/disc worktree add --detach ../../../disc-check 1bc984f
Push-Location ../disc-check
npm.cmd ci
npm.cmd test
node --experimental-strip-types tools/test-locomotion.ts
Pop-Location
```

The source comparison is empty. Only `tools/test-imports.ts` differs.
The import test otherwise asks Windows for a path with the drive letter
twice. The restored checkout passes the package suite and all 90 TypeScript
locomotion checks. This result covers code behaviour. A full jump still
fails the [recorded O9 trial](reception.md). The simulated ankle moves
30.1 cm in 4.17 ms, the grip is unsupported and the first overlap cannot
certify a catch. See the [camera check](wrist-window.md) for the
uncertainty at the rim.
