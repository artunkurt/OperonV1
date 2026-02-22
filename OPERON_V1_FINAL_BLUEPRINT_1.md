# OPERON V1 — Final Claude Code Execution Blueprint
## Built on Real Working Extension Analysis + Confirmed Improvements
### Single Source of Truth · Production-Grade · Claude Code Ready · Supabase MCP Native

> **HOW TO USE:** Give this entire file to Claude Code and say:
> *"Read this entire document carefully, then begin Phase 1. Ask me before moving to the next phase."*
>
> **SUPABASE MCP:** This project uses the Supabase MCP server. Claude Code will:
> - Execute all SQL migrations directly — no copy-pasting into Supabase Dashboard
> - Deploy Edge Functions via MCP
> - Create database webhooks via MCP
> - Verify schema after each phase with SQL queries

---

## ARCHITECTURE DECISIONS (FINAL — DO NOT CHANGE)

| Topic | Decision | Reason |
|-------|----------|--------|
| Labels | Stay in `chrome.storage.local`, personal per user | Every user has different label names. Scanning takes seconds. No cloud needed. |
| Firebase | Completely removed | Replaced by Supabase Realtime. One service, zero extra cost. |
| Offer queue | Synced to Supabase | Survives browser restarts. Boss sees live status. |
| Source group | Configurable per company in Supabase | Every company monitors a different WhatsApp group for offers. |
| Duplicate detection | Team-wide via Supabase | Prevents two salespeople sending to same group simultaneously. |
| Backend | Supabase only | Auth + DB + Realtime + Edge Functions in one. |
| Frontend | Next.js 14 + TypeScript + Tailwind + shadcn/ui | |
| Extension | Existing code kept, Operon layer added on top | Do not rewrite what works. |

---

## SECTION 0 — HOW THE EXISTING EXTENSION WORKS

The existing extension (`WhatsApp Offer Router v2.1`, 2943 lines) has been fully analyzed.
This is what it does — understand this before touching anything:

**Core workflow:**
1. User opens WhatsApp Web
2. Clicks **"🔍 Labels"** in popup → extension scans WhatsApp Labels tab DOM → extracts label names
3. Each label stored **personally** in `chrome.storage.local` with: name, keywords, priceType (CNF/FOB/ANY), removePrice flag
4. Extension monitors **"OFFER FORMAT ONLY"** group (hardcoded — we make this configurable)
5. New WTS message detected → added to pending queue in popup
6. User clicks **"▶ Work"** → revision window opens → user edits offer text
7. Extension navigates to each matching label → pastes message to each group chat
8. Confirm window → user clicks **"Send All"** → messages sent one by one
9. Offer marked completed

**Key facts from real code:**
```javascript
// WTS detection — must start with "WTS" and be >50 chars
if (rawText.length < 50 || !rawText.toUpperCase().startsWith('WTS')) return;

// Smart pacing (configurable, do not change)
let settings = {
  pasteSpeed: 300,           // ms before pasting
  cycleSpeed: 800,           // ms between switching chats
  sendSpeed: 1000,           // ms between sends
  idleTimeout: 30000,        // 30s idle → auto-away
  scanInterval: 5000,        // ms between WTS scans
  duplicateWindowMinutes: 5  // local duplicate cooldown
};

// 3-method paste system (handles WhatsApp restrictions)
// Method 1: ClipboardEvent → Method 2: execCommand → Method 3: innerHTML

// 6 DOM selector fallbacks for message detection
// span._ao3e → span.copyable-text → span.selectable-text →
// div[data-pre-plain-text] span → div[role="row"] span → message-in/out span

// Auto-away after idle
function isUserIdle() { return (Date.now() - state.lastActivityTime) >= settings.idleTimeout; }
```

**Label object (personal, chrome.storage.local only — never goes to Supabase):**
```javascript
{
  name: "Apple Buyers EU",        // from the user's own WhatsApp label
  keywords: ["iphone", "apple"],  // user's own keywords for auto-matching
  priceType: "cnf",               // "cnf" | "fob" | "any"
  removePrice: false              // strip price from offer before sending
}
```

**What we keep exactly as-is:**
- Label scanning from WhatsApp DOM
- Label config (personal, chrome.storage.local)
- WTS offer detection
- Revision window
- Label routing and group sending
- Smart pacing
- Phone number sending
- Date-based offer scanning
- 3-method paste system
- All 6 DOM selector fallbacks

**What we change/add:**
- ❌ Remove: All Firebase code
- ✅ Add: Supabase event layer (fire-and-forget)
- ✅ Change: Hardcoded source group → configurable per company
- ✅ Add: Offer queue synced to Supabase
- ✅ Add: Team-wide duplicate protection via Supabase

---

## SECTION 1 — TECHNOLOGY STACK

```bash
# Web app setup
npx create-next-app@latest web-app --typescript --tailwind --app --src-dir
cd web-app
npx shadcn@latest init
# NOTE: package was renamed from shadcn-ui to shadcn — use shadcn@latest
npm install @supabase/supabase-js @supabase/ssr recharts framer-motion lucide-react date-fns
```

`.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
# ⚠️ NEVER prefix SERVICE_ROLE_KEY with NEXT_PUBLIC_ — server-side only, never expose to browser
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## SECTION 2 — DATABASE SCHEMA

**Using Supabase MCP:** Claude Code executes this schema directly. After running, verify:
```sql
SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;
```

Run this entire block via Supabase MCP:

```sql
-- ============================================================
-- COMPANIES
-- ============================================================
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  subscription_plan TEXT NOT NULL DEFAULT 'starter'
    CHECK (subscription_plan IN ('starter', 'pro', 'enterprise')),
  max_whatsapp_accounts INTEGER NOT NULL DEFAULT 1,
  source_group_name TEXT NOT NULL DEFAULT 'OFFER FORMAT ONLY',
  -- Each company sets their own WhatsApp group to monitor for offers
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- USERS
-- ============================================================
CREATE TABLE users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'sales' CHECK (role IN ('boss', 'sales')),
  display_name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Europe/London',
  working_days INTEGER[] NOT NULL DEFAULT '{1,2,3,4,5}',
  -- 1=Monday, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat, 7=Sun
  working_start_time TIME NOT NULL DEFAULT '09:00',
  working_end_time TIME NOT NULL DEFAULT '18:00',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- WHATSAPP ACCOUNTS
-- ============================================================
CREATE TABLE whatsapp_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id),
  phone_number TEXT,
  session_status TEXT NOT NULL DEFAULT 'disconnected'
    CHECK (session_status IN ('connected', 'disconnected')),
  last_active_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- OFFER QUEUE
-- Persists across browser restarts. Boss sees live status.
-- Replaces Chrome memory queue + Firebase queue.
-- ============================================================
CREATE TABLE offer_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id),
  offer_hash TEXT NOT NULL,           -- extension's hashCode() of the offer
  offer_text_preview TEXT,            -- first 200 chars
  offer_time TEXT,                    -- "14:32" from WhatsApp timestamp
  offer_date TEXT,                    -- "21/2/2026" from WhatsApp timestamp
  source_group TEXT,                  -- which group it was detected in
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'working', 'completed', 'skipped')),
  assigned_to UUID REFERENCES users(id),
  worked_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,           -- set when offer is fully processed
  labels_sent_to TEXT[],
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(company_id, offer_hash)      -- no duplicate offers per company
);

-- ============================================================
-- OFFER EVENTS (audit log — one row per completed offer)
-- kpi_computed: idempotency flag — prevents double-counting if webhook fires twice
-- is_after_hours: set by Edge Function based on user's working_hours settings
-- ============================================================
CREATE TABLE offer_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  company_id UUID NOT NULL REFERENCES companies(id),
  account_id UUID REFERENCES whatsapp_accounts(id),
  offer_queue_id UUID REFERENCES offer_queue(id),
  offer_hash TEXT NOT NULL,
  offer_text_preview TEXT,
  offer_time TEXT,
  offer_date TEXT,
  labels_sent_to TEXT[],
  groups_reached INTEGER DEFAULT 0,
  is_after_hours BOOLEAN NOT NULL DEFAULT FALSE,
  kpi_computed BOOLEAN NOT NULL DEFAULT FALSE,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- DISTRIBUTION EVENTS (one row per label per send session)
-- kpi_computed: idempotency flag — prevents double-counting on webhook retry
-- ============================================================
CREATE TABLE distribution_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  company_id UUID NOT NULL REFERENCES companies(id),
  account_id UUID REFERENCES whatsapp_accounts(id),
  offer_event_id UUID REFERENCES offer_events(id),
  label_name TEXT NOT NULL,
  groups_targeted INTEGER DEFAULT 0,
  groups_sent INTEGER DEFAULT 0,
  groups_skipped_cloud INTEGER DEFAULT 0,   -- blocked by team-wide duplicate check
  groups_skipped_local INTEGER DEFAULT 0,   -- blocked by local memory check
  message_preview TEXT,
  is_after_hours BOOLEAN NOT NULL DEFAULT FALSE,
  kpi_computed BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- GROUP SEND LOG (for team-wide duplicate detection)
