import { cookies } from "next/headers";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEMO_COOKIE, isDemoMode } from "@/lib/demo";

export type CurrentUser = { email: string };

export async function getCurrentUser(): Promise<CurrentUser | null> {
  await connection();

  if (isDemoMode()) {
    const cookieStore = await cookies();
    const email = cookieStore.get(DEMO_COOKIE)?.value;
    return email ? { email } : null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user?.email ? { email: user.email } : null;
}