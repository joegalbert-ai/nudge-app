import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createServiceClient } from "@/lib/supabase/service";
import { sendPaidNotificationEmail } from "@/lib/emails";
import type { User, Client, InvoiceItem } from "@/lib/types";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(request: Request) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const service = createServiceClient();

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const invoiceId = session.metadata?.invoice_id;

    if (invoiceId && session.mode === "payment") {
      // Mark invoice as paid
      await service
        .from("invoices")
        .update({ status: "paid", paid_at: new Date().toISOString() })
        .eq("id", invoiceId);

      // Record payment
      await service.from("payments").insert({
        invoice_id: invoiceId,
        stripe_checkout_session_id: session.id,
        stripe_payment_intent_id:
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : null,
        amount_cents: session.amount_total || 0,
        currency: session.currency || "usd",
        paid_at: new Date().toISOString(),
      });

      // Get invoice + user for notification
      const { data: invoice } = await service
        .from("invoices")
        .select("*, clients(*), invoice_items(*), users(*)")
        .eq("id", invoiceId)
        .single();

      if (invoice?.users && invoice?.clients) {
        const typedInvoice = {
          ...invoice,
          clients: invoice.clients as unknown as Client,
          invoice_items: (invoice.invoice_items || []) as unknown as InvoiceItem[],
        };
        await sendPaidNotificationEmail(
          typedInvoice as Parameters<typeof sendPaidNotificationEmail>[0],
          invoice.users as unknown as User
        );

        // Log paid notification (ignore duplicate constraint)
        await service.from("email_log").upsert(
          {
            invoice_id: invoiceId,
            email_type: "paid_notification",
            recipient_email: (invoice.users as unknown as User).email,
            status: "sent",
          },
          { onConflict: "invoice_id,email_type", ignoreDuplicates: true }
        );
      }
    }

    // Handle subscription checkout
    if (
      session.mode === "subscription" &&
      session.customer &&
      session.subscription
    ) {
      const userId = session.metadata?.user_id;
      if (userId) {
        const subId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription.id;
        const sub = await stripe.subscriptions.retrieve(subId);

        await service
          .from("users")
          .update({
            plan: "paid",
            stripe_customer_id:
              typeof session.customer === "string"
                ? session.customer
                : session.customer.id,
          })
          .eq("id", userId);

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const subAny = sub as any;
        await service.from("subscriptions").upsert(
          {
            user_id: userId,
            stripe_subscription_id: subId,
            stripe_price_id: sub.items.data[0]?.price.id,
            status: sub.status,
            current_period_end: subAny.current_period_end
              ? new Date(subAny.current_period_end * 1000).toISOString()
              : null,
          },
          { onConflict: "user_id" }
        );
      }
    }
  }

  if (event.type === "customer.subscription.updated") {
    const sub = event.data.object as Stripe.Subscription;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const subAny = sub as any;
    const { data: existingSub } = await service
      .from("subscriptions")
      .select("user_id")
      .eq("stripe_subscription_id", sub.id)
      .single();

    if (existingSub) {
      await service
        .from("subscriptions")
        .update({
          status: sub.status,
          current_period_end: subAny.current_period_end
            ? new Date(subAny.current_period_end * 1000).toISOString()
            : null,
        })
        .eq("stripe_subscription_id", sub.id);

      const plan = sub.status === "active" ? "paid" : "free";
      await service
        .from("users")
        .update({ plan })
        .eq("id", existingSub.user_id);
    }
  }

  if (event.type === "customer.subscription.deleted") {
    const sub = event.data.object as Stripe.Subscription;
    const { data: existingSub } = await service
      .from("subscriptions")
      .select("user_id")
      .eq("stripe_subscription_id", sub.id)
      .single();

    if (existingSub) {
      await service
        .from("subscriptions")
        .update({ status: "cancelled" })
        .eq("stripe_subscription_id", sub.id);
      await service
        .from("users")
        .update({ plan: "free" })
        .eq("id", existingSub.user_id);
    }
  }

  return NextResponse.json({ received: true });
}
