export type ProductType = "physical" | "digital";
export type ProductStatus = "draft" | "published" | "archived";
export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";
export type StockMovementType =
  | "initial"
  | "addition"
  | "reduction"
  | "adjustment"
  | "incoming"
  | "reserved"
  | "released"
  | "sale"
  | "return";

export interface CategoryRecord {
  id: string;
  tenant_id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  image_path: string | null;
  is_visible: boolean;
  sort_order: number;
  product_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProductRecord {
  id: string;
  tenant_id: string;
  category_id: string | null;
  name: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  sku: string | null;
  barcode: string | null;
  product_type: ProductType;
  brand: string | null;
  cost_price_minor: string;
  price_minor: string;
  sale_price_minor: string | null;
  currency: string;
  status: ProductStatus;
  is_visible: boolean;
  is_featured: boolean;
  has_variants: boolean;
  allow_negative_stock: boolean;
  weight_grams: number | null;
  length_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  seo_title: string | null;
  seo_description: string | null;
  digital_download_limit: number | null;
  digital_expiry_days: number | null;
  created_at: string;
  updated_at: string;
}

export interface ProductListItem extends ProductRecord {
  category_name: string | null;
  primary_image_path: string | null;
  total_available: number;
  total_low_stock_threshold: number;
  variant_count: number;
  stock_status: StockStatus;
}

export interface ProductImageRecord {
  id: string;
  tenant_id: string;
  product_id: string;
  storage_path: string;
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number;
  created_at: string;
}

export interface ProductVariantRecord {
  id: string;
  tenant_id: string;
  product_id: string;
  title: string;
  sku: string | null;
  barcode: string | null;
  option_values: Record<string, string>;
  cost_price_minor: string | null;
  price_minor: string | null;
  sale_price_minor: string | null;
  image_id: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface InventoryLocationRecord {
  id: string;
  tenant_id: string;
  name: string;
  code: string;
  is_default: boolean;
}

export interface InventoryItemDetail {
  id: string;
  tenant_id: string;
  product_id: string;
  variant_id: string | null;
  location_id: string;
  location_name: string;
  product_name: string;
  product_type: ProductType;
  product_sku: string | null;
  variant_title: string | null;
  variant_sku: string | null;
  currency: string;
  cost_price_minor: string;
  quantity_available: number;
  quantity_reserved: number;
  quantity_incoming: number;
  low_stock_threshold: number;
  stock_status: StockStatus;
  updated_at: string;
}

export interface StockMovementRecord {
  id: string;
  inventory_item_id: string;
  product_id: string;
  product_name: string;
  variant_title: string | null;
  movement_type: StockMovementType;
  quantity_delta: number;
  quantity_before: number;
  quantity_after: number;
  unit_cost_minor: string | null;
  reason: string | null;
  created_at: string;
}

export interface DigitalAssetRecord {
  id: string;
  tenant_id: string;
  product_id: string;
  file_name: string;
  description: string | null;
  mime_type: string;
  file_size_bytes: number;
  download_limit: number | null;
  expiry_days: number | null;
  created_at: string;
}
