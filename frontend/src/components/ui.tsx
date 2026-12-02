"use client";

import { forwardRef, useId } from "react";
import { AlertTriangleIcon, FileTextIcon, IconType, XIcon } from "@/components/icons";

// ── Minimal UI kit (shadcn-style, Tailwind only) ─────────────────────

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md"; loading?: boolean }
>(function Button({ variant = "primary", size = "md", loading = false, className = "", children, disabled, ...props }, ref) {
  const variants = {
    primary: "bg-brand-700 text-white shadow-sm hover:bg-brand-800",
    secondary: "border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-brand-200 hover:bg-brand-50 hover:text-brand-800",
    danger: "bg-red-600 text-white shadow-sm shadow-red-600/25 hover:bg-red-700",
    ghost: "text-slate-600 hover:bg-slate-100",
  };
  const sizes = { sm: "min-h-8 px-2.5 py-1.5 text-xs", md: "min-h-10 px-4 py-2 text-sm" };
  return (
    <button
      ref={ref}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 focus-visible:ring-offset-1 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? "Saving..." : children}
    </button>
  );
});

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = "", ...props }, ref) {
    return (
      <input
        ref={ref}
        className={`w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 ${className}`}
        {...props}
      />
    );
  }
);

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className = "", children, ...props }, ref) {
    return (
      <select
        ref={ref}
        className={`w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition-all hover:border-slate-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 ${className}`}
        {...props}
      >
        {children}
      </select>
    );
  }
);

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className = "", ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={`w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 ${className}`}
        {...props}
      />
    );
  }
);

export function Field({ label, children, error }: { label: string; children: React.ReactNode; error?: string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-semibold text-slate-700">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

const badgeTones: Record<string, string> = {
  // lead statuses
  NEW: "bg-blue-50 text-blue-700 ring-blue-200",
  CONTACTED: "bg-cyan-50 text-cyan-700 ring-cyan-200",
  PROPERTY_SHARED: "bg-violet-50 text-violet-700 ring-violet-200",
  FOLLOW_UP: "bg-amber-50 text-amber-700 ring-amber-200",
  INTERESTED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  NEGOTIATION: "bg-orange-50 text-orange-700 ring-orange-200",
  SHARED_TO_PARTNER: "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200",
  CONVERTED: "bg-green-100 text-green-800 ring-green-300",
  CLOSED_LOST: "bg-slate-100 text-slate-600 ring-slate-300",
  INVALID: "bg-red-50 text-red-700 ring-red-200",
  // availability
  AVAILABLE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  BOOKED: "bg-amber-50 text-amber-700 ring-amber-200",
  SOLD: "bg-slate-100 text-slate-600 ring-slate-300",
  RENTED: "bg-blue-50 text-blue-700 ring-blue-200",
  INACTIVE: "bg-slate-100 text-slate-500 ring-slate-200",
  // priority
  LOW: "bg-slate-50 text-slate-600 ring-slate-200",
  MEDIUM: "bg-blue-50 text-blue-700 ring-blue-200",
  HIGH: "bg-orange-50 text-orange-700 ring-orange-200",
  URGENT: "bg-red-50 text-red-700 ring-red-200",
  // partner share
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ACCEPTED: "bg-cyan-50 text-cyan-700 ring-cyan-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 ring-blue-200",
  CLIENT_CONTACTED: "bg-violet-50 text-violet-700 ring-violet-200",
  PROPERTY_SENT: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  REJECTED: "bg-red-50 text-red-700 ring-red-200",
  CLOSED: "bg-slate-100 text-slate-600 ring-slate-300",
  // whatsapp message status
  SENT: "bg-blue-50 text-blue-700 ring-blue-200",
  DELIVERED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  READ: "bg-green-100 text-green-800 ring-green-300",
  FAILED: "bg-red-50 text-red-700 ring-red-200",
  QUEUED: "bg-amber-50 text-amber-700 ring-amber-200",
};

export function Badge({ value, className = "" }: { value: string; className?: string }) {
  const tone = badgeTones[value] ?? "bg-slate-50 text-slate-600 ring-slate-200";
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tone} ${className}`}>
      {value.replaceAll("_", " ")}
    </span>
  );
}

export function Card({ children, className = "", ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-2xl border border-slate-200 bg-white shadow-card transition-shadow duration-200 ${className}`} {...props}>{children}</div>;
}

export function PageHeader({
  icon: Icon, title, subtitle, actions,
}: { icon: IconType; title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-br from-white to-indigo-50/65 p-4 sm:p-5">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-brand-100 bg-brand-50 sm:h-12 sm:w-12">
          <Icon className="h-[22px] w-[22px] text-brand-800" />
        </div>
        <div className="min-w-0">
          <h1 className="break-words text-xl font-semibold tracking-tight text-slate-950 sm:text-[1.75rem]">{title}</h1>
          {subtitle && <p className="mt-1 text-sm leading-relaxed text-slate-600">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Modal({
  open, onClose, title, children, wide,
}: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const titleId = useId();
  if (!open) return null;
  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/45 p-3 backdrop-blur-sm sm:p-8" onClick={onClose}>
      <div
        role="dialog"
        aria-labelledby={titleId}
        className={`animate-pop-in flex max-h-[90dvh] w-full flex-col ${wide ? "max-w-4xl" : "max-w-lg"} overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-pop`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-white to-indigo-50/60 px-4 py-3 sm:px-6">
          <h3 id={titleId} className="min-w-0 break-words text-base font-semibold text-slate-900">{title}</h3>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-indigo-100 hover:text-indigo-900"><XIcon className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

/** Styled replacement for window.confirm on destructive actions — echoes the record's
 * name back so the user can see exactly what they're about to delete, instead of the
 * easy-to-reflex-dismiss OS dialog. */
export function ConfirmDialog({
  open, title, message, confirmLabel = "Delete", onConfirm, onCancel,
}: { open: boolean; title: string; message: string; confirmLabel?: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p className="text-sm text-slate-600">{message}</p>
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="button" variant="danger" onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}

export function Spinner() {
  return (
    <div role="status" className="flex items-center justify-center gap-2.5 py-12 text-sm font-medium text-slate-600">
      <div aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-2 border-brand-100 border-t-brand-600" />
      Loading…
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <div className="px-4 py-12 text-center"><span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><FileTextIcon className="h-5 w-5" /></span><p className="text-sm text-slate-600">{message}</p></div>;
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" /><span className="min-w-0 break-words">{message}</span></div>;
}

export function Pagination({
  page, pageSize, total, onPage,
}: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(Math.ceil(total / pageSize), 1);
  // Keep the record count visible even with a single page — it's the only place the
  // user sees how many results their filters produced.
  return (
    <div className="flex flex-col gap-2 border-t border-slate-200 px-4 py-3 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <span>
        {pages > 1 ? `Page ${page} of ${pages} · ` : ""}{total} {total === 1 ? "record" : "records"}
      </span>
      {pages > 1 && (
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>← Prev</Button>
          <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next →</Button>
        </div>
      )}
    </div>
  );
}
