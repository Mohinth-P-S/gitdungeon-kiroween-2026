---
inclusion: always
---

# GitDungeon Product Vision (Kiroween 2026 — Frankenstein)

GitDungeon stitches together **GitHub Repository Commit Forensics** + a **Playable 2D Haunted Roguelike** + **Procedural Chiptune Web Audio** into a single engineering archaeology experience.

## Frankenstein Core Principle
Every dungeon room, enemy, and shrine is deterministically forged from real Git commit metadata:
1. **Commit Risk Classification**:
   - `HOTFIX_WRAITH`: commits containing `hotfix`, `urgent`, `emergency`, `hack`, or `workaround`.
   - `REVERT_ZOMBIE`: commits containing `revert`, `rollback`, or `undo`.
   - `MIDNIGHT_PHANTOM`: commits authored between `00:00` and `05:00` hours.
   - `CHURN_COLOSSUS`: oversized commits exceeding churn thresholds (`>= 250` lines changed or `>= 8` files).
   - `BLESSED_SCROLL`: clean test/docs/small commits (`riskScore < 20`), appearing as restorative shrines.
2. **Playable Archaeology**: Exploring rooms with WASD/Arrows or clicking **Auto-Step** illuminates fog-of-war across the repo's history; slaying monsters unlocks full commit diffs, author telemetry, and GitHub links.
