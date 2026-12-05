"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAuth, requireRole } from "@/lib/auth/session";
import { tournamentDue } from "@/lib/payments/tournament-due";

type Res = { ok?: boolean; error?: string };

/** Payer submits an InstaPay transfer reference; recorded as a pending payment. */
export async function submitInstapayPayment(input: {
  context: "course" | "tournament" | "event";
  refId: string;
  amount: number;
  externalRef: string;
}): Promise<Res> {
  const me = await requireAuth();
  if (!input.externalRef?.trim()) return { error: "no-ref" };

  const supabase = await createClient();

  // Tournament amounts are computed on the server (base + extra per distance, PR-19) — the amount the
  // browser sends is ignored. The DB trigger (0051) enforces the same and keeps the breakdown.
  let amount = Number(input.amount) || 0;
  let currency: string | undefined;
  if (input.context === "tournament") {
    const due = await tournamentDue(supabase, input.refId);
    if (!due) return { error: "not-found" };
    if (due.due <= 0) return { error: "errNothingDue" };
    amount = due.due;
    currency = due.currency;
  }

  const { error } = await supabase.from("payments").insert({
    payer_id: me.id,
    provider: "instapay",
    status: "pending",
    amount,
    ...(currency ? { currency } : {}),
    context: input.context,
    ref_id: input.refId || null,
    external_ref: input.externalRef.trim(),
  });
  if (error) {
    if (error.message?.includes("payment_nothing_due")) return { error: "errNothingDue" };
    console.error("[payments]", error.message);
    return { error: "failed" };
  }
  return { ok: true };
}

/** Admin updates the InstaPay recipient shown at checkout. */
export async function updatePaymentSettings(formData: FormData): Promise<Res> {
  await requireRole(["super_admin", "admin"]);
  const supabase = await createClient();
  const str = (k: string) => String(formData.get(k) || "").trim();
  const { error } = await supabase
    .from("payment_settings")
    .update({
      instapay_name: str("instapay_name"),
      instapay_handle: str("instapay_handle"),
      instapay_phone: str("instapay_phone"),
      instructions_ar: str("instructions_ar"),
      instructions_en: str("instructions_en"),
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) { console.error("[payments]", error.message); return { error: "failed" }; }
  revalidatePath("/admin/payments");
  return { ok: true };
}

/** Admin confirms a manual payment. */
export async function markPaymentPaid(paymentId: string): Promise<Res> {
  await requireRole(["super_admin", "admin"]);
  const supabase = await createClient();
  const { error } = await supabase
    .from("payments")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", paymentId);
  if (error) { console.error("[payments]", error.message); return { error: "failed" }; }
  revalidatePath("/admin/payments");
  return { ok: true };
}
