import { useEffect, useRef, useState } from 'react';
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
  walkPreviewPath: Point[];
  effects: FloatingFx[];
  onClickTile: (pt: Point) => void;
}

const TILE_PX = 24;
const TORCH_RADIUS = 6;

const ARCHETYPE_PALETTE: Record<MonsterArchetype, { primary: string; glyph: string }> = {
  HOTFIX_WRAITH: { primary: '#c76f78', glyph: '!' },
  REVERT_ZOMBIE: { primary: '#5ea38c', glyph: '↺' },
  MIDNIGHT_PHANTOM: { primary: '#937db8', glyph: '☾' },
  CHURN_COLOSSUS: { primary: '#c79554', glyph: '★' },
  BLESSED_SCROLL: { primary: '#5ea38c', glyph: '+' }
};

export function DungeonCanvas({
  world,
  playerPos,
  monsters,
  shrines,
  exploredKeys,
  selectedMonsterId,
  walkPreviewPath,
  effects,
  onClickTile
}: DungeonCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredTile, setHoveredTile] = useState<Point | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = (now: number) => {
      ctx.fillStyle = '#121721';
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

          if (!explored) {
            ctx.fillStyle = tile === 'WALL' ? '#141923' : '#181f2c';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            continue;
          }

          if (tile === 'WALL') {
            ctx.fillStyle = inTorch ? '#263042' : '#1f2837';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.strokeStyle = '#2f3b4f';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1);
          } else {
            if (tile === 'CORRIDOR') {
              ctx.fillStyle = inTorch ? '#1c2433' : '#171e2b';
            } else if (tile === 'BOSS_ALTAR') {
              ctx.fillStyle = inTorch ? '#2d2228' : '#241c21';
            } else if (tile === 'SPAWN') {
              ctx.fillStyle = inTorch ? '#1e2c3a' : '#192430';
            } else {
              ctx.fillStyle = inTorch ? '#202939' : '#19212f';
            }
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
            ctx.strokeRect(px, py, TILE_PX, TILE_PX);
          }
        }
      }

      for (const step of walkPreviewPath) {
        ctx.fillStyle = 'rgba(99, 150, 204, 0.5)';
        ctx.beginPath();
        ctx.arc(step.x * TILE_PX + TILE_PX / 2, step.y * TILE_PX + TILE_PX / 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      if (hoveredTile && world.grid[hoveredTile.y]?.[hoveredTile.x] !== 'WALL') {
        ctx.strokeStyle = 'rgba(138, 178, 222, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(hoveredTile.x * TILE_PX + 1, hoveredTile.y * TILE_PX + 1, TILE_PX - 2, TILE_PX - 2);
      }

      for (const shrine of shrines) {
        const cx = shrine.x * TILE_PX + TILE_PX / 2;
        const cy = shrine.y * TILE_PX + TILE_PX / 2;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fillStyle = shrine.activated ? '#2d3748' : '#2b5446';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = shrine.activated ? '#64748b' : '#5ea38c';
        ctx.stroke();

        ctx.fillStyle = shrine.activated ? '#94a3b8' : '#e6f2ed';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', cx, cy + 0.5);
        ctx.restore();
      }

      for (const m of monsters) {
        const cx = m.x * TILE_PX + TILE_PX / 2;
        const cy = m.y * TILE_PX + TILE_PX / 2;
        const palette = ARCHETYPE_PALETTE[m.commit.archetype];

        if (m.defeated) {
          ctx.fillStyle = '#2d3748';
          ctx.fillRect(cx - 5, cy - 5, 10, 10);
          ctx.fillStyle = '#9aa6b8';
          ctx.font = 'bold 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✓', cx, cy + 0.5);
          continue;
        }

        ctx.save();
        if (m.id === selectedMonsterId) {
          ctx.beginPath();
          ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
          ctx.strokeStyle = '#c79554';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(cx, cy, m.commit.isBoss ? 9.5 : 8, 0, Math.PI * 2);
        ctx.fillStyle = palette.primary;
        ctx.fill();
        if (m.commit.isBoss) {
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = '#e5cfad';
          ctx.stroke();
        }

        ctx.fillStyle = '#121721';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(palette.glyph, cx, cy + 0.5);

        const hpRatio = Math.max(0, m.hp / Math.max(1, m.maxHp));
        ctx.fillStyle = '#10141c';
        ctx.fillRect(m.x * TILE_PX + 3, m.y * TILE_PX - 3, TILE_PX - 6, 3.5);
        ctx.fillStyle = hpRatio > 0.5 ? '#c79554' : '#c76f78';
        ctx.fillRect(m.x * TILE_PX + 3, m.y * TILE_PX - 3, (TILE_PX - 6) * hpRatio, 3.5);
        ctx.restore();
      }

      const pcx = playerPos.x * TILE_PX + TILE_PX / 2;
      const pcy = playerPos.y * TILE_PX + TILE_PX / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(pcx, pcy, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#6396cc';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#e6ebf2';
      ctx.stroke();
      ctx.fillStyle = '#10141c';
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
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(fx.text, fx.x * TILE_PX + TILE_PX / 2, fx.y * TILE_PX - 6 - lift);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    world,
    playerPos,
    monsters,
    shrines,
    exploredKeys,
    selectedMonsterId,
    walkPreviewPath,
    hoveredTile,
    effects
  ]);

  const toTileCoord = (e: React.MouseEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const tx = Math.floor(((e.clientX - rect.left) * scaleX) / TILE_PX);
    const ty = Math.floor(((e.clientY - rect.top) * scaleY) / TILE_PX);
    if (tx >= 0 && tx < world.width && ty >= 0 && ty < world.height) {
      return { x: tx, y: ty };
    }
    return null;
  };

  return (
    <canvas
      ref={canvasRef}
      width={world.width * TILE_PX}
      height={world.height * TILE_PX}
      className="dungeon-canvas"
      tabIndex={0}
      aria-label={`Interactive repository map for ${world.repoLabel}`}
      onMouseMove={(e) => setHoveredTile(toTileCoord(e))}
      onMouseLeave={() => setHoveredTile(null)}
      onClick={(e) => {
        const pt = toTileCoord(e);
        if (pt) onClickTile(pt);
      }}
    />
  );
}
