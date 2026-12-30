import { serializeMoney, type SerializedMoney } from "@/lib/money";

export type SubscriptionPlanCode = "free" | "starter" | "growth" | "business";

export interface PlanDefinition {
  code: SubscriptionPlanCode;
  name: string;
  audience: string;
  monthlyPriceMinor: bigint;
  annualPriceMinor: bigint;
  currency: "NGN";
  limits: {
    maxProducts: number;
    maxStaff: number;
    customDomains: number;
    storageMb: number;
    aiCreditsMonthly: number;
  };
}

export interface SerializedPlanDefinition {
  code: SubscriptionPlanCode;
  name: string;
  audience: string;
  monthlyPrice: SerializedMoney;
  annualPrice: SerializedMoney;
  limits: PlanDefinition["limits"];
}

/**
 * Reference mirror of public.subscription_plans (prices in NGN kobo).
 * Authoritative billing reads always come from PostgreSQL.
 */
export const PLAN_CATALOG: readonly PlanDefinition[] = [
  {
    code: "free",
    name: "Free",
    audience: "For new sellers testing their first storefront",
    monthlyPriceMinor: 0n,
    annualPriceMinor: 0n,
    currency: "NGN",
    limits: {
      maxProducts: 25,
      maxStaff: 1,
      customDomains: 0,
      storageMb: 250,
      aiCreditsMonthly: 0,
    },
  },
  {
    code: "starter",
    name: "Starter",
    audience: "For growing brands connecting a custom domain",
    monthlyPriceMinor: 750_000n,
    annualPriceMinor: 7_500_000n,
    currency: "NGN",
    limits: {
      maxProducts: 250,
      maxStaff: 3,
      customDomains: 1,
      storageMb: 2048,
      aiCreditsMonthly: 50,
    },
  },
  {
    code: "growth",
    name: "Growth",
    audience: "For active teams managing inventory and staff",
    monthlyPriceMinor: 2_000_000n,
    annualPriceMinor: 20_000_000n,
    currency: "NGN",
    limits: {
      maxProducts: 2500,
      maxStaff: 10,
      customDomains: 3,
      storageMb: 10240,
      aiCreditsMonthly: 250,
    },
  },
  {
    code: "business",
    name: "Business",
    audience: "For high-volume multi-channel operations",
    monthlyPriceMinor: 5_000_000n,
    annualPriceMinor: 50_000_000n,
    currency: "NGN",
    limits: {
      maxProducts: 25000,
      maxStaff: 50,
      customDomains: 10,
      storageMb: 51200,
      aiCreditsMonthly: 1000,
    },
  },
] as const;

/**
 * JSON- and Client-Component-safe plan catalog (no native BigInt fields) (F10).
 */
export const PUBLIC_PLAN_CATALOG: readonly SerializedPlanDefinition[] = PLAN_CATALOG.map(
  (plan) => ({
    code: plan.code,
    name: plan.name,
    audience: plan.audience,
    monthlyPrice: serializeMoney({
      amountMinor: plan.monthlyPriceMinor,
      currency: plan.currency,
    }),
    annualPrice: serializeMoney({
      amountMinor: plan.annualPriceMinor,
      currency: plan.currency,
    }),
    limits: plan.limits,
  }),
);

export const OVERDUE_LIFECYCLE_DAYS = {
  gracePeriodDays: 7,
  suspensionDays: 30,
  subdomainReservationDays: 60,
  releasedSlugCooldownDays: 30,
} as const;
