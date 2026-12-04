---
inclusion: always
---

# Engineering & Architecture Standards

- **Tech Stack**: React 18 + TypeScript (`strict: true`) + Vite + HTML5 Canvas + Vitest + `fast-check`.
- **Pure Engine Isolation**: Keep commit risk scoring, `git log` / GitHub commit normalization, BFS-connected dungeon generation, and combat state transitions inside pure TypeScript modules under `src/engine/` with zero DOM or React imports.
- **Zero External Media Dependencies**: All sound effects (`src/audio/dungeonSynth.ts`) use procedural Web Audio API synthesis (muted by default). All dungeon tiles, torches, monsters, and player sprites are drawn directly on Canvas.
- **Repository Hygiene**: Keep `/.kiro` committed at the root and never add `.kiro` to `.gitignore`.
