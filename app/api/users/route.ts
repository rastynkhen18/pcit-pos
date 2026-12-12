import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import { usernameToAuthEmail } from "@/lib/auth";

type UserInput = {
  username?: unknown;
  full_name?: unknown;
  role?: unknown;
  password?: unknown;
};

async function getAdminContext() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (error || profile?.role !== "admin") {
    return { response: NextResponse.json({ error: "Administrator access required." }, { status: 403 }) };
  }

  return { user, supabase };
}

export async function GET() {
  const context = await getAdminContext();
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
  const context = await getAdminContext();
  if ("response" in context) return context.response;

  let input: UserInput;
  try {
    input = (await request.json()) as UserInput;
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const username = typeof input.username === "string" ? input.username.trim() : "";
  const fullName = typeof input.full_name === "string" ? input.full_name.trim() : "";
  const role = input.role;
  const password = input.password;

  let email: string;
  try {
    email = usernameToAuthEmail(username);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid username." },
      { status: 400 },
    );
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

  let admin: ReturnType<typeof createSupabaseAdminClient>;
  try {
    admin = createSupabaseAdminClient();
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Server admin client is not configured." }, { status: 503 });
  }
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createError || !created.user) {
    return NextResponse.json(
      { error: createError?.message ?? "Supabase Auth did not return the new user." },
      { status: 400 },
    );
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .insert({
      id: created.user.id,
      username: username.toLowerCase(),
      full_name: fullName,
      role,
    })
    .select("id, username, full_name, role, created_at")
    .single();

  if (profileError) {
    const { error: rollbackError } = await admin.auth.admin.deleteUser(created.user.id);
    if (rollbackError) {
      console.error("Failed to remove Auth user after profile creation failed:", rollbackError.message);
    }
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  return NextResponse.json({ user: profile }, { status: 201 });
}

export async function PATCH(request: Request) {
  const context = await getAdminContext();
  if ("response" in context) return context.response;

  let input: { id?: unknown; full_name?: unknown; role?: unknown; password?: unknown };
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  if (typeof input.id !== "string") {
    return NextResponse.json({ error: "A profile id is required." }, { status: 400 });
  }
  if (input.id === context.user.id && input.role === "cashier") {
    return NextResponse.json({ error: "You cannot remove your own administrator role." }, { status: 400 });
  }

  const updates: { full_name?: string; role?: "admin" | "cashier" } = {};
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
  if (input.password !== undefined && (typeof input.password !== "string" || input.password.length < 8)) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  let admin: ReturnType<typeof createSupabaseAdminClient>;
  try {
    admin = createSupabaseAdminClient();
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Server admin client is not configured." }, { status: 503 });
  }
  if (Object.keys(updates).length) {
    const { error } = await admin.from("profiles").update(updates).eq("id", input.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (input.password !== undefined) {
    if (typeof input.password !== "string") return NextResponse.json({ error: "Invalid password." }, { status: 400 });
    const { error } = await admin.auth.admin.updateUserById(input.id, { password: input.password });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { data, error } = await admin
    .from("profiles")
    .select("id, username, full_name, role, created_at")
    .eq("id", input.id)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ user: data });
}
