"use client";

import { useEffect, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
} from "framer-motion";

interface GlassHUDProps {
  scrollYProgress: MotionValue<number>;
  onRequestAccess: () => void;
  onOpenLeaderboard: () => void;
}

export default function GlassHUD({
  scrollYProgress,
  onRequestAccess,
  onOpenLeaderboard,
}: GlassHUDProps) {
  // Beat 1 (Hero): 0.00 -> 0.19 (explicit 1.0 endpoint prevents WAAPI from synthesizing opacity: 1 at end)
  const beat1Opacity = useTransform(
    scrollYProgress,
    [0.0, 0.03, 0.14, 0.19, 1.0],
    [1, 1, 1, 0, 0],
    { clamp: true }
  );
  const beat1Y = useTransform(
    scrollYProgress,
    [0.0, 0.03, 0.14, 0.19, 1.0],
    [0, 0, 0, -28, -28],
    { clamp: true }
  );

  // Beat 2 (Left card): 0.22 -> 0.42
  const beat2Opacity = useTransform(
    scrollYProgress,
    [0.0, 0.22, 0.26, 0.38, 0.42, 1.0],
    [0, 0, 1, 1, 0, 0],
    { clamp: true }
  );
  const beat2X = useTransform(
    scrollYProgress,
    [0.0, 0.22, 0.26, 0.38, 0.42, 1.0],
    [-28, -28, 0, 0, -20, -20],
    { clamp: true }
  );

  // Beat 3 (Right card): 0.45 -> 0.65
  const beat3Opacity = useTransform(
    scrollYProgress,
    [0.0, 0.45, 0.49, 0.61, 0.65, 1.0],
    [0, 0, 1, 1, 0, 0],
    { clamp: true }
  );
  const beat3X = useTransform(
    scrollYProgress,
    [0.0, 0.45, 0.49, 0.61, 0.65, 1.0],
    [28, 28, 0, 0, 20, 20],
    { clamp: true }
  );

  // Beat 4 (Center card): 0.68 -> 0.85 (all beats strictly 0 after 0.85)
  const beat4Opacity = useTransform(
    scrollYProgress,
    [0.0, 0.68, 0.72, 0.81, 0.85, 1.0],
    [0, 0, 1, 1, 0, 0],
    { clamp: true }
  );
  const beat4Scale = useTransform(
    scrollYProgress,
    [0.0, 0.68, 0.72, 0.81, 0.85, 1.0],
    [0.97, 0.97, 1, 1, 0.97, 0.97],
    { clamp: true }
  );

  const [beat1Visible, setBeat1Visible] = useState(true);
  const [beat2Visible, setBeat2Visible] = useState(false);
  const [beat3Visible, setBeat3Visible] = useState(false);
  const [beat4Visible, setBeat4Visible] = useState(false);

  useEffect(() => {
    setBeat1Visible(beat1Opacity.get() >= 0.05);
    setBeat2Visible(beat2Opacity.get() >= 0.05);
    setBeat3Visible(beat3Opacity.get() >= 0.05);
    setBeat4Visible(beat4Opacity.get() >= 0.05);
  }, [beat1Opacity, beat2Opacity, beat3Opacity, beat4Opacity]);

  useMotionValueEvent(beat1Opacity, "change", (v) => {
    setBeat1Visible(v >= 0.05);
  });
  useMotionValueEvent(beat2Opacity, "change", (v) => {
    setBeat2Visible(v >= 0.05);
  });
  useMotionValueEvent(beat3Opacity, "change", (v) => {
    setBeat3Visible(v >= 0.05);
  });
  useMotionValueEvent(beat4Opacity, "change", (v) => {
    setBeat4Visible(v >= 0.05);
  });

  return (
    <>
      {/* Fixed Floating Frosted-Glass Top Navbar */}
      <header className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-white/[0.04] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-semibold tracking-[0.2em] text-slate-100 sm:text-base">
              CODE // <span className="text-cyan-400">SLV</span>
            </span>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 text-[11px] font-mono tracking-wider text-slate-300 md:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
            <span>OPEN ARENA • DAILY COMPETITIVE DSA</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="cursor-pointer rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 font-mono text-xs font-medium tracking-wide text-slate-200 transition hover:border-cyan-400/50 hover:bg-white/[0.09] hover:text-white"
            >
              Global Leaderboard
            </button>

            <button
              type="button"
              onClick={onRequestAccess}
              className="cursor-pointer rounded-full border border-cyan-400/40 bg-cyan-400/10 px-4 py-1.5 font-mono text-xs font-medium tracking-wide text-cyan-300 transition hover:border-cyan-300/70 hover:bg-cyan-400/20 hover:text-cyan-100"
            >
              Enter Arena
            </button>
          </div>
        </div>
      </header>

      {/* Scroll-Synced Frosted-Glass Story Beats Overlay */}
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center px-4 pt-16 sm:px-8">
        <div className="relative mx-auto flex h-full w-full max-w-6xl items-center justify-center">
          {/* Beat 1 (0.00 - 0.19): Centered Hero */}
          <motion.section
            style={{
              opacity: beat1Opacity,
              y: beat1Y,
            }}
            aria-hidden={!beat1Visible}
            className={`absolute inset-x-0 mx-auto max-w-2xl rounded-2xl border border-white/10 bg-white/[0.04] p-7 text-center shadow-2xl backdrop-blur-xl sm:p-10 ${
              beat1Visible
                ? "pointer-events-auto visible"
                : "pointer-events-none invisible"
            }`}
          >
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 font-mono text-[11px] tracking-widest text-cyan-300">
              <span>OPEN COMPETITIVE ARENA</span>
            </div>

            <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
              Master Algorithms in an Open Competitive Arena
            </h1>

            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              One precision-engineered algorithmic problem every 24 hours.
              Compete in Python, Java, or C++ and climb the live Elo rating
              leaderboard on the daily clock.
            </p>

            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={onRequestAccess}
                className="cursor-pointer rounded-xl bg-cyan-400 px-6 py-3 text-sm font-semibold text-[#07090E] shadow-[0_0_24px_rgba(34,211,238,0.35)] transition hover:bg-cyan-300"
              >
                Create Account &amp; Compete
              </button>
              <span className="font-mono text-xs tracking-wider text-slate-400">
                SCROLL TO EXPLORE TELEMETRY ↓
              </span>
            </div>
          </motion.section>

          {/* Beat 2 (0.22 - 0.42): Left-Aligned Glass Card */}
          <motion.section
            style={{
              opacity: beat2Opacity,
              x: beat2X,
            }}
            aria-hidden={!beat2Visible}
            className={`absolute left-0 max-w-md rounded-2xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl backdrop-blur-xl sm:p-8 ${
              beat2Visible
                ? "pointer-events-auto visible"
                : "pointer-events-none invisible"
            }`}
          >
            <div className="mb-3 font-mono text-[11px] tracking-[0.18em] text-cyan-400">
              01 // DAILY PROBLEM DROP
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Curated Daily Problems
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Hand-crafted DSA challenges dropped every 24 hours with hidden
              edge-case suites.
            </p>
            <div className="mt-5 flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 font-mono text-xs text-slate-300">
              <span>DROP #042 • GRAPH + BITMASK</span>
              <span className="text-cyan-400">24H WINDOW</span>
            </div>
          </motion.section>

          {/* Beat 3 (0.45 - 0.65): Right-Aligned Glass HUD */}
          <motion.section
            style={{
              opacity: beat3Opacity,
              x: beat3X,
            }}
            aria-hidden={!beat3Visible}
            className={`absolute right-0 max-w-md rounded-2xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl backdrop-blur-xl sm:p-8 ${
              beat3Visible
                ? "pointer-events-auto visible"
                : "pointer-events-none invisible"
            }`}
          >
            <div className="mb-3 font-mono text-[11px] tracking-[0.18em] text-cyan-400">
              02 // EXECUTION ENGINE
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Sub-Millisecond Execution Telemetry
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Live runtime profiling, memory benchmarks, and streak tracking.
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="font-mono text-[10px] tracking-wider text-slate-400">
                  RUNTIME
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-cyan-400">
                  0.38 ms
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="font-mono text-[10px] tracking-wider text-slate-400">
                  MEMORY
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
                  4.2 MB
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="font-mono text-[10px] tracking-wider text-slate-400">
                  STREAK
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-cyan-400">
                  28 DAYS
                </div>
              </div>
            </div>
          </motion.section>

          {/* Beat 4 (0.68 - 0.85): Centered Minimal Glass Banner */}
          <motion.section
            style={{
              opacity: beat4Opacity,
              scale: beat4Scale,
            }}
            aria-hidden={!beat4Visible}
            className={`absolute inset-x-0 mx-auto max-w-2xl rounded-2xl border border-white/10 bg-white/[0.04] px-7 py-6 text-center shadow-2xl backdrop-blur-xl sm:px-10 sm:py-8 ${
              beat4Visible
                ? "pointer-events-auto visible"
                : "pointer-events-none invisible"
            }`}
          >
            <div className="mb-2 font-mono text-[11px] tracking-[0.2em] text-cyan-400">
              ARENA STANDARD
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              Open Arena. Multi-Language. Verified Ratings.
            </h2>
          </motion.section>
        </div>
      </div>
    </>
  );
}

