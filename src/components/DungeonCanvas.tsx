import { useEffect, useRef } from 'react';
import { manhattanDistance } from '../engine/combat';
import type {
  DungeonMonster,
  DungeonShrine,
  DungeonWorld,
  MonsterArchetype,
  Point
} from '../engine/types';

export interface FloatingFx {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  createdAt: number;
}

interface DungeonCanvasProps {
  world: DungeonWorld;
  playerPos: Point;
  monsters: DungeonMonster[];
  shrines: DungeonShrine[];
  exploredKeys: Set<string>;
  selectedMonsterId: string | null;
  effects: FloatingFx[];
  highContrast: boolean;
  onClickTile: (pt: Point) => void;
}

const TILE_PX = 24;
const TORCH_RADIUS = 5;

const ARCHETYPE_PALETTE: Record<MonsterArchetype, { primary: string; glyph: string }> = {
  HOTFIX_WRAITH: { primary: '#ef4444', glyph: '!' },
  REVERT_ZOMBIE: { primary: '#10b981', glyph: '↺' },
  MIDNIGHT_PHANTOM: { primary: '#a855f7', glyph: '☾' },
  CHURN_COLOSSUS: { primary: '#f59e0b', glyph: '◆' },
  BLESSED_SCROLL: { primary: '#76e4d2', glyph: '✚' }
};

export function DungeonCanvas({
  world,
  playerPos,
  monsters,
  shrines,
  exploredKeys,
  selectedMonsterId,
  effects,
  highContrast,
  onClickTile
}: DungeonCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = (now: number) => {
      const pulse = highContrast ? 0 : Math.sin(now / 260) * 1.5;

      ctx.fillStyle = '#050914';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let y = 0; y < world.height; y += 1) {
        for (let x = 0; x < world.width; x += 1) {
          const tile = world.grid[y][x];
          const key = `${x},${y}`;
          const dist = manhattanDistance(playerPos, { x, y });
          const inTorch = dist <= TORCH_RADIUS;
          const explored = exploredKeys.has(key) || inTorch;

          const px = x * TILE_PX;
          const py = y * TILE_PX;

          if (!explored && !highContrast) {
            ctx.fillStyle = '#050914';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            continue;
          }

          const lit = inTorch || highContrast;

          if (tile === 'WALL') {
            ctx.fillStyle = lit ? '#132038' : '#0b1424';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.strokeStyle = lit ? '#1f3358' : '#121d33';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1);
          } else {
            if (tile === 'CORRIDOR') {
              ctx.fillStyle = lit ? '#0f1b30' : '#0a1222';
            } else if (tile === 'BOSS_ALTAR') {
              ctx.fillStyle = lit ? '#2b1422' : '#180c14';
            } else if (tile === 'SPAWN') {
              ctx.fillStyle = lit ? '#0f2738' : '#091824';
            } else {
              ctx.fillStyle = lit ? '#162542' : '#0e182b';
            }
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.strokeStyle = lit ? 'rgba(56, 189, 248, 0.08)' : 'rgba(56, 189, 248, 0.03)';
            ctx.strokeRect(px, py, TILE_PX, TILE_PX);
          }
        }
      }

      for (const shrine of shrines) {
        const key = `${shrine.x},${shrine.y}`;
        const visible =
          highContrast || exploredKeys.has(key) || manhattanDistance(playerPos, shrine) <= TORCH_RADIUS;
        if (!visible) continue;

        const cx = shrine.x * TILE_PX + TILE_PX / 2;
        const cy = shrine.y * TILE_PX + TILE_PX / 2;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fillStyle = shrine.activated ? '#1e293b' : '#0f3d3e';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = shrine.activated ? '#64748b' : '#76e4d2';
        ctx.stroke();

        ctx.fillStyle = shrine.activated ? '#94a3b8' : '#a7f3d0';
        ctx.font = 'bold 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✚', cx, cy + 0.5);
        ctx.restore();
      }

      for (const m of monsters) {
        const key = `${m.x},${m.y}`;
        const visible =
          highContrast || exploredKeys.has(key) || manhattanDistance(playerPos, m) <= TORCH_RADIUS;
        if (!visible) continue;

        const cx = m.x * TILE_PX + TILE_PX / 2;
        const cy = m.y * TILE_PX + TILE_PX / 2;
        const palette = ARCHETYPE_PALETTE[m.commit.archetype];

        if (m.defeated) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(cx - 5, cy - 4, 10, 10);
          ctx.fillStyle = '#7dd3fc';
          ctx.font = 'bold 9px JetBrains Mono, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('†', cx, cy + 4);
          continue;
        }

        const bob = pulse * 0.8;
        ctx.save();
        if (m.id === selectedMonsterId) {
          ctx.beginPath();
          ctx.arc(cx, cy, 12, 0, Math.PI * 2);
          ctx.strokeStyle = '#dfc79c';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(cx, cy + bob, m.commit.isBoss ? 9.5 : 7.8, 0, Math.PI * 2);
        ctx.fillStyle = palette.primary;
        ctx.fill();
        if (m.commit.isBoss) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#dfc79c';
          ctx.stroke();
        }

        ctx.fillStyle = '#050914';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(palette.glyph, cx, cy + bob + 0.5);

        const hpRatio = Math.max(0, m.hp / Math.max(1, m.maxHp));
        ctx.fillStyle = '#050914';
        ctx.fillRect(m.x * TILE_PX + 3, m.y * TILE_PX - 3, TILE_PX - 6, 3.5);
        ctx.fillStyle = hpRatio > 0.5 ? '#dfc79c' : '#ef4444';
        ctx.fillRect(m.x * TILE_PX + 3, m.y * TILE_PX - 3, (TILE_PX - 6) * hpRatio, 3.5);
        ctx.restore();
      }

      if (!highContrast) {
        const pxCenter = playerPos.x * TILE_PX + TILE_PX / 2;
        const pyCenter = playerPos.y * TILE_PX + TILE_PX / 2;
        const grad = ctx.createRadialGradient(
          pxCenter,
          pyCenter,
          8,
          pxCenter,
          pyCenter,
          TORCH_RADIUS * TILE_PX
        );
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      const pcx = playerPos.x * TILE_PX + TILE_PX / 2;
      const pcy = playerPos.y * TILE_PX + TILE_PX / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(pcx, pcy, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#050914';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('@', pcx, pcy + 0.5);
      ctx.restore();

      for (const fx of effects) {
        const age = now - fx.createdAt;
        if (age > 950) continue;
        const lift = (age / 950) * 18;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - age / 950);
        ctx.fillStyle = fx.color;
        ctx.font = 'bold 12px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(fx.text, fx.x * TILE_PX + TILE_PX / 2, fx.y * TILE_PX - 6 - lift);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [world, playerPos, monsters, shrines, exploredKeys, selectedMonsterId, effects, highContrast]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const tx = Math.floor(((e.clientX - rect.left) * scaleX) / TILE_PX);
    const ty = Math.floor(((e.clientY - rect.top) * scaleY) / TILE_PX);
    if (tx >= 0 && tx < world.width && ty >= 0 && ty < world.height) {
      onClickTile({ x: tx, y: ty });
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={world.width * TILE_PX}
      height={world.height * TILE_PX}
      className="dungeon-canvas"
      tabIndex={0}
      aria-label={`GitDungeon 2D map for ${world.repoLabel}. Use WASD or Arrow keys to explore and Space to strike adjacent commit monsters.`}
      onClick={handleCanvasClick}
    />
  );
}
