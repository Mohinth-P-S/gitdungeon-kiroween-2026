# GitDungeon — Playable Haunted Git Repository Forensics

Built for **Kiroween 2026** (**Frankenstein** category) — stitching together **GitHub Repository Commit Forensics**, a **Playable 2D HTML5 Canvas Haunted Roguelike**, and a **Procedural Chiptune Web Audio Synth**.

- **Live App:** https://gitdungeon-kiroween.onrender.com
- **Repository:** https://github.com/Mohinth-P-S/gitdungeon-kiroween-2026

## What It Stitches Together (Frankenstein)
1. **GitHub Commit Forensics (`src/engine/forensics.ts`, `src/engine/githubCommits.ts`):** Pulls live public GitHub repositories (`owner/repo`), pasted `git log` snippets, or curated haunted expeditions. Evaluates churn, late-night `00:00–05:00` pushes, `hotfix`/`hack` flags, and `revert`/`rollback` signals into a bounded `0–100` Risk Score.
2. **Playable 2D Dungeon Generator (`src/engine/dungeonGen.ts`, `src/components/DungeonCanvas.tsx`):** Deterministically carves BFS-connected rooms and corridors where risky commits spawn enemies (`Hotfix Wraith`, `Revert Zombie`, `2 AM Phantom`, `Churn Colossus` boss) and clean commits spawn checkpoints (`+18 HP`). Supports keyboard (`WASD`/Arrows + `Space`), click-anywhere-to-walk BFS pathfinding, **Walk & Battle**, and hands-free **Auto-Play**.
3. **Zero-Asset Chiptune Audio (`src/audio/dungeonSynth.ts`):** Muted-by-default procedural Web Audio sound effects for footsteps, combat strikes, vanquished bosses, and checkpoints.

## How Kiro Was Used
- **Steering (`.kiro/steering/`):** Persistent `product.md`, `tech-stack.md`, and `ui-craft.md` enforcing pure engine isolation, dual keyboard/mouse controls, and calm, readable typography.
- **Specs (`.kiro/specs/git-dungeon-engine/`):** EARS requirements (`requirements.md`), architecture & 5 formal invariants (`design.md`), and task tracking (`tasks.md`).
- **Hooks (`.kiro/hooks/`):** Automated `PostFileSave` Vitest suite (`test-on-save.json`) and `PostTaskExec` TypeScript/Vite build guard (`typecheck-guard.json`).
- **Property-Based Testing (`fast-check`):** Verifies risk score bounds `[0, 100]`, walkable unique spawn bounds, full BFS reachability from player spawn, deterministic dungeon generation, and monotonic/idempotent combat in `src/engine/__tests__/dungeon.pbt.test.ts`.

## Local Setup

```bash
npm install
npm test
npm run build
npm run dev
```

## Known Limitations

- **GitHub API rate limit:** Unauthenticated requests to the GitHub REST API are capped at 60 per hour per IP. Loading a large repository (or several in quick succession) will exhaust this budget and return a 403, at which point the app falls back to accepting pasted `git log` output.
- **Client-side execution:** All commit fetching, forensic scoring, and dungeon generation run entirely in the browser. There is no server proxy, so the GitHub API limit is shared across everyone using the app from the same IP (e.g. behind NAT or a shared network), and no secrets can be used to raise the limit.

## License

[MIT](./LICENSE)
