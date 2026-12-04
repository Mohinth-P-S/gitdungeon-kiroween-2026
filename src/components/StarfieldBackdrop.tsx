import { useEffect, useRef } from 'react';

interface StarfieldBackdropProps {
  highContrast: boolean;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  alpha: number;
  speed: number;
  tint: string;
}

export function StarfieldBackdrop({ highContrast }: StarfieldBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const tints = ['#b6c8ea', '#7dd3fc', '#dfc79c', '#ffffff', '#9b8cff'];
    const stars: StarDot[] = Array.from({ length: 110 }, (_, idx) => ({
      x: ((idx * 73) % 1000) / 1000,
      y: ((idx * 197) % 1000) / 1000,
      r: idx % 7 === 0 ? 1.7 : idx % 3 === 0 ? 1.2 : 0.85,
      alpha: 0.25 + ((idx * 31) % 60) / 100,
      speed: 0.00018 + ((idx % 5) * 0.00008),
      tint: tints[idx % tints.length]
    }));

    let rafId = 0;
    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!highContrast) {
        for (const s of stars) {
          const twinkle = 0.65 + 0.35 * Math.sin(t * s.speed * 18 + s.x * 12);
          ctx.globalAlpha = s.alpha * twinkle;
          ctx.fillStyle = s.tint;
          ctx.beginPath();
          ctx.arc(s.x * canvas.width, s.y * canvas.height, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [highContrast]);

  return (
    <div className="space-background-system" aria-hidden="true">
      <div className="space-bg-aurora" />
      <canvas ref={canvasRef} className="space-canvas" />
      <div className="space-bg-vignette" />
    </div>
  );
}
