# StorePilot — Phases 1–6 (Production Next.js + Supabase + Vercel)

**StorePilot** is a multi-tenant e-commerce and business management SaaS platform built by **Benny Digital Access**.

> *Everything your business needs to sell online.*

This directory (`storepilot/`) is the standalone **Next.js (App Router) + TypeScript + Supabase + Vercel** project repository prepared for GitHub. It does **not** depend on or modify the temporary Vite workspace template.

---

## What Is Included (Phases 1–6)

### Phase 1 (Baseline + Security Remediation)
- **Next.js 15 App Router + strict TypeScript + Tailwind CSS v4**
- **Supabase SSR Auth & Session Management** (host-only HTTP-only cookies, server-verified `getUser()`, PKCE email verification & password recovery callback)
- **Complete Merchant Authentication UI** (registration, login, logout, forgot password, reset password, account profile)
- **Atomic Merchant Onboarding** (`create_tenant_with_store` PostgreSQL RPC creating tenant, owner membership, store, free subdomain domain entry, Free plan subscription, and immutable audit log in one transaction)
- **Multi-Tenant Edge Middleware** (hostname normalization, header spoofing protection, `*.storepilot.com` & BYO custom domain rewriting, protected route guards)
- **Database Migrations & Strict Row Level Security (RLS)** (`FORCE ROW LEVEL SECURITY` on every table, composite `(tenant_id, id)` foreign keys, locked `search_path`, MFA `aal2` enforcement for platform admins, append-only `audit_logs`, tenant-isolated storage buckets blocking SVGs)
- **Separate Platform Admin Console + TOTP MFA Enrollment/Verification** (`/admin` and `/admin/mfa`)
- **Provider-Independent Adapter Interfaces** (ready for BYO domains, BYO email preservation, future registrar resale, hosted mailboxes, and merchant-owned Paystack)
- **Integer Minor-Unit Money Utilities** (`NGN` default, ISO 4217 `BIGINT` minor units, zero floating-point math)

### Phase 2 (Multi-Tenant Business Management)
- **Enhanced Business Onboarding** (description, category, support email, phone, address, country, currency, timezone, unique subdomain)
- **Multiple Businesses per User & Active Workspace Switcher** (`storepilot_active_tenant` HTTP-only cookie always validated server-side against active `tenant_memberships`)
- **Role-Based Team Management & Invitations** (`owner`, `admin`, `manager`, `staff` with SHA-256 hashed single-use invite tokens, expiry, email-match verification on `/invitations/[token]`, revoke, suspend/reactivate, remove, and per-member permission overrides)
- **Independent Business & Store Settings** (profile, logo upload/removal to `store-public` excluding SVG, contact info, address, currency, timezone, workspace preferences)
- **Notifications Inbox** (`public.notifications` with `FORCE RLS` and immutable content guard)

### Phase 3 (Merchant Dashboard)
- **Responsive Dashboard Shell** (persistent desktop sidebar + mobile drawer, business switcher, logo, profile menu, notifications badge, help/support, logout)
- **Real Overview, My Store, Analytics (honest unavailable states for commerce metrics), Team & Staff, Business Settings, Domains & Email (planned), Subscription & Billing (read-only), Notifications, Support, and Coming Soon module pages**
- **Unit & Static Security Tests** (`vitest`)

### Phase 4 (Storefront Builder & Public Storefronts)
- **6 Distinct Storefront Themes** (`modern-minimal`, `fashion-boutique`, `electronics-store`, `beauty-cosmetics`, `grocery-food`, `general-retail`)
- **Visual Storefront Builder** (`/dashboard/storefront`) with live desktop/mobile preview, custom colors, typography, section toggles, hero/favicon uploads, promo banner, about, social links, footer, policies, SEO fields, Draft/Publish/Pause controls (owner/admin-only publishing), and 24-hour SHA-256 non-indexed private preview links
- **Public Storefront Pages** (`/sites/[tenantKey]` with Homepage, Shop, Product Detail with escaped Product JSON-LD, Categories, About, Contact, Privacy, Terms, Shipping & Returns, and tenant-scoped `sitemap.xml`) plus root `robots.ts` & `sitemap.ts`

### Phase 5 (Products, Categories & Inventory Management)
- **Categories** (`/dashboard/categories`) with tenant-scoped parent/child hierarchy, image uploads, visibility, and product counts
- **Products** (`/dashboard/products`, `/new`, `/[productId]`) with physical & digital types, `BIGINT` minor-unit pricing, up to 10 ordered images, variant builder + cartesian combination generator (capped at 50), bulk status actions, duplicate/archive/delete, and private digital assets stored exclusively in `store-private` (zero permanent public URLs)
- **Inventory Management** (`/dashboard/inventory`) with cost-price valuation grouped by currency, low-stock threshold alerts, atomic `FOR UPDATE` stock adjustments, immutable append-only `stock_movements` ledger, and in-app low-stock/out-of-stock notifications

