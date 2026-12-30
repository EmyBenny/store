-- ==============================================================================
-- StorePilot Seed Data — Reference Configuration Only
-- NO fake merchants, orders, or customer records are seeded.
-- ==============================================================================

-- Reserved subdomains (system, email, brand & phishing-prevention blocklist)
INSERT INTO public.reserved_subdomains (label, reason) VALUES
  ('www', 'System host'),
  ('app', 'Merchant dashboard host'),
  ('admin', 'Platform administration host'),
  ('api', 'API gateway'),
  ('auth', 'Authentication host'),
  ('login', 'Authentication host'),
  ('signin', 'Authentication host'),
  ('signup', 'Authentication host'),
  ('dashboard', 'Merchant dashboard alias'),
  ('mail', 'Email host'),
  ('email', 'Email host'),
  ('webmail', 'Email host'),
  ('smtp', 'Email infrastructure'),
  ('imap', 'Email infrastructure'),
  ('pop', 'Email infrastructure'),
  ('ftp', 'File transfer host'),
  ('cdn', 'Content delivery'),
  ('static', 'Static assets'),
  ('assets', 'Static assets'),
  ('docs', 'Documentation'),
  ('help', 'Support center'),
  ('support', 'Support center'),
  ('status', 'Service status'),
  ('billing', 'Billing portal'),
  ('pay', 'Payments phishing prevention'),
  ('payments', 'Payments phishing prevention'),
  ('checkout', 'Checkout phishing prevention'),
  ('store', 'System alias'),
  ('stores', 'System alias'),
  ('shop', 'System alias'),
  ('security', 'Trust & security'),
  ('trust', 'Trust & security'),
  ('legal', 'Legal pages'),
  ('abuse', 'Abuse reporting'),
  ('root', 'System reserved'),
  ('storepilot', 'Brand protection'),
  ('benny', 'Brand protection'),
  ('bennydigital', 'Brand protection'),
  ('paystack', 'Third-party brand protection'),
  ('gtbank', 'Bank impersonation prevention'),
  ('accessbank', 'Bank impersonation prevention'),
  ('zenithbank', 'Bank impersonation prevention'),
  ('firstbank', 'Bank impersonation prevention'),
  ('uba', 'Bank impersonation prevention'),
  ('opay', 'Fintech impersonation prevention'),
  ('palmpay', 'Fintech impersonation prevention'),
  ('moniepoint', 'Fintech impersonation prevention')
ON CONFLICT (label) DO NOTHING;

-- Subscription plans (prices in NGN kobo minor units: e.g., 500000 = ₦5,000.00)
INSERT INTO public.subscription_plans (code, name, monthly_price_minor, annual_price_minor, currency, limits_json) VALUES
  (
    'free',
    'Free',
    0,
    0,
    'NGN',
    '{"max_products": 25, "max_staff": 1, "custom_domains": 0, "storage_mb": 250, "ai_credits_monthly": 0}'::jsonb
  ),
  (
    'starter',
    'Starter',
    750000,
    7500000,
    'NGN',
    '{"max_products": 250, "max_staff": 3, "custom_domains": 1, "storage_mb": 2048, "ai_credits_monthly": 50}'::jsonb
  ),
  (
    'growth',
    'Growth',
    2000000,
    20000000,
    'NGN',
    '{"max_products": 2500, "max_staff": 10, "custom_domains": 3, "storage_mb": 10240, "ai_credits_monthly": 250}'::jsonb
  ),
  (
    'business',
    'Business',
    5000000,
    50000000,
    'NGN',
    '{"max_products": 25000, "max_staff": 50, "custom_domains": 10, "storage_mb": 51200, "ai_credits_monthly": 1000}'::jsonb
  )
ON CONFLICT (code) DO NOTHING;

-- Platform configuration defaults (trusted server/database source of truth)
INSERT INTO public.platform_settings (key, value_json) VALUES
  (
    'subscription_lifecycle_days',
    '{"grace_period_days": 7, "suspension_days": 30, "subdomain_reservation_days": 60, "released_slug_cooldown_days": 30}'::jsonb
  ),
  (
    'canonical_root_domain',
    '"storepilot.com"'::jsonb
  ),
  (
    'max_tenants_per_user',
    '5'::jsonb
  )
ON CONFLICT (key) DO NOTHING;
