"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceRoleClient, isServiceRoleConfigured } from "@/lib/supabase/service";
import { requireSession, isAdminStaff } from "@/lib/auth/session";
import { recordAuditEvent } from "@/lib/audit/log";
import { generateTempPassword, tempPasswordExpiry } from "@/lib/projects/temp-password";
import { LOGIN_INVITE_SUBJECT, renderLoginInviteEmailHtml } from "@/lib/projects/login-invite-email";
import { sendEmail } from "@/lib/notifications/email";
import { isUndeliverableAddress } from "@/lib/notifications/undeliverable";

export interface CreateStaffState {
  error: string | null;
  /** Shown once to the admin, who passes it on. Never logged, emailed or stored. */
  tempPassword: string | null;
  email: string | null;
  expiresAt: string | null;
  emailStatus: "sent" | "failed" | "not_configured" | null;
}

export interface StaffRoleState {
  error: string | null;
  message: string | null;
}

const PATH = "/inspect/organisation/staff-access";
const NOTHING: CreateStaffState = { error: null, tempPassword: null, email: null, expiresAt: null, emailStatus: null };
const CREATE_LIMIT_PER_HOUR = 20;
const ROLE_LABEL = { admin: "JAGS Admin", inspector: "JAGS Field Engineer" } as const;
type StaffRole = keyof typeof ROLE_LABEL;

function parseRole(value: FormDataEntryValue | null): StaffRole | null {
  return value === "admin" || value === "inspector" ? value : null;
}

/**
 * Creates a JAGS staff login (Admin or Field Engineer) with a temporary password that must be changed at first
 * sign-in. JAGS Admin only. The account starts with no access grant, so it sees no client data until an admin
 * gives it one on the same screen. If any step fails the new login is deleted again.
 */
export async function createStaffAccountAction(_prev: CreateStaffState, formData: FormData): Promise<CreateStaffState> {
  const session = await requireSession();
  if (!isAdminStaff(session)) return { ...NOTHING, error: "Only a JAGS Admin can create a staff account." };

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = parseRole(formData.get("staff_role"));
  if (!fullName || fullName.length > 120) return { ...NOTHING, error: "Enter the person's full name (up to 120 characters)." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ...NOTHING, error: "Enter a valid email address." };
  if (!role) return { ...NOTHING, error: "Choose a role." };
  if (!isServiceRoleConfigured()) {
    return { ...NOTHING, error: "Creating logins isn't configured in this environment (SUPABASE_SERVICE_ROLE_KEY missing)." };
  }

  const service = createSupabaseServiceRoleClient();

  const { count } = await service
    .from("audit_log" as never)
    .select("id", { count: "exact", head: true })
    .eq("actor_id", session.userId)
    .in("action", ["staff_account_created", "login_provisioned"])
    .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if ((count ?? 0) >= CREATE_LIMIT_PER_HOUR) return { ...NOTHING, error: "Too many logins created in the last hour. Try again later." };

  const { data: existing } = await service
    .from("users")
    .select("id")
    .ilike("email", email.replace(/[%_\\]/g, (m) => `\\${m}`))
    .maybeSingle<{ id: string }>();
  if (existing) return { ...NOTHING, error: "An account with that email already exists." };

  const tempPassword = generateTempPassword();
  const expiresAt = tempPasswordExpiry();
  const { data: created, error: createError } = await service.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { full_name: fullName },
    app_metadata: { must_change_password: true, temp_password_expires_at: expiresAt },
  });
  if (createError || !created?.user) {
    console.error(`[staff-access] createUser failed: ${createError?.message ?? "unknown error"}`);
    return { ...NOTHING, error: "Could not create the account. Check the email address and try again." };
  }
  const userId = created.user.id;

  // The sign-up trigger has made a plain profile row; turn it into a staff one.
  const { data: updated, error: profileError } = await service
    .from("users")
    .update({ is_jags_staff: true, staff_role: role, must_change_password: true })
    .eq("id", userId)
    .select("id");
  if (profileError || !updated?.length) {
    console.error(`[staff-access] profile update failed: ${profileError?.message ?? "no profile row"}`);
    const { error: undoError } = await service.auth.admin.deleteUser(userId);
    if (undoError) console.error(`[staff-access] rollback failed for ${userId}: ${undoError.message}`);
    return {
      ...NOTHING,
      error: undoError
        ? "The account could not be finished or removed. Deactivate it by email below before trying again."
        : "Could not finish setting up the account, so nothing was created. Try again.",
    };
  }

  await recordAuditEvent(await createSupabaseServerClient(), {
    organizationId: null,
    entityType: "user",
    entityId: userId,
    action: "staff_account_created",
    actorId: session.userId,
    summary: `Staff account created for ${fullName} (${email}) as ${ROLE_LABEL[role]}`,
    changes: { staff_role: role },
  });
  revalidatePath(PATH);

  let emailStatus: CreateStaffState["emailStatus"] = "not_configured";
  if (process.env.RESEND_API_KEY && !isUndeliverableAddress(email)) {
    try {
      await sendEmail({
        toEmail: email,
        subject: LOGIN_INVITE_SUBJECT,
        html: renderLoginInviteEmailHtml({ appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "", loginEmail: email, expiresAt }),
      });
      emailStatus = "sent";
    } catch (err) {
      console.error(`[staff-access] login email failed: ${err instanceof Error ? err.message : "unknown"}`);
      emailStatus = "failed";
    }
  }
  return { error: null, tempPassword, email, expiresAt, emailStatus };
}