### Phase 6 (Cart, Checkout, Orders, Paystack & Supabase Integration)
- **Tenant-Scoped Shopping Cart** (`/api/storefront/[tenantKey]/cart`, `/sites/[tenantKey]/cart`) with HTTP-only session cookies, safe guest-to-user cart merge, variant selection, quantity controls, and server-side stock/price revalidation
- **Responsive Checkout** (`/sites/[tenantKey]/checkout`) with guest checkout default, shipping methods (`flat_rate`, `free`, `pickup`, country zones), tax rules (`rate_bps`, inclusive/exclusive), promo codes (`percentage`/`fixed`), server-computed `BIGINT` totals, idempotency keys, and honest unconfigured-payment guard (`"Online payment is not yet configured for this store."`)
- **Provider-Independent Paystack Integration** (`src/lib/payments/paystack.ts`, `merchant-config.ts`) supporting AES-256-GCM envelope-encrypted merchant-owned Paystack accounts OR explicit Paystack Subaccounts — strictly separated from StorePilot subscription billing
- **Signed Webhook Verification & Verification Callback** (`/api/webhooks/paystack` HMAC-SHA512 over raw body with `payment_webhook_events` deduplication + `/sites/[tenantKey]/checkout/callback` server-side verify)
- **Orders, Payments, Customers, Analytics & Commerce Settings** (`/dashboard/orders`, `/dashboard/orders/[orderId]`, `/dashboard/payments`, `/dashboard/customers`, `/dashboard/analytics`, `/dashboard/settings/commerce`) with immutable `order_items` snapshots, separate `payment_status`/`fulfilment_status`, formula-safe CSV export, print summary, controlled Paystack refunds, digital entitlements unlocked strictly after verified payment (60s signed private URLs only), and transactional email abstraction (`Resend` HTTP when configured)

---

## Beginner-Friendly Setup Guide

You do **not** need to be an experienced programmer to set this up. Follow these steps in order.

### Step 1: Copy This Project Into Your Own GitHub Repository

