# GitDungeon Engine Requirements

## 1. Commit Ingestion & Forensics
- **REQ-1.1**: WHEN a user loads a curated expedition, pastes `git log --stat` output, or enters a public GitHub repository (`owner/repo`), THE SYSTEM SHALL normalize commits into `GitCommitRecord` entries containing `sha`, `message`, `author`, `timestamp`, `additions`, `deletions`, `filesChanged`, and optional `htmlUrl`.
- **REQ-1.2**: WHEN evaluating each commit, THE SYSTEM SHALL compute an integer `riskScore` strictly bounded in `[0, 100]` and classify the commit deterministically into an archetype (`HOTFIX_WRAITH`, `REVERT_ZOMBIE`, `MIDNIGHT_PHANTOM`, `CHURN_COLOSSUS`, or `BLESSED_SCROLL`).

## 2. Deterministic Connected Dungeon Generation
- **REQ-2.1**: WHEN generating a dungeon from a list of commits, THE SYSTEM SHALL produce a 2D tile grid (`WALL`, `FLOOR`, `CORRIDOR`, `SPAWN`, `SHRINE`, `BOSS_ALTAR`) containing rooms connected by corridors.
- **REQ-2.2**: THE SYSTEM SHALL guarantee via breadth-first traversal that every spawned monster and shrine is reachable from the player's starting tile via walkable orthogonal tiles.
- **REQ-2.3**: WHEN `generateDungeon(commits)` is called twice with identical commit input, THE SYSTEM SHALL produce deeply identical layouts, monster coordinates, and HP values.

## 3. Playable Combat & Autopsy Export
- **REQ-3.1**: WHEN the player moves adjacent to or strikes a monster, THE SYSTEM SHALL apply deterministic damage, clamp monster HP within `[0, maxHp]`, mark `defeated: true` at `0`, and reveal that commit's autopsy details and optional GitHub file diff.
- **REQ-3.2**: WHEN the user clicks **Export Post-Mortem**, THE SYSTEM SHALL generate a clean Markdown summary of all discovered commits, risk rankings, and slain threats.
