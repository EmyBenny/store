export type ThemeKey =
  | 'modern-minimal'
  | 'fashion-boutique'
  | 'electronics-store'
  | 'beauty-cosmetics'
  | 'grocery-food'
  | 'general-retail';

export type FontKey = 'sans-clean' | 'editorial-serif' | 'tech-mono' | 'warm-humanist';

export interface ThemePreset {
  key: ThemeKey;
  name: string;
  tagline: string;
  audience: string;
  defaultColors: {
    primary: string;
    secondary: string;
    background: string;
    text: string;
  };
  defaultFont: FontKey;
  defaultHero: {
    eyebrow: string;
    heading: string;
    subheading: string;
    ctaLabel: string;
  };
}

export const FONT_OPTIONS: ReadonlyArray<{ value: FontKey; label: string; cssFamily: string }> = [
  {
    value: 'sans-clean',
    label: 'Clean Geometric Sans',
    cssFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
  },
  {
    value: 'editorial-serif',
    label: 'Editorial Serif',
    cssFamily: "Georgia, 'Times New Roman', serif",
  },
  {
    value: 'tech-mono',
    label: 'Modern Technical',
    cssFamily: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif",
  },
  {
    value: 'warm-humanist',
    label: 'Warm Humanist',
    cssFamily: "'DM Sans', ui-sans-serif, system-ui, sans-serif",
  },
];

export const THEME_PRESETS: Readonly<Record<ThemeKey, ThemePreset>> = {
  'modern-minimal': {
    key: 'modern-minimal',
    name: 'Modern Minimal',
    tagline: 'Crisp whitespace, architectural grid, and quiet typography.',
    audience: 'Lifestyle brands, studios, design-led shops',
    defaultColors: {
      primary: '#13382C',
      secondary: '#265343',
      background: '#F6F8F6',
      text: '#10241D',
    },
    defaultFont: 'sans-clean',
    defaultHero: {
      eyebrow: 'New Collection',
      heading: 'Everyday essentials, thoughtfully made.',
      subheading: 'Clean design, reliable quality, delivered straight to your door.',
      ctaLabel: 'Shop collection',
    },
  },
  'fashion-boutique': {
    key: 'fashion-boutique',
    name: 'Fashion Boutique',
    tagline: 'Editorial split hero, serif headings, tall portrait lookbook cards.',
    audience: 'Clothing, tailoring, footwear, accessories',
    defaultColors: {
      primary: '#3D2B1F',
      secondary: '#8C6D53',
      background: '#FAF7F2',
      text: '#221A14',
    },
    defaultFont: 'editorial-serif',
    defaultHero: {
      eyebrow: 'Season Edit',
      heading: 'Dressed with quiet confidence.',
      subheading: 'Small-batch tailoring and statement pieces curated for modern wardrobes.',
      ctaLabel: 'Explore the edit',
    },
  },
  'electronics-store': {
    key: 'electronics-store',
    name: 'Electronics Store',
    tagline: 'Bold dark hero band, crisp spec cards, fast category bar.',
    audience: 'Phones, laptops, audio, gadgets & accessories',
    defaultColors: {
      primary: '#1D4ED8',
      secondary: '#0F172A',
      background: '#F1F5F9',
      text: '#0F172A',
    },
    defaultFont: 'tech-mono',
    defaultHero: {
      eyebrow: 'Verified Hardware',
      heading: 'Upgrade your daily tech stack.',
      subheading: 'Genuine devices, clear specs, and fast nationwide delivery.',
      ctaLabel: 'Browse devices',
    },
  },
  'beauty-cosmetics': {
    key: 'beauty-cosmetics',
    name: 'Beauty & Cosmetics',
    tagline: 'Soft botanical palette, rounded organic framing, ritual storytelling.',
    audience: 'Skincare, haircare, fragrances, wellness',
    defaultColors: {
      primary: '#7C3F58',
      secondary: '#B87A8E',
      background: '#FFF9F7',
      text: '#351F28',
    },
    defaultFont: 'editorial-serif',
    defaultHero: {
      eyebrow: 'Daily Rituals',
      heading: 'Skin-first beauty designed to glow.',
      subheading: 'Gentle formulations crafted for everyday nourishment and confidence.',
      ctaLabel: 'Shop skincare',
    },
  },
  'grocery-food': {
    key: 'grocery-food',
    name: 'Grocery & Food',
    tagline: 'Fresh market layout, compact high-density shelf cards, pantry ribbons.',
    audience: 'Groceries, bakeries, farms, meal kits, drinks',
    defaultColors: {
      primary: '#15803D',
      secondary: '#D97706',
      background: '#F7FBF6',
      text: '#14271A',
    },
    defaultFont: 'warm-humanist',
    defaultHero: {
      eyebrow: 'Fresh Daily',
      heading: 'Fresh pantry picks, packed to order.',
      subheading: 'Quality ingredients, baked goods, and household staples sourced with care.',
      ctaLabel: 'Shop market',
    },
  },
  'general-retail': {
    key: 'general-retail',
    name: 'General Retail',
    tagline: 'Classic department-store structure with category tiles and promo banners.',
    audience: 'Multi-category stores, homeware, gifts, wholesale',
    defaultColors: {
      primary: '#0F766E',
      secondary: '#334155',
      background: '#FFFFFF',
      text: '#0F172A',
    },
    defaultFont: 'sans-clean',
    defaultHero: {
      eyebrow: 'Welcome',
      heading: 'Everything you need in one store.',
      subheading: 'Browse trusted categories, seasonal specials, and everyday bestsellers.',
      ctaLabel: 'Start shopping',
    },
  },
};

