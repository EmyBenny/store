import * as React from "react";

interface AlertProps {
  tone: "error" | "success" | "info";
  children: React.ReactNode;
  className?: string;
}

const toneClasses: Record<AlertProps["tone"], string> = {
  error: "border-red-200 bg-red-50 text-red-900",
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  info: "border-slate-200 bg-slate-50 text-slate-800",
};

export function Alert({ tone, children, className = "" }: AlertProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg border px-4 py-3 text-sm leading-relaxed ${toneClasses[tone]} ${className}`}
    >
      {children}
    </div>
  );
}
