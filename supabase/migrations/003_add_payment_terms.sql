-- Add payment_terms column to users table if not exists
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS payment_terms text;
