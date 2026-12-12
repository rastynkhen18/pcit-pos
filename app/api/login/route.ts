import { NextResponse } from "next/server";
import { normalizeUsername } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  let input: { username?: unknown; password?: unknown };
  try {
    input = await request.json() as { username?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  let username: string;
  try {
    username = normalizeUsername(typeof input.username === "string" ? input.username : "");
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid username." },
      { status: 400 },
    );
  }

  if (typeof input.password !== "string" || !input.password) {
    return NextResponse.json({ error: "Username or password is incorrect." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, username, full_name, role")
    .eq("username", username)
    .eq("password", input.password)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!profile) {
    return NextResponse.json({ error: "Username or password is incorrect." }, { status: 401 });
  }

  return NextResponse.json({ profile });
}
