"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  approveInviteRequestAction,
  publishProblemAction,
  toggleUserStatusAction,
  type PublishTestCaseInput,
} from "@/app/actions/admin";
import { logoutAction } from "@/app/actions/auth";
import {
  DEFAULT_STARTER_CPP,
  DEFAULT_STARTER_JAVA,
  DEFAULT_STARTER_PY,
} from "@/lib/languages";
import type {
  AllowedUser,
  InviteRequestRow,
  ProblemDifficulty,
  ProblemRow,
  SubmissionStatus,
} from "@/lib/supabase";

export interface ProblemWithCaseCount extends ProblemRow {
  total_cases: number;
  sample_cases: number;
}

export interface CoderTelemetryRow {
  id: string;
  display_name: string;
  email: string;
  role: string;
  status: string;
  rating: number;
  current_streak: number;
  accepted_problems: number;
  recent_status: SubmissionStatus | "NO_SUBMISSIONS";
  recent_submitted_at: string | null;
}

interface AdminDashboardProps {
  organizerName: string;
  organizerEmail: string;
  organizerId: string;
  initialRequests: InviteRequestRow[];
  initialUsers: AllowedUser[];
  initialProblems: ProblemWithCaseCount[];
  telemetryRows: CoderTelemetryRow[];
  todayDate: string;
  configError?: string;
}

type AdminTab = "access" | "publisher" | "telemetry";

