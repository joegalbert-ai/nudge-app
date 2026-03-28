-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  name text NOT NULL,
  business_name text,
  logo_url text,
  reply_to_email text NOT NULL,
  plan text NOT NULL DEFAULT 'free',
  stripe_customer_id text UNIQUE,
  email_templates jsonb,
  created_at timestamptz DEFAULT now()
);

-- Clients table
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  company_name text,
  deleted_at timestamptz,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, email)
);

-- Invoices table
CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id),
  invoice_number text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  issue_date date NOT NULL,
  due_date date NOT NULL,
  notes text,
  payment_terms text,
  stripe_checkout_session_id text,
  sent_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, invoice_number)
);

-- Invoice items table
CREATE TABLE IF NOT EXISTS public.invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity numeric(10,2) NOT NULL DEFAULT 1,
  unit_price numeric(10,2) NOT NULL,
  sort_order int NOT NULL DEFAULT 0
);

-- Payments table
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id),
  stripe_payment_intent_id text UNIQUE,
  stripe_checkout_session_id text UNIQUE,
  amount_cents int NOT NULL,
  currency text NOT NULL DEFAULT 'usd',
  paid_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Email log table
CREATE TABLE IF NOT EXISTS public.email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  email_type text NOT NULL,
  recipient_email text NOT NULL,
  sent_at timestamptz DEFAULT now(),
  resend_message_id text,
  status text,
  UNIQUE(invoice_id, email_type)
);

-- Subscriptions table
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) UNIQUE,
  stripe_subscription_id text UNIQUE,
  stripe_price_id text,
  status text,
  current_period_end timestamptz,
  created_at timestamptz DEFAULT now()
);

-- RLS Policies
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- Users policies
CREATE POLICY "Users can view own profile" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.users FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.users FOR INSERT WITH CHECK (auth.uid() = id);

-- Clients policies
CREATE POLICY "Users can manage own clients" ON public.clients FOR ALL USING (auth.uid() = user_id);

-- Invoices policies
CREATE POLICY "Users can manage own invoices" ON public.invoices FOR ALL USING (auth.uid() = user_id);

-- Invoice items policies (via invoice owner)
CREATE POLICY "Users can manage own invoice items" ON public.invoice_items FOR ALL USING (
  EXISTS (SELECT 1 FROM public.invoices WHERE invoices.id = invoice_items.invoice_id AND invoices.user_id = auth.uid())
);

-- Payments policies
CREATE POLICY "Users can view own payments" ON public.payments FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.invoices WHERE invoices.id = payments.invoice_id AND invoices.user_id = auth.uid())
);

-- Email log policies
CREATE POLICY "Users can view own email log" ON public.email_log FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.invoices WHERE invoices.id = email_log.invoice_id AND invoices.user_id = auth.uid())
);

-- Subscriptions policies
CREATE POLICY "Users can view own subscription" ON public.subscriptions FOR SELECT USING (auth.uid() = user_id);

-- Service role bypass (for API routes using service role key)
CREATE POLICY "Service role full access on users" ON public.users FOR ALL TO service_role USING (true);
CREATE POLICY "Service role full access on clients" ON public.clients FOR ALL TO service_role USING (true);
CREATE POLICY "Service role full access on invoices" ON public.invoices FOR ALL TO service_role USING (true);
CREATE POLICY "Service role full access on invoice_items" ON public.invoice_items FOR ALL TO service_role USING (true);
CREATE POLICY "Service role full access on payments" ON public.payments FOR ALL TO service_role USING (true);
CREATE POLICY "Service role full access on email_log" ON public.email_log FOR ALL TO service_role USING (true);
CREATE POLICY "Service role full access on subscriptions" ON public.subscriptions FOR ALL TO service_role USING (true);

-- Public access for payment page (clients paying invoices)
CREATE POLICY "Public can view invoice for payment" ON public.invoices FOR SELECT USING (true);
CREATE POLICY "Public can view invoice items for payment" ON public.invoice_items FOR SELECT USING (true);
CREATE POLICY "Public can view clients for payment" ON public.clients FOR SELECT USING (true);
