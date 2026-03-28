export interface User {
  id: string;
  email: string;
  name: string;
  business_name?: string;
  logo_url?: string;
  reply_to_email: string;
  plan: "free" | "paid";
  stripe_customer_id?: string;
  email_templates?: EmailTemplates;
  created_at: string;
}

export interface Client {
  id: string;
  user_id: string;
  name: string;
  email: string;
  company_name?: string;
  deleted_at?: string;
  created_at: string;
}

export interface Invoice {
  id: string;
  user_id: string;
  client_id: string;
  invoice_number: string;
  status: "draft" | "sent" | "paid" | "cancelled";
  issue_date: string;
  due_date: string;
  notes?: string;
  payment_terms?: string;
  stripe_checkout_session_id?: string;
  sent_at?: string;
  paid_at?: string;
  created_at: string;
  clients?: Client;
  invoice_items?: InvoiceItem[];
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  sort_order: number;
}

export interface Payment {
  id: string;
  invoice_id: string;
  stripe_payment_intent_id?: string;
  stripe_checkout_session_id?: string;
  amount_cents: number;
  currency: string;
  paid_at: string;
  created_at: string;
}

export interface EmailLog {
  id: string;
  invoice_id: string;
  email_type: string;
  recipient_email: string;
  sent_at: string;
  resend_message_id?: string;
  status?: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  stripe_subscription_id?: string;
  stripe_price_id?: string;
  status?: string;
  current_period_end?: string;
  created_at: string;
}

export interface EmailTemplates {
  followup_day3?: { subject: string; body: string };
  followup_day7?: { subject: string; body: string };
  followup_day14?: { subject: string; body: string };
}
