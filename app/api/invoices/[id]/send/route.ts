import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { sendInvoiceEmail } from "@/lib/emails";
import type { User, Client, InvoiceItem } from "@/lib/types";

export async function POST(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const service = createServiceClient();

  // Get user profile
  const { data: userProfile } = await service
    .from("users")
    .select("*")
    .eq("id", authUser.id)
    .single();

  if (!userProfile)
    return NextResponse.json(
      { error: "User profile not found" },
      { status: 404 }
    );

  // Free tier check — count sent invoices this month
  if (userProfile.plan === "free") {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const { count } = await service
      .from("invoices")
      .select("id", { count: "exact" })
      .eq("user_id", authUser.id)
      .in("status", ["sent", "paid"])
      .gte("sent_at", startOfMonth.toISOString());

    if ((count || 0) >= 5) {
      return NextResponse.json(
        {
          error:
            "Free tier limit reached. Upgrade to Nudge Pro to send more invoices.",
          code: "FREE_TIER_LIMIT",
        },
        { status: 403 }
      );
    }
  }

  // Get invoice
  const { data: invoice, error: invoiceError } = await service
    .from("invoices")
    .select("*, clients(*), invoice_items(*)")
    .eq("id", params.id)
    .eq("user_id", authUser.id)
    .single();

  if (invoiceError || !invoice)
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  if (invoice.status !== "draft")
    return NextResponse.json(
      { error: "Invoice already sent" },
      { status: 400 }
    );
  if (!invoice.clients)
    return NextResponse.json({ error: "Client not found" }, { status: 404 });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const typedInvoice = invoice as unknown as {
    id: string;
    invoice_number: string;
    due_date: string;
    notes?: string;
    clients: Client;
    invoice_items: InvoiceItem[];
    status: string;
    paid_at?: string;
    user_id: string;
    client_id: string;
    issue_date: string;
    created_at: string;
  };

  const emailResult = await sendInvoiceEmail(
    typedInvoice as Parameters<typeof sendInvoiceEmail>[0],
    userProfile as User,
    appUrl
  );

  // Update invoice status
  await service
    .from("invoices")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("id", params.id);

  // Log email
  await service.from("email_log").insert({
    invoice_id: params.id,
    email_type: "invoice_sent",
    recipient_email: invoice.clients.email,
    resend_message_id: emailResult?.id,
    status: emailResult ? "sent" : "failed",
  });

  return NextResponse.json({ success: true });
}
