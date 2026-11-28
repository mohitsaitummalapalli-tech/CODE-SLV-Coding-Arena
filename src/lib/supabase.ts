import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SupportedLanguage } from "@/lib/languages";

export type UserRole = "ORGANIZER" | "CODER";
export type UserStatus = "ACTIVE" | "REVOKED";
export type InviteRequestStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ProblemDifficulty = "Easy" | "Medium" | "Hard";
export type SubmissionStatus =
  | "ACCEPTED"
  | "WRONG_ANSWER"
  | "TLE"
  | "RUNTIME_ERROR";

export const DIFFICULTY_RATING_POINTS: Record<ProblemDifficulty, number> = {
  Easy: 10,
  Medium: 25,
  Hard: 50,
};

export interface AllowedUser {
  id: string;
  email: string;
  display_name: string;
  invite_code: string;
  passcode?: string | null;
  role: UserRole;
  status: UserStatus;
  current_streak: number;
  rating: number;
  problems_solved: number;
  created_at: string;
}

export interface GlobalLeaderboardEntry {
  id: string;
  displayName: string;
  role: UserRole;
  rating: number;
  problemsSolved: number;
  currentStreak: number;
}

export interface InviteRequestRow {
  id: string;
  name: string;
  email: string;
  coding_goal: string | null;
  status: InviteRequestStatus;
  created_at: string;
}

export interface ProblemRow {
  id: string;
  slug: string;
  title: string;
  difficulty: ProblemDifficulty;
  statement_md: string;
  starter_code_py: string;
  starter_code_java: string | null;
  starter_code_cpp: string | null;
  publish_date: string;
  created_at: string;
}

export interface TestCaseRow {
  id: string;
  problem_id: string;
  input_data: string;
  expected_output: string;
  is_sample: boolean;
}

export interface SubmissionRow {
  id: string;
  user_id: string;
  problem_id: string;
  language: SupportedLanguage;
  code: string;
  status: SubmissionStatus;
  passed_count: number;
  total_count: number;
  runtime_ms: number | null;
  submitted_at: string;
}

export interface SessionPayload {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
}

export const SESSION_COOKIE_NAME = "code_slv_session";

function isValidHttpUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdmin() must only be called on the server.");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (
    !isValidHttpUrl(supabaseUrl) ||
    !serviceRoleKey ||
    serviceRoleKey === "your_supabase_service_role_key"
  ) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local."
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function parseSessionCookie(
  rawValue: string | undefined
): SessionPayload | null {
  if (!rawValue) return null;
  try {
    const parsed = JSON.parse(rawValue) as Partial<SessionPayload>;
    if (
      typeof parsed.id === "string" &&
      parsed.id.length > 0 &&
      typeof parsed.email === "string" &&
      parsed.email.length > 0 &&
      typeof parsed.display_name === "string" &&
      (parsed.role === "ORGANIZER" || parsed.role === "CODER")
    ) {
      return {
        id: parsed.id,
        email: parsed.email,
        display_name: parsed.display_name,
        role: parsed.role,
      };
    }
    return null;
  } catch {
    return null;
  }
}
