"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { generateInviteCode } from "@/lib/invite-code";
import {
  DEFAULT_STARTER_CPP,
  DEFAULT_STARTER_JAVA,
} from "@/lib/languages";
import {
  getSupabaseAdmin,
  parseSessionCookie,
  SESSION_COOKIE_NAME,
  type AllowedUser,
  type InviteRequestRow,
  type ProblemDifficulty,
  type ProblemRow,
  type SessionPayload,
  type UserStatus,
} from "@/lib/supabase";

async function requireOrganizerSession(): Promise<SessionPayload> {
  const cookieStore = await cookies();
  const session = parseSessionCookie(
    cookieStore.get(SESSION_COOKIE_NAME)?.value
  );
  if (!session || session.role !== "ORGANIZER") {
    throw new Error("Unauthorized: Organizer privileges required.");
  }

  const supabase = getSupabaseAdmin();
  const { data: dbUser, error } = await supabase
    .from("allowed_users")
    .select("id, role, status")
    .eq("id", session.id)
    .maybeSingle<Pick<AllowedUser, "id" | "role" | "status">>();

  if (error || !dbUser || dbUser.role !== "ORGANIZER" || dbUser.status !== "ACTIVE") {
    throw new Error("Unauthorized: Active Organizer account required.");
  }

  return session;
}

export async function approveInviteRequestAction(requestId: string): Promise<{
  ok: boolean;
  inviteCode?: string;
  email?: string;
  error?: string;
}> {
  try {
    await requireOrganizerSession();
    const supabase = getSupabaseAdmin();

    const { data: requestRow, error: fetchError } = await supabase
      .from("invite_requests")
      .select("id, name, email, coding_goal, status, created_at")
      .eq("id", requestId)
      .maybeSingle<InviteRequestRow>();

    if (fetchError || !requestRow) {
      return {
        ok: false,
        error: fetchError?.message ?? "Invite request not found.",
      };
    }

    const normalizedEmail = requestRow.email.trim().toLowerCase();

    // If user already exists in allowed_users, reuse/reactivate cleanly
    const { data: existingUser } = await supabase
      .from("allowed_users")
      .select("id, invite_code, status")
      .eq("email", normalizedEmail)
      .maybeSingle<Pick<AllowedUser, "id" | "invite_code" | "status">>();

    let issuedCode = existingUser?.invite_code;

    if (existingUser) {
      if (existingUser.status !== "ACTIVE") {
        await supabase
          .from("allowed_users")
          .update({ status: "ACTIVE" })
          .eq("id", existingUser.id);
      }
    } else {
      let inserted = false;
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidateCode = generateInviteCode();
        const { error: insertError } = await supabase
          .from("allowed_users")
          .insert({
            email: normalizedEmail,
            display_name: requestRow.name.trim(),
            invite_code: candidateCode,
            passcode: candidateCode,
            role: "CODER",
            status: "ACTIVE",
            rating: 1200,
            problems_solved: 0,
            current_streak: 0,
          });

        if (!insertError) {
          issuedCode = candidateCode;
          inserted = true;
          break;
        }
        if (insertError.code !== "23505") {
          return { ok: false, error: insertError.message };
        }
      }

      if (!inserted || !issuedCode) {
        return {
          ok: false,
          error: "Could not allocate a unique invite code. Please retry.",
        };
      }
    }

    const { error: updateReqError } = await supabase
      .from("invite_requests")
      .update({ status: "APPROVED" })
      .eq("id", requestId);

    if (updateReqError) {
      return { ok: false, error: updateReqError.message };
    }

    revalidatePath("/");
    revalidatePath("/admin");
    return { ok: true, inviteCode: issuedCode, email: normalizedEmail };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to approve request.",
    };
  }
}

export async function toggleUserStatusAction(
  userId: string,
  nextStatus: UserStatus
): Promise<{ ok: boolean; error?: string }> {
  try {
    const session = await requireOrganizerSession();
    if (userId === session.id && nextStatus === "REVOKED") {
      return {
        ok: false,
        error: "You cannot revoke your own active organizer session.",
      };
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("allowed_users")
      .update({ status: nextStatus })
      .eq("id", userId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/");
    revalidatePath("/arena");
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to update user status.",
    };
  }
}

export interface PublishTestCaseInput {
  input_data: string;
  expected_output: string;
  is_sample: boolean;
}

export interface PublishProblemInput {
  title: string;
  slug: string;
  difficulty: ProblemDifficulty;
  publish_date: string;
  statement_md: string;
  starter_code_py: string;
  starter_code_java: string;
  starter_code_cpp: string;
  test_cases: PublishTestCaseInput[];
}

export async function publishProblemAction(
  input: PublishProblemInput
): Promise<{ ok: boolean; problem?: ProblemRow; error?: string }> {
  try {
    await requireOrganizerSession();

    const title = input.title.trim();
    const slug = input.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const publishDate = input.publish_date.trim();
    const statementMd = input.statement_md.trim();
    const starterCodePy = input.starter_code_py;
    const starterCodeJava = input.starter_code_java.trim()
      ? input.starter_code_java
      : DEFAULT_STARTER_JAVA;
    const starterCodeCpp = input.starter_code_cpp.trim()
      ? input.starter_code_cpp
      : DEFAULT_STARTER_CPP;

    if (
      !title ||
      !slug ||
      !publishDate ||
      !statementMd ||
      !starterCodePy.trim()
    ) {
      return {
        ok: false,
        error:
          "All problem fields (title, slug, date, statement, Python starter code) are required.",
      };
    }

    const validCases = input.test_cases.filter(
      (tc) =>
        tc.input_data.trim().length > 0 || tc.expected_output.trim().length > 0
    );
    if (validCases.length === 0) {
      return {
        ok: false,
        error: "Add at least one sample or hidden test case.",
      };
    }

    const supabase = getSupabaseAdmin();
    const { data: problem, error: insertProblemError } = await supabase
      .from("problems")
      .insert({
        title,
        slug,
        difficulty: input.difficulty,
        publish_date: publishDate,
        statement_md: statementMd,
        starter_code_py: starterCodePy,
        starter_code_java: starterCodeJava,
        starter_code_cpp: starterCodeCpp,
      })
      .select()
      .single<ProblemRow>();

    if (insertProblemError || !problem) {
      if (insertProblemError?.code === "23505") {
        return {
          ok: false,
          error:
            "A problem with that slug or publish date already exists.",
        };
      }
      return {
        ok: false,
        error: insertProblemError?.message ?? "Failed to create problem.",
      };
    }

    const testCaseRows = validCases.map((tc) => ({
      problem_id: problem.id,
      input_data: tc.input_data,
      expected_output: tc.expected_output,
      is_sample: tc.is_sample,
    }));

    const { error: insertCasesError } = await supabase
      .from("test_cases")
      .insert(testCaseRows);

    if (insertCasesError) {
      // Roll back problem row so partial problems without test cases don't persist
      await supabase.from("problems").delete().eq("id", problem.id);
      return { ok: false, error: insertCasesError.message };
    }

    revalidatePath("/admin");
    revalidatePath("/arena");
    return { ok: true, problem };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to publish daily problem.",
    };
  }
}
