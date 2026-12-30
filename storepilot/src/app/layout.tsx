import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StorePilot — Everything your business needs to sell online",
  description:
    "Create, customise, and operate independent online stores with StorePilot by Benny Digital Access.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