export const THEME_LIST: readonly ThemePreset[] = Object.values(THEME_PRESETS);

export const MIGRATIONS = [
  '20261230000001_enums_and_helpers.sql',
  '20261230000002_identity_tenants_stores.sql',
  '20261230000003_rls_and_storage.sql',
  '20261230000004_phase1_security_remediation.sql',
  '20261230000005_phase2_business_and_team.sql',
  '20261230000006_phase4_storefronts.sql',
  '20261230000007_phase5_catalog_and_inventory.sql',
];

export const PHASES = [
  {
    phase: 'Phase 1',
    title: 'Foundation, Auth & Security Remediation',
    status: 'Committed',
    summary:
      'Next.js 15 App Router, Supabase SSR auth, atomic onboarding, middleware hostname routing, MFA-protected admin console, and strict FORCE RLS policies.',
  },
  {
    phase: 'Phase 2',
    title: 'Multi-Tenant Business Management',
    status: 'Committed',
    summary:
      'Multiple businesses per user, workspace switcher, SHA-256 team invitations, role-based access (owner/admin/manager/staff), settings, logo uploads, and notifications.',
  },
  {
    phase: 'Phase 3',
    title: 'Merchant Dashboard',
    status: 'Committed',
    summary:
      'Responsive dashboard shell with Overview, My Store, Analytics, Team & Staff, Business Settings, Domains & Email (planned), Billing (read-only), and Support.',
  },
  {
    phase: 'Phase 4',
    title: 'Storefront Builder & Public Storefronts',
    status: 'Committed',
    summary:
      '6 distinct storefront themes, live visual editor, owner/admin-only publishing, 24h non-indexed preview links, SEO metadata, JSON-LD, and tenant sitemaps.',
  },
  {
    phase: 'Phase 5',
    title: 'Products, Categories & Inventory',
    status: 'Committed',
    summary:
      'Physical & digital products, BIGINT minor-unit pricing, up to 10 ordered images, variant combination generator, private store-private digital files, atomic stock adjustments, and immutable stock ledger.',
  },
  {
    phase: 'Phase 6',
    title: 'Cart, Checkout, Orders & Paystack',
    status: 'Not Started',
    summary: 'Deferred pending approval — no cart, checkout, orders, or payment processing built yet.',
  },
];
