-- Stash Isolated Schema Migration (Supabase Postgres + Strict RLS)
-- Keeps all Stash couples data 100% isolated from any other project in Supabase.

CREATE SCHEMA IF NOT EXISTS stash;

CREATE TABLE IF NOT EXISTS stash.households (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'Our Stash',
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stash.household_members (
  household_id UUID NOT NULL REFERENCES stash.households(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'partner' CHECK (role IN ('owner', 'partner')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, user_id)
);

CREATE TABLE IF NOT EXISTS stash.invites (
  code TEXT PRIMARY KEY,
  household_id UUID NOT NULL REFERENCES stash.households(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  invitee_name TEXT NOT NULL DEFAULT '',
  used_by UUID REFERENCES auth.users(id),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '14 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Strictly isolated per-person private AI context (Partner A and Partner B NEVER cross!)
CREATE TABLE IF NOT EXISTS stash.partner_contexts (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES stash.households(id) ON DELETE CASCADE,
  onboarded BOOLEAN NOT NULL DEFAULT false,
  profile_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stash.envelopes (
  id TEXT NOT NULL,
  household_id UUID NOT NULL REFERENCES stash.households(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_es TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  target_amount NUMERIC(12,2) NOT NULL DEFAULT 1000,
  icon TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#10B981',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (household_id, id)
);

CREATE TABLE IF NOT EXISTS stash.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES stash.households(id) ON DELETE CASCADE,
  envelope_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  amount NUMERIC(12,2) NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('deposit', 'withdrawal')),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stash.occasions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES stash.households(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  event_date DATE NOT NULL,
  target_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  saved_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  envelope_id TEXT NOT NULL DEFAULT 'pleasure',
  kind TEXT NOT NULL DEFAULT 'birthday' CHECK (kind IN ('birthday', 'anniversary', 'bill', 'goal')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Nelson Nash Family Bank: self-loans from your own pool for cash-flowing assets
CREATE TABLE IF NOT EXISTS stash.family_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES stash.households(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  principal NUMERIC(12,2) NOT NULL,
  repaid NUMERIC(12,2) NOT NULL DEFAULT 0,
  self_interest_pct NUMERIC(5,2) NOT NULL DEFAULT 5.0,
  monthly_cashflow_est NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'repaid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable Row Level Security on every table
ALTER TABLE stash.households ENABLE ROW LEVEL SECURITY;
ALTER TABLE stash.household_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE stash.invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE stash.partner_contexts ENABLE ROW LEVEL SECURITY;
ALTER TABLE stash.envelopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE stash.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE stash.occasions ENABLE ROW LEVEL SECURITY;
ALTER TABLE stash.family_loans ENABLE ROW LEVEL SECURITY;

-- Helper: user belongs to household
CREATE OR REPLACE FUNCTION stash.is_member(hid UUID) RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM stash.household_members
    WHERE household_id = hid AND user_id = auth.uid()
  );
$$;

-- Shared household policies
CREATE POLICY "members_read_household" ON stash.households FOR SELECT USING (stash.is_member(id));
CREATE POLICY "members_all_envelopes" ON stash.envelopes FOR ALL USING (stash.is_member(household_id));
CREATE POLICY "members_all_transactions" ON stash.transactions FOR ALL USING (stash.is_member(household_id));
CREATE POLICY "members_all_occasions" ON stash.occasions FOR ALL USING (stash.is_member(household_id));
CREATE POLICY "members_all_loans" ON stash.family_loans FOR ALL USING (stash.is_member(household_id));

-- STRICT per-person isolation: Partner A can NEVER read or write Partner B's private context
CREATE POLICY "owner_only_private_context" ON stash.partner_contexts
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
