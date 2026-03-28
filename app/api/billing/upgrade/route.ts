import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceClient();
  const { data: userProfile } = await service
    .from("users")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!userProfile) {
    return NextResponse.json({ error: "User profile not found" }, { status: 404 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [
      {
        price: process.env.STRIPE_PRO_PRICE_ID!,
        quantity: 1,
      },
    ],
    customer: userProfile.stripe_customer_id || undefined,
    customer_email: userProfile.stripe_customer_id ? undefined : userProfile.email,
    metadata: {
      user_id: user.id,
    },
    success_url: `${appUrl}/billing?success=1`,
    cancel_url: `${appUrl}/billing`,
  });

  return NextResponse.json({ url: session.url });
}
