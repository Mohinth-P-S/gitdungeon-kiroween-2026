import { isWalkableTile } from './dungeonGen';
import type { DungeonMonster, DungeonShrine, DungeonWorld, Point } from './types';

export function manhattanDistance(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function strikeMonster(
  monsters: DungeonMonster[],
  targetId: string,
  damage: number
): { monsters: DungeonMonster[]; target: DungeonMonster | null; slainNow: boolean } {
  const safeDamage = Number.isFinite(damage) && damage > 0 ? Math.floor(damage) : 1;
  let updatedTarget: DungeonMonster | null = null;
  let slainNow = false;

  const next = monsters.map((m) => {
    if (m.id !== targetId) return m;
    if (m.defeated || m.hp <= 0) {
      updatedTarget = m;
      return m;
    }
    const nextHp = Math.max(0, m.hp - safeDamage);
    const defeated = nextHp === 0;
    if (defeated) slainNow = true;
    updatedTarget = {
      ...m,
      hp: nextHp,
      defeated,
      discovered: true
    };
    return updatedTarget;
  });

  return { monsters: next, target: updatedTarget, slainNow };
}

export function activateShrine(
  shrines: DungeonShrine[],
  targetId: string
): { shrines: DungeonShrine[]; healed: number } {
  let healed = 0;
  const next = shrines.map((s) => {
    if (s.id !== targetId || s.activated) return s;
    healed = s.healAmount;
    return { ...s, activated: true };
  });
  return { shrines: next, healed };
}

/**
 * Finds the next orthogonal step toward the nearest living monster (or unactivated shrine)
 * for smooth click-based Auto-Explore demos.
 */
export function findNextStepTowardObjective(
  world: DungeonWorld,
  from: Point,
  monsters: DungeonMonster[],
  shrines: DungeonShrine[]
): Point | null {
  const activeTargets: Point[] = [
    ...monsters.filter((m) => !m.defeated).map((m) => ({ x: m.x, y: m.y })),
    ...shrines.filter((s) => !s.activated).map((s) => ({ x: s.x, y: s.y }))
  ];

  if (activeTargets.length === 0) return null;

  const targetSet = new Set(activeTargets.map((t) => `${t.x},${t.y}`));
  const blockedMonsterSet = new Set(
    monsters.filter((m) => !m.defeated).map((m) => `${m.x},${m.y}`)
  );

  const queue: { pt: Point; firstStep: Point | null }[] = [{ pt: from, firstStep: null }];
  const visited = new Set<string>([`${from.x},${from.y}`]);

  while (queue.length > 0) {
    const { pt, firstStep } = queue.shift()!;
    const dirs: Point[] = [
      { x: pt.x + 1, y: pt.y },
      { x: pt.x - 1, y: pt.y },
      { x: pt.x, y: pt.y + 1 },
      { x: pt.x, y: pt.y - 1 }
    ];

    for (const next of dirs) {
      if (next.x < 0 || next.x >= world.width || next.y < 0 || next.y >= world.height) continue;
      if (!isWalkableTile(world.grid[next.y][next.x])) continue;

      const key = `${next.x},${next.y}`;
      const step = firstStep ?? next;

      if (targetSet.has(key)) {
        return step;
      }

      if (!visited.has(key) && !blockedMonsterSet.has(key)) {
        visited.add(key);
        queue.push({ pt: next, firstStep: step });
      }
    }
  }

  return null;
}

/**
 * Finds the full shortest walkable path from `from` to `target` using BFS.
 * Allows reaching `target` even if a living monster stands on `target` (final step triggers combat).
 */
export function findPathToTarget(
  world: DungeonWorld,
  from: Point,
  target: Point,
  monsters: DungeonMonster[]
): Point[] {
  if (from.x === target.x && from.y === target.y) return [];
  if (
    target.x < 0 ||
    target.x >= world.width ||
    target.y < 0 ||
    target.y >= world.height ||
    !isWalkableTile(world.grid[target.y][target.x])
  ) {
    return [];
  }

  const blockedMonsterSet = new Set(
    monsters.filter((m) => !m.defeated).map((m) => `${m.x},${m.y}`)
  );
  const targetKey = `${target.x},${target.y}`;
  const startKey = `${from.x},${from.y}`;

  const queue: Point[] = [from];
  const parent = new Map<string, Point | null>([[startKey, null]]);
  const pointByKey = new Map<string, Point>([[startKey, from]]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curKey = `${cur.x},${cur.y}`;
    if (curKey === targetKey) {
      const path: Point[] = [];
      let traceKey: string | null = targetKey;
      while (traceKey && traceKey !== startKey) {
        const pt = pointByKey.get(traceKey);
        if (pt) path.push(pt);
        const prev = parent.get(traceKey);
        traceKey = prev ? `${prev.x},${prev.y}` : null;
      }
      return path.reverse();
    }

    const dirs: Point[] = [
      { x: cur.x + 1, y: cur.y },
      { x: cur.x - 1, y: cur.y },
      { x: cur.x, y: cur.y + 1 },
      { x: cur.x, y: cur.y - 1 }
    ];

    for (const next of dirs) {
      if (next.x < 0 || next.x >= world.width || next.y < 0 || next.y >= world.height) continue;
      if (!isWalkableTile(world.grid[next.y][next.x])) continue;
      const nextKey = `${next.x},${next.y}`;
      if (parent.has(nextKey)) continue;
      if (nextKey !== targetKey && blockedMonsterSet.has(nextKey)) continue;

      parent.set(nextKey, cur);
      pointByKey.set(nextKey, next);
      queue.push(next);
    }
  }

  return [];
}

