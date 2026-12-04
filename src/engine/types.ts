export type MonsterArchetype =
  | 'HOTFIX_WRAITH'
  | 'REVERT_ZOMBIE'
  | 'MIDNIGHT_PHANTOM'
  | 'CHURN_COLOSSUS'
  | 'BLESSED_SCROLL';

export interface GitFileStat {
  filename: string;
  status?: string;
  additions: number;
  deletions: number;
  patch?: string;
}

export interface GitCommitRecord {
  sha: string;
  message: string;
  author: string;
  timestamp: string;
  additions: number;
  deletions: number;
  filesChanged: number;
  htmlUrl?: string;
  files?: GitFileStat[];
}

export interface AnalyzedCommit extends GitCommitRecord {
  shortSha: string;
  riskScore: number;
  archetype: MonsterArchetype;
  riskSignals: string[];
  isMidnight: boolean;
  isBoss: boolean;
  maxHp: number;
}

export type TileType = 'WALL' | 'FLOOR' | 'CORRIDOR' | 'SPAWN' | 'SHRINE' | 'BOSS_ALTAR';

export interface Point {
  x: number;
  y: number;
}

export interface RoomBox {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  kind: 'spawn' | 'chamber' | 'boss';
}

export interface DungeonMonster {
  id: string;
  commit: AnalyzedCommit;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  defeated: boolean;
  discovered: boolean;
}

export interface DungeonShrine {
  id: string;
  commit: AnalyzedCommit;
  x: number;
  y: number;
  activated: boolean;
  healAmount: number;
}

export interface DungeonWorld {
  repoLabel: string;
  repoUrl?: string;
  width: number;
  height: number;
  grid: TileType[][];
  rooms: RoomBox[];
  playerSpawn: Point;
  monsters: DungeonMonster[];
  shrines: DungeonShrine[];
  overallRisk: number;
  totalCommits: number;
}
