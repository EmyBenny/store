import type { StorefrontFontKey, StorefrontThemeKey } from "@/config/storefront-themes";
import type { BusinessAddress } from "@/types/database";

export type StorefrontPublicationStatus = "draft" | "published" | "paused";

export interface StorefrontDocument {
  colors: {
    primary: string;
    secondary: string;
    background: string;
  };
  font: StorefrontFontKey;
  sections: {
    showHero: boolean;
    showPromoBanner: boolean;
    showCategories: boolean;
    showFeaturedProducts: boolean;
    showAbout: boolean;
  };
  hero: {
    eyebrow: string;
    heading: string;
    subheading: string;
    ctaLabel: string;
    ctaHref: string;
    imagePath: string | null;
  };
  promoBanner: {
    text: string;
    subtext: string;
  };
  about: {
    heading: string;
    body: string;
  };
  socialLinks: {
    instagram: string;
    facebook: string;
    x: string;
    tiktok: string;
    whatsapp: string;
  };
  footer: {
    tagline: string;
    copyright: string;
  };
  policies: {
    privacy: string;
    terms: string;
    shippingReturns: string;
  };
}

export interface StorefrontConfigRecord {
  id: string;
  tenant_id: string;
  store_id: string;
  publication_status: StorefrontPublicationStatus;
  theme_key: StorefrontThemeKey;
  draft_config: Partial<StorefrontDocument>;
  published_config: Partial<StorefrontDocument> | null;
  published_version: number;
  published_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
  favicon_path: string | null;
  updated_at: string;
}

export interface PublicStorefrontBundle {
  store_name: string;
  business_name: string;
  default_currency: string;
  availability: "live" | "paused" | "draft";
  theme_key: StorefrontThemeKey;
  config: Partial<StorefrontDocument>;
  seo_title: string | null;
  seo_description: string | null;
  favicon_path: string | null;
  logo_path: string | null;
  support_email: string | null;
  contact_phone: string | null;
  address_json: BusinessAddress | null;
  canonical_hostname: string | null;
  is_preview: boolean;
}

export interface PublicStorefrontCategory {
  slug: string;
  name: string;
  description: string | null;
  image_path: string | null;
  parent_slug: string | null;
  product_count: number;
}

export interface PublicStorefrontProduct {
  slug: string;
  name: string;
  short_description: string | null;
  product_type: "physical" | "digital";
  brand: string | null;
  category_slug: string | null;
  category_name: string | null;
  price_minor: string;
  sale_price_minor: string | null;
  currency: string;
  is_featured: boolean;
  has_variants: boolean;
  primary_image_path: string | null;
  stock_status: "in_stock" | "low_stock" | "out_of_stock";
}

export interface PublicStorefrontProductDetail {
  slug: string;
  name: string;
  short_description: string | null;
  description: string | null;
  product_type: "physical" | "digital";
  brand: string | null;
  sku: string | null;
  category_slug: string | null;
  category_name: string | null;
  price_minor: string;
  sale_price_minor: string | null;
  currency: string;
  weight_grams: number | null;
  seo_title: string | null;
  seo_description: string | null;
  images: Array<{
    storage_path: string;
    alt_text: string | null;
    is_primary: boolean;
  }>;
  variants: Array<{
    title: string;
    sku: string | null;
    option_values: Record<string, string>;
    price_minor: string;
    sale_price_minor: string | null;
    image_path: string | null;
  }>;
  stock_status: "in_stock" | "low_stock" | "out_of_stock";
}
