import React, { useEffect, useRef } from 'react';
import './ParticleText.css';

export interface ParticleTextProps {
  text: string;
  fontSize?: string;
  fontWeight?: number | string;
  fontFamily?: string;
  color?: string;
  highlightColor?: string;
  particleSize?: number;
  density?: number;
  glow?: boolean;
  trigger?: 'hover' | 'click' | 'auto' | 'mount';
  gatherDuration?: number;
  idleDrift?: number;
  pointerRepel?: number;
  repelRadius?: number;
  scatter?: number;
  stagger?: number;
  className?: string;
  style?: React.CSSProperties;
}

interface Particle {
  x: number;
  y: number;
  originX: number;
  originY: number;
  vx: number;
  vy: number;
  size: number;
  isHighlighted: boolean;
}

export const ParticleText: React.FC<ParticleTextProps> = ({
  text,
  fontSize = 'clamp(2.5rem, 5vw, 4rem)',
  fontWeight = 800,
  fontFamily = 'inherit',
  color = '#FFFFFF',
  highlightColor = '#FB7185',
  particleSize = 2,
  density = 4,
  glow = true,
  trigger = 'mount',
  gatherDuration = 1600,
  idleDrift = 0.7,
  pointerRepel = 26,
  repelRadius = 65,
  scatter = 180,
  stagger = 420,
  className = '',
  style,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    let animationFrameId: number;
    let particles: Particle[] = [];
    const mouse = { x: -9999, y: -9999, radius: repelRadius };
    let isHovered = false;

    // Helper to evaluate CSS font size (handles clamp, rem, etc.)
    const resolveFontSize = (sizeStr: string): number => {
      try {
        const probe = document.createElement('span');
        probe.style.fontSize = sizeStr;
        probe.style.fontFamily = fontFamily === 'inherit' ? 'system-ui, -apple-system, sans-serif' : fontFamily;
        probe.style.fontWeight = String(fontWeight);
        probe.style.position = 'absolute';
        probe.style.visibility = 'hidden';
        probe.style.pointerEvents = 'none';
        document.body.appendChild(probe);
        const computed = parseFloat(window.getComputedStyle(probe).fontSize);
        document.body.removeChild(probe);
        if (computed && !isNaN(computed) && computed > 0) {
          return computed;
        }
      } catch (err) {
        console.warn('Font size probe failed, falling back to 44', err);
      }
      return 44;
    };

    const sampleText = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.floor(rect.width) || container.parentElement?.clientWidth || 800;
      const height = Math.max(Math.floor(rect.height) || container.parentElement?.clientHeight || 280, 240);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);

      // Measure and draw offscreen text
      ctx.clearRect(0, 0, width, height);
      let resolvedSize = resolveFontSize(fontSize);
      if (!resolvedSize || isNaN(resolvedSize) || resolvedSize <= 0) {
        resolvedSize = 44;
      }

      const fontFam = fontFamily === 'inherit' ? 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' : fontFamily;
      ctx.font = `${fontWeight} ${resolvedSize}px ${fontFam}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, width / 2, height / 2);

      const totalW = Math.floor(width * dpr);
      const totalH = Math.floor(height * dpr);
      const step = Math.max(2, Math.floor(density * dpr));

      let imageData = ctx.getImageData(0, 0, totalW, totalH);
      let data = imageData.data;

      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let rawPoints: { x: number; y: number; alpha: number }[] = [];

      for (let y = 0; y < totalH; y += step) {
        for (let x = 0; x < totalW; x += step) {
          const alpha = data[(y * totalW + x) * 4 + 3];
          if (alpha > 40) {
            const posX = x / dpr;
            const posY = y / dpr;
            rawPoints.push({ x: posX, y: posY, alpha: alpha / 255 });
            if (posX < minX) minX = posX;
            if (posX > maxX) maxX = posX;
            if (posY < minY) minY = posY;
            if (posY > maxY) maxY = posY;
          }
        }
      }

      // Robust fallback if probe or offscreen text rendered 0 particles
      if (rawPoints.length === 0) {
        ctx.font = `800 44px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, width / 2, height / 2);
        imageData = ctx.getImageData(0, 0, totalW, totalH);
        data = imageData.data;

        for (let y = 0; y < totalH; y += step) {
          for (let x = 0; x < totalW; x += step) {
            const alpha = data[(y * totalW + x) * 4 + 3];
            if (alpha > 40) {
              const posX = x / dpr;
              const posY = y / dpr;
              rawPoints.push({ x: posX, y: posY, alpha: alpha / 255 });
              if (posX < minX) minX = posX;
              if (posX > maxX) maxX = posX;
              if (posY < minY) minY = posY;
              if (posY > maxY) maxY = posY;
            }
          }
        }
      }

      if (rawPoints.length === 0) return;

      // Calculate exact offsets to dead-center the glyphs in container width & height
      const glyphWidth = maxX - minX;
      const glyphHeight = maxY - minY;
      const offsetX = (width - glyphWidth) / 2 - minX;
      const offsetY = (height - glyphHeight) / 2 - minY;

      const scatterDist = scatter || 180;
      particles = rawPoints.map((p) => {
        const targetX = p.x + offsetX;
        const targetY = p.y + offsetY;
        const startX = trigger === 'mount'
          ? targetX + (Math.random() - 0.5) * scatterDist
          : targetX + (Math.random() - 0.5) * 20;
        const startY = trigger === 'mount'
          ? targetY + (Math.random() - 0.5) * scatterDist
          : targetY + (Math.random() - 0.5) * 20;

        return {
          x: startX,
          y: startY,
          originX: targetX,
          originY: targetY,
          vx: (Math.random() - 0.5) * 2,
          vy: (Math.random() - 0.5) * 2,
          size: particleSize,
          isHighlighted: Math.random() < 0.15,
        };
      });

      ctx.clearRect(0, 0, width, height);
    };

    sampleText();

    // Animation Loop
    const render = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.floor(rect.width) || container.parentElement?.clientWidth || 800;
      const height = Math.max(Math.floor(rect.height) || container.parentElement?.clientHeight || 280, 240);

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Interaction physics
        if (isHovered) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const dist = Math.hypot(dx, dy);

          if (dist < mouse.radius) {
            const force = ((mouse.radius - dist) / mouse.radius) * (pointerRepel / 10);
            const angle = Math.atan2(dy, dx);
            p.vx -= Math.cos(angle) * force * 5;
            p.vy -= Math.sin(angle) * force * 5;
            p.isHighlighted = true;
          } else {
            p.isHighlighted = false;
          }
        } else {
          p.isHighlighted = false;
        }

        // Return to home position
        const homeDx = p.originX - p.x;
        const homeDy = p.originY - p.y;
        p.vx += homeDx * 0.08;
        p.vy += homeDy * 0.08;
        p.vx *= 0.82;
        p.vy *= 0.82;

        p.x += p.vx;
        p.y += p.vy;

        // Render particle
        if (glow) {
          ctx.shadowBlur = p.isHighlighted ? 12 : 4;
          ctx.shadowColor = p.isHighlighted ? highlightColor : `${color}88`;
        } else {
          ctx.shadowBlur = 0;
        }

        ctx.fillStyle = p.isHighlighted ? highlightColor : color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    // Mouse Listeners
    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      isHovered = true;
    };

    const handleMouseEnter = () => {
      isHovered = true;
    };

    const handleMouseLeave = () => {
      isHovered = false;
      mouse.x = -9999;
      mouse.y = -9999;
    };

    const handleClick = () => {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.vx += (Math.random() - 0.5) * 15;
        p.vy += (Math.random() - 0.5) * 15;
      }
    };

    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseenter', handleMouseEnter);
    canvas.addEventListener('mouseleave', handleMouseLeave);
    canvas.addEventListener('click', handleClick);

    const resizeObserver = new ResizeObserver(() => {
      sampleText();
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animationFrameId);
      canvas.removeEventListener('mousemove', handleMouseMove);
      canvas.removeEventListener('mouseenter', handleMouseEnter);
      canvas.removeEventListener('mouseleave', handleMouseLeave);
      canvas.removeEventListener('click', handleClick);
      resizeObserver.disconnect();
    };
  }, [text, fontSize, fontWeight, fontFamily, color, highlightColor, particleSize, density, glow, trigger, repelRadius, pointerRepel, scatter]);

  return (
    <div
      ref={containerRef}
      style={{ minHeight: '240px', ...style }}
      className={`particle-text particle-text-container ${className}`}
    >
      <canvas ref={canvasRef} className="particle-text__canvas particle-text-canvas" />
      <span className="particle-text__sr">{text}</span>
    </div>
  );
};

export default ParticleText;
