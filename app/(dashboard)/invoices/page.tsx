"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";

interface Invoice {
  id: string;
  invoice_number: string;
  status: "draft" | "sent" | "paid" | "cancelled";
  due_date: string;
  created_at: string;
  clients?: { name: string; email: string };
  invoice_items?: { quantity: number; unit_price: number }[];
}

function formatAmount(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

function getTotal(items: { quantity: number; unit_price: number }[]): number {
  return (items || []).reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
}

const statusColors: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  sent: "bg-blue-50 text-blue-700",
  paid: "bg-green-50 text-green-700",
  cancelled: "bg-red-50 text-red-600",
};

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  const loadInvoices = useCallback(async () => {
    const url = filter !== "all" ? `/api/invoices?status=${filter}` : "/api/invoices";
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      setInvoices(data);
    }
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    loadInvoices();
  }, [loadInvoices]);

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Invoices</h1>
        </div>
        <Link
          href="/invoices/new"
          className="bg-gray-900 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-700 transition-colors"
        >
          New invoice
        </Link>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6">
        {["all", "draft", "sent", "paid", "cancelled"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors capitalize ${
              filter === s
                ? "bg-gray-900 text-white"
                : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-sm text-gray-400">Loading...</div>
      ) : invoices.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
          <p className="text-gray-500 text-sm">No invoices found.</p>
          <Link
            href="/invoices/new"
            className="mt-4 inline-block text-sm text-gray-900 underline hover:no-underline"
          >
            Create your first invoice
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {invoices.map((inv) => (
            <Link
              key={inv.id}
              href={`/invoices/${inv.id}`}
              className="flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-center gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    #{inv.invoice_number}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {inv.clients?.name || "Unknown client"} · Due {new Date(inv.due_date).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${statusColors[inv.status] || statusColors.draft}`}>
                  {inv.status}
                </span>
                <span className="text-sm font-semibold text-gray-900">
                  {formatAmount(getTotal(inv.invoice_items || []))}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
