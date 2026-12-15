import React, { useEffect, useRef } from "react";

/**
 * Lightweight procedural harmonic wireframe signal field for the Homepage Hero.
 * Explicitly decorative (never represents live sensor measurements) and honors prefers-reduced-motion.
 */
export function HeroSignalField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let t = 0;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) return;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5 + (pointerRef.current.x - 0.5) * 18;
      const cy = h * 0.48 + (pointerRef.current.y - 0.5) * 18;
      const baseR = Math.min(w, h) * 0.34;

      // Subtle concentric telemetry rings
      for (let rIdx = 1; rIdx <= 4; rIdx++) {
        const radius = baseR * (0.35 + rIdx * 0.18);
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 2 + 0.05; a += 0.06) {
          const wave =
            Math.sin(a * (rIdx + 2) + t * (0.9 + rIdx * 0.15)) * (2.5 + rIdx * 1.4) +
            Math.cos(a * 5 - t * 1.1) * 1.5;
          const px = cx + Math.cos(a) * (radius + wave);
          const py = cy + Math.sin(a) * (radius + wave);
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = rIdx === 4 ? "rgba(0, 229, 176, 0.55)" : `rgba(245, 245, 245, ${0.08 + rIdx * 0.04})`;
        ctx.lineWidth = rIdx === 4 ? 1.5 : 1;
        ctx.stroke();
      }

      // Crosshair axes
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - baseR * 1.25, cy);
      ctx.lineTo(cx + baseR * 1.25, cy);
      ctx.moveTo(cx, cy - baseR * 1.25);
      ctx.lineTo(cx, cy + baseR * 1.25);
      ctx.stroke();

      // Rotating phase vector
      const ang = t * 0.7;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * baseR * 1.07, cy + Math.sin(ang) * baseR * 1.07);
      ctx.strokeStyle = "rgba(0, 229, 176, 0.75)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * baseR * 1.07, cy + Math.sin(ang) * baseR * 1.07, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#00E5B0";
      ctx.fill();

      // Bottom procedural harmonic trace
      ctx.beginPath();
      const traceY = h * 0.88;
      for (let x = 24; x < w - 24; x += 3) {
        const norm = (x - 24) / Math.max(w - 48, 1);
        const env = Math.sin(norm * Math.PI);
        const y =
          traceY +
          env *
            (Math.sin(norm * 24 + t * 2.2) * 10 +
              Math.sin(norm * 48 - t * 3.1) * 4);
        if (x === 24) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(0, 229, 176, 0.45)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (!reducedMotion) {
        t += 0.018;
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: (e.clientX - rect.left) / Math.max(rect.width, 1),
          y: (e.clientY - rect.top) / Math.max(rect.height, 1),
        };
      }}
      className="relative w-full h-[340px] sm:h-[400px] rounded-2xl bg-[#080808] border border-[#242424] overflow-hidden"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-[#737373]">
        <span>HARMONIC FIELD // CONCEPT VISUAL</span>
        <span className="text-[#00E5B0]">1X &bull; 2X &bull; 3X</span>
      </div>
      <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[10px] font-mono text-[#666666]">
        <span>PROCEDURAL SIGNAL TOPOLOGY</span>
        <span>DECORATIVE &mdash; NOT LIVE TELEMETRY</span>
      </div>
    </div>
  );
}