-- group_name stored lowercase-normalized for consistent matching
-- message_hash: SHA-256 prefix (32 hex chars) — collision-safe
-- Before sending to any group, extension checks this table.
-- ============================================================
CREATE TABLE group_send_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id),
  user_id UUID NOT NULL REFERENCES users(id),
  group_name TEXT NOT NULL,     -- always stored lowercase
  message_hash TEXT NOT NULL,   -- SHA-256 prefix of first 200 chars
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- FOCUS / AWAY LOGS
-- ============================================================
CREATE TABLE focus_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  company_id UUID NOT NULL REFERENCES companies(id),
  status TEXT NOT NULL CHECK (status IN ('active', 'focus', 'away')),
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  was_automatic BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- DAILY KPI SUMMARIES (pre-computed cache, rebuilt from raw data)
-- ============================================================
CREATE TABLE daily_kpi_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  company_id UUID NOT NULL REFERENCES companies(id),
  date DATE NOT NULL,
  offers_processed INTEGER NOT NULL DEFAULT 0,
  labels_used INTEGER NOT NULL DEFAULT 0,
  groups_reached INTEGER NOT NULL DEFAULT 0,
  total_sends INTEGER NOT NULL DEFAULT 0,
  unique_contacts INTEGER NOT NULL DEFAULT 0,
  first_time_contacts INTEGER NOT NULL DEFAULT 0,
  replies_received INTEGER NOT NULL DEFAULT 0,
  median_response_minutes INTEGER,
  slowest_response_minutes INTEGER,
  after_hours_sends INTEGER NOT NULL DEFAULT 0,
  after_hours_replies INTEGER NOT NULL DEFAULT 0,
  away_minutes INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date)
);

-- ============================================================
-- INVITE TOKENS
-- ============================================================
CREATE TABLE invite_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id),
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(32), 'hex'),
  role TEXT NOT NULL DEFAULT 'sales' CHECK (role IN ('boss', 'sales')),
  used_by UUID REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '7 days',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- V2 TABLES — Schema pre-built, NO data population in V1.
-- These tables will be filled by future message tracking features.
-- Do NOT add any hooks or code for these in V1.
-- ============================================================
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  company_id UUID NOT NULL REFERENCES companies(id),
  account_id UUID REFERENCES whatsapp_accounts(id),
  external_id TEXT,
  chat_jid TEXT NOT NULL,
  sender_jid TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('incoming', 'outgoing')),
  raw_text TEXT,
  is_group BOOLEAN NOT NULL DEFAULT FALSE,
  timestamp TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(account_id, external_id)
);

CREATE TABLE first_contact_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  company_id UUID NOT NULL REFERENCES companies(id),
  account_id UUID REFERENCES whatsapp_accounts(id),
  contact_jid TEXT NOT NULL,
  first_contact_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(account_id, contact_jid)
);

CREATE TABLE response_times (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  company_id UUID NOT NULL REFERENCES companies(id),
  account_id UUID REFERENCES whatsapp_accounts(id),
  chat_jid TEXT NOT NULL,
  incoming_message_id UUID REFERENCES messages(id),
  response_message_id UUID REFERENCES messages(id),
  response_time_minutes INTEGER,
  date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX idx_offer_queue_company_status
  ON offer_queue(company_id, status, detected_at DESC);
CREATE INDEX idx_group_send_log_lookup
  ON group_send_log(company_id, group_name, message_hash, sent_at DESC);
CREATE INDEX idx_offer_events_user_date
  ON offer_events(user_id, DATE(processed_at));
CREATE INDEX idx_distribution_events_user
  ON distribution_events(user_id, started_at DESC);
CREATE INDEX idx_messages_user_date
  ON messages(user_id, DATE(timestamp));
CREATE INDEX idx_daily_kpi_user_date
  ON daily_kpi_summaries(user_id, date DESC);
CREATE INDEX idx_daily_kpi_company_date
  ON daily_kpi_summaries(company_id, date DESC);
CREATE INDEX idx_focus_logs_user
  ON focus_logs(user_id, started_at DESC);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE offer_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE offer_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_send_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE focus_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE first_contact_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE response_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_kpi_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE invite_tokens ENABLE ROW LEVEL SECURITY;

-- Helper functions
-- SET search_path = '' locks the search path on all SECURITY DEFINER functions.
-- Without this, an attacker could inject a malicious schema earlier in the path.
-- All table references must use the fully qualified public.tablename format.
CREATE OR REPLACE FUNCTION get_my_company_id()
RETURNS UUID AS $$
  SELECT company_id FROM public.users WHERE id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER STABLE SET search_path = '';

CREATE OR REPLACE FUNCTION is_boss()
RETURNS BOOLEAN AS $$
  SELECT role = 'boss' FROM public.users WHERE id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER STABLE SET search_path = '';

-- Apply company isolation to all tables
CREATE POLICY "company_isolation" ON users
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON whatsapp_accounts
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON offer_queue
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON offer_events
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON distribution_events
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON group_send_log
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON focus_logs
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON messages
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON first_contact_log
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON response_times
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON daily_kpi_summaries
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "company_isolation" ON invite_tokens
  FOR ALL USING (company_id = get_my_company_id());
CREATE POLICY "read_own_company" ON companies
  FOR SELECT USING (id = get_my_company_id());
CREATE POLICY "boss_update_company" ON companies
  FOR UPDATE USING (id = get_my_company_id() AND is_boss());

-- Public invite token lookup
-- Restricted to the 'anon' role only (unauthenticated requests).
-- Authenticated users from other companies must NOT be able to read this.
-- The /invite/[token] page also uses service-role client as primary method.
-- This policy is a safety net for truly unauthenticated token validation.
CREATE POLICY "public_token_lookup" ON invite_tokens
  FOR SELECT TO anon USING (expires_at > NOW() AND used_by IS NULL);

-- KPI atomic increment helper
-- p_field is whitelisted to prevent updating arbitrary columns
CREATE OR REPLACE FUNCTION increment_kpi(
  p_user_id UUID, p_company_id UUID,
  p_date DATE, p_field TEXT, p_amount INTEGER DEFAULT 1
) RETURNS VOID AS $$
BEGIN
  -- Whitelist: only allow known KPI fields
  IF p_field NOT IN (
    'offers_processed', 'labels_used', 'groups_reached', 'total_sends',
    'unique_contacts', 'first_time_contacts', 'replies_received',
    'after_hours_sends', 'after_hours_replies', 'away_minutes'
  ) THEN
    RAISE EXCEPTION 'Invalid KPI field: %', p_field;
  END IF;

  INSERT INTO public.daily_kpi_summaries (user_id, company_id, date)
  VALUES (p_user_id, p_company_id, p_date)
  ON CONFLICT (user_id, date) DO NOTHING;

  EXECUTE format(
    'UPDATE public.daily_kpi_summaries SET %I = %I + $1, updated_at = NOW()
     WHERE user_id = $2 AND date = $3',
    p_field, p_field
  ) USING p_amount, p_user_id, p_date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- Team-wide duplicate check
-- Returns TRUE if same message was sent to this group within cooldown window
-- group_name compared lowercase to match the extension's normalization
-- VOLATILE (default) — reads live data written by concurrent sessions, must NOT be STABLE
CREATE OR REPLACE FUNCTION check_group_duplicate(
  p_company_id UUID,
  p_group_name TEXT,
  p_message_hash TEXT,
  p_cooldown_minutes INTEGER DEFAULT 5
) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_send_log
    WHERE company_id = p_company_id
      AND group_name = LOWER(p_group_name)
      AND message_hash = p_message_hash
      AND sent_at > NOW() - (p_cooldown_minutes || ' minutes')::INTERVAL
  );
$$ LANGUAGE SQL SECURITY DEFINER SET search_path = '';

-- ============================================================
-- ENFORCE WHATSAPP ACCOUNT LIMIT PER COMPANY
-- companies.max_whatsapp_accounts is enforced here at DB level
-- ============================================================
CREATE OR REPLACE FUNCTION enforce_account_limit()
RETURNS TRIGGER AS $$
BEGIN
  IF (
    SELECT COUNT(*) FROM public.whatsapp_accounts WHERE company_id = NEW.company_id
  ) >= (
    SELECT max_whatsapp_accounts FROM public.companies WHERE id = NEW.company_id
  ) THEN
    RAISE EXCEPTION 'WhatsApp account limit reached for this company';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

CREATE TRIGGER check_account_limit
  BEFORE INSERT ON whatsapp_accounts
  FOR EACH ROW EXECUTE FUNCTION enforce_account_limit();

-- ============================================================
-- OFFER QUEUE STATUS TRANSITION ENFORCEMENT
-- Prevents invalid state jumps (e.g. completed → working)
-- Valid: pending→working, pending→skipped, working→completed, working→skipped
-- Re-queue allowed: completed→pending, skipped→pending
-- ============================================================
CREATE OR REPLACE FUNCTION enforce_queue_status_transition()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = NEW.status THEN RETURN NEW; END IF;
  IF NOT (
    (OLD.status = 'pending'   AND NEW.status IN ('working', 'skipped')) OR
    (OLD.status = 'working'   AND NEW.status IN ('completed', 'skipped')) OR
    (OLD.status = 'completed' AND NEW.status = 'pending') OR
    (OLD.status = 'skipped'   AND NEW.status = 'pending')
  ) THEN
    RAISE EXCEPTION 'Invalid offer_queue status transition: % → %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

CREATE TRIGGER enforce_offer_queue_transitions
  BEFORE UPDATE ON offer_queue
  FOR EACH ROW EXECUTE FUNCTION enforce_queue_status_transition();

