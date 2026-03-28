import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const service = createServiceClient();
  const { data, error } = await service
    .from("invoices")
    .select("*, clients(*), invoice_items(*), email_log(*)")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const { items, ...invoiceData } = body;
  const service = createServiceClient();

  // Only allow updating drafts
  const { data: existing } = await service
    .from("invoices")
    .select("status")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();

  if (!existing || existing.status !== "draft") {
    return NextResponse.json(
      { error: "Can only edit draft invoices" },
      { status: 400 }
    );
  }

  const { data, error } = await service
    .from("invoices")
    .update(invoiceData)
    .eq("id", params.id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  if (items) {
    await service.from("invoice_items").delete().eq("invoice_id", params.id);
    if (items.length > 0) {
      await service.from("invoice_items").insert(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        items.map((item: any, i: number) => ({
          ...item,
          invoice_id: params.id,
          sort_order: i,
        }))
      );
    }
  }

  return NextResponse.json(data);
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const service = createServiceClient();
  const { error } = await service
    .from("invoices")
    .update({ status: "cancelled" })
    .eq("id", params.id)
    .eq("user_id", user.id)
    .neq("status", "paid");

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
