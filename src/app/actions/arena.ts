"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { isSupportedLanguage, LANGUAGE_CONFIGS, type SupportedLanguage } from "@/lib/languages";
import {
  DIFFICULTY_RATING_POINTS,
  getSupabaseAdmin,
  parseSessionCookie,
  SESSION_COOKIE_NAME,
  type AllowedUser,
  type ProblemRow,
  type SubmissionStatus,
  type TestCaseRow,
} from "@/lib/supabase";

export interface SampleCaseResult {
  caseNumber: number;
  passed: boolean;
  input: string;
  expected: string;
  actual: string;
  stderr: string;
  runtimeMs: number;
}

export interface RunSampleResponse {
  ok: boolean;
  results: SampleCaseResult[];
  error?: string;
}

export interface SubmitSolutionResponse {
  ok: boolean;
  status?: SubmissionStatus;
  passedCount?: number;
  totalCount?: number;
  hiddenPassedCount?: number;
  hiddenTotalCount?: number;
  averageRuntimeMs?: number;
  streakIncremented?: boolean;
  newStreak?: number;
  newRating?: number;
  ratingDelta?: number;
  newProblemsSolved?: number;
  sampleResults?: SampleCaseResult[];
  error?: string;
}

interface PistonStageOutput {
  stdout?: string;
  stderr?: string;
  code?: number | null;
  signal?: string | null;
  output?: string;
  cpu_time?: number;
  wall_time?: number;
}

interface PistonExecuteResponse {
  compile?: PistonStageOutput;
  run?: PistonStageOutput;
  message?: string;
}

interface ExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  signal: string | null;
  runtimeMs: number;
  isCompileError: boolean;
}

function normalizeOutput(value: string): string {
  return value.replace(/\r\n/g, "\n").trim();
}

async function requireActiveUser(): Promise<{
  id: string;
  email: string;
  display_name: string;
  current_streak: number;
  rating: number;
  problems_solved: number;
}> {
  const cookieStore = await cookies();
  const session = parseSessionCookie(
    cookieStore.get(SESSION_COOKIE_NAME)?.value
  );

  if (!session) {
    throw new Error("Unauthorized: please sign in again.");
  }

  const supabase = getSupabaseAdmin();
  const { data: user, error } = await supabase
    .from("allowed_users")
    .select(
      "id, email, display_name, status, current_streak, rating, problems_solved"
    )
    .eq("id", session.id)
    .maybeSingle<
      Pick<
        AllowedUser,
        | "id"
        | "email"
        | "display_name"
        | "status"
        | "current_streak"
        | "rating"
        | "problems_solved"
      >
    >();

  if (error || !user) {
    throw new Error(error?.message ?? "Account not found.");
  }

  if (user.status !== "ACTIVE") {
    throw new Error("Arena access has been revoked.");
  }

  return user;
}

async function executeWithPiston(
  language: SupportedLanguage,
  code: string,
  stdin: string
): Promise<ExecutionResult> {
  // If an explicit Piston endpoint is set, use the original Piston flow.
  const pistonEndpoint = process.env.PISTON_API_URL?.trim();
  if (pistonEndpoint) {
    const cfg = LANGUAGE_CONFIGS[language];
    const startedAt = performance.now();
    try {
      const response = await fetch(pistonEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: cfg.pistonLanguage,
          version: cfg.pistonVersion,
          files: [{ name: cfg.fileName, content: code }],
          stdin,
        }),
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
      const payload = (await response.json()) as PistonExecuteResponse;

      if (!response.ok) {
        return {
          stdout: "",
          stderr:
            payload.message ??
            `Sandbox execution failed with status ${response.status}.`,
          exitCode: 1,
          signal: null,
          runtimeMs: elapsedMs,
          isCompileError: false,
        };
      }

      if (
        payload.compile &&
        ((payload.compile.code ?? 0) !== 0 || Boolean(payload.compile.signal))
      ) {
        return {
          stdout: payload.compile.stdout ?? "",
          stderr:
            payload.compile.stderr ||
            payload.compile.output ||
            "Compilation failed.",
          exitCode: payload.compile.code ?? 1,
          signal: payload.compile.signal ?? null,
          runtimeMs: elapsedMs,
          isCompileError: true,
        };
      }

      if (!payload.run) {
        return {
          stdout: "",
          stderr:
            payload.message ??
            "Sandbox returned no execution output for this submission.",
          exitCode: 1,
          signal: null,
          runtimeMs: elapsedMs,
          isCompileError: false,
        };
      }

      const reportedMs =
        typeof payload.run.wall_time === "number"
          ? Math.max(1, Math.round(payload.run.wall_time))
          : typeof payload.run.cpu_time === "number"
          ? Math.max(1, Math.round(payload.run.cpu_time))
          : elapsedMs;

      return {
        stdout: payload.run.stdout ?? "",
        stderr: payload.run.stderr ?? "",
        exitCode: payload.run.code ?? 0,
        signal: payload.run.signal ?? null,
        runtimeMs: reportedMs,
        isCompileError: false,
      };
    } catch (err) {
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
      return {
        stdout: "",
        stderr:
          err instanceof Error ? err.message : "Sandbox execution request timed out or failed.",
        exitCode: 1,
        signal: null,
        runtimeMs: elapsedMs,
        isCompileError: false,
      };
    }
  }

  // Default: use Wandbox execution.
  const { stdout, stderr, exitCode, runtimeMs } = await import("@/lib/wandbox").then(m =>
    m.runWithWandbox({ language, code, stdin })
  );
  return {
    stdout,
    stderr,
    exitCode,
    signal: null,
    runtimeMs,
    isCompileError: false,
  };
}