-- ============================================================
-- NOTE: companies table has no INSERT policy intentionally.
-- The /register route MUST use the service_role Supabase client to
-- create company + user rows. Anon/authenticated clients cannot INSERT here.
-- Same applies to the users table on first registration.
-- ============================================================
```

**Cleanup jobs — run this as a SEPARATE block, only AFTER enabling pg_cron:**

Go to: Supabase Dashboard → Database → Extensions → pg_cron → Enable
Then run:

```sql
-- Delete group_send_log rows older than 30 days (prevents unbounded growth)
SELECT cron.schedule(
  'cleanup-group-send-log',
  '0 3 * * *',
  $$DELETE FROM public.group_send_log WHERE sent_at < NOW() - INTERVAL '30 days'$$
);

-- Delete expired/used invite tokens older than 90 days
SELECT cron.schedule(
  'cleanup-invite-tokens',
  '0 4 * * *',
  $$DELETE FROM public.invite_tokens WHERE expires_at < NOW() - INTERVAL '90 days'$$
);
```

---

## SECTION 3 — FILE STRUCTURE

```
operon/
├── web-app/
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx                     # redirect → /dashboard or /login
│   │   │   ├── (auth)/
│   │   │   │   ├── login/page.tsx
│   │   │   │   └── register/page.tsx
│   │   │   ├── invite/[token]/page.tsx      # uses service-role client (unauthenticated)
│   │   │   └── dashboard/
│   │   │       ├── layout.tsx               # sidebar + header shell
│   │   │       ├── page.tsx                 # sales KPI dashboard
│   │   │       ├── boss/page.tsx            # boss panel (server-side role-gated)
│   │   │       └── settings/page.tsx
│   │   ├── components/
│   │   │   ├── ui/                          # shadcn/ui
│   │   │   ├── dashboard/
│   │   │   │   ├── KPICard.tsx
│   │   │   │   ├── OfferActivityChart.tsx
│   │   │   │   ├── ResponseTimeDisplay.tsx
│   │   │   │   ├── StatusToggle.tsx
│   │   │   │   └── MonthlyProgress.tsx
│   │   │   ├── boss/
│   │   │   │   ├── OfferQueueStrip.tsx      # live offer queue (last 24h only)
│   │   │   │   ├── LeaderboardTable.tsx     # LIMIT 50, paginated
│   │   │   │   ├── EmployeeDetailDrawer.tsx
│   │   │   │   ├── TeamTrendChart.tsx
│   │   │   │   └── AwayTimeSummary.tsx
│   │   │   └── settings/
│   │   │       ├── WorkingHoursForm.tsx
│   │   │       ├── SourceGroupConfig.tsx    # boss sets monitored group name
│   │   │       ├── TeamMembersList.tsx
│   │   │       └── InviteLinkGenerator.tsx
│   │   ├── lib/
│   │   │   ├── supabase/
│   │   │   │   ├── client.ts
│   │   │   │   ├── server.ts
│   │   │   │   └── middleware.ts
│   │   │   ├── hooks/
│   │   │   │   ├── useKPIs.ts
│   │   │   │   ├── useTeamKPIs.ts           # LIMIT 50, sorted
│   │   │   │   ├── useRealtimeKPIs.ts       # cleanup: return () => supabase.removeChannel(ch)
│   │   │   │   └── useOfferQueue.ts         # cleanup: return () => supabase.removeChannel(ch)
│   │   │   └── utils/
│   │   │       ├── time.ts                  # isWithinWorkingHours() engine
│   │   │       └── actionable.ts            # isActionable() closing message filter (V2 ready)
│   │   └── types/database.ts
│   ├── middleware.ts
│   └── package.json
│
├── chrome-extension/
│   ├── manifest.json                        # Firebase removed, Supabase host_permissions added
│   ├── background.js                        # Firebase REMOVED, message router kept
│   ├── content.js                           # Original + Operon hooks + configurable group
│   ├── content.css                          # Untouched
│   ├── popup.html                           # Firebase UI removed + Operon tab added
│   ├── popup.js                             # Firebase REMOVED + Operon auth added
│   ├── icons/
│   └── operon/                              # NEW — 3 files only
│       ├── operon-config.js                 # config + session helpers + token expiry + SHA-256
│       ├── operon-api.js                    # all Supabase API calls with auto token refresh
│       └── operon-auth.js                   # login + logout + token refresh
│
└── supabase/
    ├── migrations/001_initial.sql
    └── functions/
        ├── process-offer-event/index.ts          # offer_events INSERT → increment KPIs
        ├── process-distribution-event/index.ts   # distribution_events INSERT → total_sends
        └── compute-daily-kpis/index.ts           # on-demand full KPI rebuild for a user/date
```

**Realtime subscription rule — mandatory in ALL hooks:**
Every `useEffect` that creates a Supabase realtime channel must return a cleanup:
```typescript
useEffect(() => {
  const channel = supabase.channel('kpis').on(...).subscribe()
  return () => { supabase.removeChannel(channel) }
}, [])
```

---

## SECTION 4 — EXTENSION INTEGRATION

### Step 1: What to DELETE from existing extension

**`background.js` — delete everything Firebase:**
- `FIREBASE_CONFIG` object
- `syncToFirebase()`, `forceStatusSync()`, `requestRemoteApproval()`, `clearRemoteApproval()`
- `initSessionId()` (the Firebase session one)
- All `fetch()` calls to `firebasedatabase.app`
- `firebaseEnabled`, `lastSyncTime`, `sessionId` variables
- All Firebase-related alarm handlers

**`content.js` — delete Firebase approval polling:**
- `startLocalApprovalPolling()` function
- `stopLocalApprovalPolling()` function
- All `settings.remoteSync` checks and branches
- All `requestRemoteApproval()` calls
- Firebase fetch calls in approval flow

**`popup.js` — delete Firebase UI:**
- Remote sync checkbox handler
- Session ID display and copy button handler
- `sessionId` from all state objects

**`popup.html` — delete Firebase UI elements:**
- Remote sync toggle
- Session ID display input
- Copy session button

### Step 1.5: background.js — New Structure

After deleting Firebase code, `background.js` must still handle all existing message routing.
Keep every `chrome.runtime.onMessage` handler intact — just remove the Firebase calls inside them.

```javascript
// background.js — Firebase removed. All existing message routing stays.
// The only change: remove Firebase sync calls from inside existing handlers.
// Keep: ADD_TO_QUEUE, MARK_COMPLETED, STATUS_UPDATE, GET_QUEUE, CLEAR_COMPLETED, alarms.

// Example — existing handler that called Firebase. Remove ONLY the Firebase line:
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'STATUS_UPDATE') {
    // syncToFirebase(msg.status)  ← DELETE THIS LINE (and any similar Firebase calls)
    state.currentStatus = msg.status;
    // ... rest of existing handler unchanged
  }
  // All other message handlers: keep exactly as-is, only remove Firebase calls
});

// Keep all alarm handlers that do NOT call Firebase.
// The Operon layer in content.js handles Supabase sync — background.js doesn't need to know about it.
```

### Step 2: Create `operon/operon-config.js`

```javascript
// Labels: personal, chrome.storage.local only — never touches Supabase
// Source group: company-level, fetched from Supabase on login

const OPERON_CONFIG = {
  supabaseUrl: 'YOUR_SUPABASE_URL_HERE',
  supabaseAnonKey: 'YOUR_ANON_KEY_HERE',
  appUrl: 'YOUR_WEBAPP_URL_HERE',
};

// ── Session helpers ──────────────────────────────────────────
async function getOperonSession() {
  return new Promise(resolve =>
    chrome.storage.local.get(['operonSession'], r => resolve(r.operonSession || null))
  );
}

function setOperonSession(session) {
  chrome.storage.local.set({ operonSession: session });
}

// ── Source group helpers ─────────────────────────────────────
async function getSourceGroupName() {
  return new Promise(resolve =>
    chrome.storage.local.get(['sourceGroupName'], r =>
      resolve(r.sourceGroupName || 'OFFER FORMAT ONLY')
    )
  );
}

function setSourceGroupName(name) {
  chrome.storage.local.set({ sourceGroupName: name });
}

// ── Token expiry check ───────────────────────────────────────
// Returns true if access_token is expired or expires within 60 seconds.
// Used by getValidSession() in operon-api.js to auto-refresh before API calls.
function isTokenExpired(session) {
  if (!session?.access_token) return true;
  try {
    const payload = JSON.parse(atob(session.access_token.split('.')[1]));
    return (payload.exp * 1000) < (Date.now() + 60000);
  } catch {
    return true;
  }
}

// ── Secure SHA-256 message hash ──────────────────────────────
// Used for group_send_log.message_hash — collision-safe, unlike 32-bit hashCode().
// Returns first 32 hex chars of SHA-256 (128 bits — safe for this use case).
// NOTE: offer.id (used for offer_queue.offer_hash) still uses the extension's
// existing hashCode() — do NOT change that to avoid breaking existing queue logic.
async function operonHashMessage(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode((text || '').substring(0, 200));
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 32);
}
```

### Step 3: Create `operon/operon-api.js`

```javascript
// ALL functions: fire-and-forget unless they return a value.
// Never throw, never block the extension.
// group_name values are always normalized to lowercase before storage/lookup.

// ── Token auto-refresh wrapper ───────────────────────────────
// Returns a valid session, auto-refreshing the token if it's about to expire.
// Returns null if not logged in or if refresh fails (session is cleared).
async function getValidSession() {
  const session = await getOperonSession();
  if (!session) return null;
  if (isTokenExpired(session)) {
    const refreshed = await operonRefreshToken();
    if (!refreshed) return null;
    return getOperonSession();
  }
  return session;
}

