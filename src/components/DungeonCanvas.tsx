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
  highContrast: boolean;
  onClickTile: (pt: Point) => void;
}

const TILE_PX = 24;
const TORCH_RADIUS = 6;

const ARCHETYPE_PALETTE: Record<MonsterArchetype, { primary: string; glyph: string }> = {
  HOTFIX_WRAITH: { primary: '#f43f5e', glyph: '!' },
  REVERT_ZOMBIE: { primary: '#10b981', glyph: '↺' },
  MIDNIGHT_PHANTOM: { primary: '#a855f7', glyph: '☾' },
  CHURN_COLOSSUS: { primary: '#f59e0b', glyph: '★' },
  BLESSED_SCROLL: { primary: '#34d399', glyph: '+' }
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
  highContrast,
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
      const pulse = highContrast ? 0 : Math.sin(now / 260) * 1.4;

      ctx.fillStyle = '#090e1a';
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
            ctx.fillStyle = tile === 'WALL' ? '#0b101d' : '#101728';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            continue;
          }

          if (tile === 'WALL') {
            ctx.fillStyle = inTorch || highContrast ? '#1e293b' : '#151e2e';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.strokeStyle = '#283548';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1);
          } else {
            if (tile === 'CORRIDOR') {
              ctx.fillStyle = inTorch || highContrast ? '#172033' : '#111929';
            } else if (tile === 'BOSS_ALTAR') {
              ctx.fillStyle = inTorch || highContrast ? '#331b26' : '#22131b';
            } else if (tile === 'SPAWN') {
              ctx.fillStyle = inTorch || highContrast ? '#142d3d' : '#0f202c';
            } else {
              ctx.fillStyle = inTorch || highContrast ? '#1b263b' : '#131b2b';
            }
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
            ctx.fillRect(px + 2, py + 2, TILE_PX - 4, TILE_PX - 4);
          }
        }
      }

      // Draw active click-to-walk breadcrumb path
      for (const step of walkPreviewPath) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.beginPath();
        ctx.arc(step.x * TILE_PX + TILE_PX / 2, step.y * TILE_PX + TILE_PX / 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hover cursor highlight on walkable tiles
      if (hoveredTile && world.grid[hoveredTile.y]?.[hoveredTile.x] !== 'WALL') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(hoveredTile.x * TILE_PX + 1, hoveredTile.y * TILE_PX + 1, TILE_PX - 2, TILE_PX - 2);
      }

      // Checkpoints / Shrines
      for (const shrine of shrines) {
        const cx = shrine.x * TILE_PX + TILE_PX / 2;
        const cy = shrine.y * TILE_PX + TILE_PX / 2;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fillStyle = shrine.activated ? '#334155' : '#065f46';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = shrine.activated ? '#64748b' : '#34d399';
        ctx.stroke();

        ctx.fillStyle = shrine.activated ? '#94a3b8' : '#ecfdf5';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', cx, cy + 0.5);
        ctx.restore();
      }

      // Commit Monsters
      for (const m of monsters) {
        const cx = m.x * TILE_PX + TILE_PX / 2;
        const cy = m.y * TILE_PX + TILE_PX / 2;
        const palette = ARCHETYPE_PALETTE[m.commit.archetype];

        if (m.defeated) {
          ctx.fillStyle = '#334155';
          ctx.fillRect(cx - 5, cy - 4, 10, 10);
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 10px JetBrains Mono, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('✓', cx, cy + 4);
          continue;
        }

        const bob = pulse * 0.7;
        ctx.save();
        if (m.id === selectedMonsterId) {
          ctx.beginPath();
          ctx.arc(cx, cy, 12, 0, Math.PI * 2);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(cx, cy + bob, m.commit.isBoss ? 9.5 : 8, 0, Math.PI * 2);
        ctx.fillStyle = palette.primary;
        ctx.fill();
        if (m.commit.isBoss) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#fde047';
          ctx.stroke();
        }

        ctx.fillStyle = '#090e1a';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(palette.glyph, cx, cy + bob + 0.5);

        const hpRatio = Math.max(0, m.hp / Math.max(1, m.maxHp));
        ctx.fillStyle = '#090e1a';
        ctx.fillRect(m.x * TILE_PX + 3, m.y * TILE_PX - 3, TILE_PX - 6, 3.5);
        ctx.fillStyle = hpRatio > 0.5 ? '#fbbf24' : '#f43f5e';
        ctx.fillRect(m.x * TILE_PX + 3, m.y * TILE_PX - 3, (TILE_PX - 6) * hpRatio, 3.5);
        ctx.restore();
      }

      // Warm Explorer Aura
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
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      // Player Avatar
      const pcx = playerPos.x * TILE_PX + TILE_PX / 2;
      const pcy = playerPos.y * TILE_PX + TILE_PX / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(pcx, pcy, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#082f49';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('@', pcx, pcy + 0.5);
      ctx.restore();

      // Floating Popups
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
  }, [
    world,
    playerPos,
    monsters,
    shrines,
    exploredKeys,
    selectedMonsterId,
    walkPreviewPath,
    hoveredTile,
    effects,
    highContrast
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
      aria-label={`GitDungeon interactive map for ${world.repoLabel}. Click anywhere to walk there or use Arrow keys / WASD.`}
      onMouseMove={(e) => setHoveredTile(toTileCoord(e))}
      onMouseLeave={() => setHoveredTile(null)}
      onClick={(e) => {
        const pt = toTileCoord(e);
        if (pt) onClickTile(pt);
      }}
    />
  );
}
