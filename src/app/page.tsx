"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import Lenis from "lenis";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "framer-motion";
import ScrollCanvas from "@/components/ScrollCanvas";
import GlassHUD from "@/components/GlassHUD";
import LeaderboardModal from "@/components/LeaderboardModal";
import {
  getGlobalLeaderboardAction,
  registerAndEnterArena,
  signInWithPasscode,
} from "@/app/actions/auth";
import type { GlobalLeaderboardEntry } from "@/lib/supabase";

type GateTab = "register" | "login";

export default function HomePage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const [activeTab, setActiveTab] = useState<GateTab>("register");

  // Global Leaderboard modal state
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<
    GlobalLeaderboardEntry[]
  >([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  // Tab 1 ("Create Account & Compete") state
  const [name, setName] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPasscode, setRegisterPasscode] = useState("");
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [isRegisterPending, startRegisterTransition] = useTransition();

  // Tab 2 ("Sign In") state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPasscode, setLoginPasscode] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoginPending, startLoginTransition] = useTransition();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  // Access Gate appears strictly in the 0.88 -> 1.00 window (explicit 0.0 endpoint avoids WAAPI synthesis)
  const gateOpacity = useTransform(
    scrollYProgress,
    [0.0, 0.88, 0.93, 1.0],
    [0, 0, 1, 1],
    { clamp: true }
  );
  const gateY = useTransform(
    scrollYProgress,
    [0.0, 0.88, 0.93, 1.0],
    [32, 32, 0, 0],
    { clamp: true }
  );
  const [gateVisible, setGateVisible] = useState(false);

  useEffect(() => {
    setGateVisible(scrollYProgress.get() >= 0.88);
  }, [scrollYProgress]);

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    setGateVisible(v >= 0.88);
  });

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const scrollToGate = () => {
    const targetTop = document.documentElement.scrollHeight;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(targetTop, { duration: 1.5 });
    } else {
      window.scrollTo({ top: targetTop, behavior: "smooth" });
    }
  };

  const handleOpenLeaderboard = async () => {
    setLeaderboardOpen(true);
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    const res = await getGlobalLeaderboardAction();
    setLeaderboardLoading(false);
    if (!res.ok) {
      setLeaderboardError(res.error ?? "Unable to load global leaderboard.");
      return;
    }
    setLeaderboardEntries(res.entries);
  };

  const handleRegisterSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setRegisterError(null);
    const formData = new FormData(e.currentTarget);

    startRegisterTransition(async () => {
      const result = await registerAndEnterArena(formData);
      if (result && !result.ok) {
        setRegisterError(result.error ?? "Unable to create account.");
      }
    });
  };

  const handleLoginSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError(null);
    const formData = new FormData(e.currentTarget);

    startLoginTransition(async () => {
      const result = await signInWithPasscode(formData);
      if (result && !result.ok) {
        setLoginError(result.error ?? "Authentication failed.");
      }
    });
  };

  return (
    <main
      ref={containerRef}
      className="relative h-[450vh] bg-[#07090E] text-slate-100"
    >
      {/* Sticky 100vh Frame/Wireframe Canvas */}
      <ScrollCanvas scrollYProgress={scrollYProgress} />

      {/* Fixed Top Navbar + 4 Scroll-Synced Story Beats */}
      <GlassHUD
        scrollYProgress={scrollYProgress}
        onRequestAccess={scrollToGate}
        onOpenLeaderboard={handleOpenLeaderboard}
      />

      {/* Bottom Auth Gate (0.88 to 1.00) */}
      <motion.section
        style={{
          opacity: gateOpacity,
          y: gateY,
        }}
        aria-hidden={!gateVisible}
        aria-label="Arena Access Gate"
        className={`fixed inset-0 z-30 flex items-center justify-center px-4 pt-20 pb-8 ${
          gateVisible
            ? "pointer-events-auto visible"
            : "pointer-events-none invisible"
        }`}
      >
        <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl backdrop-blur-xl sm:p-8">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.2em] text-cyan-400">
                ARENA ACCESS GATE
              </p>
              <h2 className="mt-1 font-mono text-lg font-semibold tracking-wider text-white">
                CODE // <span className="text-cyan-400">SLV</span>
              </h2>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[10px] tracking-wider text-slate-300">
              OPEN ARENA • LIVE AUTH
            </span>
          </div>

          {/* Tabs */}
          <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-black/35 p-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab("register");
                setLoginError(null);
              }}
              className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm ${
                activeTab === "register"
                  ? "bg-white/10 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Create Account &amp; Compete
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("login");
                setRegisterError(null);
              }}
              className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm ${
                activeTab === "login"
                  ? "bg-white/10 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Sign In
            </button>
          </div>

          {activeTab === "register" ? (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="register-name"
                  className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                >
                  NAME
                </label>
                <input
                  id="register-name"
                  name="name"
                  type="text"
                  required
                  disabled={isRegisterPending}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setRegisterError(null);
                  }}
                  placeholder="Ada Lovelace"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/40 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="register-email"
                  className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                >
                  EMAIL
                </label>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  required
                  disabled={isRegisterPending}
                  value={registerEmail}
                  onChange={(e) => {
                    setRegisterEmail(e.target.value);
                    setRegisterError(null);
                  }}
                  placeholder="ada@arena.dev"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/40 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="register-passcode"
                  className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                >
                  PASSCODE
                </label>
                <input
                  id="register-passcode"
                  name="passcode"
                  type="password"
                  required
                  minLength={4}
                  disabled={isRegisterPending}
                  value={registerPasscode}
                  onChange={(e) => {
                    setRegisterPasscode(e.target.value);
                    setRegisterError(null);
                  }}
                  placeholder="Create a passcode (min 4 chars)"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/40 disabled:opacity-60"
                />
              </div>

              {registerError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-rose-200"
                >
                  {registerError}
                </div>
              )}

              <button
                type="submit"
                disabled={isRegisterPending}
                className="w-full cursor-pointer rounded-xl bg-cyan-400 px-4 py-3 text-sm font-semibold text-[#07090E] shadow-[0_0_20px_rgba(34,211,238,0.28)] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isRegisterPending
                  ? "Entering Arena..."
                  : "Create Account & Compete"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                >
                  EMAIL
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  required
                  disabled={isLoginPending}
                  value={loginEmail}
                  onChange={(e) => {
                    setLoginEmail(e.target.value);
                    setLoginError(null);
                  }}
                  placeholder="competitor@codeslv.dev"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/40 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="login-passcode"
                  className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                >
                  PASSCODE OR INVITE CODE
                </label>
                <input
                  id="login-passcode"
                  name="passcode"
                  type="password"
                  required
                  disabled={isLoginPending}
                  value={loginPasscode}
                  onChange={(e) => {
                    setLoginPasscode(e.target.value);
                    setLoginError(null);
                  }}
                  placeholder="Enter passcode or SLV-XXXX"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 font-mono text-sm tracking-wider text-white placeholder-slate-500 outline-none transition focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/40 disabled:opacity-60"
                />
              </div>

              {loginError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-rose-200"
                >
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoginPending}
                className="w-full cursor-pointer rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-4 py-3 text-sm font-semibold text-cyan-200 transition hover:border-cyan-300/70 hover:bg-cyan-400/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoginPending ? "Verifying Access..." : "Sign In"}
              </button>
            </form>
          )}
        </div>
      </motion.section>

      <div
        id="access-gate"
        className="pointer-events-none absolute bottom-0 h-px w-full"
        aria-hidden="true"
      />

      <LeaderboardModal
        isOpen={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        entries={leaderboardEntries}
        isLoading={leaderboardLoading}
        error={leaderboardError}
        title="Global Leaderboard"
        subtitle="OPEN ARENA • TOP RATED CODERS"
      />
    </main>
  );
}
