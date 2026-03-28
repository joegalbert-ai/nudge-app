"use client";

import { useState, useEffect } from "react";

interface Settings {
  name: string;
  email: string;
  business_name: string;
  reply_to_email: string;
  payment_terms: string;
  email_templates: {
    followup_day3?: { subject: string; body: string };
    followup_day7?: { subject: string; body: string };
    followup_day14?: { subject: string; body: string };
  };
}

const defaultTemplates = {
  followup_day3: {
    subject: "Quick note on Invoice #{{invoice_number}}",
    body: "Hi {{client_name}},\n\nJust a heads up — Invoice #{{invoice_number}} for {{amount}} came due a few days ago.\n\nYou can pay here: {{payment_link}}\n\nThanks,\n{{freelancer_name}}",
  },
  followup_day7: {
    subject: "Invoice #{{invoice_number}} is now 7 days overdue",
    body: "Hi {{client_name}},\n\nFollowing up on Invoice #{{invoice_number}} for {{amount}}, which was due on {{due_date}}.\n\nPayment link: {{payment_link}}\n\n{{freelancer_name}}",
  },
  followup_day14: {
    subject: "Final notice — Invoice #{{invoice_number}} ({{amount}})",
    body: "Hi {{client_name}},\n\nThis is a final notice for Invoice #{{invoice_number}} — {{amount}} — now 14 days overdue.\n\nPlease arrange payment: {{payment_link}}\n\n{{freelancer_name}}",
  },
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>({
    name: "",
    email: "",
    business_name: "",
    reply_to_email: "",
    payment_terms: "Net 30",
    email_templates: defaultTemplates,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data) {
          setSettings({
            name: data.name || "",
            email: data.email || "",
            business_name: data.business_name || "",
            reply_to_email: data.reply_to_email || data.email || "",
            payment_terms: data.payment_terms || "Net 30",
            email_templates: {
              ...defaultTemplates,
              ...(data.email_templates || {}),
            },
          });
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);

    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });

    if (res.ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } else {
      const data = await res.json();
      setError(data.error || "Failed to save settings");
    }
    setSaving(false);
  }

  function updateTemplate(
    key: "followup_day3" | "followup_day7" | "followup_day14",
    field: "subject" | "body",
    value: string
  ) {
    setSettings((s) => ({
      ...s,
      email_templates: {
        ...s.email_templates,
        [key]: {
          ...(s.email_templates[key] || defaultTemplates[key]),
          [field]: value,
        },
      },
    }));
  }

  if (loading) return <div className="p-8 text-sm text-gray-400">Loading...</div>;

  return (
    <div className="p-8 max-w-2xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
      </div>

      {error && (
        <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}
      {saved && (
        <div className="mb-6 p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
          Settings saved.
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Profile */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Profile</h2>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Your name *</label>
              <input
                type="text"
                value={settings.name}
                onChange={(e) => setSettings({ ...settings, name: e.target.value })}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Business name</label>
              <input
                type="text"
                value={settings.business_name}
                onChange={(e) => setSettings({ ...settings, business_name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email"
                value={settings.email}
                readOnly
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-500 cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reply-to email</label>
              <input
                type="email"
                value={settings.reply_to_email}
                onChange={(e) => setSettings({ ...settings, reply_to_email: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Default payment terms</label>
            <input
              type="text"
              value={settings.payment_terms}
              onChange={(e) => setSettings({ ...settings, payment_terms: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
              placeholder="e.g. Net 30"
            />
          </div>
        </div>

        {/* Email templates */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-6">
          <div>
            <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Email templates</h2>
            <p className="text-xs text-gray-400 mt-1">
              Variables: <code className="text-xs bg-gray-100 px-1 rounded">{"{{client_name}}"}</code> <code className="text-xs bg-gray-100 px-1 rounded">{"{{invoice_number}}"}</code> <code className="text-xs bg-gray-100 px-1 rounded">{"{{amount}}"}</code> <code className="text-xs bg-gray-100 px-1 rounded">{"{{due_date}}"}</code> <code className="text-xs bg-gray-100 px-1 rounded">{"{{payment_link}}"}</code> <code className="text-xs bg-gray-100 px-1 rounded">{"{{freelancer_name}}"}</code>
            </p>
          </div>

          {(
            [
              { key: "followup_day3" as const, label: "Day 3 follow-up (paid plan only)" },
              { key: "followup_day7" as const, label: "Day 7 follow-up" },
              { key: "followup_day14" as const, label: "Day 14 follow-up (paid plan only)" },
            ] as const
          ).map(({ key, label }) => (
            <div key={key} className="border-t border-gray-100 pt-5">
              <p className="text-sm font-medium text-gray-700 mb-3">{label}</p>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Subject</label>
                  <input
                    type="text"
                    value={settings.email_templates[key]?.subject || ""}
                    onChange={(e) => updateTemplate(key, "subject", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Body</label>
                  <textarea
                    value={settings.email_templates[key]?.body || ""}
                    onChange={(e) => updateTemplate(key, "body", e.target.value)}
                    rows={5}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 resize-none font-mono"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="bg-gray-900 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-700 disabled:opacity-50 transition-colors"
        >
          {saving ? "Saving..." : "Save settings"}
        </button>
      </form>
    </div>
  );
}
