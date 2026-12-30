export const STOREFRONT_THEME_KEYS = [
  "modern-minimal",
  "fashion-boutique",
  "electronics-store",
  "beauty-cosmetics",
  "grocery-food",
  "general-retail",
] as const;

export type StorefrontThemeKey = (typeof STOREFRONT_THEME_KEYS)[number];

export const STOREFRONT_FONT_OPTIONS = [
  { value: "sans-clean", label: "Clean Geometric Sans", cssFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif" },
  { value: "editorial-serif", label: "Editorial Serif", cssFamily: "Georgia, 'Times New Roman', serif" },
  { value: "tech-mono", label: "Modern Technical", cssFamily: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif" },
  { value: "warm-humanist", label: "Warm Humanist", cssFamily: "'DM Sans', ui-sans-serif, system-ui, sans-serif" },
] as const;

export type StorefrontFontKey = (typeof STOREFRONT_FONT_OPTIONS)[number]["value"];

export interface ThemePreset {
  key: StorefrontThemeKey;
  name: string;
  tagline: string;
  audience: string;
  layoutStyle: "minimal" | "editorial" | "tech-grid" | "soft-luxury" | "market" | "retail";
  defaultColors: {
    primary: string;
    secondary: string;
    background: string;
    surface: string;
    text: string;
  };
  defaultFont: StorefrontFontKey;
  defaultHero: {
    eyebrow: string;
    heading: string;
    subheading: string;
    ctaLabel: string;
  };
}

export const STOREFRONT_THEMES: Readonly<Record<StorefrontThemeKey, ThemePreset>> = {
  "modern-minimal": {
    key: "modern-minimal",
    name: "Modern Minimal",
    tagline: "Crisp whitespace, architectural grid, and quiet typography.",
    audience: "Lifestyle brands, studios, design-led shops",
    layoutStyle: "minimal",
    defaultColors: {
      primary: "#13382C",
      secondary: "#265343",
      background: "#F6F8F6",
      surface: "#EEF2EF",
      text: "#10241D",
    },
    defaultFont: "sans-clean",
    defaultHero: {
      eyebrow: "New Collection",
      heading: "Everyday essentials, thoughtfully made.",
      subheading: "Clean design, reliable quality, delivered straight to your door.",
      ctaLabel: "Shop collection",
    },
  },
  "fashion-boutique": {
    key: "fashion-boutique",
    name: "Fashion Boutique",
    tagline: "Editorial split hero, serif headings, tall portrait lookbook cards.",
    audience: "Clothing, tailoring, footwear, accessories",
    layoutStyle: "editorial",
    defaultColors: {
      primary: "#3D2B1F",
      secondary: "#8C6D53",
      background: "#FAF7F2",
      surface: "#F2ECE1",
      text: "#221A14",
    },
    defaultFont: "editorial-serif",
    defaultHero: {
      eyebrow: "Season Edit",
      heading: "Dressed with quiet confidence.",
      subheading: "Small-batch tailoring and statement pieces curated for modern wardrobes.",
      ctaLabel: "Explore the edit",
    },
  },
  "electronics-store": {
    key: "electronics-store",
    name: "Electronics Store",
    tagline: "Bold dark hero band, crisp spec cards, fast category bar.",
    audience: "Phones, laptops, audio, gadgets & accessories",
    layoutStyle: "tech-grid",
    defaultColors: {
      primary: "#1D4ED8",
      secondary: "#0F172A",
      background: "#F1F5F9",
      surface: "#FFFFFF",
      text: "#0F172A",
    },
    defaultFont: "tech-mono",
    defaultHero: {
      eyebrow: "Verified Hardware",
      heading: "Upgrade your daily tech stack.",
      subheading: "Genuine devices, clear specs, and fast nationwide delivery.",
      ctaLabel: "Browse devices",
    },
  },
  "beauty-cosmetics": {
    key: "beauty-cosmetics",
    name: "Beauty & Cosmetics",
    tagline: "Soft botanical palette, rounded organic framing, ritual storytelling.",
    audience: "Skincare, haircare, fragrances, wellness",
    layoutStyle: "soft-luxury",
    defaultColors: {
      primary: "#7C3F58",
      secondary: "#B87A8E",
      background: "#FFF9F7",
      surface: "#FBF0EC",
      text: "#351F28",
    },
    defaultFont: "editorial-serif",
    defaultHero: {
      eyebrow: "Daily Rituals",
      heading: "Skin-first beauty designed to glow.",
      subheading: "Gentle formulations crafted for everyday nourishment and confidence.",
      ctaLabel: "Shop skincare",
    },
  },
  "grocery-food": {
    key: "grocery-food",
    name: "Grocery & Food",
    tagline: "Fresh market layout, compact high-density shelf cards, pantry ribbons.",
    audience: "Groceries, bakeries, farms, meal kits, drinks",
    layoutStyle: "market",
    defaultColors: {
      primary: "#15803D",
      secondary: "#D97706",
      background: "#F7FBF6",
      surface: "#FFFFFF",
      text: "#14271A",
    },
    defaultFont: "warm-humanist",
    defaultHero: {
      eyebrow: "Fresh Daily",
      heading: "Fresh pantry picks, packed to order.",
      subheading: "Quality ingredients, baked goods, and household staples sourced with care.",
      ctaLabel: "Shop market",
    },
  },
  "general-retail": {
    key: "general-retail",
    name: "General Retail",
    tagline: "Classic department-store structure with category tiles and promo banners.",
    audience: "Multi-category stores, homeware, gifts, wholesale",
    layoutStyle: "retail",
    defaultColors: {
      primary: "#0F766E",
      secondary: "#334155",
      background: "#FFFFFF",
      surface: "#F8FAFC",
      text: "#0F172A",
    },
    defaultFont: "sans-clean",
    defaultHero: {
      eyebrow: "Welcome",
      heading: "Everything you need in one store.",
      subheading: "Browse trusted categories, seasonal specials, and everyday bestsellers.",
      ctaLabel: "Start shopping",
    },
  },
};

export const STOREFRONT_THEME_LIST: readonly ThemePreset[] = STOREFRONT_THEME_KEYS.map(
  (k) => STOREFRONT_THEMES[k],
);

export function isStorefrontThemeKey(value: string): value is StorefrontThemeKey {
  return (STOREFRONT_THEME_KEYS as readonly string[]).includes(value);
}

export function getThemeFontFamily(fontKey: string | undefined): string {
  return (
    STOREFRONT_FONT_OPTIONS.find((f) => f.value === fontKey)?.cssFamily ??
    STOREFRONT_FONT_OPTIONS[0].cssFamily
  );
}
