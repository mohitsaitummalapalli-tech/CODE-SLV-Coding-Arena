"use client";

import { useEffect } from "react";
import type { GlobalLeaderboardEntry } from "@/lib/supabase";

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  entries: GlobalLeaderboardEntry[];
  currentUserId?: string;
  isLoading?: boolean;
  error?: string | null;
  title?: string;
  subtitle?: string;
}

/**
 * Shared frosted-glass Global Leaderboard modal rendered on both the public
 * landing page and the authenticated coding arena.
 */
export default function LeaderboardModal({
  isOpen,
  onClose,
  entries,
  currentUserId,
  isLoading = false,
  error = null,
  title = "Global Leaderboard",
  subtitle = "LIVE STANDINGS • ELO RATING",
}: LeaderboardModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#0B0F17]/95 p-6 shadow-2xl backdrop-blur-xl">
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.2em] text-cyan-400">
              {subtitle}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-white/25 hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
          {error ? (
            <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 font-mono text-xs text-rose-200">
              {error}
            </div>
          ) : isLoading && entries.length === 0 ? (
            <div className="py-10 text-center font-mono text-xs text-slate-400">
              Loading live rankings...
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 font-mono text-[11px] tracking-wider text-slate-400">
                  <th className="pb-3 pr-3">RANK</th>
                  <th className="pb-3 pr-4">CODER</th>
                  <th className="pb-3 pr-4">RATING</th>
                  <th className="pb-3 pr-4">SOLVED</th>
                  <th className="pb-3">STREAK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {entries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center font-mono text-xs text-slate-400"
                    >
                      No active competitors registered yet.
                    </td>
                  </tr>
                ) : (
                  entries.map((entry, idx) => {
                    const isMe = currentUserId !== undefined && entry.id === currentUserId;
                    return (
                      <tr
                        key={entry.id}
                        className={
                          isMe ? "bg-cyan-400/[0.08]" : "hover:bg-white/[0.02]"
                        }
                      >
                        <td className="py-3 pr-3 font-mono text-xs text-cyan-400">
                          #{idx + 1}
                        </td>
                        <td className="py-3 pr-4 font-medium text-white">
                          <span>{entry.displayName}</span>
                          {entry.role === "ORGANIZER" && (
                            <span className="ml-2 rounded border border-cyan-400/25 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                              ORG
                            </span>
                          )}
                          {isMe && (
                            <span className="ml-2 font-mono text-[10px] text-cyan-300">
                              (YOU)
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs font-semibold text-cyan-300">
                          {entry.rating}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-200">
                          {entry.problemsSolved}
                        </td>
                        <td className="py-3 font-mono text-xs text-slate-300">
                          {entry.currentStreak}d
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
