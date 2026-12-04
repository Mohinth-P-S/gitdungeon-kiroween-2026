import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { activateShrine, findNextStepTowardObjective, findPathToTarget, strikeMonster } from '../combat';
import { buildDungeonWorld, computeReachableKeys, isWalkableTile } from '../dungeonGen';
import { HAUNTED_EXPEDITIONS } from '../expeditions';
import { analyzeCommit, parsePastedGitLog } from '../forensics';
import { parseGitHubRepoRef } from '../githubCommits';
import { buildExpeditionMarkdownReport } from '../report';
import type { GitCommitRecord } from '../types';

const commitArb: fc.Arbitrary<GitCommitRecord> = fc.record({
  sha: fc.hexaString({ minLength: 7, maxLength: 40 }),
  message: fc.oneof(
    fc.string({ maxLength: 80 }),
    fc.constantFrom(
      'hotfix: emergency crash fix',
      'Revert "broken deploy"',
      'docs: update readme',
      'test: add unit suite',
      'feat: massive rewrite'
    )
  ),
  author: fc.string({ minLength: 1, maxLength: 24 }),
  timestamp: fc.constantFrom(
    '2026-12-04T02:14:00Z',
    '2026-12-04T04:05:00Z',
    '2026-12-04T15:30:00Z',
    'invalid-date'
  ),
  additions: fc.integer({ min: -50, max: 2000 }),
  deletions: fc.integer({ min: -50, max: 2000 }),
  filesChanged: fc.integer({ min: -5, max: 40 })
});

describe('GitDungeon Engine — Property-Based Verification (fast-check)', () => {
  it('Property 1: Commit riskScore and overallRisk are always integers in [0, 100]', () => {
    fc.assert(
      fc.property(fc.array(commitArb, { minLength: 0, maxLength: 20 }), (commits) => {
        for (const raw of commits) {
          const scored = analyzeCommit(raw);
          expect(Number.isInteger(scored.riskScore)).toBe(true);
          expect(scored.riskScore).toBeGreaterThanOrEqual(0);
          expect(scored.riskScore).toBeLessThanOrEqual(100);
          expect(scored.maxHp).toBeGreaterThanOrEqual(15);
          expect(scored.maxHp).toBeLessThanOrEqual(120);
        }

        const world = buildDungeonWorld('test/repo', commits);
        expect(Number.isInteger(world.overallRisk)).toBe(true);
        expect(world.overallRisk).toBeGreaterThanOrEqual(0);
        expect(world.overallRisk).toBeLessThanOrEqual(100);
      }),
      { numRuns: 150 }
    );
  });

  it('Property 2: Every monster & shrine spawns inside bounds on unique walkable tiles', () => {
    fc.assert(
      fc.property(fc.array(commitArb, { minLength: 1, maxLength: 22 }), (commits) => {
        const world = buildDungeonWorld('bounds/check', commits);
        const occupied = new Set<string>([`${world.playerSpawn.x},${world.playerSpawn.y}`]);

        for (const m of world.monsters) {
          expect(m.x).toBeGreaterThanOrEqual(0);
          expect(m.x).toBeLessThan(world.width);
          expect(m.y).toBeGreaterThanOrEqual(0);
          expect(m.y).toBeLessThan(world.height);
          expect(isWalkableTile(world.grid[m.y][m.x])).toBe(true);
          const key = `${m.x},${m.y}`;
          expect(occupied.has(key)).toBe(false);
          occupied.add(key);
        }

        for (const s of world.shrines) {
          expect(isWalkableTile(world.grid[s.y][s.x])).toBe(true);
          const key = `${s.x},${s.y}`;
          expect(occupied.has(key)).toBe(false);
          occupied.add(key);
        }
      }),
      { numRuns: 120 }
    );
  });

  it('Property 3: Full BFS Reachability — every monster and shrine is reachable from spawn', () => {
    fc.assert(
      fc.property(fc.array(commitArb, { minLength: 1, maxLength: 18 }), (commits) => {
        const world = buildDungeonWorld('reach/test', commits);
        const reachable = computeReachableKeys(world.grid, world.playerSpawn);

        for (const m of world.monsters) {
          expect(reachable.has(`${m.x},${m.y}`)).toBe(true);
        }
        for (const s of world.shrines) {
          expect(reachable.has(`${s.x},${s.y}`)).toBe(true);
        }
      }),
      { numRuns: 120 }
    );
  });

  it('Property 4: Dungeon generation is 100% deterministic for identical inputs', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 30 }),
        fc.array(commitArb, { minLength: 0, maxLength: 12 }),
        (label, commits) => {
          const first = buildDungeonWorld(label, commits);
          const second = buildDungeonWorld(label, commits);
          expect(first).toEqual(second);
        }
      ),
      { numRuns: 80 }
    );
  });

  it('Property 5: Combat damage is monotonic, bounded [0, maxHp], and idempotent after defeat', () => {
    fc.assert(
      fc.property(
        commitArb,
        fc.array(fc.integer({ min: 1, max: 80 }), { minLength: 1, maxLength: 8 }),
        (commit, hits) => {
          const world = buildDungeonWorld('combat/test', [commit]);
          let monsters = world.monsters;
          const targetId = monsters[0].id;

          for (const dmg of hits) {
            const prevHp = monsters[0].hp;
            const res = strikeMonster(monsters, targetId, dmg);
            monsters = res.monsters;
            expect(monsters[0].hp).toBeGreaterThanOrEqual(0);
            expect(monsters[0].hp).toBeLessThanOrEqual(prevHp);
            if (monsters[0].hp === 0) {
              expect(monsters[0].defeated).toBe(true);
            }
          }

          if (monsters[0].defeated) {
            const afterSlay = strikeMonster(monsters, targetId, 50);
            expect(afterSlay.slainNow).toBe(false);
            expect(afterSlay.monsters[0].hp).toBe(0);
          }
        }
      ),
      { numRuns: 120 }
    );
  });
});

