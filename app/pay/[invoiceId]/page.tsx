import { redirect } from "next/navigation";
import { createServiceClient } from "@/lib/supabase/service";
import Stripe from "stripe";

interface InvoiceItem {
  quantity: number;
  unit_price: number;
  description: string;
}

export default async function PayPage({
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

  if (!invoice) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-xl font-semibold text-gray-900">Invoice not found</h1>
          <p className="text-gray-500 mt-2 text-sm">This invoice may have been cancelled or does not exist.</p>
        </div>
      </div>
    );
  }

  if (invoice.status === "paid") {
    redirect(`/pay/${invoiceId}/success`);
  }

  if (invoice.status === "cancelled") {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-xl font-semibold text-gray-900">Invoice cancelled</h1>
          <p className="text-gray-500 mt-2 text-sm">This invoice has been cancelled.</p>
        </div>
      </div>
    );
  }

  const items = (invoice.invoice_items || []) as InvoiceItem[];
  const total = items.reduce((sum: number, item: InvoiceItem) => sum + item.quantity * item.unit_price, 0);
  const totalCents = Math.round(total * 100);

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "usd",
          unit_amount: totalCents,
          product_data: {
            name: `Invoice #${invoice.invoice_number}`,
            description: `From ${(invoice.users as { name: string } | null)?.name || "Freelancer"}`,
          },
        },
        quantity: 1,
      },
    ],
    metadata: {
      invoice_id: invoiceId,
    },
    payment_intent_data: {
      metadata: {
        invoice_id: invoiceId,
      },
    },
    customer_email: (invoice.clients as { email: string } | null)?.email || undefined,
    success_url: `${appUrl}/pay/${invoiceId}/success`,
    cancel_url: `${appUrl}/pay/${invoiceId}`,
  });

  if (session.url) {
    redirect(session.url);
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-center">
        <p className="text-gray-500 text-sm">Redirecting to payment...</p>
      </div>
    </div>
  );
}
