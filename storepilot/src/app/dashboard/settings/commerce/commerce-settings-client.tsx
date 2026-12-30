"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import {
  deleteDiscountCodeAction,
  deleteShippingMethodAction,
  saveDiscountCodeAction,
  saveMerchantPaystackSettingsAction,
  saveShippingMethodAction,
  saveTaxSettingsAction,
} from "@/modules/commerce/actions";
import type {
  DiscountCodeRecord,
  MerchantPaymentSettingsView,
  ShippingMethodRecord,
  TaxSettingsRecord,
} from "@/types/commerce";

interface CommerceSettingsClientProps {
  tenantId: string;
  currency: string;
  canEditBilling: boolean;
  shippingMethods: ShippingMethodRecord[];
  taxSettings: TaxSettingsRecord;
  discountCodes: DiscountCodeRecord[];
  paymentSettings: MerchantPaymentSettingsView;
}

export function CommerceSettingsClient({
  tenantId,
  currency,
  canEditBilling,
  shippingMethods,
  taxSettings,
  discountCodes,
  paymentSettings,
}: CommerceSettingsClientProps) {
  const [payState, payAction, savingPay] = useActionState(
    saveMerchantPaystackSettingsAction,
    null,
  );
  const [taxState, taxAction, savingTax] = useActionState(saveTaxSettingsAction, null);
  const [shipState, shipAction, savingShip] = useActionState(saveShippingMethodAction, null);
  const [discState, discAction, savingDisc] = useActionState(saveDiscountCodeAction, null);

  const [paymentMode, setPaymentMode] = useState(paymentSettings.mode);
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");

  return (
    <div className="space-y-8">
      {/* 1. Paystack Storefront Payment Integration */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Storefront Paystack Payments
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Customer order payments are strictly separate from your StorePilot subscription
              billing. Connect your own Paystack account or an approved Paystack Subaccount.
            </p>
          </div>
          <span
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${
              paymentSettings.is_enabled && paymentSettings.mode !== "unconfigured"
                ? "bg-[#E3EFE8] text-[#13382C]"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            {paymentSettings.is_enabled && paymentSettings.mode !== "unconfigured"
              ? paymentSettings.is_test_mode
                ? "Enabled (Test mode)"
                : "Enabled (Live)"
              : "Not configured"}
          </span>
        </div>

        <form action={payAction} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <input type="hidden" name="tenantId" value={tenantId} />

          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-slate-700">Payment arrangement</span>
            <select
              name="mode"
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as typeof paymentMode)}
              disabled={!canEditBilling}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="unconfigured">Unconfigured (checkout paused)</option>
              <option value="merchant_paystack">
                Merchant-owned Paystack account (recommended)
              </option>
              <option value="paystack_subaccount">
                Paystack Subaccount / split settlement
              </option>
            </select>
          </label>

          {paymentMode === "merchant_paystack" ? (
            <>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Paystack public key</span>
                <input
                  type="text"
                  name="publicKey"
                  defaultValue={paymentSettings.public_key ?? ""}
                  placeholder="pk_test_..."
                  disabled={!canEditBilling}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Paystack secret key{" "}
                  {paymentSettings.has_secret_key ? "(saved — leave blank to keep)" : ""}
                </span>
                <input
                  type="password"
                  name="secretKey"
                  autoComplete="new-password"
                  placeholder={paymentSettings.has_secret_key ? "••••••••••••" : "sk_test_..."}
                  disabled={!canEditBilling}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
                />
                <span className="mt-1 block text-[11px] text-slate-500">
                  Encrypted server-side with AES-256-GCM. Never shown again after saving.
                </span>
              </label>
            </>
          ) : null}

          {paymentMode === "paystack_subaccount" ? (
            <>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Subaccount code</span>
                <input
                  type="text"
                  name="subaccountCode"
                  defaultValue={paymentSettings.subaccount_code ?? ""}
                  placeholder="ACCT_xxxxxxxxx"
                  disabled={!canEditBilling}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Platform fee (%)</span>
                <input
                  type="text"
                  name="platformFeePercent"
                  defaultValue={(paymentSettings.platform_fee_bps / 100).toFixed(2)}
                  disabled={!canEditBilling}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700">Paystack fee bearer</span>
                <select
                  name="feeBearer"
                  defaultValue={paymentSettings.fee_bearer}
                  disabled={!canEditBilling}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="subaccount">Merchant subaccount</option>
                  <option value="account">Primary account</option>
                </select>
              </label>
            </>
          ) : null}

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              name="isTestMode"
              defaultChecked={paymentSettings.is_test_mode}
              disabled={!canEditBilling}
            />
            Paystack test mode
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              name="isEnabled"
              defaultChecked={paymentSettings.is_enabled}
              disabled={!canEditBilling}
            />
            Enable online checkout
          </label>

          {payState ? (
            <p
              className={`sm:col-span-2 text-xs ${
                payState.ok ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {payState.message}
            </p>
          ) : null}

          {canEditBilling ? (
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={savingPay}
                className="rounded-xl bg-[#13382C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1b4b3b] disabled:opacity-60"
              >
                {savingPay ? "Saving..." : "Save payment settings"}
              </button>
            </div>
          ) : (
            <p className="sm:col-span-2 text-xs text-slate-500">
              Only business owners and admins can edit payment credentials.
            </p>
          )}
        </form>
      </section>

      {/* 2. Tax Settings */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">Tax settings</h2>
        <p className="mt-1 text-xs text-slate-600">
          Configure tax labels and rates for checkout estimates. Confirm statutory compliance with
          your tax advisor.
        </p>

        <form action={taxAction} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <input type="hidden" name="tenantId" value={tenantId} />
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Label</span>
            <input
              type="text"
              name="taxLabel"
              defaultValue={taxSettings.tax_label}
              disabled={!canEditBilling}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Rate (%)</span>
            <input
              type="text"
              name="ratePercent"
              defaultValue={(taxSettings.rate_bps / 100).toFixed(2)}
              disabled={!canEditBilling}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums"
            />
          </label>
          <div className="flex flex-col justify-end gap-2 text-xs text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="isEnabled"
                defaultChecked={taxSettings.is_enabled}
                disabled={!canEditBilling}
              />
              Enable tax calculation
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="pricesIncludeTax"
                defaultChecked={taxSettings.prices_include_tax}
                disabled={!canEditBilling}
              />
              Prices include tax
            </label>
          </div>
          {taxState ? (
            <p
              className={`sm:col-span-3 text-xs ${
                taxState.ok ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {taxState.message}
            </p>
          ) : null}
          {canEditBilling ? (
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={savingTax}
                className="rounded-xl bg-[#13382C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1b4b3b]"
              >
                {savingTax ? "Saving..." : "Save tax settings"}
              </button>
            </div>
          ) : null}
        </form>
      </section>

      {/* 3. Shipping Methods */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">Shipping &amp; pickup methods</h2>

        {shippingMethods.length > 0 ? (
          <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {shippingMethods.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {m.name}{" "}
                    <span className="font-normal text-slate-500">
                      ({m.method_type.replace(/_/g, " ")})
                    </span>
                  </p>
                  <p className="text-slate-500">
                    {m.method_type === "flat_rate"
                      ? formatStorePrice(m.amount_minor, m.currency)
                      : m.method_type === "free"
                        ? "Free"
                        : "Local pickup"}
                    {m.zone_country_codes.length > 0
                      ? ` · Zones: ${m.zone_country_codes.join(", ")}`
                      : " · All countries"}
                    {m.estimated_delivery ? ` · ${m.estimated_delivery}` : ""}
                  </p>
                </div>
                <form action={async (fd) => { await deleteShippingMethodAction(fd); }}>
                  <input type="hidden" name="tenantId" value={tenantId} />
                  <input type="hidden" name="id" value={m.id} />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 text-rose-700 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-slate-500">
            No shipping methods configured yet. Physical checkout requires at least one active
            option.
          </p>
        )}

        <form action={shipAction} className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-3">
          <input type="hidden" name="tenantId" value={tenantId} />
          <input type="hidden" name="currency" value={currency} />
          <input type="hidden" name="isActive" value="on" />

          <input
            type="text"
            name="name"
            required
            placeholder="Method name (e.g. Standard Delivery)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <select
            name="methodType"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="flat_rate">Flat rate</option>
            <option value="free">Free shipping</option>
            <option value="pickup">Local pickup</option>
          </select>
          <input
            type="text"
            name="amountMajor"
            placeholder={`Cost (${currency}) e.g. 2500.00`}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums"
          />
          <input
            type="text"
            name="minOrderMajor"
            placeholder={`Min order (${currency}) optional`}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums"
          />
          <input
            type="text"
            name="zoneCountryCodes"
            placeholder="Country codes e.g. NG, GH (blank = all)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            name="estimatedDelivery"
            placeholder="ETA (e.g. 2–4 business days)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          {shipState ? (
            <p
              className={`sm:col-span-3 text-xs ${
                shipState.ok ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {shipState.message}
            </p>
          ) : null}
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={savingShip}
              className="rounded-xl bg-[#13382C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1b4b3b]"
            >
              {savingShip ? "Saving..." : "Add shipping method"}
            </button>
          </div>
        </form>
      </section>

      {/* 4. Discount Codes */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">Discount codes</h2>

        {discountCodes.length > 0 ? (
          <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {discountCodes.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-mono font-semibold text-slate-900">{d.code}</p>
                  <p className="text-slate-500">
                    {d.discount_type === "percentage"
                      ? `${(Number(d.value_amount) / 100).toFixed(2)}% off`
                      : `${formatStorePrice(d.value_amount, d.currency)} off`}
                    {" · "}Uses: {d.used_count}
                    {d.max_uses !== null ? `/${d.max_uses}` : ""}
                    {d.expires_at
                      ? ` · Expires ${new Date(d.expires_at).toLocaleDateString()}`
                      : ""}
                  </p>
                </div>
                <form action={async (fd) => { await deleteDiscountCodeAction(fd); }}>
                  <input type="hidden" name="tenantId" value={tenantId} />
                  <input type="hidden" name="id" value={d.id} />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 text-rose-700 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-slate-500">No promo codes created yet.</p>
        )}

        <form action={discAction} className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-3">
          <input type="hidden" name="tenantId" value={tenantId} />
          <input type="hidden" name="currency" value={currency} />
          <input type="hidden" name="isActive" value="on" />

          <input
            type="text"
            name="code"
            required
            placeholder="Code (e.g. WELCOME10)"
            className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs uppercase"
          />
          <select
            name="discountType"
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as "percentage" | "fixed")}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed amount ({currency})</option>
          </select>
          <input
            type="text"
            name="valueInput"
            required
            placeholder={discountType === "percentage" ? "e.g. 10" : `e.g. 500.00`}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums"
          />
          <input
            type="text"
            name="minPurchaseMajor"
            placeholder={`Min purchase (${currency}) optional`}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums"
          />
          <input
            type="number"
            name="maxUses"
            min={1}
            placeholder="Usage limit (optional)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums"
          />
          <input
            type="date"
            name="expiresAt"
            aria-label="Expiry date"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          {discState ? (
            <p
              className={`sm:col-span-3 text-xs ${
                discState.ok ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {discState.message}
            </p>
          ) : null}
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={savingDisc}
              className="rounded-xl bg-[#13382C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1b4b3b]"
            >
              {savingDisc ? "Saving..." : "Add discount code"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
