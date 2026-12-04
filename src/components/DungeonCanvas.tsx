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

const ARCHETYPE_PALETTE: Record<MonsterArchetype, { primary: string; eye: string; glyph: string }> = {
  HOTFIX_WRAITH: { primary: '#f43f5e', eye: '#fef08a', glyph: '!' },
  REVERT_ZOMBIE: { primary: '#10b981', eye: '#fecdd3', glyph: '↺' },
  MIDNIGHT_PHANTOM: { primary: '#a855f7', eye: '#e9d5ff', glyph: '☾' },
  CHURN_COLOSSUS: { primary: '#fb923c', eye: '#fef2f2', glyph: '◆' },
  BLESSED_SCROLL: { primary: '#34d399', eye: '#ecfdf5', glyph: '✚' }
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

      ctx.fillStyle = '#05040a';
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
            ctx.fillStyle = '#06050b';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            continue;
          }

          const dimFactor = inTorch || highContrast ? 1 : 0.48;

          if (tile === 'WALL') {
            ctx.fillStyle = dimFactor === 1 ? '#1a162b' : '#100d1a';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.strokeStyle = dimFactor === 1 ? '#292344' : '#181427';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1);
          } else {
            if (tile === 'CORRIDOR') {
              ctx.fillStyle = dimFactor === 1 ? '#161224' : '#0f0c18';
            } else if (tile === 'BOSS_ALTAR') {
              ctx.fillStyle = dimFactor === 1 ? '#2a1220' : '#190b13';
            } else if (tile === 'SPAWN') {
              ctx.fillStyle = dimFactor === 1 ? '#12242a' : '#0b161a';
            } else {
              ctx.fillStyle = dimFactor === 1 ? '#1b172e' : '#120f1e';
            }
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = dimFactor === 1 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.01)';
            ctx.fillRect(px + 2, py + 2, TILE_PX - 4, TILE_PX - 4);
          }
        }
      }

      // Shrines
      for (const shrine of shrines) {
        const key = `${shrine.x},${shrine.y}`;
        const visible = highContrast || exploredKeys.has(key) || manhattanDistance(playerPos, shrine) <= TORCH_RADIUS;
        if (!visible) continue;

        const cx = shrine.x * TILE_PX + TILE_PX / 2;
        const cy = shrine.y * TILE_PX + TILE_PX / 2;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fillStyle = shrine.activated ? '#1f2937' : '#065f46';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = shrine.activated ? '#6b7280' : '#34d399';
        ctx.stroke();

        ctx.fillStyle = shrine.activated ? '#9ca3af' : '#a7f3d0';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✚', cx, cy + 0.5);
        ctx.restore();
      }

      // Monsters
      for (const m of monsters) {
        const key = `${m.x},${m.y}`;
        const visible = highContrast || exploredKeys.has(key) || manhattanDistance(playerPos, m) <= TORCH_RADIUS;
        if (!visible) continue;

        const cx = m.x * TILE_PX + TILE_PX / 2;
        const cy = m.y * TILE_PX + TILE_PX / 2;
        const palette = ARCHETYPE_PALETTE[m.commit.archetype];

        if (m.defeated) {
          // Grave / slain commit marker
          ctx.fillStyle = '#3f385c';
          ctx.fillRect(cx - 5, cy - 4, 10, 10);
          ctx.fillStyle = '#a78bfa';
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
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Monster body
        ctx.beginPath();
        ctx.arc(cx, cy + bob, m.commit.isBoss ? 9.5 : 7.8, 0, Math.PI * 2);
        ctx.fillStyle = palette.primary;
        ctx.fill();
        if (m.commit.isBoss) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#fde047';
          ctx.stroke();
        }

        // Glyph
        ctx.fillStyle = '#090710';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(palette.glyph, cx, cy + bob + 0.5);

        // Mini HP bar
        const hpRatio = Math.max(0, m.hp / Math.max(1, m.maxHp));
        ctx.fillStyle = '#090710';
        ctx.fillRect(m.x * TILE_PX + 3, m.y * TILE_PX - 3, TILE_PX - 6, 3.5);
        ctx.fillStyle = hpRatio > 0.5 ? '#fbbf24' : '#f43f5e';
        ctx.fillRect(m.x * TILE_PX + 3, m.y * TILE_PX - 3, (TILE_PX - 6) * hpRatio, 3.5);
        ctx.restore();
      }

      // Torch aura around explorer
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
        grad.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      // Player Explorer Avatar
      const pcx = playerPos.x * TILE_PX + TILE_PX / 2;
      const pcy = playerPos.y * TILE_PX + TILE_PX / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(pcx, pcy, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#f8fafc';
      ctx.stroke();
      ctx.fillStyle = '#082f49';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('@', pcx, pcy + 0.5);
      ctx.restore();

      // Floating combat popups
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
