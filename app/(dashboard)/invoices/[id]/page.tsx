"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";

interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  sort_order: number;
}

interface EmailLog {
  id: string;
  email_type: string;
  recipient_email: string;
  sent_at: string;
  status?: string;
}

interface Invoice {
  id: string;
  invoice_number: string;
  status: "draft" | "sent" | "paid" | "cancelled";
  issue_date: string;
  due_date: string;
  notes?: string;
  payment_terms?: string;
  sent_at?: string;
  paid_at?: string;
  clients?: { name: string; email: string; company_name?: string };
  invoice_items?: InvoiceItem[];
  email_log?: EmailLog[];
}

function formatAmount(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

function getTotal(items: InvoiceItem[]): number {
  return (items || []).reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
}

const statusColors: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  sent: "bg-blue-50 text-blue-700",
  paid: "bg-green-50 text-green-700",
  cancelled: "bg-red-50 text-red-600",
};

const emailTypeLabels: Record<string, string> = {
  invoice_sent: "Invoice sent",
  followup_day3: "Follow-up (day 3)",
  followup_day7: "Follow-up (day 7)",
  followup_day14: "Follow-up (day 14)",
  paid_notification: "Payment received",
};

export default function InvoicePage() {
  const params = useParams();
  const router = useRouter();
  const invoiceId = params.id as string;

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInvoice = useCallback(async () => {
    const res = await fetch(`/api/invoices/${invoiceId}`);
    if (res.ok) {
      const data = await res.json();
      setInvoice(data);
    }
    setLoading(false);
  }, [invoiceId]);

  useEffect(() => {
    loadInvoice();
  }, [loadInvoice]);

  async function handleSend() {
    setSending(true);
    setError(null);
    const res = await fetch(`/api/invoices/${invoiceId}/send`, { method: "POST" });
    if (res.ok) {
      await loadInvoice();
    } else {
      const data = await res.json();
      setError(data.error || "Failed to send invoice");
    }
    setSending(false);
  }

  if (loading) {
    return <div className="p-8 text-sm text-gray-400">Loading...</div>;
  }

  if (!invoice) {
    return <div className="p-8 text-sm text-gray-500">Invoice not found.</div>;
  }

  const total = getTotal(invoice.invoice_items || []);

  return (
    <div className="p-8 max-w-2xl">
      <button
        onClick={() => router.push("/invoices")}
        className="text-sm text-gray-400 hover:text-gray-700 mb-6 flex items-center gap-1"
      >
        ← Back to invoices
      </button>

      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Invoice #{invoice.invoice_number}</h1>
          <div className="flex items-center gap-3 mt-2">
            <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${statusColors[invoice.status]}`}>
              {invoice.status}
            </span>
            {invoice.clients && (
              <span className="text-sm text-gray-500">{invoice.clients.name}</span>
            )}
          </div>
        </div>
        {invoice.status === "draft" && (
          <button
            onClick={handleSend}
            disabled={sending}
            className="bg-gray-900 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-700 disabled:opacity-50 transition-colors"
          >
            {sending ? "Sending..." : "Send invoice"}
          </button>
        )}
      </div>

      {error && (
        <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Invoice details */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <div className="grid grid-cols-2 gap-4 mb-6 text-sm">
          <div>
            <p className="text-gray-400">Client</p>
            <p className="font-medium text-gray-900">{invoice.clients?.name}</p>
            {invoice.clients?.company_name && (
              <p className="text-gray-500">{invoice.clients.company_name}</p>
            )}
            <p className="text-gray-500">{invoice.clients?.email}</p>
          </div>
          <div className="text-right">
            <div className="mb-2">
              <p className="text-gray-400">Issue date</p>
              <p className="font-medium">{new Date(invoice.issue_date).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="text-gray-400">Due date</p>
              <p className="font-medium">{new Date(invoice.due_date).toLocaleDateString()}</p>
            </div>
          </div>
        </div>

        {/* Line items */}
        <div className="border-t border-gray-100 pt-4">
          <div className="grid grid-cols-12 gap-2 text-xs text-gray-400 font-medium uppercase tracking-wide mb-2">
            <div className="col-span-6">Description</div>
            <div className="col-span-2 text-right">Qty</div>
            <div className="col-span-2 text-right">Rate</div>
            <div className="col-span-2 text-right">Total</div>
          </div>
          {(invoice.invoice_items || []).map((item) => (
            <div key={item.id} className="grid grid-cols-12 gap-2 text-sm py-2 border-t border-gray-50">
              <div className="col-span-6 text-gray-900">{item.description}</div>
              <div className="col-span-2 text-right text-gray-600">{item.quantity}</div>
              <div className="col-span-2 text-right text-gray-600">{formatAmount(item.unit_price)}</div>
              <div className="col-span-2 text-right font-medium text-gray-900">{formatAmount(item.quantity * item.unit_price)}</div>
            </div>
          ))}
          <div className="flex justify-end mt-4 pt-4 border-t border-gray-100">
            <div className="text-right">
              <p className="text-sm text-gray-400">Total</p>
              <p className="text-2xl font-bold text-gray-900">{formatAmount(total)}</p>
            </div>
          </div>
        </div>

        {invoice.notes && (
          <div className="border-t border-gray-100 pt-4 mt-4">
            <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-1">Notes</p>
            <p className="text-sm text-gray-700">{invoice.notes}</p>
          </div>
        )}
      </div>

      {/* Email log timeline */}
      {invoice.email_log && invoice.email_log.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">Email timeline</h2>
          <div className="space-y-3">
            {invoice.email_log.map((log) => (
              <div key={log.id} className="flex items-start gap-3">
                <div className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${log.status === "sent" ? "bg-green-400" : "bg-red-400"}`} />
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {emailTypeLabels[log.email_type] || log.email_type}
                  </p>
                  <p className="text-xs text-gray-400">
                    {new Date(log.sent_at).toLocaleString()} · {log.recipient_email}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