describe('GitDungeon Engine — Unit & Expedition Tests', () => {
  it('classifies midnight pushes, hotfixes, reverts, and blessed commits accurately', () => {
    expect(
      analyzeCommit({
        sha: 'abc1234',
        message: 'hotfix: emergency patch',
        author: 'a',
        timestamp: '2026-12-04T14:00:00Z',
        additions: 20,
        deletions: 5,
        filesChanged: 1
      }).archetype
    ).toBe('HOTFIX_WRAITH');

    expect(
      analyzeCommit({
        sha: 'def5678',
        message: 'Revert "bad migration"',
        author: 'b',
        timestamp: '2026-12-04T14:00:00Z',
        additions: 10,
        deletions: 10,
        filesChanged: 1
      }).archetype
    ).toBe('REVERT_ZOMBIE');

    expect(
      analyzeCommit({
        sha: '999aaaa',
        message: 'update config values',
        author: 'c',
        timestamp: '2026-12-04T02:30:00Z',
        additions: 10,
        deletions: 2,
        filesChanged: 1
      }).archetype
    ).toBe('MIDNIGHT_PHANTOM');

    expect(
      analyzeCommit({
        sha: '111bbbb',
        message: 'docs: add quickstart',
        author: 'd',
        timestamp: '2026-12-04T14:00:00Z',
        additions: 8,
        deletions: 1,
        filesChanged: 1
      }).archetype
    ).toBe('BLESSED_SCROLL');
  });

  it('builds valid playable expeditions and exports Markdown post-mortem reports', () => {
    for (const exp of HAUNTED_EXPEDITIONS) {
      const world = buildDungeonWorld(exp.repoLabel, exp.commits);
      expect(world.monsters.length).toBeGreaterThan(0);
      const nextStep = findNextStepTowardObjective(world, world.playerSpawn, world.monsters, world.shrines);
      expect(nextStep).not.toBeNull();
      const firstMonster = world.monsters[0];
      const fullPath = findPathToTarget(
        world,
        world.playerSpawn,
        { x: firstMonster.x, y: firstMonster.y },
        world.monsters
      );
      expect(fullPath.length).toBeGreaterThan(0);
      expect(fullPath[fullPath.length - 1]).toEqual({ x: firstMonster.x, y: firstMonster.y });
      const md = buildExpeditionMarkdownReport(world);
      expect(md).toContain(exp.repoLabel);
      expect(md).toContain('Overall Repo Risk Score');
    }
  });

  it('parses pasted git logs, GitHub URLs, and shrine activation cleanly', () => {
    const parsed = parsePastedGitLog('a1b2c3d | dev | 2026-12-04T02:00:00Z | hotfix: fix crash | +40/-10');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].additions).toBe(40);
    expect(parseGitHubRepoRef('https://github.com/expressjs/express')).toEqual({
      owner: 'expressjs',
      repo: 'express'
    });
    expect(parseGitHubRepoRef('https://gitlab.com/a/b')).toBeNull();

    const shrineWorld = buildDungeonWorld('shrine/test', [
      {
        sha: 'aaa1111',
        message: 'docs: typo',
        author: 'x',
        timestamp: '2026-12-04T12:00:00Z',
        additions: 2,
        deletions: 1,
        filesChanged: 1
      },
      {
        sha: 'bbb2222',
        message: 'hotfix: critical fix',
        author: 'x',
        timestamp: '2026-12-04T02:00:00Z',
        additions: 90,
        deletions: 30,
        filesChanged: 4
      }
    ]);
    expect(shrineWorld.shrines).toHaveLength(1);
    const healed = activateShrine(shrineWorld.shrines, shrineWorld.shrines[0].id);
    expect(healed.healed).toBe(18);
    expect(activateShrine(healed.shrines, shrineWorld.shrines[0].id).healed).toBe(0);
  });
});
