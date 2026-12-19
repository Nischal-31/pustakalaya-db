"use client";

import { useEffect, useRef } from "react";

// ASCII field behind the hero: clear behind the headline on the left,
// building to dense traffic on the right around the live trigger panel.
const RAMP = " .:-=+*#%@";

export function Field() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const css = getComputedStyle(document.documentElement);
    const tints = ["--color-glyph-1", "--color-glyph-2", "--color-glyph-3", "--color-glyph-4", "--color-accent-deep"].map((v) =>
      css.getPropertyValue(v).trim(),
    );
    const font = css.getPropertyValue("--font-outlier").trim();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const CW = 8, CH = 16;
    let w = 0, h = 0, raf = 0, visible = true;

    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `12px ${font}`;
      ctx.textBaseline = "top";
    };

    const noise = (x: number, y: number, t: number) =>
      (Math.sin(x * 0.11 + t) + Math.sin(y * 0.37 - t * 0.7) + Math.sin((x + y) * 0.05 + t * 0.4)) / 3;

    const draw = (time: number) => {
      const t = time / 2400;
      ctx.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / CW), rows = Math.ceil(h / CH);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const fade = Math.max(0, Math.min(1, (c / cols - 0.38) / 0.62)); // nothing under the text
          const v = (noise(c, r, t) * 0.5 + 0.5) * fade * 1.15;
          if (v < 0.3) continue;
          const i = Math.min(RAMP.length - 1, Math.floor(v * RAMP.length));
          ctx.fillStyle = tints[Math.min(tints.length - 1, Math.floor(v * tints.length))];
          ctx.fillText(RAMP[i], c * CW, r * CH);
        }
      }
    };

    let last = 0, stopped = false;
    const loop = (time: number) => {
      if (stopped) return;
      if (visible && time - last >= 33) { draw(time); last = time; } // ~30 fps
      raf = requestAnimationFrame(loop);
    };

    resize();
    addEventListener("resize", resize);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    if (still) draw(0);
    else raf = requestAnimationFrame(loop);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
      io.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="field" aria-hidden="true" />;
}
