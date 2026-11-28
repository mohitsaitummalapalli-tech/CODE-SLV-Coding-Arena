"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { generateInviteCode } from "@/lib/invite-code";
import {
  getSupabaseAdmin,
  SESSION_COOKIE_NAME,
  type AllowedUser,
  type GlobalLeaderboardEntry,
  type SessionPayload,
} from "@/lib/supabase";

export interface AuthActionState {
  ok: boolean;
  error?: string;
}

export interface GlobalLeaderboardResponse {
  ok: boolean;
  entries: GlobalLeaderboardEntry[];
  error?: string;
}

async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, JSON.stringify(payload), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function getGlobalLeaderboardAction(): Promise<GlobalLeaderboardResponse> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("allowed_users")
      .select("id, display_name, role, rating, problems_solved, current_streak")
      .eq("status", "ACTIVE")
      .order("rating", { ascending: false })
      .order("problems_solved", { ascending: false })
      .order("current_streak", { ascending: false })
      .limit(50);

    if (error) {
      return { ok: false, entries: [], error: error.message };
    }

    const rows = (data ?? []) as Array<
      Pick<
        AllowedUser,
        "id" | "display_name" | "role" | "rating" | "problems_solved" | "current_streak"
      >
    >;

    const entries: GlobalLeaderboardEntry[] = rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      role: row.role,
      rating: row.rating ?? 1200,
      problemsSolved: row.problems_solved ?? 0,
      currentStreak: row.current_streak ?? 0,
    }));

    return { ok: true, entries };
  } catch (err) {
    return {
      ok: false,
      entries: [],
      error:
        err instanceof Error
          ? err.message
          : "Unable to load global leaderboard.",
    };
  }
}

export async function registerAndEnterArena(
  formData: FormData
): Promise<AuthActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const passcode = String(formData.get("passcode") ?? "").trim();

  if (!name || !email || !passcode) {
    return {
      ok: false,
      error: "Please provide your name, email, and passcode.",
    };
  }

  if (passcode.length < 4) {
    return {
      ok: false,
      error: "Passcode must be at least 4 characters long.",
    };
  }

  try {
    const supabase = getSupabaseAdmin();

    const { data: existingUser, error: lookupError } = await supabase
      .from("allowed_users")
      .select("id")
      .eq("email", email)
      .maybeSingle<{ id: string }>();

    if (lookupError) {
      return { ok: false, error: lookupError.message };
    }

    if (existingUser) {
      return {
        ok: false,
        error: "An account with this email already exists. Please use Sign In.",
      };
    }

    let createdUser: Pick<
      AllowedUser,
      "id" | "email" | "display_name" | "role"
    > | null = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const candidateCode = generateInviteCode();
      const { data, error: insertError } = await supabase
        .from("allowed_users")
        .insert({
          email,
          display_name: name,
          invite_code: candidateCode,
          passcode,
          role: "CODER",
          status: "ACTIVE",
          rating: 1200,
          problems_solved: 0,
          current_streak: 0,
        })
        .select("id, email, display_name, role")
        .single<Pick<AllowedUser, "id" | "email" | "display_name" | "role">>();

      if (!insertError && data) {
        createdUser = data;
        break;
      }

      if (insertError?.code === "23505") {
        // Distinguish email collision (race) from invite_code collision
        if (insertError.message?.toLowerCase().includes("email")) {
          return {
            ok: false,
            error:
              "An account with this email already exists. Please use Sign In.",
          };
        }
        continue;
      }

      return {
        ok: false,
        error: insertError?.message ?? "Unable to create account.",
      };
    }

    if (!createdUser) {
      return {
        ok: false,
        error: "Could not allocate a unique competitor ID. Please try again.",
      };
    }

    await setSessionCookie({
      id: createdUser.id,
      email: createdUser.email,
      display_name: createdUser.display_name,
      role: createdUser.role,
    });

    revalidatePath("/");
    revalidatePath("/arena");
    revalidatePath("/admin");
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to create your arena account right now.",
    };
  }

  redirect("/arena");
}

export async function signInWithPasscode(
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const rawSecret = String(
    formData.get("passcode") ?? formData.get("invite_code") ?? ""
  ).trim();

  if (!email || !rawSecret) {
    return {
      ok: false,
      error: "Enter both your registered email and passcode.",
    };
  }

  let destination: "/admin" | "/arena" = "/arena";

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("allowed_users")
      .select("id, email, display_name, invite_code, passcode, role, status")
      .eq("email", email)
      .maybeSingle<
        Pick<
          AllowedUser,
          | "id"
          | "email"
          | "display_name"
          | "invite_code"
          | "passcode"
          | "role"
          | "status"
        >
      >();

    if (error) {
      return { ok: false, error: error.message };
    }

    if (!data) {
      return { ok: false, error: "Invalid email or passcode." };
    }

    const matchesPasscode =
      typeof data.passcode === "string" &&
      data.passcode.length > 0 &&
      data.passcode === rawSecret;
    const matchesInviteCode =
      typeof data.invite_code === "string" &&
      data.invite_code.toUpperCase() === rawSecret.toUpperCase();

    if (!matchesPasscode && !matchesInviteCode) {
      return { ok: false, error: "Invalid email or passcode." };
    }

    if (data.status !== "ACTIVE") {
      return {
        ok: false,
        error: "Your arena access is currently revoked. Contact an organizer.",
      };
    }

    await setSessionCookie({
      id: data.id,
      email: data.email,
      display_name: data.display_name,
      role: data.role,
    });

    destination = data.role === "ORGANIZER" ? "/admin" : "/arena";
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Authentication service error.",
    };
  }

  redirect(destination);
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  redirect("/");
}