// ── 1. New offer detected in source group ────────────────────
async function operonOfferDetected(offer) {
  const session = await getValidSession();
  if (!session) return;
  const groupName = await getSourceGroupName();

  fetch(`${OPERON_CONFIG.supabaseUrl}/rest/v1/offer_queue`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': OPERON_CONFIG.supabaseAnonKey,
      'Authorization': `Bearer ${session.access_token}`,
      'Prefer': 'resolution=ignore-duplicates,return=minimal',
    },
    body: JSON.stringify({
      company_id: session.user.user_metadata.company_id,
      offer_hash: offer.id,
      offer_text_preview: (offer.text || '').substring(0, 200),
      offer_time: offer.time,
      offer_date: offer.date,
      source_group: groupName,
      status: 'pending',
    })
  }).catch(() => {});
}

// ── 2. User clicked "Work" on an offer ───────────────────────
async function operonOfferStarted(offerHash) {
  const session = await getValidSession();
  if (!session) return;
  const companyId = session.user.user_metadata.company_id;

  fetch(
    `${OPERON_CONFIG.supabaseUrl}/rest/v1/offer_queue?offer_hash=eq.${offerHash}&company_id=eq.${companyId}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'apikey': OPERON_CONFIG.supabaseAnonKey,
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        status: 'working',
        assigned_to: session.user.id,
        worked_at: new Date().toISOString(),
      })
    }
  ).catch(() => {});
}

// ── 3. Offer fully processed ─────────────────────────────────
async function operonOfferCompleted({ offerHash, labelsSentTo, groupsReached, offerTime, offerDate, offerPreview }) {
  const session = await getValidSession();
  if (!session) return;
  const companyId = session.user.user_metadata.company_id;
  const now = new Date().toISOString();

  // Mark queue row completed — completed_at is required for time-to-completion metrics
  fetch(
    `${OPERON_CONFIG.supabaseUrl}/rest/v1/offer_queue?offer_hash=eq.${offerHash}&company_id=eq.${companyId}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'apikey': OPERON_CONFIG.supabaseAnonKey,
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        status: 'completed',
        labels_sent_to: labelsSentTo,
        completed_at: now,
      })
    }
  ).catch(() => {});

  // Write audit log — is_after_hours computed server-side by Edge Function
  fetch(`${OPERON_CONFIG.supabaseUrl}/rest/v1/offer_events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': OPERON_CONFIG.supabaseAnonKey,
      'Authorization': `Bearer ${session.access_token}`,
      'Prefer': 'return=minimal',
    },
    body: JSON.stringify({
      user_id: session.user.id,
      company_id: companyId,
      offer_hash: offerHash,
      offer_text_preview: (offerPreview || '').substring(0, 100),
      offer_time: offerTime,
      offer_date: offerDate,
      labels_sent_to: labelsSentTo,
      groups_reached: groupsReached || 0,
      processed_at: now,
    })
  }).catch(() => {});
}

// ── 4. One label's distribution completed ────────────────────
// startedAt: real ISO timestamp recorded at the top of processLabel() — not estimated
// groupsSkippedCloud: count of groups blocked by team-wide duplicate check
// groupsSkippedLocal: count of groups blocked by local memory check
async function operonDistributionCompleted({ labelName, groupsTargeted, groupsSent, groupsSkippedCloud, groupsSkippedLocal, messagePreview, startedAt }) {
  const session = await getValidSession();
  if (!session) return;

  fetch(`${OPERON_CONFIG.supabaseUrl}/rest/v1/distribution_events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': OPERON_CONFIG.supabaseAnonKey,
      'Authorization': `Bearer ${session.access_token}`,
      'Prefer': 'return=minimal',
    },
    body: JSON.stringify({
      user_id: session.user.id,
      company_id: session.user.user_metadata.company_id,
      label_name: labelName,
      groups_targeted: groupsTargeted || 0,
      groups_sent: groupsSent || 0,
      groups_skipped_cloud: groupsSkippedCloud || 0,
      groups_skipped_local: groupsSkippedLocal || 0,
      message_preview: (messagePreview || '').substring(0, 100),
      started_at: startedAt || new Date().toISOString(),
      completed_at: new Date().toISOString(),
    })
  }).catch(() => {});
}

// ── 5. Log each group send for team-wide duplicate detection ─
// group_name stored lowercase-normalized to match check_group_duplicate() SQL function
async function operonLogGroupSend(groupName, messageText) {
  const session = await getValidSession();
  if (!session) return;
  const msgHash = await operonHashMessage(messageText); // SHA-256, not hashCode()

  fetch(`${OPERON_CONFIG.supabaseUrl}/rest/v1/group_send_log`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': OPERON_CONFIG.supabaseAnonKey,
      'Authorization': `Bearer ${session.access_token}`,
      'Prefer': 'return=minimal',
    },
    body: JSON.stringify({
      company_id: session.user.user_metadata.company_id,
      user_id: session.user.id,
      group_name: groupName.trim().toLowerCase(),  // normalized
      message_hash: msgHash,
      sent_at: new Date().toISOString(),
    })
  }).catch(() => {});
}

// ── 6. Check team-wide duplicate before sending ──────────────
// Returns true = already sent recently (skip), false = ok to send
// On any error or if not logged in → returns false (never blocks the extension)
async function operonCheckGroupDuplicate(groupName, messageText) {
  const session = await getValidSession();
  if (!session) return false;
  try {
    const msgHash = await operonHashMessage(messageText);
    const res = await fetch(
      `${OPERON_CONFIG.supabaseUrl}/rest/v1/rpc/check_group_duplicate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': OPERON_CONFIG.supabaseAnonKey,
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          p_company_id: session.user.user_metadata.company_id,
          p_group_name: groupName.trim().toLowerCase(),  // normalized
          p_message_hash: msgHash,
          p_cooldown_minutes: settings.duplicateWindowMinutes || 5,
        })
      }
    );
    if (!res.ok) return false;
    return await res.json(); // boolean
  } catch {
    return false;
  }
}

// ── 7. Status change ─────────────────────────────────────────
// Closes any open focus_logs row and opens a new one.
async function operonEmitStatusChange(status, wasAutomatic = false) {
  const session = await getValidSession();
  if (!session) return;

  const map = {
    monitoring: 'active', processing: 'active', awaiting_approval: 'active',
    paused: 'away', stopped: 'away', focus: 'focus', away: 'away', active: 'active'
  };
  const operonStatus = map[status] || 'active';
  const now = new Date().toISOString();

  // Close any open focus log row
  fetch(
    `${OPERON_CONFIG.supabaseUrl}/rest/v1/focus_logs?user_id=eq.${session.user.id}&ended_at=is.null`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'apikey': OPERON_CONFIG.supabaseAnonKey,
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ ended_at: now })
    }
  ).catch(() => {});

  // Open new focus log row
  fetch(`${OPERON_CONFIG.supabaseUrl}/rest/v1/focus_logs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': OPERON_CONFIG.supabaseAnonKey,
      'Authorization': `Bearer ${session.access_token}`,
      'Prefer': 'return=minimal',
    },
    body: JSON.stringify({
      user_id: session.user.id,
      company_id: session.user.user_metadata.company_id,
      status: operonStatus,
      started_at: now,
      was_automatic: wasAutomatic,
    })
  }).catch(() => {});
}

// ── 8. On login: fetch company source group name ─────────────
async function operonFetchSourceGroup() {
  const session = await getValidSession();
  if (!session) return;
  try {
    const res = await fetch(
      `${OPERON_CONFIG.supabaseUrl}/rest/v1/companies?id=eq.${session.user.user_metadata.company_id}&select=source_group_name`,
      {
        headers: {
          'apikey': OPERON_CONFIG.supabaseAnonKey,
          'Authorization': `Bearer ${session.access_token}`,
        }
      }
    );
    const data = await res.json();
    if (data[0]?.source_group_name) {
      setSourceGroupName(data[0].source_group_name);
      console.log('[Operon] Source group:', data[0].source_group_name);
    }
  } catch {
    console.warn('[Operon] Could not fetch source group — using cached/default value');
  }
}
```

### Step 4: Create `operon/operon-auth.js`

```javascript
// ── Token refresh ─────────────────────────────────────────────
// Called automatically by getValidSession() when token is near expiry.
// Also available for manual retry on 401 responses.
async function operonRefreshToken() {
  const session = await getOperonSession();
  if (!session?.refresh_token) return false;
  try {
    const res = await fetch(
      `${OPERON_CONFIG.supabaseUrl}/auth/v1/token?grant_type=refresh_token`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': OPERON_CONFIG.supabaseAnonKey,
        },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      }
    );
    const data = await res.json();
    if (data.access_token) {
      session.access_token = data.access_token;
      if (data.refresh_token) session.refresh_token = data.refresh_token;
      setOperonSession(session);
      console.log('[Operon] Token refreshed');
      return true;
    }
  } catch {}
  console.warn('[Operon] Token refresh failed — user must re-login');
  chrome.storage.local.remove(['operonSession']);
  return false;
}

