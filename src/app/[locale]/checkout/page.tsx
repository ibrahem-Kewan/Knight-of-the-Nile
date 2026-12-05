import { getTranslations } from "next-intl/server";
import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { tournamentDue } from "@/lib/payments/tournament-due";
import { InstapayCheckout } from "@/components/checkout/instapay-checkout";

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ context?: string; id?: string; amount?: string; title?: string; currency?: string }>;
}) {
  await requireAuth();
  const sp = await searchParams;
  const t = await getTranslations("checkout");
  const supabase = await createClient();

  const { data: settings } = await supabase
    .from("payment_settings")
    .select("instapay_name, instapay_handle, instapay_phone")
    .eq("id", 1)
    .maybeSingle();

  const context = (["course", "tournament", "event"].includes(sp.context ?? "") ? sp.context : "course") as
    | "course"
    | "tournament"
    | "event";
  let amount = Number(sp.amount ?? 0) || 0;
  let currency = sp.currency ?? "EGP";

  // Tournament: the amount due (base + extra per distance, PR-19) comes from the DB, never the URL.
  // Already declared payments (pending/paid) are subtracted: adding a distance later asks only its extra.
  let breakdown: { base: number; extraPerDistance: number; extraCount: number; total: number; declared: number } | undefined;
  let nothingDue = false;
  if (context === "tournament") {
    const due = sp.id ? await tournamentDue(supabase, sp.id) : null;
    amount = due?.due ?? 0;
    currency = due?.currency ?? currency;
    nothingDue = !!due && due.total > 0 && due.due <= 0;
    if (due && ((due.extraPerDistance > 0 && due.distances > 1) || due.declared > 0)) {
      breakdown = {
        base: due.base,
        extraPerDistance: due.extraPerDistance,
        extraCount: Math.max(due.distances - 1, 0),
        total: due.total,
        declared: due.declared,
      };
    }
  }

  if (nothingDue) {
    return (
      <div className="container max-w-xl px-4 py-10 sm:px-6">
        <h1 className="mb-6 font-display text-3xl text-gold">{t("title")}</h1>
        <p role="status" className="rounded-lg border border-success/40 bg-success/10 p-6 text-center text-success">
          {t("nothingDue")}
        </p>
      </div>
    );
  }

  return (
    <div className="container max-w-xl px-4 py-10 sm:px-6">
      <h1 className="mb-6 font-display text-3xl text-gold">{t("title")}</h1>
      <InstapayCheckout
        context={context}
        refId={sp.id ?? ""}
        amount={amount}
        currency={currency}
        title={sp.title ?? t("title")}
        breakdown={breakdown}
        settings={(settings ?? {}) as any}
      />
    </div>
  );
}
