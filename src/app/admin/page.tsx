import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AdminDashboard, {
  type CoderTelemetryRow,
  type ProblemWithCaseCount,
} from "@/components/AdminDashboard";
import {
  getSupabaseAdmin,
  parseSessionCookie,
  SESSION_COOKIE_NAME,
  type AllowedUser,
  type InviteRequestRow,
  type ProblemRow,
  type SubmissionRow,
  type TestCaseRow,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const cookieStore = await cookies();
  const session = parseSessionCookie(
    cookieStore.get(SESSION_COOKIE_NAME)?.value
  );

  if (!session || session.role !== "ORGANIZER") {
    redirect("/");
  }

  const todayDate = new Date().toISOString().slice(0, 10);

  let requests: InviteRequestRow[] = [];
  let users: AllowedUser[] = [];
  let problems: ProblemWithCaseCount[] = [];
  let telemetryRows: CoderTelemetryRow[] = [];
  let configError: string | undefined;
  let shouldRedirectHome = false;

  try {
    const supabase = getSupabaseAdmin();

    const [
      organizerRes,
      requestsRes,
      usersRes,
      problemsRes,
      casesRes,
      submissionsRes,
    ] = await Promise.all([
      supabase
        .from("allowed_users")
        .select("id, role, status")
        .eq("id", session.id)
        .maybeSingle<Pick<AllowedUser, "id" | "role" | "status">>(),
      supabase
        .from("invite_requests")
        .select("id, name, email, coding_goal, status, created_at")
        .order("created_at", { ascending: false }),
      supabase
        .from("allowed_users")
        .select(
          "id, email, display_name, invite_code, role, status, current_streak, rating, problems_solved, created_at"
        )
        .order("rating", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("problems")
        .select(
          "id, slug, title, difficulty, statement_md, starter_code_py, starter_code_java, starter_code_cpp, publish_date, created_at"
        )
        .order("publish_date", { ascending: false }),
      supabase.from("test_cases").select("id, problem_id, is_sample"),
      supabase
        .from("submissions")
        .select("id, user_id, problem_id, status, submitted_at")
        .order("submitted_at", { ascending: false }),
    ]);

    if (
      !organizerRes.error &&
      (!organizerRes.data ||
        organizerRes.data.role !== "ORGANIZER" ||
        organizerRes.data.status !== "ACTIVE")
    ) {
      shouldRedirectHome = true;
    }

    requests = (requestsRes.data ?? []) as InviteRequestRow[];
    users = (usersRes.data ?? []) as AllowedUser[];
    const rawProblems = (problemsRes.data ?? []) as ProblemRow[];
    const rawCases = (casesRes.data ?? []) as Array<
      Pick<TestCaseRow, "id" | "problem_id" | "is_sample">
    >;
    const rawSubmissions = (submissionsRes.data ?? []) as Array<
      Pick<
        SubmissionRow,
        "id" | "user_id" | "problem_id" | "status" | "submitted_at"
      >
    >;

    const caseStatsByProblem = new Map<
      string,
      { total: number; sample: number }
    >();
    for (const tc of rawCases) {
      const current = caseStatsByProblem.get(tc.problem_id) ?? {
        total: 0,
        sample: 0,
      };
      current.total += 1;
      if (tc.is_sample) current.sample += 1;
      caseStatsByProblem.set(tc.problem_id, current);
    }

    problems = rawProblems.map((p) => {
      const stats = caseStatsByProblem.get(p.id) ?? { total: 0, sample: 0 };
      return {
        ...p,
        total_cases: stats.total,
        sample_cases: stats.sample,
      };
    });

    const acceptedByUser = new Map<string, Set<string>>();
    const latestSubmissionByUser = new Map<
      string,
      { status: SubmissionRow["status"]; submitted_at: string }
    >();

    for (const sub of rawSubmissions) {
      if (!latestSubmissionByUser.has(sub.user_id)) {
        latestSubmissionByUser.set(sub.user_id, {
          status: sub.status,
          submitted_at: sub.submitted_at,
        });
      }
      if (sub.status === "ACCEPTED") {
        let solvedSet = acceptedByUser.get(sub.user_id);
        if (!solvedSet) {
          solvedSet = new Set<string>();
          acceptedByUser.set(sub.user_id, solvedSet);
        }
        solvedSet.add(sub.problem_id);
      }
    }

    telemetryRows = users
      .filter((u) => u.role === "CODER")
      .map((u) => {
        const latest = latestSubmissionByUser.get(u.id);
        return {
          id: u.id,
          display_name: u.display_name,
          email: u.email,
          role: u.role,
          status: u.status,
          rating: u.rating ?? 1200,
          current_streak: u.current_streak ?? 0,
          accepted_problems: Math.max(
            u.problems_solved ?? 0,
            acceptedByUser.get(u.id)?.size ?? 0
          ),
          recent_status: latest?.status ?? "NO_SUBMISSIONS",
          recent_submitted_at: latest?.submitted_at ?? null,
        };
      });
  } catch (err) {
    configError =
      err instanceof Error ? err.message : "Failed to load admin data.";
  }

  if (shouldRedirectHome) {
    redirect("/");
  }

  return (
    <AdminDashboard
      organizerName={session.display_name}
      organizerEmail={session.email}
      organizerId={session.id}
      initialRequests={requests}
      initialUsers={users}
      initialProblems={problems}
      telemetryRows={telemetryRows}
      todayDate={todayDate}
      configError={configError}
    />
  );
}
