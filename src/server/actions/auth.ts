"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loginSchema, registerSchema } from "@/lib/validations/auth";
import { roleHome } from "@/config/roles";
import { createAdminClient } from "@/lib/supabase/admin";

export type ActionState = { error?: string } | undefined;

/** Marks a legacy unconfirmed account as confirmed (server only, service role). */
async function confirmLegacyAccount(email: string): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const { data: row } = await admin.from("profiles").select("id").eq("email", email.trim().toLowerCase()).maybeSingle();
    if (!row) return false;
    const { error } = await admin.auth.admin.updateUserById(row.id, { email_confirm: true });
    if (error) {
      console.error("[login] legacy confirm failed", error.status, error.code ?? error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.error("[login] legacy confirm threw", e);
    return false;
  }
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "errLoginInvalid" };

  const supabase = await createClient();
  let { error } = await supabase.auth.signInWithPassword(parsed.data);

  // Accounts created before e-mail confirmation was dropped may still be "unconfirmed". GoTrue
  // only reports this after the password was verified, so confirm the account and retry once.
  if (error?.code === "email_not_confirmed") {
    if (await confirmLegacyAccount(parsed.data.email)) {
      ({ error } = await supabase.auth.signInWithPassword(parsed.data));
    }
  }
  if (error) return { error: "errLoginFailed" };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user!.id)
    .single();

  if (!profile || profile.status !== "active") redirect("/pending");
  redirect(roleHome[profile.role as keyof typeof roleHome] ?? "/");
}

export async function registerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  // One account per person: a signed-in user cannot register again from this session.
  {
    const {
      data: { user: current },
    } = await (await createClient()).auth.getUser();
    if (current) return { error: "errAlreadySignedIn" };
  }

  const parsed = registerSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    phone: formData.get("phone"),
    registrationType: formData.get("registration_type"),
  });
  if (!parsed.success) {
    // No default type: the user must choose one explicitly.
    if (!formData.get("registration_type")) return { error: "errTypeRequired" };
    return { error: "errInvalidFields" };
  }
  const isTeam = parsed.data.registrationType === "team";

  // Team accounts must pick a real, active coach — validated before creating the account.
  let coachId: string | null = null;
  if (isTeam) {
    coachId = String(formData.get("coach_id") || "").trim() || null;
    if (!coachId) return { error: "errCoachRequired" };
    const { data: coach } = await (await createClient())
      .from("profiles")
      .select("id")
      .eq("id", coachId)
      .eq("role", "coach")
      .eq("status", "active")
      .maybeSingle();
    if (!coach) return { error: "errCoachRequired" };
  }

  // No e-mail confirmation at sign-up: the account is created already confirmed and the user is
  // signed in right away. E-mails are only used for password reset (and other mail-only flows).
  // The profile + pending coach request are written by handle_new_user() (migration 0046) from
  // user_metadata. The service role is used only here, after the input was validated above.
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      first_name: parsed.data.firstName,
      last_name: parsed.data.lastName,
      phone: parsed.data.phone,
      registration_type: parsed.data.registrationType,
      coach_id: coachId,
    },
  });
  if (error) {
    // The email already has an account: no second registration.
    if (error.code === "email_exists" || error.code === "user_already_exists" || /already (been )?registered/i.test(error.message)) {
      return { error: "errEmailTaken" };
    }
    if (error.code === "weak_password") return { error: "errInvalidFields" };
    console.error("[register] createUser failed", error.status, error.code ?? error.message);
    return { error: "errSignupFailed" };
  }

  const supabase = await createClient();
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (signInErr) {
    // Account exists but the automatic sign-in failed: ask the user to log in manually.
    console.error("[register] auto sign-in failed", signInErr.status, signInErr.code ?? signInErr.message);
    return { error: "errSignupLoginFailed" };
  }

  // Athletes are active immediately; their dashboard unlocks after a coach approves them.
  redirect("/athlete");
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
