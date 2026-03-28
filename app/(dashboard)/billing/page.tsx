"use client";

import { useState, useEffect } from "react";

interface UserPlan {
  plan: string;
  stripe_customer_id?: string;
}

export default function BillingPage() {
  const [userPlan, setUserPlan] = useState<UserPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [upgrading, setUpgrading] = useState(false);
  const [managing, setManaging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        setUserPlan({ plan: data.plan || "free", stripe_customer_id: data.stripe_customer_id });
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function handleUpgrade() {
    setUpgrading(true);
    setError(null);
    const res = await fetch("/api/billing/upgrade", { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      window.location.href = data.url;
    } else {
      const data = await res.json();
      setError(data.error || "Failed to start checkout");
    }
    setUpgrading(false);
  }

  async function handleManage() {
    setManaging(true);
    setError(null);
    const res = await fetch("/api/billing/portal", { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      window.location.href = data.url;
    } else {
      const data = await res.json();
      setError(data.error || "Failed to open billing portal");
    }
    setManaging(false);
  }

  if (loading) return <div className="p-8 text-sm text-gray-400">Loading...</div>;

  const isPro = userPlan?.plan === "paid";

  return (
    <div className="p-8 max-w-xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Billing</h1>
      </div>

      {error && (
        <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-base font-semibold text-gray-900">
              {isPro ? "Nudge Pro" : "Nudge Free"}
            </p>
            <p className="text-sm text-gray-500 mt-0.5">
              {isPro ? "$9/month" : "Up to 5 invoices/month"}
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-3 py-1 rounded-full ${
              isPro ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"
            }`}
          >
            {isPro ? "Active" : "Free"}
          </span>
        </div>

        <div className="border-t border-gray-100 pt-5">
          {isPro ? (
            <div>
              <p className="text-sm text-gray-700 mb-4">
                You have full access — unlimited invoices, day 3/7/14 follow-up sequences.
              </p>
              <button
                onClick={handleManage}
                disabled={managing}
                className="bg-white text-gray-700 px-5 py-2.5 rounded-lg text-sm font-medium border border-gray-300 hover:bg-gray-50 disabled:opacity-50 transition-colors"
              >
                {managing ? "Opening..." : "Manage subscription"}
              </button>
            </div>
          ) : (
            <div>
              <div className="mb-5 space-y-2">
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <span className="text-green-500">✓</span> Unlimited invoices per month
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <span className="text-green-500">✓</span> Day 3, 7, and 14 follow-up sequences
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <span className="text-green-500">✓</span> Custom email templates
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-400 line-through">
                  Free plan: 5 invoices/month, day 7 follow-up only
                </div>
              </div>
              <button
                onClick={handleUpgrade}
                disabled={upgrading}
                className="bg-gray-900 text-white px-6 py-3 rounded-lg text-sm font-semibold hover:bg-gray-700 disabled:opacity-50 transition-colors"
              >
                {upgrading ? "Redirecting..." : "Upgrade to Pro — $9/month"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