export async function runSampleTests(
  problemId: string,
  language: SupportedLanguage,
  code: string
): Promise<RunSampleResponse> {
  if (!isSupportedLanguage(language)) {
    return {
      ok: false,
      results: [],
      error: "Unsupported language selected.",
    };
  }

  if (!problemId || !code.trim()) {
    return {
      ok: false,
      results: [],
      error: `Write some ${LANGUAGE_CONFIGS[language].label} code before running sample tests.`,
    };
  }

  try {
    await requireActiveUser();
    const supabase = getSupabaseAdmin();

    const { data: sampleCases, error } = await supabase
      .from("test_cases")
      .select("id, problem_id, input_data, expected_output, is_sample")
      .eq("problem_id", problemId)
      .eq("is_sample", true)
      .order("id", { ascending: true });

    if (error) {
      return { ok: false, results: [], error: error.message };
    }

    const cases = (sampleCases ?? []) as TestCaseRow[];
    if (cases.length === 0) {
      return {
        ok: false,
        results: [],
        error: "No sample test cases configured for this problem.",
      };
    }

    const results: SampleCaseResult[] = [];
    let compileFailure: ExecutionResult | null = null;

    for (let i = 0; i < cases.length; i++) {
      const tc = cases[i];
      const exec: ExecutionResult =
        compileFailure ??
        (await executeWithPiston(language, code, tc.input_data));
      if (exec.isCompileError) {
        compileFailure = exec;
      }

      const actual = normalizeOutput(exec.stdout);
      const expected = normalizeOutput(tc.expected_output);
      const passed =
        exec.exitCode === 0 && !exec.signal && actual === expected;

      results.push({
        caseNumber: i + 1,
        passed,
        input: tc.input_data,
        expected: tc.expected_output,
        actual: exec.stdout,
        stderr: exec.stderr,
        runtimeMs: exec.runtimeMs,
      });
    }

    return { ok: true, results };
  } catch (err) {
    return {
      ok: false,
      results: [],
      error:
        err instanceof Error ? err.message : "Failed to run sample tests.",
    };
  }
}

