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
