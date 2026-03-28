import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

export async function GET(request: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const service = createServiceClient();

  let query = service
    .from("invoices")
    .select("*, clients(*), invoice_items(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const { items, ...invoiceData } = body;
  const service = createServiceClient();

  const { data: invoice, error: invoiceError } = await service
    .from("invoices")
    .insert({ ...invoiceData, user_id: user.id, status: "draft" })
    .select()
    .single();

  if (invoiceError)
    return NextResponse.json({ error: invoiceError.message }, { status: 500 });

  if (items && items.length > 0) {
    const { error: itemsError } = await service.from("invoice_items").insert(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      items.map((item: any, i: number) => ({
        ...item,
        invoice_id: invoice.id,
        sort_order: i,
      }))
    );
    if (itemsError)
      return NextResponse.json({ error: itemsError.message }, { status: 500 });
  }

  const { data: full } = await service
    .from("invoices")
    .select("*, clients(*), invoice_items(*)")
    .eq("id", invoice.id)
    .single();

  return NextResponse.json(full, { status: 201 });
}
