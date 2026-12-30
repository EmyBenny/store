import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Boxes, Package, ShoppingBag, UserCircle } from "lucide-react";

const MODULES: Record<
  string,
  {
    title: string;
    description: string;
    details: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  products: {
    title: "Products",
    description: "Catalog management for physical and digital products is coming in a future phase.",
    details:
      "You will be able to add variants, images, SKU codes, digital download files, pricing in minor units, and categories isolated strictly to your business.",
    icon: Package,
  },
  orders: {
    title: "Orders",
    description: "Order tracking, fulfilment workflows, and refund history are coming in a future phase.",
    details:
      "Customer payments will settle directly into merchant-owned Paystack accounts rather than being pooled inside StorePilot.",
    icon: ShoppingBag,
  },
  customers: {
    title: "Customers",
    description: "Customer directory and order history are coming in a future phase.",
    details:
      "Each business will maintain its own isolated customer records with strict Row Level Security and export controls.",
    icon: UserCircle,
  },
  inventory: {
    title: "Inventory",
    description: "Stock level tracking and low-stock alerts are coming in a future phase.",
    details:
      "Your preferred low-stock threshold can already be configured inside Business Settings.",
    icon: Boxes,
  },
};

export default async function ComingSoonModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const { module: key } = await params;
  const info = MODULES[key];
  if (!info) {
    notFound();
  }

  const Icon = info.icon;

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to overview
      </Link>

      <section className="rounded-xl border border-slate-200 bg-white p-8 sm:p-10">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
          <Icon className="h-5 w-5" />
        </span>
        <p className="mt-5 text-xs font-medium uppercase tracking-wider text-slate-500">
          Coming soon
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-900">
          {info.title}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-700">
          {info.description}
        </p>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-500">{info.details}</p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/dashboard/settings"
            className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Business settings
          </Link>
          <Link
            href="/dashboard/team"
            className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Manage team
          </Link>
        </div>
      </section>
    </div>
  );
}
