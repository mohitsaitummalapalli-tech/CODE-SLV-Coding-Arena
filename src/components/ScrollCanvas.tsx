"use client";

import { useEffect, useRef } from "react";
import type { MotionValue } from "framer-motion";

interface ScrollCanvasProps {
  scrollYProgress: MotionValue<number>;
}

const TOTAL_FRAMES = 120;
const BG_COLOR = "#07090E";

function framePath(index: number): string {
  return `/frames/frame_${String(index).padStart(4, "0")}.webp`;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasWidth: number,
  canvasHeight: number
) {
  const imgWidth = img.naturalWidth || img.width;
  const imgHeight = img.naturalHeight || img.height;
  if (!imgWidth || !imgHeight) return;

  const scale = Math.max(canvasWidth / imgWidth, canvasHeight / imgHeight);
  const drawWidth = imgWidth * scale;
  const drawHeight = imgHeight * scale;
  const offsetX = (canvasWidth - drawWidth) / 2;
  const offsetY = (canvasHeight - drawHeight) / 2;

  ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function rotatePoint(p: Vec3, rx: number, ry: number, rz: number): Vec3 {
  // Rotate around X
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  const y1 = p.y * cosX - p.z * sinX;
  const z1 = p.y * sinX + p.z * cosX;

  // Rotate around Y
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const x2 = p.x * cosY + z1 * sinY;
  const z2 = -p.x * sinY + z1 * cosY;

  // Rotate around Z
  const cosZ = Math.cos(rz);
  const sinZ = Math.sin(rz);
  const x3 = x2 * cosZ - y1 * sinZ;
  const y3 = x2 * sinZ + y1 * cosZ;

  return { x: x3, y: y3, z: z2 };
}

function drawObsidianWireframe(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progress: number,
  timeMs: number
) {
  ctx.fillStyle = BG_COLOR;
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);

  // Subtle ambient obsidian radial glow
  const glowRadius = minDim * (0.55 + progress * 0.35);
  const radial = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
  radial.addColorStop(0, "rgba(34, 211, 238, 0.11)");
  radial.addColorStop(0.45, "rgba(14, 116, 144, 0.05)");
  radial.addColorStop(1, "rgba(7, 9, 14, 0)");
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  const idle = timeMs * 0.00018;
  const rx = 0.42 + progress * 1.15 + Math.sin(idle) * 0.06;
  const ry = progress * Math.PI * 1.6 + idle * 1.3;
  const rz = progress * 0.55;
  const expansion = 0.65 + progress * 0.95;
  const fov = minDim * 1.15;
  const cameraZ = minDim * 1.35;

  const project = (p: Vec3) => {
    const r = rotatePoint(p, rx, ry, rz);
    const zDepth = r.z + cameraZ;
    if (zDepth <= 20) return null;
    const perspective = fov / zDepth;
    return {
      x: cx + r.x * perspective,
      y: cy + r.y * perspective,
      depth: zDepth,
    };
  };

  // 1. Expanding 3D obsidian planar wireframe grid
  const gridRange = 5;
  const gridStep = minDim * 0.14 * expansion;
  const gridYOffset = minDim * 0.24;

  ctx.lineWidth = 1;
  for (let i = -gridRange; i <= gridRange; i++) {
    const pos = i * gridStep;
    const isMajor = i === 0 || Math.abs(i) === 3;
    ctx.strokeStyle = isMajor
      ? "rgba(34, 211, 238, 0.16)"
      : "rgba(148, 163, 184, 0.07)";

    // Line along X
    const a1 = project({ x: -gridRange * gridStep, y: gridYOffset, z: pos });
    const b1 = project({ x: gridRange * gridStep, y: gridYOffset, z: pos });
    if (a1 && b1) {
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(b1.x, b1.y);
      ctx.stroke();
    }

    // Line along Z
    const a2 = project({ x: pos, y: gridYOffset, z: -gridRange * gridStep });
    const b2 = project({ x: pos, y: gridYOffset, z: gridRange * gridStep });
    if (a2 && b2) {
      ctx.beginPath();
      ctx.moveTo(a2.x, a2.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();
    }
  }

  // 2. Nested rotating & expanding geometric wireframe rings + cross-braces
  const layers = [
    { radius: minDim * 0.19 * expansion, sides: 8, yShift: -minDim * 0.12, alpha: 0.34 },
    { radius: minDim * 0.31 * expansion, sides: 8, yShift: 0, alpha: 0.26 },
    { radius: minDim * 0.43 * expansion, sides: 8, yShift: minDim * 0.12, alpha: 0.16 },
  ];

  const projectedRings: Array<Array<{ x: number; y: number } | null>> = [];

  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    const ringPts: Array<{ x: number; y: number } | null> = [];

    for (let s = 0; s < layer.sides; s++) {
      const angle = (s / layer.sides) * Math.PI * 2 + progress * 0.4 * (l % 2 === 0 ? 1 : -1);
      const pt = project({
        x: Math.cos(angle) * layer.radius,
        y: layer.yShift + Math.sin(angle * 2) * (minDim * 0.03),
        z: Math.sin(angle) * layer.radius,
      });
      ringPts.push(pt ? { x: pt.x, y: pt.y } : null);
    }

    projectedRings.push(ringPts);

    ctx.strokeStyle = `rgba(34, 211, 238, ${layer.alpha})`;
    ctx.lineWidth = l === 0 ? 1.4 : 1;
    ctx.beginPath();
    for (let s = 0; s < layer.sides; s++) {
      const p1 = ringPts[s];
      const p2 = ringPts[(s + 1) % layer.sides];
      if (p1 && p2) {
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
    }
    ctx.stroke();

    // Vertex nodes
    ctx.fillStyle = `rgba(103, 232, 249, ${Math.min(0.75, layer.alpha * 1.9)})`;
    for (const p of ringPts) {
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, l === 0 ? 2.1 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Inter-layer lattice connectors
  ctx.strokeStyle = "rgba(34, 211, 238, 0.11)";
  ctx.lineWidth = 1;
  for (let l = 0; l < projectedRings.length - 1; l++) {
    const cur = projectedRings[l];
    const nxt = projectedRings[l + 1];
    for (let s = 0; s < cur.length; s++) {
      const p1 = cur[s];
      const p2 = nxt[s];
      const p3 = nxt[(s + 1) % nxt.length];
      if (p1 && p2) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      if (p1 && p3 && s % 2 === 0) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.stroke();
      }
    }
  }
}

export default function ScrollCanvas({ scrollYProgress }: ScrollCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const framesRef = useRef<(HTMLImageElement | null)[]>(
    new Array(TOTAL_FRAMES).fill(null)
  );
  const modeRef = useRef<"probing" | "frames" | "wireframe">("probing");

  useEffect(() => {
    let cancelled = false;

    const probe = new Image();
    probe.src = framePath(1);

    probe.onload = () => {
      if (cancelled) return;
      framesRef.current[0] = probe;
      modeRef.current = "frames";

      for (let i = 2; i <= TOTAL_FRAMES; i++) {
        const img = new Image();
        const idx = i - 1;
        img.onload = () => {
          if (!cancelled) {
            framesRef.current[idx] = img;
          }
        };
        img.src = framePath(i);
      }
    };

    probe.onerror = () => {
      if (!cancelled) {
        modeRef.current = "wireframe";
      }
    };

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    let rafId = 0;
    let smoothedProgress = scrollYProgress.get();

    const syncCanvasSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const displayWidth = canvas.clientWidth || window.innerWidth;
      const displayHeight = canvas.clientHeight || window.innerHeight;
      const targetW = Math.floor(displayWidth * dpr);
      const targetH = Math.floor(displayHeight * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    const findNearestLoadedFrame = (targetIdx: number): HTMLImageElement | null => {
      const frames = framesRef.current;
      if (frames[targetIdx]) return frames[targetIdx];
      for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
        if (targetIdx - offset >= 0 && frames[targetIdx - offset]) {
          return frames[targetIdx - offset];
        }
        if (targetIdx + offset < TOTAL_FRAMES && frames[targetIdx + offset]) {
          return frames[targetIdx + offset];
        }
      }
      return null;
    };

    const render = (timeMs: number) => {
      syncCanvasSize();

      const targetProgress = Math.min(1, Math.max(0, scrollYProgress.get()));
      smoothedProgress += (targetProgress - smoothedProgress) * 0.22;

      if (modeRef.current === "frames") {
        const frameIndex = Math.min(
          TOTAL_FRAMES - 1,
          Math.max(0, Math.round(smoothedProgress * (TOTAL_FRAMES - 1)))
        );
        const frame = findNearestLoadedFrame(frameIndex);
        if (frame) {
          ctx.fillStyle = BG_COLOR;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          drawCoverImage(ctx, frame, canvas.width, canvas.height);
        } else {
          drawObsidianWireframe(
            ctx,
            canvas.width,
            canvas.height,
            smoothedProgress,
            timeMs
          );
        }
      } else {
        drawObsidianWireframe(
          ctx,
          canvas.width,
          canvas.height,
          smoothedProgress,
          timeMs
        );
      }

      rafId = window.requestAnimationFrame(render);
    };

    syncCanvasSize();
    window.addEventListener("resize", syncCanvasSize);
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener("resize", syncCanvasSize);
      window.cancelAnimationFrame(rafId);
    };
  }, [scrollYProgress]);

  return (
    <div
      className="sticky top-0 z-0 h-screen w-full overflow-hidden bg-[#07090E] pointer-events-none select-none"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07090E]/50 via-transparent to-[#07090E]/75" />
    </div>
  );
}