// ── Login ─────────────────────────────────────────────────────
async function operonLogin(email, password) {
  try {
    const authRes = await fetch(
      `${OPERON_CONFIG.supabaseUrl}/auth/v1/token?grant_type=password`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': OPERON_CONFIG.supabaseAnonKey },
        body: JSON.stringify({ email, password })
      }
    );
    const auth = await authRes.json();
    if (!auth.access_token) return { success: false, error: auth.error_description || 'Login failed' };

    const profileRes = await fetch(
      `${OPERON_CONFIG.supabaseUrl}/rest/v1/users?id=eq.${auth.user.id}&select=company_id,role,display_name`,
      { headers: { 'apikey': OPERON_CONFIG.supabaseAnonKey, 'Authorization': `Bearer ${auth.access_token}` } }
    );
    const profile = await profileRes.json();

    const session = {
      access_token: auth.access_token,
      refresh_token: auth.refresh_token,
      user: {
        id: auth.user.id,
        email: auth.user.email,
        user_metadata: {
          company_id: profile[0]?.company_id,
          role: profile[0]?.role,
          display_name: profile[0]?.display_name,
        }
      }
    };

    setOperonSession(session);

    // Load company source group immediately after login
    await operonFetchSourceGroup();

    // Seed the first focus_logs entry so status tracking starts from login
    await operonEmitStatusChange('active');

    return { success: true, session };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// ── Logout ────────────────────────────────────────────────────
async function operonLogout() {
  // Close the open focus log before clearing session
  await operonEmitStatusChange('away');
  chrome.storage.local.remove(['operonSession']);
}
```

### Step 5: Hooks to add in `content.js`

**Hook 1 — `updateStatus()` — add one line at end:**
```javascript
function updateStatus(s) {
  state.status = s;
  sendToBackground({ type: 'STATUS_UPDATE', status: s });
  console.log('[WOR] Status updated to:', s);
  operonEmitStatusChange(s); // ADD
}
```

**Hook 2 — Auto-away idle trigger — add wasAutomatic flag:**
```javascript
// Find where isUserIdle() triggers return-to-base, add:
operonEmitStatusChange('away', true); // ADD before or after clickOfferFormatOnly()
```

**Hook 3 — Make source group configurable:**
Replace `clickOfferFormatOnly()` with a new version that uses `getSourceGroupName()`:
```javascript
// REPLACE the existing clickOfferFormatOnly() function:
async function clickSourceGroup() {
  const groupName = await getSourceGroupName();
  for (const chat of document.querySelectorAll('div[role="row"]')) {
    const t = chat.querySelector('span[dir="auto"]');
    if (t && t.textContent.trim().toLowerCase() === groupName.trim().toLowerCase()) {
      simulateClick(chat.querySelector('div._ak8q') || chat);
      return true;
    }
  }
  return false;
}

// REPLACE isInOfferFormatOnly() with:
async function isInSourceGroup() {
  const groupName = await getSourceGroupName();
  const h = document.querySelector('#main header span[dir="auto"]');
  return h ? h.textContent.trim().toLowerCase() === groupName.trim().toLowerCase() : false;
}

// Replace all clickOfferFormatOnly() calls → clickSourceGroup()
// Replace all isInOfferFormatOnly() calls → await isInSourceGroup()
```

**Hook 4 — New offer detected, sync to Supabase:**
```javascript
// Inside startMonitoringInterval(), after sendToBackground({ type: 'ADD_TO_QUEUE', ... }):
newMsgs.forEach(function(m) {
  sendToBackground({ type: 'ADD_TO_QUEUE', offer: m });
  operonOfferDetected(m); // ADD
});
```

**Hook 5 — User clicks "Work":**
```javascript
// At top of handleWorkOffer(), after finding the offer:
const offer = pendingQueue.find(o => o.id === offerId);
if (!offer) { showToast('Not found', 'error'); return; }
operonOfferStarted(offerId); // ADD
```

**Hook 6 — Offer completed:**
```javascript
// In handleWorkOffer(), inside the `if (done.length > 0)` block:
if (done.length > 0) {
  sendToBackground({ type: 'MARK_COMPLETED', offerId, labels: done });
  showToast('Completed!', 'success');
  operonOfferCompleted({ // ADD
    offerHash: offerId,
    labelsSentTo: done,
    groupsReached: done.length * 5, // rough estimate; distribution_events has exact count
    offerTime: offer.time,
    offerDate: offer.date,
    offerPreview: offer.text,
  });
}
```

**Hook 7 — Team-wide duplicate check + log sends in `processLabel()`:**
```javascript
// At the TOP of processLabel() function, ADD two lines:
const labelStartedAt = new Date().toISOString(); // real start time
let cloudSkipped = 0;                            // track cloud-blocked skips separately

// BEFORE the existing isDuplicateMessage() local check, ADD cloud check:
const cloudDup = await operonCheckGroupDuplicate(name, message);
if (cloudDup) {
  console.log('[WOR] Cloud team duplicate skipped:', name);
  cloudSkipped++; // INCREMENT cloud skip counter (separate from local skipped var)
  continue;
}

// AFTER sendBtn.click() inside the send loop, ADD:
sendBtn.click();
sent++;
markMessageSent(c.name, c.message); // existing
operonLogGroupSend(c.name, c.message); // ADD cloud log

// AFTER send loop completes with sent > 0, ADD:
if (sent > 0) {
  operonDistributionCompleted({
    labelName: labelName,
    groupsTargeted: chats.length,
    groupsSent: sent,
    groupsSkippedCloud: cloudSkipped, // correctly tracked above
    groupsSkippedLocal: skipped,       // existing local skip counter
    messagePreview: message,
    startedAt: labelStartedAt,         // real timestamp, not estimated
  });
}
```

**Hook 8 — On content.js init + session sync listener:**
```javascript
// At bottom of content.js, near connectToBackground():
connectToBackground();
setupActivityTracking();
operonFetchSourceGroup(); // ADD: load company source group on init
console.log('[WOR] v1.7 ready!');

// ADD: listen for session changes while tab is open
// Fires when user logs in or out via popup after WhatsApp tab is already loaded
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.operonSession) {
    if (changes.operonSession.newValue) {
      operonFetchSourceGroup(); // refresh source group with new session
      console.log('[Operon] Session updated in open tab');
    } else {
      console.log('[Operon] Session cleared — logged out');
    }
  }
});
```

### Step 6: Update `manifest.json`

```json
{
  "manifest_version": 3,
  "name": "WhatsApp Offer Router",
  "version": "2.2.0",
  "permissions": ["storage", "activeTab", "scripting", "alarms"],
  "host_permissions": [
    "https://web.whatsapp.com/*",
    "https://*.supabase.co/*"
  ],
  "action": { "default_popup": "popup.html" },
  "background": { "service_worker": "background.js" },
  "content_scripts": [{
    "matches": ["https://web.whatsapp.com/*"],
    "js": [
      "operon/operon-config.js",
      "operon/operon-api.js",
      "content.js"
    ],
    "css": ["content.css"],
    "run_at": "document_idle"
  }]
}
```

**Note:** `operon-auth.js` is NOT in content_scripts. It runs only in popup context.
`operon-config.js` and `operon-api.js` are loaded in both contexts (content script + popup via script tags).

### Step 7: Add Operon tab to `popup.html`

Add to `<head>` — all three operon scripts must be loaded in popup context:
```html
<script src="operon/operon-config.js"></script>
<script src="operon/operon-api.js"></script>
<script src="operon/operon-auth.js"></script>
```

Add tab button alongside existing tabs:
```html
<button class="tab" data-tab="operon">⊙ Sync</button>
```

Add tab content:
```html
<div class="tab-content" id="tab-operon">

  <!-- Source group config — visible always, even before login -->
  <div style="margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid #3b4a54;">
    <div style="color:#e9edef;font-size:12px;font-weight:600;margin-bottom:6px;">
      📡 Offer Source Group
    </div>
    <input type="text" id="source-group-input" placeholder="e.g. OFFER FORMAT ONLY"
      style="width:100%;padding:8px;background:#2a3942;border:1px solid #3b4a54;
             border-radius:6px;color:#e9edef;font-size:12px;box-sizing:border-box;margin-bottom:6px;">
    <button id="btn-save-source-group"
      style="width:100%;padding:7px;background:#2a3942;border:1px solid #3b4a54;
             border-radius:6px;color:#e9edef;font-size:11px;cursor:pointer;">
      Save Group Name
    </button>
    <div style="color:#8696a0;font-size:10px;margin-top:4px;">
      The WhatsApp group your team monitors for new offers
    </div>
  </div>

  <!-- Not logged in -->
  <div id="operon-login-section">
    <div style="color:#8696a0;font-size:12px;margin-bottom:8px;">
      Connect to sync your activity to Operon
    </div>
    <input type="email" id="operon-email" placeholder="Email"
      style="width:100%;margin-bottom:6px;padding:8px;background:#2a3942;
             border:1px solid #3b4a54;border-radius:6px;color:#e9edef;
             font-size:12px;box-sizing:border-box;">
    <input type="password" id="operon-password" placeholder="Password"
      style="width:100%;margin-bottom:8px;padding:8px;background:#2a3942;
             border:1px solid #3b4a54;border-radius:6px;color:#e9edef;
             font-size:12px;box-sizing:border-box;">
    <button id="btn-operon-login"
      style="width:100%;padding:8px;background:#007AFF;border:none;
             border-radius:6px;color:white;font-weight:600;cursor:pointer;font-size:12px;">
      Connect to Operon
    </button>
    <div id="operon-login-error"
      style="color:#ff6b6b;font-size:11px;margin-top:6px;display:none;"></div>
  </div>

  <!-- Logged in -->
  <div id="operon-connected-section" style="display:none;">
    <div style="color:#00a884;font-size:12px;margin-bottom:4px;">✓ Operon Connected</div>
    <div id="operon-user-name" style="color:#e9edef;font-size:13px;font-weight:600;"></div>
    <div id="operon-user-role" style="color:#8696a0;font-size:11px;margin-bottom:10px;"></div>
    <a id="btn-open-dashboard" href="#" target="_blank"
      style="display:block;text-align:center;padding:8px;background:#007AFF;
             border-radius:6px;color:white;text-decoration:none;
             font-size:12px;font-weight:600;margin-bottom:6px;">
      Open Dashboard ↗
    </a>
    <button id="btn-operon-logout"
      style="width:100%;padding:6px;background:rgba(255,107,107,0.15);border:none;
             border-radius:6px;color:#ff6b6b;cursor:pointer;font-size:11px;">
      Disconnect
    </button>
  </div>

