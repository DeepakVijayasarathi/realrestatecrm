import { Metadata } from "next";
import Link from "next/link";
import ExitIntentModal from "@/components/ExitIntentModal";

const DEFAULT_BRANDING = { appName: "Thanjai Property", tagline: "Real Estate · Since 2009", logoUrl: null as string | null };

// Server-side fetch (this is a server component) so both the metadata below and the
// header render the current brand name instead of a value hardcoded at build time —
// this page previously said "RealRest" even after the rest of the app was rebranded.
async function getBranding() {
  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";
    const res = await fetch(`${apiUrl}/settings/branding/public`, { next: { revalidate: 300 } });
    if (!res.ok) return DEFAULT_BRANDING;
    const json = (await res.json()) as { data?: Partial<typeof DEFAULT_BRANDING> };
    return { ...DEFAULT_BRANDING, ...json.data };
  } catch {
    return DEFAULT_BRANDING;
  }
}

// Section-wide default — individual posts override this via their own generateMetadata
// in blog/[slug]/page.tsx.
export async function generateMetadata(): Promise<Metadata> {
  const branding = await getBranding();
  const title = `Insights & Guides — ${branding.appName}`;
  const description = `Real estate market trends, buying guides, and neighborhood spotlights from ${branding.appName}.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
  };
}

export default async function BlogLayout({ children }: { children: React.ReactNode }) {
  const branding = await getBranding();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";
  const logoUrl = branding.logoUrl ? (branding.logoUrl.startsWith("http") ? branding.logoUrl : `${apiUrl.replace(/\/api\/?$/, "")}${branding.logoUrl}`) : null;
  return (
    <div className="public-surface flex min-h-dvh flex-col">
      <header className="border-b border-indigo-100 bg-white/85">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/blog" className="flex items-center gap-2.5">
            {logoUrl ? <img src={logoUrl} alt={branding.appName} className="h-12 max-w-48 object-contain" /> : <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 font-bold text-white shadow-sm">{branding.appName.charAt(0).toUpperCase()}</div>}
            <div className={`leading-tight ${logoUrl ? "sr-only" : ""}`}>
              <div className="font-semibold tracking-tight text-slate-800">{branding.appName}</div>
              <div className="text-xs font-medium text-indigo-700">Insights &amp; Guides</div>
            </div>
          </Link>
          <Link href="/enquiry" className="inline-flex min-h-9 items-center rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-sm font-semibold text-indigo-800 hover:bg-indigo-100">Property enquiry</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">{children}</main>
      <footer className="border-t border-indigo-100 bg-white/60 px-4 py-6 text-center text-xs text-slate-600">
        © {new Date().getFullYear()} {branding.appName}. All rights reserved.
      </footer>
      <ExitIntentModal />
    </div>
  );
}
