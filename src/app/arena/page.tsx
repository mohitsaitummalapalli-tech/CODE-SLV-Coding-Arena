import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import CodingArena, { type ArenaProblem } from "@/components/CodingArena";
import { logoutAction } from "@/app/actions/auth";
import {
  getSupabaseAdmin,
  parseSessionCookie,
  SESSION_COOKIE_NAME,
  type AllowedUser,
  type GlobalLeaderboardEntry,
  type ProblemRow,
  type SubmissionRow,
  type TestCaseRow,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function ArenaPage() {
  const cookieStore = await cookies();
  const session = parseSessionCookie(
    cookieStore.get(SESSION_COOKIE_NAME)?.value
  );

  if (!session) {
    redirect("/");
  }

  const todayDate = new Date().toISOString().slice(0, 10);

  let displayName = session.display_name;
  let currentStreak = 0;
  let rating = 1200;
  let problemsSolved = 0;
  let problems: ArenaProblem[] = [];
  let initialProblemId = "";
  let initialSolvedIds: string[] = [];
  let leaderboard: GlobalLeaderboardEntry[] = [];
  let configError: string | undefined;
  let shouldRedirectHome = false;

  try {
    const supabase = getSupabaseAdmin();

    const [
      userRes,
      problemsRes,
      sampleCasesRes,
      activeUsersRes,
      userAcceptedSubsRes,
    ] = await Promise.all([
      supabase
        .from("allowed_users")
        .select(
          "id, display_name, current_streak, rating, problems_solved, status"
        )
        .eq("id", session.id)
        .maybeSingle<
          Pick<
            AllowedUser,
            | "id"
            | "display_name"
            | "current_streak"
            | "rating"
            | "problems_solved"
            | "status"
          >
        >(),
      supabase
        .from("problems")
        .select(
          "id, slug, title, difficulty, statement_md, starter_code_py, starter_code_java, starter_code_cpp, publish_date, created_at"
        )
        .order("publish_date", { ascending: false }),
      supabase
        .from("test_cases")
        .select("id, problem_id, input_data, expected_output, is_sample")
        .eq("is_sample", true)
        .order("id", { ascending: true }),
      supabase
        .from("allowed_users")
        .select(
          "id, display_name, role, status, current_streak, rating, problems_solved"
        )
        .eq("status", "ACTIVE")
        .order("rating", { ascending: false })
        .order("problems_solved", { ascending: false })
        .order("current_streak", { ascending: false }),
      supabase
        .from("submissions")
        .select("problem_id")
        .eq("user_id", session.id)
        .eq("status", "ACCEPTED"),
    ]);

    if (!userRes.error) {
      if (!userRes.data || userRes.data.status !== "ACTIVE") {
        shouldRedirectHome = true;
      } else {
        displayName = userRes.data.display_name;
        currentStreak = userRes.data.current_streak ?? 0;
        rating = userRes.data.rating ?? 1200;
        problemsSolved = userRes.data.problems_solved ?? 0;
      }
    }

    const rawProblems = (problemsRes.data ?? []) as ProblemRow[];
    const sampleCases = (sampleCasesRes.data ?? []) as TestCaseRow[];

    const casesByProblem = new Map<string, TestCaseRow[]>();
    for (const tc of sampleCases) {
      const list = casesByProblem.get(tc.problem_id) ?? [];
      list.push(tc);
      casesByProblem.set(tc.problem_id, list);
    }

    // Prioritize problems published on or before today; if none, fall back to all published
    const releasedProblems = rawProblems.filter(
      (p) => p.publish_date <= todayDate
    );
    const visibleProblems =
      releasedProblems.length > 0 ? releasedProblems : rawProblems;

    problems = visibleProblems.map((p) => ({
      ...p,
      sampleCases: casesByProblem.get(p.id) ?? [],
    }));

    const todayMatch = problems.find((p) => p.publish_date === todayDate);
    initialProblemId = todayMatch?.id ?? problems[0]?.id ?? "";

    const userSolvedSet = new Set<string>();
    for (const sub of (userAcceptedSubsRes.data ?? []) as Array<
      Pick<SubmissionRow, "problem_id">
    >) {
      userSolvedSet.add(sub.problem_id);
    }
    initialSolvedIds = Array.from(userSolvedSet);

    const activeUsers = (activeUsersRes.data ?? []) as Array<
      Pick<
        AllowedUser,
        | "id"
        | "display_name"
        | "role"
        | "status"
        | "current_streak"
        | "rating"
        | "problems_solved"
      >
    >;

    leaderboard = activeUsers
      .map((u) => ({
        id: u.id,
        displayName: u.display_name,
        role: u.role,
        rating: u.rating ?? 1200,
        problemsSolved: u.problems_solved ?? 0,
        currentStreak: u.current_streak ?? 0,
      }))
      .sort((a, b) => {
        if (b.rating !== a.rating) {
          return b.rating - a.rating;
        }
        if (b.problemsSolved !== a.problemsSolved) {
          return b.problemsSolved - a.problemsSolved;
        }
        return b.currentStreak - a.currentStreak;
      });
  } catch (err) {
    configError =
      err instanceof Error ? err.message : "Failed to load arena data.";
  }

  if (shouldRedirectHome) {
    redirect("/");
  }

  if (configError || problems.length === 0) {
    return (
      <div className="min-h-screen bg-[#07090E] text-slate-100">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-white/[0.04] backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <span className="font-mono text-sm font-semibold tracking-[0.2em] text-slate-100 sm:text-base">
              CODE // <span className="text-cyan-400">SLV</span>
              <span className="text-slate-400"> • ARENA</span>
            </span>

            <div className="flex items-center gap-3">
              {session.role === "ORGANIZER" && (
                <Link
                  href="/admin"
                  className="rounded-full border border-cyan-400/40 bg-cyan-400/10 px-3.5 py-1.5 font-mono text-xs text-cyan-300 transition hover:bg-cyan-400/20"
                >
                  Organizer Console
                </Link>
              )}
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

        <main className="mx-auto flex min-h-[calc(100vh-64px)] max-w-2xl items-center justify-center px-4 py-12">
          <div className="w-full rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-center shadow-2xl backdrop-blur-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 font-mono text-[11px] tracking-widest text-cyan-300">
              <span>ARENA STANDBY</span>
            </div>
            <h1 className="mt-4 text-2xl font-semibold text-white">
              {configError
                ? "Database Connection Required"
                : "No Daily Problems Published Yet"}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {configError
                ? configError
                : `Welcome, ${displayName}. Publish your first challenge from the Organizer Console to unlock the split-screen multi-language IDE and live test runner.`}
            </p>
            {session.role === "ORGANIZER" && (
              <div className="mt-6">
                <Link
                  href="/admin"
                  className="inline-flex rounded-xl bg-cyan-400 px-5 py-2.5 font-mono text-xs font-semibold text-[#07090E] shadow-[0_0_20px_rgba(34,211,238,0.28)] transition hover:bg-cyan-300"
                >
                  Publish a Problem in /admin →
                </Link>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <CodingArena
      user={{
        id: session.id,
        email: session.email,
        displayName,
        role: session.role,
        currentStreak,
        rating,
        problemsSolved,
      }}
      problems={problems}
      initialProblemId={initialProblemId}
      initialSolvedIds={initialSolvedIds}
      leaderboard={leaderboard}
    />
  );
}