</div>
```

### Step 8: Add to `popup.js`

```javascript
// Load Operon state on init
async function loadOperonState() {
  // Load saved source group name into input
  chrome.storage.local.get(['sourceGroupName'], r => {
    const input = document.getElementById('source-group-input');
    if (input) input.value = r.sourceGroupName || 'OFFER FORMAT ONLY';
  });

  // Check login state
  chrome.storage.local.get(['operonSession'], r => {
    const session = r.operonSession;
    if (session) {
      document.getElementById('operon-login-section').style.display = 'none';
      document.getElementById('operon-connected-section').style.display = 'block';
      document.getElementById('operon-user-name').textContent =
        session.user.user_metadata.display_name || session.user.email;
      document.getElementById('operon-user-role').textContent =
        session.user.user_metadata.role === 'boss' ? '👑 Boss' : '💼 Sales';
      const dashLink = document.getElementById('btn-open-dashboard');
      if (dashLink) dashLink.href = `${OPERON_CONFIG.appUrl}/dashboard`;
    }
  });
}

// Save source group
document.getElementById('btn-save-source-group').addEventListener('click', () => {
  const name = document.getElementById('source-group-input').value.trim();
  if (!name) return;
  chrome.storage.local.set({ sourceGroupName: name }, () => {
    alert('Source group saved! Takes effect next time you start monitoring.');
  });
});

// Login
document.getElementById('btn-operon-login').addEventListener('click', async () => {
  const email = document.getElementById('operon-email').value.trim();
  const password = document.getElementById('operon-password').value;
  const btn = document.getElementById('btn-operon-login');
  const err = document.getElementById('operon-login-error');

  btn.textContent = 'Connecting...';
  err.style.display = 'none';

  const result = await operonLogin(email, password);

  if (result.success) {
    await loadOperonState();
  } else {
    err.textContent = result.error;
    err.style.display = 'block';
    btn.textContent = 'Connect to Operon';
  }
});

// Logout
document.getElementById('btn-operon-logout').addEventListener('click', async () => {
  await operonLogout();
  document.getElementById('operon-login-section').style.display = 'block';
  document.getElementById('operon-connected-section').style.display = 'none';
});

// Add to DOMContentLoaded:
document.addEventListener('DOMContentLoaded', () => {
  loadUserLabels();
  loadOperonState(); // ADD THIS
  connect();
});
```

---

## SECTION 5 — DESIGN SYSTEM

```
Colors:
  Background:     #FFFFFF
  Surface:        #F5F5F7
  Border:         #E5E5EA
  Text primary:   #1D1D1F
  Text secondary: #6E6E73
  Blue (CTA):     #007AFF
  Blue hover:     #0051D5
  Green (Active): #34C759
  Yellow (Focus): #FF9F0A
  Red (Away):     #FF3B30

Cards:      rounded-2xl border border-border p-6 shadow-sm bg-white
KPI number: text-5xl font-bold tracking-tight
KPI label:  text-xs font-semibold uppercase tracking-wider text-text-secondary
Button:     bg-blue text-white rounded-xl px-5 py-2.5 font-semibold hover:bg-blue-dark
```

### Sales Dashboard Layout
```
HEADER: Good morning, [Name] | Sat 21 Feb | [● Active] [Focus] [Away]

ROW 1 — 4 KPI Cards:
┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
│     24      │ │      8      │ │     147     │ │     12      │
│ OFFERS      │ │ LABELS USED │ │ GROUPS      │ │ FIRST-TIME  │
│ PROCESSED   │ │             │ │ REACHED     │ │ CONTACTS    │
└─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘

ROW 2 — 2 Cards:
┌─────────────────────────┐  ┌─────────────────────────┐
│  Median Response        │  │  Slowest Response        │
│    4 min 23 sec         │  │    18 min 02 sec         │
└─────────────────────────┘  └─────────────────────────┘

ROW 3 — Bar chart (full width): Last 7 Days — Offers Processed
ROW 4 — Monthly progress bar
```

### Boss Panel Layout
```
HEADER: Team Overview | [Today ▾]

OFFER QUEUE STRIP (real-time, last 24h):
  ● 3 pending   ⚙ 2 working   ✓ 18 completed

LEADERBOARD TABLE (paginated — LIMIT 50 per page, server-side):
  # | Name | Status | Offers | Groups | Median Response | Away Time

[Click row → Employee Detail Drawer]

TEAM TREND CHART: Last 7 days, one line per person

AFTER-HOURS PANEL: Visibility only — not included in rankings
```

---

## SECTION 6 — WEBAPP SETTINGS: SOURCE GROUP CONFIG

Boss configures the source group name in webapp Settings.
This updates `companies.source_group_name` in Supabase.
Extension fetches this value on login, and again whenever `chrome.storage.onChanged` fires.

**Full settings page structure:**
```
Personal
  Display Name | Change Password

Working Hours
  Timezone | Working Days | Start–End Time | [Save]

━━━━━━ COMPANY SETTINGS (Boss only) ━━━━━━

Offer Source Group
  [group name input]
  [Save Source Group]
  Note: The WhatsApp group your team monitors for WTS offers

Team Members
  [table: name, role, joined, remove button]
  [Generate Invite Link]

Subscription
  Pro plan · 2 of 3 accounts connected
