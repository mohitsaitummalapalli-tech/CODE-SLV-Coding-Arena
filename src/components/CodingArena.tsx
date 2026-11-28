"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import Editor from "@monaco-editor/react";
import {
  runSampleTests,
  submitSolution,
  type SampleCaseResult,
} from "@/app/actions/arena";
import { logoutAction } from "@/app/actions/auth";
import { formatProblemMath } from "@/lib/math";
import LeaderboardModal from "@/components/LeaderboardModal";
import {
  DEFAULT_STARTER_CPP,
  DEFAULT_STARTER_JAVA,
  DEFAULT_STARTER_PY,
  LANGUAGE_CONFIGS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/languages";
import type {
  GlobalLeaderboardEntry,
  ProblemDifficulty,
  ProblemRow,
  SubmissionStatus,
  TestCaseRow,
  UserRole,
} from "@/lib/supabase";

export interface ArenaProblem extends ProblemRow {
  sampleCases: TestCaseRow[];
}

interface CodingArenaProps {
  user: {
    id: string;
    email: string;
    displayName: string;
    role: UserRole;
    currentStreak: number;
    rating: number;
    problemsSolved: number;
  };
  problems: ArenaProblem[];
  initialProblemId: string;
  initialSolvedIds: string[];
  leaderboard: GlobalLeaderboardEntry[];
}

interface ConsoleState {
  mode: "idle" | "sample" | "submit";
  verdict?: SubmissionStatus | "SAMPLE_PASS" | "SAMPLE_FAIL";
  passedCount?: number;
  totalCount?: number;
  hiddenPassedCount?: number;
  hiddenTotalCount?: number;
  averageRuntimeMs?: number;
  streakIncremented?: boolean;
  ratingDelta?: number;
  error?: string;
  sampleResults: SampleCaseResult[];
}

function getStarterCode(
  problem: ArenaProblem,
  language: SupportedLanguage
): string {
  switch (language) {
    case "python":
      return problem.starter_code_py || DEFAULT_STARTER_PY;
    case "java":
      return problem.starter_code_java || DEFAULT_STARTER_JAVA;
    case "cpp":
      return problem.starter_code_cpp || DEFAULT_STARTER_CPP;
  }
}

function editorKey(problemId: string, language: SupportedLanguage): string {
  return `${problemId}:${language}`;
}

function difficultyBadgeClass(difficulty: ProblemDifficulty): string {
  switch (difficulty) {
    case "Easy":
      return "border-emerald-400/30 bg-emerald-500/10 text-emerald-300";
    case "Medium":
      return "border-amber-400/30 bg-amber-500/10 text-amber-200";
    case "Hard":
      return "border-rose-400/30 bg-rose-500/10 text-rose-300";
  }
}

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[12px] text-cyan-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function StatementRenderer({ markdown }: { markdown: string }) {
  const blocks = useMemo(() => {
    const lines = markdown.replace(/\r\n/g, "\n").split("\n");
    const out: Array<
      | { type: "heading"; level: number; text: string }
      | { type: "code"; content: string }
      | { type: "list"; items: string[] }
      | { type: "paragraph"; text: string }
    > = [];

    let i = 0;
    while (i < lines.length) {
      const line = lines[i];

      if (line.trim().startsWith("```")) {
        const codeLines: string[] = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          codeLines.push(lines[i]);
          i += 1;
        }
        out.push({ type: "code", content: codeLines.join("\n") });
        i += 1;
        continue;
      }

      const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        out.push({
          type: "heading",
          level: headingMatch[1].length,
          text: headingMatch[2],
        });
        i += 1;
        continue;
      }

      if (/^[-*]\s+/.test(line.trim())) {
        const items: string[] = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
          i += 1;
        }
        out.push({ type: "list", items: items.map(item => formatProblemMath(item)) });
        continue;
      }

      if (line.trim() === "") {
        i += 1;
        continue;
      }

      const paraLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== "" &&
        !lines[i].trim().startsWith("```") &&
        !/^(#{1,3})\s+/.test(lines[i]) &&
        !/^[-*]\s+/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i]);
        i += 1;
      }
      out.push({ type: "paragraph", text: formatProblemMath(paraLines.join(" ")) });
    }

    return out;
  }, [markdown]);

  return (
    <div className="space-y-3.5 text-sm leading-relaxed text-slate-300">
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          const isConstraints = /constraint/i.test(block.text);
          return (
            <h3
              key={idx}
              className={`pt-2 font-mono text-xs font-semibold tracking-wider uppercase ${
                isConstraints ? "text-cyan-400" : "text-slate-200"
              }`}
            >
              {block.text}
            </h3>
          );
        }
        if (block.type === "code") {
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-xl border border-white/10 bg-black/45 p-3 font-mono text-xs text-cyan-100"
            >
              <code>{block.content}</code>
            </pre>
          );
        }
        if (block.type === "list") {
          return (
            <ul
              key={idx}
              className="space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-3.5 text-xs text-slate-200"
            >
              {block.items.map((item, j) => (
                <li key={j} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                  <span>{renderInlineFormatting(formatProblemMath(item))}</span>
                </li>
              ))}
            </ul>
          );
        }
        return <p key={idx}>{renderInlineFormatting(block.text)}</p>;
      })}
    </div>
  );
}

