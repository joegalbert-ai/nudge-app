import { createServiceClient } from "@/lib/supabase/service";

export default async function PaySuccessPage({
  params,
}: {
  params: { invoiceId: string };
}) {
  const { invoiceId } = params;

  const service = createServiceClient();
  const { data: invoice } = await service
    .from("invoices")
    .select("*, clients(*), invoice_items(*), users(*)")
    .eq("id", invoiceId)
    .single();

  const items = (invoice?.invoice_items || []) as { quantity: number; unit_price: number }[];
  const total = items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);

  const formattedAmount = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(total);

  const freelancerName = (invoice?.users as { name: string } | null)?.name || "your freelancer";
  const invoiceNumber = invoice?.invoice_number || "";

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <div className="text-5xl mb-6">✅</div>
        <h1 className="text-2xl font-bold text-gray-900 mb-3">Payment received</h1>
        {invoiceNumber && (
          <p className="text-gray-600 mb-2">
            Invoice #{invoiceNumber} — {formattedAmount}
          </p>
        )}
        <p className="text-gray-500 text-sm">
          {freelancerName} will receive a notification. You should receive a receipt from Stripe shortly.
        </p>
        <div className="mt-8 p-4 bg-white rounded-xl border border-gray-200">
          <p className="text-xs text-gray-400">
            Powered by Nudge — invoice autopilot for freelancers
          </p>
        </div>
      </div>
    </div>
  );
}
