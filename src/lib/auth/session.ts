import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { DEFAULT_LOCAL_USER_ID, isSupabaseAuthEnabled } from "@/lib/config";
import { getDb } from "@/lib/db";

export interface SessionContext {
  userId: string;
  email: string;
  fullName: string;
  authMode: "local" | "supabase";
}

export async function getSessionContext(): Promise<SessionContext | null> {
  if (!isSupabaseAuthEnabled()) {
    const db = getDb();
    const user = await db.getOrCreateDefaultUser();
    return {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      authMode: "local",
    };
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Safe no-op in read-only Server Components
          }
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const db = getDb();
  const profile = await db.upsertUser({
    id: user.id,
    email: user.email || `${user.id}@supabase.local`,
    fullName:
      (user.user_metadata?.full_name as string) ||
      user.email?.split("@")[0] ||
      "Student User",
    role: "user",
  });

  return {
    userId: profile.id,
    email: profile.email,
    fullName: profile.fullName,
    authMode: "supabase",
  };
}

export async function requireSessionContext(): Promise<SessionContext> {
  const session = await getSessionContext();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

export function getFallbackOwnerId(): string {
  return DEFAULT_LOCAL_USER_ID;
}
