"use client";

import React from "react";

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: "primary" | "ghost" | "danger" | "accent";
    size?: "sm" | "md";
  }
> = ({ variant = "ghost", size = "md", className = "", ...rest }) => {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:opacity-45";
  const sizes = {
    sm: "px-3 py-1.5 text-[13px]",
    md: "px-4 py-2.5 text-sm",
  };
  const variants = {
    primary: "bg-[var(--color-brand)] text-white hover:brightness-110",
    accent: "bg-[var(--color-accent)] text-black hover:brightness-110",
    ghost:
      "border border-[var(--color-line)] bg-[var(--color-panel-2)] text-white hover:border-[var(--color-brand)]",
    danger:
      "border border-red-900/60 bg-red-950/40 text-red-300 hover:bg-red-950/70",
  };
  return (
    <button
      {...rest}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
    />
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = "" }) => (
  <div
    className={`rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] ${className}`}
  >
    {children}
  </div>
);

export const Badge: React.FC<{
  children: React.ReactNode;
  tone?: "neutral" | "good" | "warn" | "bad" | "info";
}> = ({ children, tone = "neutral" }) => {
  const tones = {
    neutral: "bg-[var(--color-panel-2)] text-[var(--color-muted)]",
    good: "bg-emerald-950/60 text-emerald-300",
    warn: "bg-amber-950/60 text-amber-300",
    bad: "bg-red-950/60 text-red-300",
    info: "bg-blue-950/60 text-blue-300",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  );
};

export const Field: React.FC<{
  label: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ label, hint, children }) => (
  <div className="mb-4">
    <label>{label}</label>
    {children}
    {hint ? (
      <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
        {hint}
      </p>
    ) : null}
  </div>
);

export const Empty: React.FC<{
  title: string;
  body: string;
  action?: React.ReactNode;
}> = ({ title, body, action }) => (
  <Card className="p-12 text-center">
    <h3 className="text-lg font-bold">{title}</h3>
    <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--color-muted)]">
      {body}
    </p>
    {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
  </Card>
);
