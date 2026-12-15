"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "../_lib/auth";
import { createClient } from "../_lib/supabase/server";

export type PasswordState = { message: string } | null;

// Minimum 12 characters (design/PORTAL_PLAN.md section 4). 72 is bcrypt's limit: Supabase refuses
// longer passwords.
const passwordForm = z
  .object({
    password: z.string().min(12, "Use at least 12 characters.").max(72, "Use at most 72 characters."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two passwords do not match.", path: ["confirm"] });

/** Sets or replaces the signed-in user's password (after an invite, a reset link, or any time). */
export async function setPasswordAction(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const { supabase } = await requireUser();
  const parsed = passwordForm.safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? "Check the password." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { message: "Choose a password you have not used before." };
    if (error.code === "weak_password") return { message: "That password is too weak. Choose a longer one." };
    if (error.code === "reauthentication_needed") {
      return { message: "For your security, sign in again with a link, then set the password." };
    }
    console.error("[portal auth] set password failed", { status: error.status, code: error.code });
    return { message: "The password could not be saved. Try again." };
  }
  redirect("/portal?password=set");
}

/** Signs out this device only (scope "local"): the technician's other devices stay signed in. */
export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/portal/login");
}
