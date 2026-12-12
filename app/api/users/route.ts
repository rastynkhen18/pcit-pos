import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type UserInput = {
  actor_id?: unknown;
  username?: unknown;
  full_name?: unknown;
  role?: unknown;
  password?: unknown;
};

async function getAdminContext(actorId: unknown) {
  if (typeof actorId !== "string") {
    return { response: NextResponse.json({ error: "Administrator identity is required." }, { status: 401 }) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", actorId)
    .single();

  if (error || profile?.role !== "admin") {
    return { response: NextResponse.json({ error: "Administrator access required." }, { status: 403 }) };
  }

  return { profile, supabase };
}

export async function GET(request: Request) {
  const actorId = new URL(request.url).searchParams.get("actor_id");
  const context = await getAdminContext(actorId);
  if ("response" in context) return context.response;

  const { data, error } = await context.supabase
    .from("profiles")
    .select("id, username, full_name, role, created_at")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ users: data });
}

export async function POST(request: Request) {
  let input: UserInput;
  try {
    input = await request.json() as UserInput;
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const context = await getAdminContext(input.actor_id);
  if ("response" in context) return context.response;

  const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
  const fullName = typeof input.full_name === "string" ? input.full_name.trim() : "";
  const { role, password } = input;

  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    return NextResponse.json({ error: "Username must be 3–40 characters and use only letters, numbers, dots, underscores, or hyphens." }, { status: 400 });
  }
  if (!fullName || fullName.length > 120) {
    return NextResponse.json({ error: "Full name is required and must be 120 characters or fewer." }, { status: 400 });
  }
  if (role !== "admin" && role !== "cashier") {
    return NextResponse.json({ error: "Role must be admin or cashier." }, { status: 400 });
  }
  if (typeof password !== "string" || password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  const { data, error } = await context.supabase
    .from("profiles")
    .insert({ username, full_name: fullName, role, password })
    .select("id, username, full_name, role, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ user: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  let input: UserInput & { id?: unknown };
  try {
    input = await request.json() as UserInput & { id?: unknown };
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const context = await getAdminContext(input.actor_id);
  if ("response" in context) return context.response;
  if (typeof input.id !== "string") {
    return NextResponse.json({ error: "A profile id is required." }, { status: 400 });
  }
  if (input.id === context.profile.id && input.role === "cashier") {
    return NextResponse.json({ error: "You cannot remove your own administrator role." }, { status: 400 });
  }

  const updates: { full_name?: string; role?: "admin" | "cashier"; password?: string } = {};
  if (input.full_name !== undefined) {
    if (typeof input.full_name !== "string" || !input.full_name.trim() || input.full_name.length > 120) {
      return NextResponse.json({ error: "Full name must be between 1 and 120 characters." }, { status: 400 });
    }
    updates.full_name = input.full_name.trim();
  }
  if (input.role !== undefined) {
    if (input.role !== "admin" && input.role !== "cashier") {
      return NextResponse.json({ error: "Role must be admin or cashier." }, { status: 400 });
    }
    updates.role = input.role;
  }
  if (input.password !== undefined) {
    if (typeof input.password !== "string" || input.password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    }
    updates.password = input.password;
  }
  if (!Object.keys(updates).length) {
    return NextResponse.json({ error: "No changes were provided." }, { status: 400 });
  }

  const { data, error } = await context.supabase
    .from("profiles")
    .update(updates)
    .eq("id", input.id)
    .select("id, username, full_name, role, created_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ user: data });
}