function slugifyTitle(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function AdminDashboard({
  organizerName,
  organizerEmail,
  organizerId,
  initialRequests,
  initialUsers,
  initialProblems,
  telemetryRows,
  todayDate,
  configError,
}: AdminDashboardProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>("access");
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Tab 2: Problem Publisher state
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [difficulty, setDifficulty] = useState<ProblemDifficulty>("Medium");
  const [publishDate, setPublishDate] = useState(todayDate);
  const [statementMd, setStatementMd] = useState("");
  const [starterCodePy, setStarterCodePy] = useState(DEFAULT_STARTER_PY);
  const [starterCodeJava, setStarterCodeJava] = useState(DEFAULT_STARTER_JAVA);
  const [starterCodeCpp, setStarterCodeCpp] = useState(DEFAULT_STARTER_CPP);
  const [testCases, setTestCases] = useState<PublishTestCaseInput[]>([
    { input_data: "", expected_output: "", is_sample: true },
    { input_data: "", expected_output: "", is_sample: false },
  ]);

  const handleApprove = (requestId: string) => {
    setBanner(null);
    setPendingId(requestId);
    startTransition(async () => {
      const res = await approveInviteRequestAction(requestId);
      setPendingId(null);
      if (!res.ok) {
        setBanner({
          type: "error",
          text: res.error ?? "Failed to approve request.",
        });
        return;
      }
      setBanner({
        type: "success",
        text: `Approved ${res.email} — issued invite code ${res.inviteCode}`,
      });
      router.refresh();
    });
  };

  const handleToggleStatus = (user: AllowedUser) => {
    setBanner(null);
    setPendingId(user.id);
    const nextStatus = user.status === "ACTIVE" ? "REVOKED" : "ACTIVE";
    startTransition(async () => {
      const res = await toggleUserStatusAction(user.id, nextStatus);
      setPendingId(null);
      if (!res.ok) {
        setBanner({
          type: "error",
          text: res.error ?? "Failed to toggle user status.",
        });
        return;
      }
      setBanner({
        type: "success",
        text: `${user.display_name} (${user.email}) is now ${nextStatus}.`,
      });
      router.refresh();
    });
  };

  const handleAddTestCase = () => {
    setTestCases((prev) => [
      ...prev,
      { input_data: "", expected_output: "", is_sample: false },
    ]);
  };

  const handleRemoveTestCase = (index: number) => {
    setTestCases((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)
    );
  };

  const handleTestCaseChange = (
    index: number,
    patch: Partial<PublishTestCaseInput>
  ) => {
    setTestCases((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const handlePublishProblem = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBanner(null);
    setPendingId("publish-problem");

    startTransition(async () => {
      const res = await publishProblemAction({
        title,
        slug,
        difficulty,
        publish_date: publishDate,
        statement_md: statementMd,
        starter_code_py: starterCodePy,
        starter_code_java: starterCodeJava,
        starter_code_cpp: starterCodeCpp,
        test_cases: testCases,
      });
      setPendingId(null);

      if (!res.ok) {
        setBanner({
          type: "error",
          text: res.error ?? "Failed to publish problem.",
        });
        return;
      }

      setBanner({
        type: "success",
        text: `Published "${res.problem?.title}" for ${res.problem?.publish_date}.`,
      });
      setTitle("");
      setSlug("");
      setSlugTouched(false);
      setStatementMd("");
      setStarterCodePy(DEFAULT_STARTER_PY);
      setStarterCodeJava(DEFAULT_STARTER_JAVA);
      setStarterCodeCpp(DEFAULT_STARTER_CPP);
      setTestCases([
        { input_data: "", expected_output: "", is_sample: true },
        { input_data: "", expected_output: "", is_sample: false },
      ]);
      router.refresh();
    });
  };

  const handleExportCsv = () => {
    const headers = [
      "Display Name",
      "Email",
      "Role",
      "Status",
      "Rating",
      "Current Streak",
      "Accepted Problems",
      "Recent Submission Status",
      "Last Submitted At",
    ];

    const lines = [
      headers.map(escapeCsvField).join(","),
      ...telemetryRows.map((row) =>
        [
          row.display_name,
          row.email,
          row.role,
          row.status,
          row.rating,
          row.current_streak,
          row.accepted_problems,
          row.recent_status,
          row.recent_submitted_at ?? "",
        ]
          .map(escapeCsvField)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `code-slv-arena-telemetry-${todayDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100">
      {/* Top Frosted-Glass Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-white/[0.04] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-semibold tracking-[0.2em] text-slate-100 sm:text-base">
              CODE // <span className="text-cyan-400">SLV</span>
              <span className="text-slate-400"> • ORGANIZER</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-xs text-slate-400 md:inline">
              {organizerName} ({organizerEmail})
            </span>
            <Link
              href="/arena"
              className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 font-mono text-xs text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
            >
              Arena View
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="cursor-pointer rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 font-mono text-xs text-slate-200 transition hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-200"
              >
                Logout
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        {configError && (
          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 font-mono text-xs text-amber-200">
            {configError}
          </div>
        )}

        {banner && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 font-mono text-xs ${
              banner.type === "success"
                ? "border-cyan-400/35 bg-cyan-400/10 text-cyan-200"
                : "border-rose-400/35 bg-rose-500/10 text-rose-200"
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-1.5 backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setActiveTab("access")}
            className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-medium transition sm:text-sm ${
              activeTab === "access"
                ? "bg-cyan-400 font-semibold text-[#07090E]"
                : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            User Management
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("publisher")}
            className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-medium transition sm:text-sm ${
              activeTab === "publisher"
                ? "bg-cyan-400 font-semibold text-[#07090E]"
                : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            Daily Problem Publisher
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("telemetry")}
            className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-medium transition sm:text-sm ${
              activeTab === "telemetry"
                ? "bg-cyan-400 font-semibold text-[#07090E]"
                : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            Competitor Telemetry
          </button>
        </div>

        {/* TAB 1: USER MANAGEMENT & ACCESS */}
        {activeTab === "access" && (
          <div className="space-y-6">
            {/* Global Competitors & User Management */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl backdrop-blur-xl">
              <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    Global Competitors &amp; Access Control
                  </h2>
                  <p className="text-xs text-slate-400">
                    All registered competitors, live Elo ratings, solved counts,
                    and instant 1-click ACTIVE / REVOKED moderation toggles.
                  </p>
                </div>
                <span className="rounded-full border border-white/10 bg-black/30 px-3 py-1 font-mono text-xs text-slate-300">
                  {initialUsers.length} REGISTERED
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 font-mono text-[11px] tracking-wider text-slate-400">
                      <th className="pb-3 pr-4">NAME</th>
                      <th className="pb-3 pr-4">EMAIL</th>
                      <th className="pb-3 pr-4">ACCESS KEY</th>
                      <th className="pb-3 pr-4">ROLE</th>
                      <th className="pb-3 pr-4">RATING</th>
                      <th className="pb-3 pr-4">SOLVED</th>
                      <th className="pb-3 pr-4">STATUS</th>
                      <th className="pb-3 text-right">ACCESS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {initialUsers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-8 text-center font-mono text-xs text-slate-400"
                        >
                          No registered competitors yet.
                        </td>
                      </tr>
                    ) : (
                      initialUsers.map((user) => {
                        const isSelf = user.id === organizerId;
                        const isActive = user.status === "ACTIVE";
                        return (
                          <tr key={user.id} className="align-middle">
                            <td className="py-3.5 pr-4 font-medium text-white">
                              {user.display_name}
                            </td>
                            <td className="py-3.5 pr-4 font-mono text-xs text-slate-300">
                              {user.email}
                            </td>
                            <td className="py-3.5 pr-4">
                              <span className="rounded-lg border border-cyan-400/25 bg-black/40 px-2.5 py-1 font-mono text-xs text-cyan-300">
                                {user.invite_code}
                              </span>
                            </td>
                            <td className="py-3.5 pr-4 font-mono text-xs text-slate-300">
                              {user.role}
                            </td>
                            <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-cyan-300">
                              {user.rating ?? 1200}
                            </td>
                            <td className="py-3.5 pr-4 font-mono text-xs text-slate-200">
                              {user.problems_solved ?? 0}
                            </td>
                            <td className="py-3.5 pr-4">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-[11px] ${
                                  isActive
                                    ? "border border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                                    : "border border-rose-400/30 bg-rose-500/10 text-rose-300"
                                }`}
                              >
                                {user.status}
                              </span>
                            </td>
                            <td className="py-3.5 text-right">
                              <button
                                type="button"
                                disabled={
                                  isSelf ||
                                  (isPending && pendingId === user.id)
                                }
                                onClick={() => handleToggleStatus(user)}
                                className={`cursor-pointer rounded-xl border px-3 py-1.5 font-mono text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                  isActive
                                    ? "border-rose-400/35 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
                                    : "border-cyan-400/35 bg-cyan-400/10 text-cyan-200 hover:bg-cyan-400/20"
                                }`}
                              >
                                {isSelf
                                  ? "Current Session"
                                  : isActive
                                    ? "Set REVOKED"
                                    : "Set ACTIVE"}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Legacy Invite Requests Queue (if any exist) */}
            {initialRequests.length > 0 && (
              <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl backdrop-blur-xl">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-white">
                      Legacy Invite Requests
                    </h2>
                    <p className="text-xs text-slate-400">
                      Approve pending applicants to issue a{" "}
                      <code className="text-cyan-400">SLV-XXXX</code> key.
                    </p>
                  </div>
                  <span className="rounded-full border border-white/10 bg-black/30 px-3 py-1 font-mono text-xs text-slate-300">
                    {initialRequests.length} TOTAL
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/10 font-mono text-[11px] tracking-wider text-slate-400">
                        <th className="pb-3 pr-4">APPLICANT</th>
                        <th className="pb-3 pr-4">EMAIL</th>
                        <th className="pb-3 pr-4">CODING GOAL</th>
                        <th className="pb-3 pr-4">STATUS</th>
                        <th className="pb-3 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {initialRequests.map((req) => (
                        <tr key={req.id} className="align-middle">
                          <td className="py-3.5 pr-4 font-medium text-white">
                            {req.name}
                          </td>
                          <td className="py-3.5 pr-4 font-mono text-xs text-slate-300">
                            {req.email}
                          </td>
                          <td className="py-3.5 pr-4 text-xs text-slate-300">
                            {req.coding_goal || "—"}
                          </td>
                          <td className="py-3.5 pr-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-[11px] ${
                                req.status === "APPROVED"
                                  ? "border border-cyan-400/30 bg-cyan-400/10 text-cyan-300"
                                  : req.status === "REJECTED"
                                    ? "border border-rose-400/30 bg-rose-500/10 text-rose-300"
                                    : "border border-amber-400/30 bg-amber-500/10 text-amber-200"
                              }`}
                            >
                              {req.status}
                            </span>
                          </td>
                          <td className="py-3.5 text-right">
                            {req.status === "PENDING" ? (
                              <button
                                type="button"
                                disabled={isPending && pendingId === req.id}
                                onClick={() => handleApprove(req.id)}
                                className="cursor-pointer rounded-xl bg-cyan-400 px-3.5 py-1.5 font-mono text-xs font-semibold text-[#07090E] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {isPending && pendingId === req.id
                                  ? "Generating..."
                                  : "Approve & Generate Code"}
                              </button>
                            ) : (
                              <span className="font-mono text-xs text-slate-500">
                                Processed
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: DAILY PROBLEM PUBLISHER */}
        {activeTab === "publisher" && (
          <div className="grid gap-6 lg:grid-cols-5">
            <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl backdrop-blur-xl lg:col-span-3">
              <h2 className="text-lg font-semibold text-white">
                Publish Daily Challenge
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Create the problem statement, multi-language starter templates
                (Python, Java, C++), and sample + hidden test cases.
              </p>

              <form onSubmit={handlePublishProblem} className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="prob-title"
                      className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                    >
                      TITLE
                    </label>
                    <input
                      id="prob-title"
                      type="text"
                      required
                      value={title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTitle(val);
                        if (!slugTouched) setSlug(slugifyTitle(val));
                      }}
                      placeholder="Shortest Path with Bitmask Keys"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400/60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prob-slug"
                      className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                    >
                      SLUG
                    </label>
                    <input
                      id="prob-slug"
                      type="text"
                      required
                      value={slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setSlug(e.target.value);
                      }}
                      placeholder="shortest-path-bitmask-keys"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 font-mono text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400/60"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="prob-difficulty"
                      className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                    >
                      DIFFICULTY
                    </label>
                    <select
                      id="prob-difficulty"
                      value={difficulty}
                      onChange={(e) =>
                        setDifficulty(e.target.value as ProblemDifficulty)
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400/60"
                    >
                      <option value="Easy">Easy (+10 ELO)</option>
                      <option value="Medium">Medium (+25 ELO)</option>
                      <option value="Hard">Hard (+50 ELO)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="prob-date"
                      className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                    >
                      PUBLISH DATE
                    </label>
                    <input
                      id="prob-date"
                      type="date"
                      required
                      value={publishDate}
                      onChange={(e) => setPublishDate(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-cyan-400/60"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="prob-statement"
                    className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                  >
                    STATEMENT (MARKDOWN)
                  </label>
                  <textarea
                    id="prob-statement"
                    required
                    rows={5}
                    value={statementMd}
                    onChange={(e) => setStatementMd(e.target.value)}
                    placeholder="Given an N x M grid with locks and keys..."
                    className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400/60"
                  />
                </div>

                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="prob-starter-py"
                      className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                    >
                      STARTER CODE (PYTHON)
                    </label>
                    <textarea
                      id="prob-starter-py"
                      required
                      rows={4}
                      value={starterCodePy}
                      onChange={(e) => setStarterCodePy(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 font-mono text-xs text-cyan-100 outline-none focus:border-cyan-400/60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prob-starter-java"
                      className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                    >
                      STARTER CODE (JAVA)
                    </label>
                    <textarea
                      id="prob-starter-java"
                      required
                      rows={4}
                      value={starterCodeJava}
                      onChange={(e) => setStarterCodeJava(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 font-mono text-xs text-cyan-100 outline-none focus:border-cyan-400/60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prob-starter-cpp"
                      className="mb-1.5 block font-mono text-[11px] tracking-wider text-slate-300"
                    >
                      STARTER CODE (C++)
                    </label>
                    <textarea
                      id="prob-starter-cpp"
                      required
                      rows={4}
                      value={starterCodeCpp}
                      onChange={(e) => setStarterCodeCpp(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 font-mono text-xs text-cyan-100 outline-none focus:border-cyan-400/60"
                    />
                  </div>
                </div>

                {/* Dynamic Test Cases */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] tracking-wider text-cyan-400">
                      TEST CASES ({testCases.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddTestCase}
                      className="cursor-pointer rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-1 font-mono text-xs text-cyan-300 transition hover:bg-cyan-400/20"
                    >
                      + Add Test Case
                    </button>
                  </div>

                  {testCases.map((tc, idx) => (
                    <div
                      key={idx}
                      className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-slate-300">
                          Case #{idx + 1}
                        </span>
                        <div className="flex items-center gap-4">
                          <label className="flex cursor-pointer items-center gap-2 font-mono text-xs text-slate-300">
                            <input
                              type="checkbox"
                              checked={tc.is_sample}
                              onChange={(e) =>
                                handleTestCaseChange(idx, {
                                  is_sample: e.target.checked,
                                })
                              }
                              className="accent-cyan-400"
                            />
                            Sample (Public)
                          </label>
                          {testCases.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveTestCase(idx)}
                              className="cursor-pointer font-mono text-xs text-rose-300 hover:text-rose-200"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <textarea
                          rows={2}
                          value={tc.input_data}
                          onChange={(e) =>
                            handleTestCaseChange(idx, {
                              input_data: e.target.value,
                            })
                          }
                          placeholder="stdin input..."
                          className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-400/60"
                        />
                        <textarea
                          rows={2}
                          value={tc.expected_output}
                          onChange={(e) =>
                            handleTestCaseChange(idx, {
                              expected_output: e.target.value,
                            })
                          }
                          placeholder="expected stdout..."
                          className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-400/60"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={isPending && pendingId === "publish-problem"}
                  className="w-full cursor-pointer rounded-xl bg-cyan-400 px-4 py-3 text-sm font-semibold text-[#07090E] shadow-[0_0_20px_rgba(34,211,238,0.28)] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isPending && pendingId === "publish-problem"
                    ? "Publishing Problem..."
                    : "Publish Daily Problem"}
                </button>
              </form>
            </section>

            {/* Scheduled & Published Problems List */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl backdrop-blur-xl lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">
                  Scheduled Drops
                </h2>
                <span className="rounded-full border border-white/10 bg-black/30 px-3 py-1 font-mono text-xs text-slate-300">
                  {initialProblems.length} PROBLEMS
                </span>
              </div>

              <div className="space-y-3">
                {initialProblems.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-black/25 p-6 text-center font-mono text-xs text-slate-400">
                    No problems published yet.
                  </div>
                ) : (
                  initialProblems.map((prob) => (
                    <div
                      key={prob.id}
                      className="rounded-xl border border-white/10 bg-black/30 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-mono text-[11px] text-cyan-400">
                            {prob.publish_date}
                          </div>
                          <h3 className="mt-1 font-medium text-white">
                            {prob.title}
                          </h3>
                          <div className="mt-1 font-mono text-xs text-slate-400">
                            /{prob.slug}
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] ${
                            prob.difficulty === "Easy"
                              ? "border border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                              : prob.difficulty === "Medium"
                                ? "border border-amber-400/30 bg-amber-500/10 text-amber-200"
                                : "border border-rose-400/30 bg-rose-500/10 text-rose-300"
                          }`}
                        >
                          {prob.difficulty}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center gap-3 font-mono text-[11px] text-slate-400">
                        <span>{prob.total_cases} total cases</span>
                        <span>•</span>
                        <span>{prob.sample_cases} sample</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: COMPETITOR TELEMETRY */}
        {activeTab === "telemetry" && (
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl backdrop-blur-xl">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Competitor Telemetry
                </h2>
                <p className="text-xs text-slate-400">
                  Live Elo ratings, streaks, accepted solves, and latest
                  submission verdicts across registered competitors.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="cursor-pointer rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 font-mono text-xs font-medium text-cyan-300 transition hover:bg-cyan-400/20 hover:text-cyan-100"
              >
                Export CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 font-mono text-[11px] tracking-wider text-slate-400">
                    <th className="pb-3 pr-4">CODER</th>
                    <th className="pb-3 pr-4">EMAIL</th>
                    <th className="pb-3 pr-4">RATING</th>
                    <th className="pb-3 pr-4">CURRENT STREAK</th>
                    <th className="pb-3 pr-4">ACCEPTED PROBLEMS</th>
                    <th className="pb-3">RECENT SUBMISSION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {telemetryRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-8 text-center font-mono text-xs text-slate-400"
                      >
                        No competitor telemetry recorded yet.
                      </td>
                    </tr>
                  ) : (
                    telemetryRows.map((row) => (
                      <tr key={row.id} className="align-middle">
                        <td className="py-3.5 pr-4 font-medium text-white">
                          {row.display_name}
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs text-slate-300">
                          {row.email}
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-cyan-300">
                          {row.rating}
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs text-cyan-300">
                          {row.current_streak} days
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs text-white">
                          {row.accepted_problems}
                        </td>
                        <td className="py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-[11px] ${
                              row.recent_status === "ACCEPTED"
                                ? "border border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                                : row.recent_status === "NO_SUBMISSIONS"
                                  ? "border border-white/10 bg-white/[0.04] text-slate-400"
                                  : "border border-amber-400/30 bg-amber-500/10 text-amber-200"
                            }`}
                          >
                            {row.recent_status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