```

---

## SECTION 7 — BUILD PHASES

### PHASE 1 — Foundation

**Using Supabase MCP — Claude Code executes all steps directly:**
1. User provides Supabase project URL, anon key, and service role key
2. Enable Email/Password auth via MCP or: Supabase Dashboard → Authentication → Providers → Email
3. Execute full SQL schema from Section 2 via MCP
4. Enable pg_cron extension via MCP, then run the cron.schedule() calls from Section 2
5. Verify via MCP:
   ```sql
   SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;
   SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public';
   SELECT indexname FROM pg_indexes WHERE schemaname = 'public';
   SELECT * FROM cron.job;
   ```
6. Create Next.js project with all deps from Section 1
7. Configure `.env.local`
8. Build `/login` — Apple design, email + password
9. Build `/register` — company name + display name + email + password → creates company (default source_group_name = 'OFFER FORMAT ONLY') + boss user
10. Auth middleware → `/dashboard/*` protected
11. Dashboard shell — sidebar + header

**Acceptance criteria:**
- [ ] All 15 tables exist in Supabase (verified via MCP)
- [ ] All RLS policies active (verified via MCP)
- [ ] All indexes applied (verified via MCP)
- [ ] pg_cron jobs scheduled (verified via MCP)
- [ ] Triggers active: `SELECT * FROM information_schema.triggers WHERE trigger_schema='public'`
- [ ] Register → company + boss user in Supabase
- [ ] Login → /dashboard
- [ ] No auth → /login redirect
- [ ] Dashboard shell renders
- [ ] Logout works

---

### PHASE 2 — Sales KPI Dashboard
**Data source:** `daily_kpi_summaries` WHERE `user_id = me AND date = today`

Components: `StatusToggle`, `KPICard` (x4), `ResponseTimeDisplay`, `OfferActivityChart`, `MonthlyProgress`

StatusToggle writes to `focus_logs` (close open row, open new row).
Metric hiding: eye icon per card, localStorage, visual only.
Realtime: subscribe to `daily_kpi_summaries` for current user.
**All realtime subscriptions must clean up on unmount.**

**Acceptance criteria:**
- [ ] KPIs display (zeros on first day — expected)
- [ ] Status toggle writes to focus_logs
- [ ] Bar chart shows 7 days
- [ ] Metric hiding persists across refresh
- [ ] Realtime update fires without page refresh
- [ ] No memory leaks — subscriptions cleaned up on unmount

---

### PHASE 3 — Boss Panel
**Access:** Server-side redirect if role !== 'boss' (not just client-side conditional rendering)

Components:
- `OfferQueueStrip` — real-time counts from `offer_queue` — **filter: `detected_at > NOW() - INTERVAL '24 hours'`** (no unbounded scan)
- `LeaderboardTable` — **LIMIT 50**, sortable, click → drawer
- `EmployeeDetailDrawer` — full breakdown + 7-day chart
- `TeamTrendChart` — multi-line, last 7 days
- `AwayTimeSummary`
- Date filter: Today / This Week / This Month

Realtime: subscribe to `offer_queue` + `daily_kpi_summaries` + `focus_logs` for company.

**Acceptance criteria:**
- [ ] Sales → redirected from /dashboard/boss (server-side check)
- [ ] Offer queue counts update live
- [ ] Team table visible, paginated (LIMIT 50)
- [ ] Status dots update live
- [ ] Employee drawer works
- [ ] Date filter changes data
- [ ] Offer queue query scoped to last 24h (verify in Supabase query logs)

---

### PHASE 4 — Settings
Components: `WorkingHoursForm`, `SourceGroupConfig` (boss only), `TeamMembersList`, `InviteLinkGenerator`

Invite acceptance at `/invite/[token]`:
1. Use **service-role Supabase client** for token lookup (required — unauthenticated user can't pass RLS)
2. Validate: not expired, not used → show company name
3. User fills: display name + email + password
4. Register → auth user + users row + mark `invite_tokens.used_by = new_user_id`
5. Redirect /dashboard

**Acceptance criteria:**
- [ ] Working hours save
- [ ] Source group name saves to `companies.source_group_name`
- [ ] Invite token generation works (boss only)
- [ ] `/invite/[token]` page accessible without auth
- [ ] Full invite flow works end-to-end
- [ ] Expired token shows clear error
- [ ] Used token shows clear error
- [ ] New user lands in correct company + role

---

### PHASE 5 — Chrome Extension Integration
Steps:
1. Copy existing extension files into `chrome-extension/`
2. Delete all Firebase code (Section 4 Step 1)
3. Update `background.js` per Section 4 Step 1.5
4. Create `operon/` folder with 3 files (Steps 2–4)
5. Update `manifest.json` including `https://*.supabase.co/*` in host_permissions (Step 6)
6. Add 8 hooks to `content.js` (Step 5)
7. Replace `clickOfferFormatOnly` + `isInOfferFormatOnly` with configurable versions (Hook 3)
8. Add Operon tab to `popup.html` with all 3 script tags in head (Step 7)
9. Add login/logout/source-group handlers to `popup.js` (Step 8)

**Acceptance criteria:**
- [ ] All existing features work exactly as before
- [ ] Zero Firebase calls (Chrome DevTools → Network → no `firebasedatabase.app` requests)
- [ ] Zero `undefined` JS errors from missing Firebase variables
- [ ] Source group is configurable — extension works with any group name
- [ ] Operon login works in popup
- [ ] Offer detected → row in `offer_queue` within 2 seconds
- [ ] Offer completed → `offer_queue.status = 'completed'` and `completed_at` is set, `offer_events` row created
- [ ] Distribution → `distribution_events` row created with correct `groups_skipped_cloud` count (not always 0)
- [ ] Status change → `focus_logs` updated
- [ ] Session sync: log in via popup while WhatsApp tab is open → content.js picks up new session
- [ ] Token refresh: session still works after 1 hour without re-login
- [ ] Works normally when Supabase is unreachable (offers still route locally)

---

### PHASE 6 — KPI Computation Engine

**Using Supabase MCP: Deploy all Edge Functions and create webhooks directly.**

#### Edge Function 1: `process-offer-event`
Trigger: `offer_events` INSERT → increments KPIs.
Uses `kpi_computed` flag for idempotency — if webhook fires twice, KPIs are only incremented once.
Sets `is_after_hours` based on user's working hours from the `users` table.

```typescript
// supabase/functions/process-offer-event/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

function isWithinWorkingHours(ts: Date, user: any): boolean {
  const local = new Date(ts.toLocaleString('en-US', { timeZone: user.timezone || 'UTC' }))
  const day = local.getDay() || 7
  if (!user.working_days?.includes(day)) return false
  const t = local.toTimeString().slice(0, 5)
  return t >= user.working_start_time && t <= user.working_end_time
}

serve(async (req) => {
  const { record } = await req.json()
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // Idempotency: skip if already processed
  const { data: existing } = await supabase
    .from('offer_events')
    .select('kpi_computed')
    .eq('id', record.id)
    .single()

  if (existing?.kpi_computed) {
    return new Response('already processed', { status: 200 })
  }

  // Mark as processing immediately to prevent concurrent double-runs
  await supabase
    .from('offer_events')
    .update({ kpi_computed: true })
    .eq('id', record.id)

  // Determine if this offer was processed outside working hours
  const { data: user } = await supabase
    .from('users')
    .select('timezone, working_days, working_start_time, working_end_time')
    .eq('id', record.user_id)
    .single()

  const processedAt = new Date(record.processed_at)
  const isAfterHours = user ? !isWithinWorkingHours(processedAt, user) : false

  if (isAfterHours) {
    await supabase.from('offer_events').update({ is_after_hours: true }).eq('id', record.id)
  }

  const date = record.processed_at.split('T')[0]

  await supabase.rpc('increment_kpi', { p_user_id: record.user_id, p_company_id: record.company_id, p_date: date, p_field: 'offers_processed', p_amount: 1 })
  await supabase.rpc('increment_kpi', { p_user_id: record.user_id, p_company_id: record.company_id, p_date: date, p_field: 'labels_used', p_amount: (record.labels_sent_to || []).length })
  await supabase.rpc('increment_kpi', { p_user_id: record.user_id, p_company_id: record.company_id, p_date: date, p_field: 'groups_reached', p_amount: record.groups_reached || 0 })

  if (isAfterHours) {
    await supabase.rpc('increment_kpi', { p_user_id: record.user_id, p_company_id: record.company_id, p_date: date, p_field: 'after_hours_sends', p_amount: 1 })
  }

  return new Response('ok', { status: 200 })
})
```

**Create webhook via MCP or Dashboard → Database → Webhooks → New:**
- Table: `offer_events` · Event: `INSERT` · Target: Edge Function URL

---

#### Edge Function 2: `process-distribution-event`
Trigger: `distribution_events` INSERT → updates `total_sends` with exact group count.

```typescript
// supabase/functions/process-distribution-event/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

serve(async (req) => {
  const { record } = await req.json()
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // Idempotency: skip if already processed
  const { data: existing } = await supabase
    .from('distribution_events')
    .select('kpi_computed')
    .eq('id', record.id)
    .single()

  if (existing?.kpi_computed) {
    return new Response('already processed', { status: 200 })
  }

  await supabase
    .from('distribution_events')
    .update({ kpi_computed: true })
    .eq('id', record.id)

  const date = record.started_at.split('T')[0]

  // Update total_sends with the exact count of groups reached in this distribution
  await supabase.rpc('increment_kpi', {
    p_user_id: record.user_id,
    p_company_id: record.company_id,
    p_date: date,
    p_field: 'total_sends',
    p_amount: record.groups_sent || 0
  })

  return new Response('ok', { status: 200 })
})
```

**Create webhook:** Table: `distribution_events` · Event: `INSERT` · Target: Edge Function URL

---

#### Edge Function 3: `compute-daily-kpis`
On-demand full rebuild of `daily_kpi_summaries` for a user/date from raw data.
Call this manually if KPI totals look wrong — it re-derives everything from scratch.

```typescript
// supabase/functions/compute-daily-kpis/index.ts
// POST body: { user_id: string, date: 'YYYY-MM-DD' }
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

serve(async (req) => {
  const { user_id, date } = await req.json()
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // Fetch company_id from users table directly — never rely on offers array being non-empty
  const { data: userRow } = await supabase
    .from('users')
    .select('company_id')
    .eq('id', user_id)
    .single()

  if (!userRow?.company_id) {
    return new Response('user not found', { status: 404 })
  }

  const { data: offers } = await supabase
    .from('offer_events')
    .select('*')
    .eq('user_id', user_id)
    .gte('processed_at', `${date}T00:00:00Z`)
    .lte('processed_at', `${date}T23:59:59Z`)

  const { data: dists } = await supabase
    .from('distribution_events')
    .select('*')
    .eq('user_id', user_id)
    .gte('started_at', `${date}T00:00:00Z`)
    .lte('started_at', `${date}T23:59:59Z`)

  // Compute away_minutes from focus_logs for this user/date
  const { data: focusRows } = await supabase
    .from('focus_logs')
    .select('status, started_at, ended_at')
    .eq('user_id', user_id)
    .eq('status', 'away')
    .gte('started_at', `${date}T00:00:00Z`)
    .lte('started_at', `${date}T23:59:59Z`)

  const awayMinutes = (focusRows || []).reduce((sum: number, row: any) => {
    const start = new Date(row.started_at).getTime()
    const end = row.ended_at ? new Date(row.ended_at).getTime() : Date.now()
    return sum + Math.round((end - start) / 60000)
  }, 0)

  const kpis = {
    offers_processed: offers?.length || 0,
    labels_used: offers?.reduce((s: number, o: any) => s + (o.labels_sent_to?.length || 0), 0) || 0,
    groups_reached: offers?.reduce((s: number, o: any) => s + (o.groups_reached || 0), 0) || 0,
    total_sends: dists?.reduce((s: number, d: any) => s + (d.groups_sent || 0), 0) || 0,
    after_hours_sends: offers?.filter((o: any) => o.is_after_hours).length || 0,
    away_minutes: awayMinutes,
  }

  await supabase.from('daily_kpi_summaries').upsert({
    user_id,
    company_id: userRow.company_id,  // always from users table, never from offers array
    date,
    ...kpis,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id,date' })

  return new Response(JSON.stringify(kpis), { status: 200, headers: { 'Content-Type': 'application/json' } })
})
```

**Actionable message filter** (`utils/actionable.ts`) — pre-built for V2 reply-counting:
```typescript
const CLOSING = [/^ok+\.?$/i, /^okay\.?$/i, /^k+\.?$/i, /^thanks?\.?$/i,
  /^thank you\.?$/i, /^noted\.?$/i, /^received\.?$/i, /^bye\.?$/i,
  /^👍+$/, /^✅+$/, /^🙏+$/]
export const isActionable = (t: string) =>
  t.trim().length > 0 && !CLOSING.some(p => p.test(t.trim().toLowerCase()))
// V2: used to filter replies_received — only actionable replies count
```

**Working hours engine** (`utils/time.ts`):
```typescript
export function isWithinWorkingHours(ts: Date, user: UserConfig): boolean {
  const local = new Date(ts.toLocaleString('en-US', { timeZone: user.timezone }))
  const day = local.getDay() || 7
  if (!user.working_days.includes(day)) return false
  const t = local.toTimeString().slice(0, 5)
  return t >= user.working_start_time && t <= user.working_end_time
}

export const median = (sorted: number[]) => {
  if (!sorted.length) return 0
  const m = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[m] : Math.round((sorted[m-1] + sorted[m]) / 2)
}
```

**Phase 6 acceptance criteria:**
- [ ] Both Edge Functions deployed (verify via MCP: `supabase functions list`)
- [ ] Both webhooks created and active
- [ ] Process one offer → `offer_events` row → KPIs increment within 5 seconds
- [ ] Trigger same `offer_events` row webhook twice → KPIs only increment once (idempotency)
- [ ] `process-distribution-event` fires → `total_sends` updates
- [ ] `compute-daily-kpis` called manually → totals match raw `offer_events` count
- [ ] After-hours offer → `after_hours_sends` increments

---

### PHASE 7 — Hardening

**Security (verify via Supabase MCP):**
- [ ] Company A cannot read company B data — test with two accounts across two companies
- [ ] Boss pages reject sales users server-side — not just hidden in UI
- [ ] Expired/used invite tokens fail with clear error messages
- [ ] Only boss can update `companies.source_group_name` (RLS `boss_update_company` policy)
- [ ] `SUPABASE_SERVICE_ROLE_KEY` never appears in `NEXT_PUBLIC_` vars or client-side code
- [ ] Invite token route uses service-role client only for the unauthenticated token read

**Database integrity (all via Supabase MCP):**
- [ ] All 15 tables have RLS: `SELECT tablename FROM pg_tables WHERE schemaname='public' AND rowsecurity=true`
- [ ] All policies applied: `SELECT tablename, policyname FROM pg_policies WHERE schemaname='public'`
- [ ] All indexes applied: `SELECT indexname FROM pg_indexes WHERE schemaname='public'`
- [ ] pg_cron jobs active: `SELECT * FROM cron.job`
- [ ] Triggers active: `SELECT trigger_name, event_object_table FROM information_schema.triggers WHERE trigger_schema='public'`

**Performance:**
- [ ] Dashboard < 2s initial load
- [ ] Skeleton loaders on all async data
- [ ] `offer_queue` boss panel query uses `detected_at > NOW() - INTERVAL '24 hours'`
- [ ] `check_group_duplicate` RPC returns < 200ms
- [ ] Boss panel leaderboard uses LIMIT 50 — no full table scans

**Extension:**
- [ ] Zero Firebase references: `grep -r "firebase" chrome-extension/` returns nothing
- [ ] All Supabase calls have `.catch(() => {})` — extension never crashes from API failures
- [ ] Source group name persists after browser restart
- [ ] Token auto-refresh: wait 1 hour, verify extension continues syncing without re-login
- [ ] Session sync: log in via popup with WhatsApp tab open → `chrome.storage.onChanged` fires → content.js refreshes source group

**End-to-end tests:**
- [ ] Process 10 offers → 10 `offer_queue` rows (completed, `completed_at` set), 10 `offer_events`, KPIs match
- [ ] Two users same company send same message to same group within 5 min → second blocked by cloud duplicate
- [ ] Boss changes source group in Settings → extension uses new name on next login
- [ ] Two companies → neither can read the other's data (test via two browser profiles)
- [ ] Invite link → open in incognito → register → correct company + role → /dashboard
- [ ] Active → Focus → Away → Active → `focus_logs` shows 3 closed rows + 1 open row with correct timestamps
- [ ] `compute-daily-kpis` called manually → KPI totals match raw `offer_events` count (confirms rebuild works)

---

## SECTION 8 — CRITICAL RULES

1. **Do NOT rewrite the existing extension.** Extend it only.
2. **Remove ALL Firebase code.** Zero Firebase references in the final product.
3. **Labels are personal — chrome.storage.local only.** Never sync labels to Supabase. Never share between users.
4. **Source group is company-level.** Stored in `companies.source_group_name`. Extension fetches on login and on `chrome.storage.onChanged`.
5. **All Operon fire-and-forget calls end with `.catch(() => {})`**. Extension never waits for Supabase. Extension never crashes from Supabase being down.
6. **All KPI computation in backend (Edge Functions).** Never compute KPIs in extension or dashboard client.
7. **company_id on every table row and every query.**
8. **Boss panel has server-side role check.** Not just client-side conditional rendering.
9. **Extension timing unchanged.** `pasteSpeed`, `cycleSpeed`, `sendSpeed` are not touched.
10. **`daily_kpi_summaries` is a cache.** Always recomputable via `compute-daily-kpis` Edge Function from raw `offer_events` + `distribution_events`.
11. **V1 scope only.** No revenue tracking, no inventory, no AI features, no mobile app.
12. **All realtime subscriptions clean up on unmount.** `return () => supabase.removeChannel(channel)` in every `useEffect`.
13. **`SUPABASE_SERVICE_ROLE_KEY` is server-side only.** Never prefix with `NEXT_PUBLIC_`. Never return it from any client-accessible route.
14. **Invite token lookup uses service-role client.** The `/invite/[token]` route must bypass RLS for the initial unauthenticated read.

---

## SECTION 9 — START PROMPT FOR CLAUDE CODE

```
Read this entire document carefully before writing any code.

This project uses Supabase MCP. Execute all SQL, deploy Edge Functions,
and create webhooks directly via MCP — do not ask me to copy-paste into Supabase Dashboard.

Then start Phase 1:
1. Execute the full SQL schema from Section 2 via Supabase MCP
2. After executing, verify with MCP:
   SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;
3. Verify all RLS policies:
   SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public';
4. Verify all triggers:
   SELECT trigger_name, event_object_table FROM information_schema.triggers WHERE trigger_schema='public';
5. Enable pg_cron extension, then run the cron.schedule() calls from Section 2
6. Create the Next.js web-app project with all dependencies from Section 1
7. Build /login and /register pages using the design system from Section 5
8. Set up auth middleware protecting /dashboard/*
9. Build the dashboard shell with sidebar and header

Use the Apple-inspired design from Section 5 on all UI.
Ask me for approval before starting Phase 2.
```

---

## SECTION 10 — CONTINUATION PROMPTS

```
# After Phase 1:
Phase 1 done. Start Phase 2: Sales KPI Dashboard.
Build StatusToggle, KPICard (x4), ResponseTimeDisplay, OfferActivityChart, MonthlyProgress.
Connect to Supabase with realtime subscription. Use Section 5 design.
All useEffect realtime subscriptions must clean up on unmount: return () => supabase.removeChannel(ch)

# After Phase 2:
Phase 2 done. Start Phase 3: Boss Panel.
Build OfferQueueStrip (realtime, filter detected_at > last 24h), LeaderboardTable (LIMIT 50),
EmployeeDetailDrawer, TeamTrendChart, AwayTimeSummary.
Server-side role check: sales users must be redirected away from /dashboard/boss.

# After Phase 3:
Phase 3 done. Start Phase 4: Settings.
Build WorkingHoursForm, SourceGroupConfig (boss only), TeamMembersList, InviteLinkGenerator.
Build /invite/[token] page. Use service-role Supabase client for token lookup (unauthenticated route).
Test full invite flow end-to-end.

# After Phase 4:
Phase 4 done. Start Phase 5: Chrome Extension Integration.
I will now provide the existing extension zip file.
Step 1: Remove all Firebase code (Section 4 Step 1).
Step 2: Update background.js per Section 4 Step 1.5.
Step 3: Create operon/ folder with 3 files from Section 4 Steps 2–4.
Step 4: Update manifest.json — include https://*.supabase.co/* in host_permissions (Step 6).
Step 5: Add 8 hooks to content.js (Section 4 Step 5).
Step 6: Make source group configurable (Hook 3).
Step 7: Update popup.html with all 3 operon script tags in <head>, add Operon tab (Step 7).
Step 8: Update popup.js (Step 8).
Do NOT change any core extension logic. Verify all original features still work.

# After Phase 5:
Phase 5 done. Start Phase 6: KPI Computation.
Deploy all 3 Edge Functions via Supabase MCP.
Create database webhooks for offer_events INSERT and distribution_events INSERT via MCP.
Idempotency test: trigger the same offer_events webhook twice → confirm KPIs increment only once.

# After Phase 6:
Phase 6 done. Run Phase 7: Hardening.
Go through every checklist item in Section 7 Phase 7.
Use Supabase MCP to verify all database integrity checks.
```

---

*Complete source of truth for Operon V1.*
*Based on full analysis of WhatsApp Offer Router v2.1 (2943 lines).*
*Firebase removed. Source group configurable per company. Offer queue cloud-synced.*
*Labels personal (chrome.storage.local). Team-wide duplicate protection via Supabase.*
*Core extension behavior unchanged. All hardening issues addressed.*
*Supabase MCP native — no manual SQL copy-pasting required.*
