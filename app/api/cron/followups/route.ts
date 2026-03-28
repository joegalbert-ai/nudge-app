import { NextResponse } from "next/server";
import { differenceInDays } from "date-fns";
import { createServiceClient } from "@/lib/supabase/service";
import { sendFollowUpEmail } from "@/lib/emails";
import type { User, Client, InvoiceItem } from "@/lib/types";

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceClient();
  const today = new Date();

  // Get all sent invoices with user and client info
  const { data: invoices, error } = await service
    .from("invoices")
    .select("*, clients(*), invoice_items(*), users(*)")
    .eq("status", "sent");

  if (error) {
    console.error("Cron error fetching invoices:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || "https://localhost:3000";
  const results = { sent: 0, skipped: 0, errors: 0 };

  for (const invoice of invoices || []) {
    const daysOverdue = differenceInDays(today, new Date(invoice.due_date));
    const userPlan = (invoice.users as unknown as User)?.plan || "free";

    const toSend: Array<
      "followup_day3" | "followup_day7" | "followup_day14"
    > = [];

    if (daysOverdue === 3 && userPlan === "paid")
      toSend.push("followup_day3");
    if (daysOverdue === 7) toSend.push("followup_day7"); // free + paid
    if (daysOverdue === 14 && userPlan === "paid")
      toSend.push("followup_day14");

    for (const emailType of toSend) {
      // Check if already sent
      const { data: existing } = await service
        .from("email_log")
        .select("id")
        .eq("invoice_id", invoice.id)
        .eq("email_type", emailType)
        .single();

      if (existing) {
        results.skipped++;
        continue;
      }

      // Send follow-up
      try {
        const typedInvoice = {
          ...invoice,
          clients: invoice.clients as unknown as Client,
          invoice_items: (invoice.invoice_items || []) as unknown as InvoiceItem[],
        };
        const emailResult = await sendFollowUpEmail(
          typedInvoice as Parameters<typeof sendFollowUpEmail>[0],
          invoice.users as unknown as User,
          emailType,
          appUrl
        );

        await service.from("email_log").insert({
          invoice_id: invoice.id,
          email_type: emailType,
          recipient_email:
            (invoice.clients as unknown as Client)?.email || "",
          resend_message_id: emailResult?.id,
          status: emailResult ? "sent" : "failed",
        });

        results.sent++;
      } catch (err) {
        console.error(
          `Error sending ${emailType} for invoice ${invoice.id}:`,
          err
        );
        results.errors++;
      }
    }
  }

  return NextResponse.json({ success: true, ...results });
}
