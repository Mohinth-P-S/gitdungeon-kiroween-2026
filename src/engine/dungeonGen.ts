import { analyzeCommit } from './forensics';
import type {
  AnalyzedCommit,
  DungeonMonster,
  DungeonShrine,
  DungeonWorld,
  GitCommitRecord,
  Point,
  RoomBox,
  TileType
} from './types';

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function carveCorridor(grid: TileType[][], from: Point, to: Point, horizontalFirst: boolean): void {
  let x = from.x;
  let y = from.y;

  const paint = (px: number, py: number) => {
    if (grid[py]?.[px] === 'WALL') {
      grid[py][px] = 'CORRIDOR';
    }
  };

  if (horizontalFirst) {
    while (x !== to.x) {
      paint(x, y);
      x += x < to.x ? 1 : -1;
    }
    while (y !== to.y) {
      paint(x, y);
      y += y < to.y ? 1 : -1;
    }
  } else {
    while (y !== to.y) {
      paint(x, y);
      y += y < to.y ? 1 : -1;
    }
    while (x !== to.x) {
      paint(x, y);
      x += x < to.x ? 1 : -1;
    }
  }
  paint(to.x, to.y);
}

export function isWalkableTile(tile: TileType): boolean {
  return tile !== 'WALL';
}

export function computeReachableKeys(grid: TileType[][], start: Point): Set<string> {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const visited = new Set<string>();
  if (
    start.y < 0 ||
    start.y >= height ||
    start.x < 0 ||
    start.x >= width ||
    !isWalkableTile(grid[start.y][start.x])
  ) {
    return visited;
  }

  const queue: Point[] = [start];
  visited.add(`${start.x},${start.y}`);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const neighbors: Point[] = [
      { x: cur.x + 1, y: cur.y },
      { x: cur.x - 1, y: cur.y },
      { x: cur.x, y: cur.y + 1 },
      { x: cur.x, y: cur.y - 1 }
    ];
    for (const n of neighbors) {
      if (n.x < 0 || n.x >= width || n.y < 0 || n.y >= height) continue;
      if (!isWalkableTile(grid[n.y][n.x])) continue;
      const key = `${n.x},${n.y}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push(n);
      }
    }
  }

  return visited;
}

export function buildDungeonWorld(
  repoLabel: string,
  rawCommits: GitCommitRecord[],
  repoUrl?: string
): DungeonWorld {
  const width = 33;
  const height = 23;
  const grid: TileType[][] = Array.from({ length: height }, () =>
    new Array<TileType>(width).fill('WALL')
  );

  const commitsToUse = rawCommits.slice(0, 18);
  const analyzed: AnalyzedCommit[] = commitsToUse.map(analyzeCommit);

  const seedStr = `${repoLabel}|${analyzed.map((c) => c.sha).join('|')}`;
  const rand = createPrng(hashSeed(seedStr));

  // Sector-partitioned rooms guarantee non-overlapping geometry within [1, width-2] x [1, height-2]
  const sectors = [
    { sx: 1, sy: 1, sw: 9, sh: 9 },
    { sx: 12, sy: 1, sw: 9, sh: 9 },
    { sx: 23, sy: 1, sw: 9, sh: 9 },
    { sx: 23, sy: 12, sw: 9, sh: 9 },
    { sx: 12, sy: 12, sw: 9, sh: 9 },
    { sx: 1, sy: 12, sw: 9, sh: 9 }
  ];

  const rooms: RoomBox[] = sectors.map((sec, idx) => {
    const w = 5 + Math.floor(rand() * 3); // 5..7
    const h = 5 + Math.floor(rand() * 3); // 5..7
    const maxOffsetX = Math.max(0, sec.sw - w);
    const maxOffsetY = Math.max(0, sec.sh - h);
    const x = sec.sx + Math.floor(rand() * (maxOffsetX + 1));
    const y = sec.sy + Math.floor(rand() * (maxOffsetY + 1));

    for (let ry = y; ry < y + h; ry += 1) {
      for (let rx = x; rx < x + w; rx += 1) {
        grid[ry][rx] = 'FLOOR';
      }
    }

    return {
      id: idx,
      x,
      y,
      w,
      h,
      cx: x + Math.floor(w / 2),
      cy: y + Math.floor(h / 2),
      kind: idx === 0 ? 'spawn' : idx === sectors.length - 1 ? 'boss' : 'chamber'
    };
  });

  // Connect all rooms sequentially + add one extra cross-corridor for dungeon loop exploration
  for (let i = 0; i < rooms.length - 1; i += 1) {
    carveCorridor(
      grid,
      { x: rooms[i].cx, y: rooms[i].cy },
      { x: rooms[i + 1].cx, y: rooms[i + 1].cy },
      i % 2 === 0
    );
  }
  carveCorridor(
    grid,
    { x: rooms[1].cx, y: rooms[1].cy },
    { x: rooms[4].cx, y: rooms[4].cy },
    false
  );

  const playerSpawn: Point = { x: rooms[0].cx, y: rooms[0].cy };
  grid[playerSpawn.y][playerSpawn.x] = 'SPAWN';

  const bossRoom = rooms[rooms.length - 1];
  grid[bossRoom.cy][bossRoom.cx] = 'BOSS_ALTAR';

  const occupied = new Set<string>([`${playerSpawn.x},${playerSpawn.y}`]);

  const reachable = computeReachableKeys(grid, playerSpawn);

  // Collect all valid spawnable floor tiles in rooms 1..N-1 (falling back to any reachable non-spawn tile)
  const roomCandidateTiles: Point[] = [];
  for (let r = 1; r < rooms.length; r += 1) {
    const rm = rooms[r];
    for (let ry = rm.y; ry < rm.y + rm.h; ry += 1) {
      for (let rx = rm.x; rx < rm.x + rm.w; rx += 1) {
        const key = `${rx},${ry}`;
        if (reachable.has(key) && !occupied.has(key) && !(rx === bossRoom.cx && ry === bossRoom.cy)) {
          roomCandidateTiles.push({ x: rx, y: ry });
        }
      }
    }
  }

  // Deterministic Fisher-Yates shuffle on candidate tiles
  for (let i = roomCandidateTiles.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [roomCandidateTiles[i], roomCandidateTiles[j]] = [roomCandidateTiles[j], roomCandidateTiles[i]];
  }

  // Identify highest-risk commit as Boss (if any non-shrine commits exist)
  const monsterCandidates = analyzed.filter((c) => c.archetype !== 'BLESSED_SCROLL');

  if (monsterCandidates.length === 0 && analyzed.length > 0) {
    // Ensure even a blessed repo has one training guardian at the boss altar
    const top = [...analyzed].sort((a, b) => b.riskScore - a.riskScore)[0];
    top.isBoss = true;
  } else if (monsterCandidates.length > 0) {
    const highest = [...monsterCandidates].sort((a, b) => b.riskScore - a.riskScore || b.maxHp - a.maxHp)[0];
    highest.isBoss = true;
  }

  const monsters: DungeonMonster[] = [];
  const shrines: DungeonShrine[] = [];

  const takeSpot = (preferBossAltar: boolean): Point | null => {
    if (preferBossAltar) {
      const bossKey = `${bossRoom.cx},${bossRoom.cy}`;
      if (reachable.has(bossKey) && !occupied.has(bossKey)) {
        occupied.add(bossKey);
        return { x: bossRoom.cx, y: bossRoom.cy };
      }
    }
    while (roomCandidateTiles.length > 0) {
      const candidate = roomCandidateTiles.pop()!;
      const key = `${candidate.x},${candidate.y}`;
      if (!occupied.has(key) && reachable.has(key)) {
        occupied.add(key);
        return candidate;
      }
    }
    return null;
  };

  for (let i = 0; i < analyzed.length; i += 1) {
    const commit = analyzed[i];
    if (commit.archetype === 'BLESSED_SCROLL' && !commit.isBoss) {
      const spot = takeSpot(false);
      if (!spot) continue;
      grid[spot.y][spot.x] = 'SHRINE';
      shrines.push({
        id: `shrine-${i}-${commit.shortSha}`,
        commit,
        x: spot.x,
        y: spot.y,
        activated: false,
        healAmount: 18
      });
    } else {
      const spot = takeSpot(commit.isBoss);
      if (!spot) continue;
      const bossHp = commit.isBoss ? Math.min(120, Math.round(commit.maxHp * 1.15)) : commit.maxHp;
      const normalizedCommit = { ...commit, maxHp: bossHp };
      monsters.push({
        id: `monster-${i}-${commit.shortSha}`,
        commit: normalizedCommit,
        x: spot.x,
        y: spot.y,
        hp: bossHp,
        maxHp: bossHp,
        defeated: false,
        discovered: false
      });
    }
  }

  const totalRisk =
    analyzed.length === 0
      ? 0
      : Math.min(
          100,
          Math.max(
            0,
            Math.round(
              analyzed.reduce((sum, c) => sum + c.riskScore, 0) / analyzed.length * 0.65 +
                Math.max(...analyzed.map((c) => c.riskScore)) * 0.35
            )
          )
        );

  return {
    repoLabel: repoLabel || 'Unknown Repository',
    repoUrl,
    width,
    height,
    grid,
    rooms,
    playerSpawn,
    monsters,
    shrines,
    overallRisk: totalRisk,
    totalCommits: analyzed.length
  };
}
