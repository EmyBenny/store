import type { Metadata } from "next";
import { PausedStorefrontNotice } from "@/components/storefront/paused-storefront";

export const metadata: Metadata = {
  title: "Store temporarily unavailable",
  robots: { index: false, follow: false },
};

export default function PausedStorefrontPage() {
  return <PausedStorefrontNotice />;
}
