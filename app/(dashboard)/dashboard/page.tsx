import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import Link from "next/link";

function formatAmount(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

function getInvoiceTotal(items: { quantity: number; unit_price: number }[]): number {
  return (items || []).reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
}

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const service = createServiceClient();

  const today = new Date().toISOString().split("T")[0];
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [{ data: userProfile }, { data: allInvoices }] = await Promise.all([
    service.from("users").select("*").eq("id", user.id).single(),
    service
      .from("invoices")
      .select("*, clients(*), invoice_items(*)")
      .eq("user_id", user.id),
  ]);

  const invoices = allInvoices || [];

  const unpaidInvoices = invoices.filter(
    (inv) => inv.status === "sent" && inv.due_date >= today
  );
  const overdueInvoices = invoices.filter(
    (inv) => inv.status === "sent" && inv.due_date < today
  );
  const paidThisMonth = invoices.filter(
    (inv) =>
      inv.status === "paid" &&
      inv.paid_at &&
      new Date(inv.paid_at) >= startOfMonth
  );

  const unpaidTotal = unpaidInvoices.reduce((sum, inv) => sum + getInvoiceTotal(inv.invoice_items || []), 0);
  const overdueTotal = overdueInvoices.reduce((sum, inv) => sum + getInvoiceTotal(inv.invoice_items || []), 0);
  const paidTotal = paidThisMonth.reduce((sum, inv) => sum + getInvoiceTotal(inv.invoice_items || []), 0);

  // Free tier counter — invoices sent this month
  const monthlyCount = invoices.filter(
    (inv) =>
      inv.status !== "cancelled" &&
      new Date(inv.created_at) >= startOfMonth
  ).length;

  const isPro = userProfile?.plan === "paid";
  const showUpgradeBanner = !isPro && monthlyCount >= 4;

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 mt-1 text-sm">Welcome back{userProfile?.name ? `, ${userProfile.name}` : ""}.</p>
      </div>

      {showUpgradeBanner && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between">
          <div>
            <p className="text-amber-800 font-medium text-sm">
              {monthlyCount >= 5
                ? "You've hit the free limit — upgrade to send more invoices."
                : `You've used ${monthlyCount} of 5 free invoices this month. One left before you hit the limit.`}
            </p>
          </div>
          <Link
            href="/billing"
            className="ml-4 shrink-0 bg-amber-800 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-amber-900 transition-colors"
          >
            Upgrade — $9/mo
          </Link>
        </div>
      )}

      {/* Stats grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-sm text-gray-500 mb-1">Unpaid</p>
          <p className="text-3xl font-bold text-gray-900">{formatAmount(unpaidTotal)}</p>
          <p className="text-sm text-gray-400 mt-1">{unpaidInvoices.length} invoice{unpaidInvoices.length !== 1 ? "s" : ""}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-sm text-gray-500 mb-1">Overdue</p>
          <p className="text-3xl font-bold text-red-600">{formatAmount(overdueTotal)}</p>
          <p className="text-sm text-gray-400 mt-1">{overdueInvoices.length} invoice{overdueInvoices.length !== 1 ? "s" : ""}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-sm text-gray-500 mb-1">Paid this month</p>
          <p className="text-3xl font-bold text-green-600">{formatAmount(paidTotal)}</p>
          <p className="text-sm text-gray-400 mt-1">{paidThisMonth.length} invoice{paidThisMonth.length !== 1 ? "s" : ""}</p>
        </div>
      </div>

      {/* Invoice counter */}
      {!isPro && (
        <div className="bg-white rounded-xl border border-gray-200 p-4 mb-8 flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-700 font-medium">
              {monthlyCount} of 5 invoices used this month
            </p>
            <div className="mt-2 w-64 bg-gray-100 rounded-full h-2">
              <div
                className={`h-2 rounded-full transition-all ${monthlyCount >= 5 ? "bg-red-500" : monthlyCount >= 4 ? "bg-amber-500" : "bg-gray-900"}`}
                style={{ width: `${Math.min(100, (monthlyCount / 5) * 100)}%` }}
              />
            </div>
          </div>
          <Link href="/billing" className="text-sm text-gray-500 hover:text-gray-900 underline">
            Upgrade to Pro
          </Link>
        </div>
      )}

      {/* Quick actions */}
      <div className="flex gap-3">
        <Link
          href="/invoices/new"
          className="bg-gray-900 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-700 transition-colors"
        >
          New invoice
        </Link>
        <Link
          href="/invoices"
          className="bg-white text-gray-700 px-5 py-2.5 rounded-lg text-sm font-medium border border-gray-300 hover:bg-gray-50 transition-colors"
        >
          View all invoices
        </Link>
      </div>

      {/* Recent overdue invoices */}
      {overdueInvoices.length > 0 && (
        <div className="mt-8">
          <h2 className="text-base font-semibold text-gray-900 mb-3">Overdue invoices</h2>
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
            {overdueInvoices.slice(0, 5).map((inv) => (
              <Link
                key={inv.id}
                href={`/invoices/${inv.id}`}
                className="flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    #{inv.invoice_number} — {(inv.clients as { name: string } | null)?.name}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">Due {new Date(inv.due_date).toLocaleDateString()}</p>
                </div>
                <span className="text-sm font-semibold text-red-600">
                  {formatAmount(getInvoiceTotal(inv.invoice_items || []))}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
