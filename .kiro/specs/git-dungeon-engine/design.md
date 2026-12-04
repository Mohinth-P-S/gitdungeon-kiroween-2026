# GitDungeon Technical Design

## Architecture Flow

```mermaid
flowchart LR
  Source["GitHub API / git log Paste / Expeditions"] --> Forensics["src/engine/forensics.ts"]
  Forensics --> Generator["src/engine/dungeonGen.ts"]
  Generator --> State["DungeonWorld (Grid + Rooms + Entities)"]
  State --> Canvas["2D Fog-of-War Canvas Renderer"]
  State --> Combat["src/engine/combat.ts"]
  Combat --> Synth["src/audio/dungeonSynth.ts"]
  Combat --> Autopsy["Commit Diff & Risk Inspector"]
  Generator --> PBT["fast-check Property Tests"]
```

## Formal Correctness Properties (Verified via `fast-check`)

1. **Property 1 — Risk Score Boundedness**: For any arbitrary commit payload, `riskScore` and `overallRisk` are integers within `[0, 100]`.
2. **Property 2 — Entity Bounds & Walkability**: Every monster and shrine spawns strictly within grid bounds `[0, width) x [0, height)` on a walkable tile (`FLOOR`, `CORRIDOR`, `SHRINE`, or `BOSS_ALTAR`) and never collides with `SPAWN` or another entity.
3. **Property 3 — Full Reachability (BFS Connectivity)**: Every monster and shrine in `DungeonWorld` is reachable from `playerSpawn` through orthogonal walkable tiles.
4. **Property 4 — Strict Determinism**: Calling `buildDungeonWorld(repoLabel, commits)` twice with identical commits yields identical grids, entities, and risk totals.
5. **Property 5 — Combat Monotonicity & Idempotence**: Striking a monster strictly decreases its HP (down to `0`), never results in negative HP, and striking an already-defeated monster leaves HP at `0` without mutating other monsters.
