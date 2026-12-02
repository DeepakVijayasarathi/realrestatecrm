import type { ReactNode } from "react";
import { BuildingIcon } from "@/components/icons";
import { resolveMediaUrl } from "@/lib/api";

type PublicBranding = { appName: string; logoUrl: string | null };

export function PublicBrand({ branding }: { branding: PublicBranding }) {
  return (
    <div className="inline-flex min-h-10 max-w-full items-center gap-2.5 text-slate-950">
      {branding.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={resolveMediaUrl(branding.logoUrl)} alt={branding.appName} className="h-10 w-auto max-w-full object-contain sm:max-w-52" />
      ) : (
        <>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-100 text-indigo-800"><BuildingIcon className="h-4 w-4" /></span>
          <span className="min-w-0 break-words text-sm font-semibold">{branding.appName}</span>
        </>
      )}
    </div>
  );
}

export function PublicFormLayout({ branding, children }: { branding: PublicBranding; children: ReactNode }) {
  return (
    <main className="public-surface flex min-h-dvh flex-col items-center justify-center gap-5 px-4 py-8 sm:py-12">
      <div className="flex max-w-full justify-center rounded-2xl border border-indigo-100 bg-white/80 px-4 py-2 shadow-card">
        <PublicBrand branding={branding} />
      </div>
      {children}
    </main>
  );
}