/**
 * Changes a staff account between Admin and Field Engineer. JAGS Admin only, never your own account. The
 * database refuses to demote the last active admin with global access.
 */
export async function changeStaffRoleAction(_prev: StaffRoleState, formData: FormData): Promise<StaffRoleState> {
  const session = await requireSession();
  if (!isAdminStaff(session)) return { error: "Only a JAGS Admin can change a staff role.", message: null };

  const userId = String(formData.get("user_id") ?? "").trim();
  const role = parseRole(formData.get("staff_role"));
  if (!userId || !role) return { error: "Choose a role.", message: null };
  if (userId === session.userId) return { error: "You can't change your own role. Ask another JAGS Admin.", message: null };

  const supabase = await createSupabaseServerClient();
  const { data: target } = await supabase
    .from("users")
    .select("id, full_name, email, is_jags_staff, staff_role")
    .eq("id", userId)
    .maybeSingle<{ id: string; full_name: string; email: string; is_jags_staff: boolean; staff_role: StaffRole | null }>();
  if (!target?.is_jags_staff) return { error: "That user is not a JAGS staff account.", message: null };

  // No stored role has always meant Admin.
  const current: StaffRole = target.staff_role ?? "admin";
  if (current === role) return { error: `${target.full_name} is already a ${ROLE_LABEL[role]}.`, message: null };

  const { data: updated, error } = await supabase
    .from("users")
    .update({ staff_role: role })
    .eq("id", userId)
    .eq("is_jags_staff", true)
    .select("id");
  if (error || !updated?.length) {
    return {
      error: error?.message.includes("last active JAGS Admin")
        ? "This is the last active JAGS Admin with global access, so the role can't be changed. Make someone else an admin first."
        : "Could not change the role. Check you have permission and try again.",
      message: null,
    };
  }

  await recordAuditEvent(supabase, {
    organizationId: null,
    entityType: "user",
    entityId: userId,
    action: "staff_role_changed",
    actorId: session.userId,
    summary: `${target.full_name} (${target.email}) changed from ${ROLE_LABEL[current]} to ${ROLE_LABEL[role]}`,
    changes: { from: current, to: role },
  });
  revalidatePath(PATH);
  return { error: null, message: `${target.full_name} is now a ${ROLE_LABEL[role]}.` };
}
