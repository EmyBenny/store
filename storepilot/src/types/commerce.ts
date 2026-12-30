export type OrderPaymentStatus =
  | "pending"
  | "processing"
  | "paid"
  | "failed"
  | "refunded"
  | "partially_refunded"
  | "disputed";

export type OrderFulfilmentStatus =
  | "unfulfilled"
  | "processing"
  | "ready_for_collection"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned";

export type ShippingMethodType = "flat_rate" | "free" | "pickup";
export type DiscountType = "percentage" | "fixed";
export type MerchantPaymentMode = "unconfigured" | "merchant_paystack" | "paystack_subaccount";

export interface CartItemView {
  id: string;
  product_id: string;
  variant_id: string | null;
  product_slug: string;
  product_name: string;
  variant_title: string | null;
  product_type: "physical" | "digital";
  image_path: string | null;
  unit_price_minor: string;
  currency: string;
  quantity: number;
  line_total_minor: string;
  max_available: number | null;
  available: boolean;
}

export interface CartView {
  cart_id: string | null;
  currency: string;
  items: CartItemView[];
  subtotal_minor: string;
  has_physical_items: boolean;
  item_count: number;
}

export interface ShippingMethodRecord {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  method_type: ShippingMethodType;
  zone_country_codes: string[];
  amount_minor: string;
  currency: string;
  min_order_minor: string;
  estimated_delivery: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface TaxSettingsRecord {
  tenant_id: string;
  is_enabled: boolean;
  tax_label: string;
  rate_bps: number;
  prices_include_tax: boolean;
}

export interface DiscountCodeRecord {
  id: string;
  tenant_id: string;
  code: string;
  discount_type: DiscountType;
  value_amount: string;
  currency: string;
  min_purchase_minor: string;
  max_uses: number | null;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
}

export interface MerchantPaymentSettingsView {
  tenant_id: string;
  provider: "paystack";
  mode: MerchantPaymentMode;
  public_key: string | null;
  has_secret_key: boolean;
  subaccount_code: string | null;
  platform_fee_bps: number;
  fee_bearer: "account" | "subaccount";
  is_test_mode: boolean;
  is_enabled: boolean;
  verified_at: string | null;
}

export interface OrderItemSnapshot {
  id: string;
  product_id: string | null;
  variant_id: string | null;
  product_type: "physical" | "digital";
  product_name_snapshot: string;
  variant_title_snapshot: string | null;
  sku_snapshot: string | null;
  image_path_snapshot: string | null;
  unit_price_minor: string;
  quantity: number;
  line_total_minor: string;
}

export interface OrderRecord {
  id: string;
  tenant_id: string;
  order_number: string;
  customer_email: string;
  customer_first_name: string;
  customer_last_name: string;
  customer_phone: string;
  shipping_address_json: Record<string, string>;
  delivery_instructions: string | null;
  shipping_method_name: string;
  discount_code: string | null;
  currency: string;
  subtotal_minor: string;
  discount_minor: string;
  shipping_minor: string;
  tax_minor: string;
  total_minor: string;
  refunded_minor: string;
  payment_status: OrderPaymentStatus;
  fulfilment_status: OrderFulfilmentStatus;
  tracking_carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  internal_notes: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  provider: string;
  provider_reference: string;
  provider_transaction_id: string | null;
  amount_minor: string;
  fees_minor: string | null;
  refunded_minor: string;
  currency: string;
  status: OrderPaymentStatus;
  channel: string | null;
  gateway_summary: string | null;
  paid_at: string | null;
  verified_at: string | null;
  created_at: string;
}

export interface OrderEventRecord {
  id: string;
  event_type: string;
  summary: string;
  actor_type: string;
  created_at: string;
}

export interface CustomerDirectoryItem {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  order_count: number;
  total_spent_minor: string;
  currency: string;
  created_at: string;
}