export async function submitSolution(
  problemId: string,
  language: SupportedLanguage,
  code: string
): Promise<SubmitSolutionResponse> {
  if (!isSupportedLanguage(language)) {
    return {
      ok: false,
      error: "Unsupported language selected.",
    };
  }

  if (!problemId || !code.trim()) {
    return {
      ok: false,
      error: `Write a ${LANGUAGE_CONFIGS[language].label} solution before submitting.`,
    };
  }

  try {
    const user = await requireActiveUser();
    const supabase = getSupabaseAdmin();

    const [{ data: problemRow, error: problemError }, { data: allCasesRaw, error: casesError }] =
      await Promise.all([
        supabase
          .from("problems")
          .select("id, difficulty")
          .eq("id", problemId)
          .maybeSingle<Pick<ProblemRow, "id" | "difficulty">>(),
        supabase
          .from("test_cases")
          .select("id, problem_id, input_data, expected_output, is_sample")
          .eq("problem_id", problemId)
          .order("is_sample", { ascending: false })
          .order("id", { ascending: true }),
      ]);

    if (problemError || !problemRow) {
      return {
        ok: false,
        error: problemError?.message ?? "Problem not found.",
      };
    }

    if (casesError) {
      return { ok: false, error: casesError.message };
    }

    const allCases = (allCasesRaw ?? []) as TestCaseRow[];
    if (allCases.length === 0) {
      return {
        ok: false,
        error: "No test cases found for this problem.",
      };
    }

    let passedCount = 0;
    let hiddenPassedCount = 0;
    let hiddenTotalCount = 0;
    let totalRuntimeMs = 0;
    let sawRuntimeError = false;
    let compileFailure: ExecutionResult | null = null;
    const sampleResults: SampleCaseResult[] = [];
    let sampleIndex = 0;

    for (const tc of allCases) {
      const exec: ExecutionResult =
        compileFailure ??
        (await executeWithPiston(language, code, tc.input_data));
      if (exec.isCompileError) {
        compileFailure = exec;
      }

      totalRuntimeMs += exec.runtimeMs;

      const actual = normalizeOutput(exec.stdout);
      const expected = normalizeOutput(tc.expected_output);
      const isRuntimeErr = exec.exitCode !== 0 || Boolean(exec.signal);
      if (isRuntimeErr) {
        sawRuntimeError = true;
      }

      const passed = !isRuntimeErr && actual === expected;
      if (passed) {
        passedCount += 1;
      }

      if (tc.is_sample) {
        sampleIndex += 1;
        sampleResults.push({
          caseNumber: sampleIndex,
          passed,
          input: tc.input_data,
          expected: tc.expected_output,
          actual: exec.stdout,
          stderr: exec.stderr,
          runtimeMs: exec.runtimeMs,
        });
      } else {
        hiddenTotalCount += 1;
        if (passed) {
          hiddenPassedCount += 1;
        }
      }
    }

    const totalCount = allCases.length;
    const averageRuntimeMs = Math.max(
      1,
      Math.round(totalRuntimeMs / totalCount)
    );

    let status: SubmissionStatus = "WRONG_ANSWER";
    if (passedCount === totalCount) {
      status = "ACCEPTED";
    } else if (sawRuntimeError) {
      status = "RUNTIME_ERROR";
    }

    // Check prior ACCEPTED submission before inserting so first solve awards streak, solved count, and rating
    const { data: priorAccepted, error: priorError } = await supabase
      .from("submissions")
      .select("id")
      .eq("user_id", user.id)
      .eq("problem_id", problemId)
      .eq("status", "ACCEPTED")
      .limit(1);

    if (priorError) {
      return { ok: false, error: priorError.message };
    }

    const alreadySolved = (priorAccepted?.length ?? 0) > 0;

    const { error: insertSubError } = await supabase
      .from("submissions")
      .insert({
        user_id: user.id,
        problem_id: problemId,
        language,
        code,
        status,
        passed_count: passedCount,
        total_count: totalCount,
        runtime_ms: averageRuntimeMs,
      });

    if (insertSubError) {
      return { ok: false, error: insertSubError.message };
    }

    let streakIncremented = false;
    let newStreak = user.current_streak ?? 0;
    let newRating = user.rating ?? 1200;
    let ratingDelta = 0;
    let newProblemsSolved = user.problems_solved ?? 0;

    if (status === "ACCEPTED" && !alreadySolved) {
      const points = DIFFICULTY_RATING_POINTS[problemRow.difficulty] ?? 10;
      const nextStreak = newStreak + 1;
      const nextRating = newRating + points;
      const nextSolved = newProblemsSolved + 1;

      const { error: updateUserError } = await supabase
        .from("allowed_users")
        .update({
          current_streak: nextStreak,
          rating: nextRating,
          problems_solved: nextSolved,
        })
        .eq("id", user.id);

      if (!updateUserError) {
        streakIncremented = true;
        newStreak = nextStreak;
        newRating = nextRating;
        ratingDelta = points;
        newProblemsSolved = nextSolved;
      }
    }

    revalidatePath("/");
    revalidatePath("/arena");
    revalidatePath("/admin");

    return {
      ok: true,
      status,
      passedCount,
      totalCount,
      hiddenPassedCount,
      hiddenTotalCount,
      averageRuntimeMs,
      streakIncremented,
      newStreak,
      newRating,
      ratingDelta,
      newProblemsSolved,
      sampleResults,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to submit solution.",
    };
  }
}
