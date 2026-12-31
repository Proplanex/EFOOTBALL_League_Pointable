import { useEffect, useRef } from 'react';

interface FireworkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
}

const DEFAULT_PALETTE = ['#F5B700', '#FFD859', '#00F0FF', '#6FF7FF', '#FFFFFF'];
const CHAMPION_PALETTE = ['#F5B700', '#FFE066', '#FFA500', '#FFFFFF', '#00F0FF'];

interface FireworksCanvasProps {
  variant?: 'default' | 'champion';
  className?: string;
}

export function FireworksCanvas({
  variant = 'default',
  className = 'pointer-events-none fixed inset-0 z-0',
}: FireworksCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = variant === 'champion' ? CHAMPION_PALETTE : DEFAULT_PALETTE;
    const isChampion = variant === 'champion';

    let rafId = 0;
    let burstTimer = 0;
    const particles: FireworkParticle[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawnBurst = (cx?: number, cy?: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const x = cx ?? w * (0.1 + Math.random() * 0.8);
      const y = cy ?? h * (0.1 + Math.random() * (isChampion ? 0.55 : 0.42));
      const primary = palette[Math.floor(Math.random() * palette.length)];
      const secondary = Math.random() > 0.35 ? '#F5B700' : '#00F0FF';
      const count = (isChampion ? 50 : 42) + Math.floor(Math.random() * 24);

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = 1.6 + Math.random() * (isChampion ? 4.8 : 4.2);
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.012,
          size: 1.5 + Math.random() * (isChampion ? 2.4 : 2.1),
          color: i % 3 === 0 ? secondary : primary,
        });
      }
    };

    resize();
    window.addEventListener('resize', resize);

    // Launch initial celebratory bursts immediately around the card
    spawnBurst(window.innerWidth * 0.22, window.innerHeight * 0.26);
    spawnBurst(window.innerWidth * 0.78, window.innerHeight * 0.24);
    spawnBurst(window.innerWidth * 0.5, window.innerHeight * 0.16);
    if (isChampion) {
      spawnBurst(window.innerWidth * 0.14, window.innerHeight * 0.56);
      spawnBurst(window.innerWidth * 0.86, window.innerHeight * 0.52);
    }

    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      burstTimer += 1;
      if (burstTimer % (isChampion ? 36 : 46) === 0) {
        spawnBurst();
      }
      if (burstTimer % (isChampion ? 88 : 110) === 0) {
        spawnBurst(window.innerWidth * 0.18, window.innerHeight * 0.34);
        spawnBurst(window.innerWidth * 0.82, window.innerHeight * 0.3);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.045;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = isChampion ? 12 : 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
    />
  );
}