export default function CodingArena({
  user,
  problems,
  initialProblemId,
  initialSolvedIds,
  leaderboard,
}: CodingArenaProps) {
  const [selectedProblemId, setSelectedProblemId] = useState(initialProblemId);
  const [selectedLanguage, setSelectedLanguage] =
    useState<SupportedLanguage>("python");
  const [codeByProblemAndLang, setCodeByProblemAndLang] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    for (const p of problems) {
      for (const lang of SUPPORTED_LANGUAGES) {
        map[editorKey(p.id, lang.id)] = getStarterCode(p, lang.id);
      }
    }
    return map;
  });

  const [streak, setStreak] = useState(user.currentStreak);
  const [rating, setRating] = useState(user.rating);
  const [problemsSolved, setProblemsSolved] = useState(user.problemsSolved);
  const [solvedIds, setSolvedIds] = useState<string[]>(initialSolvedIds);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [consoleState, setConsoleState] = useState<ConsoleState>({
    mode: "idle",
    sampleResults: [],
  });
  const [runningAction, setRunningAction] = useState<
    "sample" | "submit" | null
  >(null);
  const [isPending, startTransition] = useTransition();

  const activeProblem = useMemo(
    () => problems.find((p) => p.id === selectedProblemId) ?? problems[0],
    [problems, selectedProblemId]
  );

  const langConfig = LANGUAGE_CONFIGS[selectedLanguage];
  const currentEditorKey = editorKey(activeProblem.id, selectedLanguage);
  const activeCode =
    codeByProblemAndLang[currentEditorKey] ??
    getStarterCode(activeProblem, selectedLanguage);
  const isSolved = solvedIds.includes(activeProblem.id);

  const handleProblemSwitch = (nextId: string) => {
    setSelectedProblemId(nextId);
    setConsoleState({ mode: "idle", sampleResults: [] });
  };

  const handleLanguageSwitch = (nextLang: SupportedLanguage) => {
    setSelectedLanguage(nextLang);
    setConsoleState({ mode: "idle", sampleResults: [] });
  };

  const handleResetStarter = () => {
    setCodeByProblemAndLang((prev) => ({
      ...prev,
      [currentEditorKey]: getStarterCode(activeProblem, selectedLanguage),
    }));
  };

  const handleRunSample = () => {
    setRunningAction("sample");
    startTransition(async () => {
      const res = await runSampleTests(
        activeProblem.id,
        selectedLanguage,
        activeCode
      );
      setRunningAction(null);
      if (!res.ok) {
        setConsoleState({
          mode: "sample",
          error: res.error ?? "Failed to run sample tests.",
          sampleResults: [],
        });
        return;
      }
      const passedCount = res.results.filter((r) => r.passed).length;
      const totalCount = res.results.length;
      const avgMs =
        totalCount > 0
          ? Math.round(
              res.results.reduce((acc, r) => acc + r.runtimeMs, 0) / totalCount
            )
          : 0;

      setConsoleState({
        mode: "sample",
        verdict: passedCount === totalCount ? "SAMPLE_PASS" : "SAMPLE_FAIL",
        passedCount,
        totalCount,
        averageRuntimeMs: avgMs,
        sampleResults: res.results,
      });
    });
  };

  const handleSubmitSolution = () => {
    setRunningAction("submit");
    startTransition(async () => {
      const res = await submitSolution(
        activeProblem.id,
        selectedLanguage,
        activeCode
      );
      setRunningAction(null);

      if (!res.ok) {
        setConsoleState({
          mode: "submit",
          error: res.error ?? "Submission failed.",
          sampleResults: [],
        });
        return;
      }

      if (typeof res.newStreak === "number") {
        setStreak(res.newStreak);
      }
      if (typeof res.newRating === "number") {
        setRating(res.newRating);
      }
      if (typeof res.newProblemsSolved === "number") {
        setProblemsSolved(res.newProblemsSolved);
      }
      if (res.status === "ACCEPTED" && !solvedIds.includes(activeProblem.id)) {
        setSolvedIds((prev) => [...prev, activeProblem.id]);
      }

      setConsoleState({
        mode: "submit",
        verdict: res.status,
        passedCount: res.passedCount,
        totalCount: res.totalCount,
        hiddenPassedCount: res.hiddenPassedCount,
        hiddenTotalCount: res.hiddenTotalCount,
        averageRuntimeMs: res.averageRuntimeMs,
        streakIncremented: res.streakIncremented,
        ratingDelta: res.ratingDelta,
        sampleResults: res.sampleResults ?? [],
      });
    });
  };

  const liveLeaderboard = useMemo(() => {
    return [...leaderboard]
      .map((entry) => {
        if (entry.id !== user.id) return entry;
        return {
          ...entry,
          rating: Math.max(entry.rating, rating),
          problemsSolved: Math.max(entry.problemsSolved, problemsSolved),
          currentStreak: Math.max(entry.currentStreak, streak),
        };
      })
      .sort((a, b) => {
        if (b.rating !== a.rating) {
          return b.rating - a.rating;
        }
        if (b.problemsSolved !== a.problemsSolved) {
          return b.problemsSolved - a.problemsSolved;
        }
        return b.currentStreak - a.currentStreak;
      });
  }, [leaderboard, user.id, rating, problemsSolved, streak]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#07090E] text-slate-100">
      {/* Top Frosted-Glass Workspace Bar */}
      <header className="shrink-0 border-b border-white/10 bg-white/[0.04] backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-sm font-semibold tracking-[0.2em] text-slate-100">
              CODE // <span className="text-cyan-400">SLV</span>
            </span>

            <span className="hidden h-4 w-px bg-white/15 sm:inline-block" />

            <div className="flex items-center gap-2">
              <h1 className="max-w-[220px] truncate text-sm font-semibold text-white sm:max-w-xs">
                {activeProblem.title}
              </h1>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${difficultyBadgeClass(
                  activeProblem.difficulty
                )}`}
              >
                {activeProblem.difficulty}
              </span>
              {isSolved && (
                <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                  SOLVED
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Problem Archive Selector */}
            <select
              aria-label="Select Problem"
              value={activeProblem.id}
              onChange={(e) => handleProblemSwitch(e.target.value)}
              className="max-w-[210px] cursor-pointer rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-xs text-slate-200 outline-none focus:border-cyan-400/60"
            >
              {problems.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.publish_date} — {p.title}
                </option>
              ))}
            </select>

            {/* Live Rating Pill */}
            <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 font-mono text-xs text-slate-100">
              <span className="text-cyan-400">ELO</span>
              <span>{rating}</span>
            </div>

            {/* Live Streak Pill */}
            <div className="flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 font-mono text-xs text-cyan-300">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
              <span>{streak}D STREAK</span>
            </div>

            <button
              type="button"
              onClick={() => setLeaderboardOpen(true)}
              className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-xs text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
            >
              Leaderboard
            </button>

            {user.role === "ORGANIZER" && (
              <Link
                href="/admin"
                className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-cyan-400/50 hover:text-white"
              >
                Admin
              </Link>
            )}

            <form action={logoutAction}>
              <button
                type="submit"
                className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-200"
              >
                Logout
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Main Split-Screen Workspace */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 lg:flex-row">
        {/* Left Pane (42% on desktop): Problem Statement & Sample Cases */}
        <section className="flex min-h-[260px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl lg:w-[42%]">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
            <span className="font-mono text-[11px] tracking-[0.18em] text-cyan-400">
              PROBLEM BRIEF • {activeProblem.publish_date}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              /{activeProblem.slug}
            </span>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-white">
                {activeProblem.title}
              </h2>
              <div className="mt-4">
                <StatementRenderer markdown={activeProblem.statement_md} />
              </div>
            </div>

            {/* Sample Test Cases */}
            <div className="space-y-3 border-t border-white/10 pt-5">
              <div className="font-mono text-[11px] tracking-[0.18em] text-cyan-400">
                SAMPLE TEST CASES ({activeProblem.sampleCases.length})
              </div>

              {activeProblem.sampleCases.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-black/30 p-4 font-mono text-xs text-slate-400">
                  No public sample cases attached to this problem.
                </div>
              ) : (
                activeProblem.sampleCases.map((tc, index) => (
                  <div
                    key={tc.id}
                    className="space-y-2.5 rounded-xl border border-white/10 bg-black/35 p-4"
                  >
                    <div className="font-mono text-xs font-medium text-slate-200">
                      Sample #{index + 1}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="mb-1 font-mono text-[10px] tracking-wider text-slate-400">
                          INPUT
                        </div>
                        <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/50 p-2.5 font-mono text-xs text-slate-200">
                          {tc.input_data || "(empty)"}
                        </pre>
                      </div>
                      <div>
                        <div className="mb-1 font-mono text-[10px] tracking-wider text-slate-400">
                          EXPECTED OUTPUT
                        </div>
                        <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/50 p-2.5 font-mono text-xs text-cyan-200">
                          {tc.expected_output}
                        </pre>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Right Pane (58% on desktop): Multi-Language Monaco Editor + Execution Console */}
        <section className="flex min-h-0 flex-1 flex-col gap-3 lg:w-[58%]">
          {/* Top: Monaco Multi-Language Editor */}
          <div className="flex min-h-[260px] flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-cyan-400" />
                  <span className="font-mono text-xs text-slate-200">
                    {langConfig.fileName} • {langConfig.label}
                  </span>
                </div>

                <select
                  aria-label="Select Language"
                  value={selectedLanguage}
                  onChange={(e) =>
                    handleLanguageSwitch(e.target.value as SupportedLanguage)
                  }
                  className="cursor-pointer rounded-lg border border-white/15 bg-[#0B0F17] px-2.5 py-1 font-mono text-xs text-cyan-200 outline-none focus:border-cyan-400/60"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.id}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleResetStarter}
                className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
              >
                Reset Starter Code
              </button>
            </div>

            <div className="min-h-0 flex-1 bg-[#1e1e1e]">
              <Editor
                height="100%"
                language={langConfig.monacoLanguage}
                theme="vs-dark"
                value={activeCode}
                onChange={(val) =>
                  setCodeByProblemAndLang((prev) => ({
                    ...prev,
                    [currentEditorKey]: val ?? "",
                  }))
                }
                loading={
                  <div className="flex h-full items-center justify-center bg-[#07090E] font-mono text-xs text-slate-400">
                    Initializing {langConfig.label} Editor...
                  </div>
                }
                options={{
                  fontSize: 14,
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  padding: { top: 14, bottom: 14 },
                  automaticLayout: true,
                  tabSize: 4,
                }}
              />
            </div>
          </div>

          {/* Bottom Drawer: Run / Submit + Telemetry Console */}
          <div className="flex h-[250px] shrink-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl lg:h-[270px]">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-[11px] tracking-[0.16em] text-slate-400">
                  EXECUTION CONSOLE
                </span>

                {consoleState.verdict && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                      consoleState.verdict === "ACCEPTED" ||
                      consoleState.verdict === "SAMPLE_PASS"
                        ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                        : "border-rose-400/35 bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {consoleState.verdict === "SAMPLE_PASS"
                      ? "SAMPLES PASSED"
                      : consoleState.verdict === "SAMPLE_FAIL"
                        ? "SAMPLES FAILED"
                        : consoleState.verdict}
                  </span>
                )}

                {typeof consoleState.passedCount === "number" && (
                  <span className="font-mono text-xs text-slate-300">
                    {consoleState.passedCount}/{consoleState.totalCount} passed
                  </span>
                )}

                {typeof consoleState.hiddenTotalCount === "number" &&
                  consoleState.hiddenTotalCount > 0 && (
                    <span className="rounded-lg border border-white/10 bg-black/35 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                      Hidden: {consoleState.hiddenPassedCount}/
                      {consoleState.hiddenTotalCount}
                    </span>
                  )}

                {typeof consoleState.averageRuntimeMs === "number" && (
                  <span className="font-mono text-xs text-slate-400">
                    {consoleState.averageRuntimeMs} ms avg
                  </span>
                )}

                {consoleState.streakIncremented && (
                  <span className="rounded-full border border-cyan-400/40 bg-cyan-400/15 px-2.5 py-0.5 font-mono text-[11px] text-cyan-200">
                    +1 STREAK
                  </span>
                )}

                {typeof consoleState.ratingDelta === "number" &&
                  consoleState.ratingDelta > 0 && (
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] text-emerald-200">
                      +{consoleState.ratingDelta} RATING
                    </span>
                  )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleRunSample}
                  className="cursor-pointer rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-1.5 font-mono text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPending && runningAction === "sample"
                    ? "Running..."
                    : "Run Sample"}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleSubmitSolution}
                  className="cursor-pointer rounded-xl bg-cyan-400 px-4 py-1.5 font-mono text-xs font-semibold text-[#07090E] shadow-[0_0_16px_rgba(34,211,238,0.28)] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPending && runningAction === "submit"
                    ? "Judging..."
                    : "Submit Solution"}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {consoleState.mode === "idle" ? (
                <div className="flex h-full items-center justify-center font-mono text-xs text-slate-400">
                  Run Sample to verify public cases, or Submit Solution to grade
                  against hidden suites.
                </div>
              ) : consoleState.error ? (
                <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 font-mono text-xs text-rose-200">
                  {consoleState.error}
                </div>
              ) : (
                <div className="space-y-3">
                  {consoleState.sampleResults.map((res) => (
                    <div
                      key={res.caseNumber}
                      className="rounded-xl border border-white/10 bg-black/35 p-3"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-medium text-slate-200">
                            Sample #{res.caseNumber}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              res.passed
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {res.passed ? "PASS" : "FAIL"}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">
                          {res.runtimeMs} ms
                        </span>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-3">
                        <div>
                          <div className="mb-0.5 font-mono text-[10px] text-slate-500">
                            STDIN
                          </div>
                          <pre className="overflow-x-auto rounded bg-black/50 p-2 font-mono text-[11px] text-slate-300">
                            {res.input || "(empty)"}
                          </pre>
                        </div>
                        <div>
                          <div className="mb-0.5 font-mono text-[10px] text-slate-500">
                            EXPECTED
                          </div>
                          <pre className="overflow-x-auto rounded bg-black/50 p-2 font-mono text-[11px] text-cyan-200">
                            {res.expected}
                          </pre>
                        </div>
                        <div>
                          <div className="mb-0.5 font-mono text-[10px] text-slate-500">
                            STDOUT
                          </div>
                          <pre className="overflow-x-auto rounded bg-black/50 p-2 font-mono text-[11px] text-slate-200">
                            {res.actual || "(empty)"}
                          </pre>
                        </div>
                      </div>

                      {res.stderr && (
                        <div className="mt-2">
                          <div className="mb-0.5 font-mono text-[10px] text-rose-400">
                            STDERR
                          </div>
                          <pre className="overflow-x-auto rounded border border-rose-400/20 bg-rose-950/30 p-2 font-mono text-[11px] text-rose-200">
                            {res.stderr}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      <LeaderboardModal
        isOpen={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        entries={liveLeaderboard}
        currentUserId={user.id}
        title="Global Leaderboard"
        subtitle="LIVE STANDINGS • ELO RATING"
      />
    </div>
  );
}