1. Create a new **empty private repository** on [GitHub](https://github.com/new) named `storepilot`.
2. Copy the contents of this `storepilot/` folder into your local project folder on your computer.
3. Make sure you have **Node.js 20 or newer** installed from [nodejs.org](https://nodejs.org).
4. Open a terminal inside the `storepilot` folder and run:
   ```bash
   npm install
   ```

### Step 2: Create a Free Supabase Project

1. Go to [supabase.com](https://supabase.com), create an account, and click **New project**.
2. Name it `storepilot-dev`, choose a strong database password (save it somewhere safe), and select a nearby region.
3. Once created, go to **Project Settings → API** and copy:
   - **Project URL** (looks like `https://abcdefgh.supabase.co`)
   - **anon public key**
   - **service_role secret key** *(keep this private — never share it or put it in frontend code)*

### Step 3: Run the Database Migrations & Seed Data

**Option A — Easiest (No CLI needed, straight in the browser):**
1. Open your Supabase project and click **SQL Editor → New query**.
2. Open and paste each file in this exact order, clicking **Run** after each one:
   1. `supabase/migrations/20261230000001_enums_and_helpers.sql`
   2. `supabase/migrations/20261230000002_identity_tenants_stores.sql`
   3. `supabase/migrations/20261230000003_rls_and_storage.sql`
   4. `supabase/migrations/20261230000004_phase1_security_remediation.sql`
   5. `supabase/migrations/20261230000005_phase2_business_and_team.sql`
   6. `supabase/migrations/20261230000006_phase4_storefronts.sql`
   7. `supabase/migrations/20261230000007_phase5_catalog_and_inventory.sql`
   8. `supabase/migrations/20261230000008_phase6_commerce_orders_paystack.sql`
   9. `supabase/seed.sql`
3. *(Recommended on your dev project)* Run `supabase/tests/rls_verification.sql` in the SQL Editor to confirm live PostgreSQL Row Level Security behavior for Phases 1–6 (it runs inside a transaction and rolls back automatically).

**Option B — Using the Supabase CLI:**
```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```
*(Then run `supabase/seed.sql` once in the SQL Editor to load the reserved subdomains and Free/Starter/Growth/Business plans.)*

### Step 4: Configure Supabase Auth Redirect URLs & MFA

1. In Supabase, go to **Authentication → URL Configuration**.
2. Set **Site URL** to:
   - For local testing: `http://localhost:3000`
   - For production later: `https://app.storepilot.com`
3. Add these **Redirect URLs**:
   - `http://localhost:3000/auth/callback`
   - `https://app.storepilot.com/auth/callback`
   - `https://admin.storepilot.com/auth/callback`
4. Go to **Authentication → Multi-Factor** and confirm **Authenticator App (TOTP)** is enabled (required for Platform Super Admins).

### Step 5: Create Your Local Environment File

1. Copy `.env.example` to a new file named `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Open `.env.local` and fill in your Supabase keys:
   ```env
   NEXT_PUBLIC_ROOT_DOMAIN=localhost:3000
   NEXT_PUBLIC_MARKETING_URL=http://localhost:3000
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   NEXT_PUBLIC_ADMIN_URL=http://localhost:3000

   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
   SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
   ```
   > **Important:** Never commit `.env.local` to GitHub. It is already listed in `.gitignore`.

### Step 6: Run StorePilot Locally

```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.
- Visit `/register` to create your first real merchant account.
- Check your email inbox and click the confirmation link from Supabase.
- Complete `/onboarding` to create your first isolated store and free subdomain.

### Step 7: Grant Yourself Platform Super Admin Access (Optional)

After registering and confirming your own email in Step 6:
1. In Supabase, open **Authentication → Users** and copy your **User UID**.
2. In **SQL Editor**, run:
   ```sql
   INSERT INTO public.platform_admins (user_id, role, mfa_required, is_active)
   VALUES ('PASTE_YOUR_USER_UID_HERE', 'super_admin', true, true);
   ```
3. Visit `/admin` in StorePilot. You will be guided to scan a QR code with Google Authenticator, 1Password, or Authy before accessing the admin console.

---

## Deploying to GitHub & Vercel

### Push to GitHub
```bash
git init
git add .
git commit -m "StorePilot Phase 1: Next.js, Supabase auth, multi-tenant schema, and RLS"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/storepilot.git
git push -u origin main
```

### Deploy on Vercel
1. Go to [vercel.com](https://vercel.com) → **Add New → Project** and import your `storepilot` GitHub repository.
2. In **Environment Variables**, add the same keys from `.env.local` using your production domains:
   - `NEXT_PUBLIC_ROOT_DOMAIN` = `storepilot.com`
   - `NEXT_PUBLIC_MARKETING_URL` = `https://storepilot.com`
   - `NEXT_PUBLIC_APP_URL` = `https://app.storepilot.com`
   - `NEXT_PUBLIC_ADMIN_URL` = `https://admin.storepilot.com`
   - `NEXT_PUBLIC_SUPABASE_URL` = *(your production Supabase project URL)*
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = *(your production anon key)*
   - `SUPABASE_SERVICE_ROLE_KEY` = *(your production service role key — Server-only)*
3. Click **Deploy**.
4. Under **Settings → Domains** in Vercel, attach:
   - `storepilot.com` and `www.storepilot.com`
   - `app.storepilot.com`
   - `admin.storepilot.com`
   - `*.storepilot.com` *(wildcard subdomain routing for merchant storefronts)*

### Vercel Preview Deployment & Paystack Test Webhooks
1. Push branch `feat/phase-6-cart-checkout-orders-paystack` to GitHub (**do not merge to `main`** until staging verification passes).
2. In Vercel, link the project with **Root Directory** set to `storepilot` (uses `storepilot/vercel.json`).
3. Configure **Preview** environment variables pointing to your **dev/staging Supabase project** and **Paystack Test Mode** keys (never production secrets):
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_STOREPILOT_URL` *(your preview deployment URL, e.g. `https://<your-preview>.vercel.app`)*
   - `SECRETS_ENCRYPTION_MASTER_KEY` *(32-byte base64 random string for encrypting merchant Paystack secret keys)*
   - `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET` *(for subaccount/test webhook mode)*
   - `CRON_SHARED_SECRET` *(protects `/api/cron/release-reservations`)*
   - `TRANSACTIONAL_EMAIL_API_KEY`, `TRANSACTIONAL_EMAIL_FROM` *(optional Resend transactional email)*
4. Add your Vercel preview URL pattern to **Supabase → Authentication → URL Configuration → Redirect URLs** (`https://*-YOUR_TEAM.vercel.app/auth/callback`).
5. In your **Paystack Dashboard → Settings → API Keys & Webhooks (Test Mode)**, set your Test Webhook URL to:
   `https://<your-preview>.vercel.app/api/webhooks/paystack`
6. Trigger the preview build from `feat/phase-6-cart-checkout-orders-paystack`.

---

## Running Checks & Tests

```bash
npm run typecheck   # Strict TypeScript checks
npm run lint        # Next.js & TypeScript lint rules
npm test            # Auth, RBAC, money, hostname routing & RLS static security tests
npm run build       # Production Next.js build
```

---

## Security Highlights Verified in Phase 1

- Zero fake login, mock dashboards, or hardcoded API secrets.
- `SUPABASE_SERVICE_ROLE_KEY` is guarded by `import "server-only"` and never imported in browser code.
- Host-only HTTP-only auth cookies prevent session leakage across merchant subdomains.
- All tenant-owned tables enforce `ENABLE` + `FORCE ROW LEVEL SECURITY` with composite `(tenant_id, id)` foreign keys.
- `audit_logs` is append-only (both privileges revoked and trigger-blocked).
- Platform Admin access requires both an active `platform_admins` record and MFA `aal2`.
- Open-redirect protection validates all `?next=` paths.
- Storefront `store-public` bucket blocks SVG uploads to avoid stored XSS.
- Monetary math uses `BIGINT` minor units (`NGN` default, ISO 4217 ready).
