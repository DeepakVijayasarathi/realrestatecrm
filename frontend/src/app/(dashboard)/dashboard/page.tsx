"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Card, Spinner } from "@/components/ui";
import {
  BarChartIcon, BriefcaseIcon, BuildingIcon, CalendarIcon,
  IconType, KanbanIcon, MessageCircleIcon, SendIcon, SparklesIcon, TargetIcon, UsersIcon,
} from "@/components/icons";
import { labelize } from "@/lib/types";

interface DashboardData {
  totalLeads: number;
  newToday: number;
  propertiesAvailable: number;
  propertiesSharedToday: number;
  whatsappSentToday: number;
  partnerSharedLeads: number;
  conversionRate: number;
  followUpsDueToday: number;
  leadsBySource: { source: string; count: number }[];
  leadsByStage: { stage: string; count: number }[];
  leadsByStaff: { staffId: string; name: string; count: number }[];
}

const TONES: Record<string, { bg: string; ring: string; text: string }> = {
  blue: { bg: "from-blue-50 to-blue-100", ring: "ring-blue-100", text: "text-blue-600" },
  emerald: { bg: "from-emerald-50 to-emerald-100", ring: "ring-emerald-100", text: "text-emerald-600" },
  amber: { bg: "from-amber-50 to-amber-100", ring: "ring-amber-100", text: "text-amber-600" },
  violet: { bg: "from-violet-50 to-violet-100", ring: "ring-violet-100", text: "text-violet-600" },
  cyan: { bg: "from-cyan-50 to-cyan-100", ring: "ring-cyan-100", text: "text-cyan-600" },
  indigo: { bg: "from-indigo-50 to-indigo-100", ring: "ring-indigo-100", text: "text-indigo-600" },
  green: { bg: "from-green-50 to-green-100", ring: "ring-green-100", text: "text-green-600" },
  fuchsia: { bg: "from-fuchsia-50 to-fuchsia-100", ring: "ring-fuchsia-100", text: "text-fuchsia-600" },
};

function Stat({
  icon: Icon, tone, label, value, hint, href,
}: { icon: IconType; tone: keyof typeof TONES; label: string; value: string | number; hint?: string; href?: string }) {
  const t = TONES[tone];
  const inner = (
    <Card className={`flex h-full flex-col !border-orange-100 bg-gradient-to-br from-orange-50 to-white p-4 sm:p-5 ${href ? "group-hover:shadow-card-hover" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${t.bg} ring-1 ring-inset ${t.ring}`}>
          <Icon className={`h-[18px] w-[18px] ${t.text}`} />
        </div>
        {href && <span aria-hidden="true" className="text-base text-slate-500 group-hover:text-brand-800">&nearr;</span>}
      </div>
      <div className="mt-4 break-words text-2xl font-semibold tabular-nums tracking-tight text-slate-950 sm:text-3xl">
        {typeof value === "number" ? value.toLocaleString() : value}
      </div>
      <div className="mt-1 text-sm font-medium text-slate-600">{label}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </Card>
  );
  return href ? <Link href={href} className="group block h-full min-w-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">{inner}</Link> : inner;
}

function BarList({ icon: Icon, title, rows }: { icon: IconType; title: string; rows: { label: string; count: number }[] }) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <Card className="min-w-0 !border-orange-100 bg-gradient-to-b from-orange-50/60 to-white">
      <h2 className="flex items-center gap-2 border-b border-orange-100 px-5 py-4 text-sm font-semibold text-slate-900">
        <Icon className="h-[18px] w-[18px] text-orange-800" /> {title}
      </h2>
      <div className="space-y-4 px-5 py-5">
        {rows.length === 0 && <p className="rounded-lg bg-orange-50 px-4 py-5 text-center text-sm text-slate-500">No data yet</p>}
        {rows.map((r) => (
          <div key={r.label} className="space-y-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words text-slate-600">{r.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-slate-900">{r.count.toLocaleString()}</span>
            </div>
            <div aria-hidden="true" className="h-1.5 rounded-full bg-orange-100">
              <div className="h-full rounded-full bg-brand-700" style={{ width: `${(r.count / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function DashboardPage() {
  const { user, hasRole } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ data: DashboardData }>("/reports/dashboard")
      .then((res) => setData(res.data))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>;
  if (!data) return <Spinner />;

  const canUseAgent = hasRole("SALES_MANAGER", "SALES_EXECUTIVE", "PROPERTY_STAFF");

  return (
    <div className="space-y-6">
      <section className="dashboard-overview grid items-center gap-6 rounded-2xl bg-orange-900 px-6 py-8 text-white sm:px-8 sm:py-10 xl:grid-cols-[1fr_minmax(0,28rem)]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-4xl">
            {greeting()}{user ? `, ${user.name.trim().split(/\s+/)[0]}` : ""}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-orange-50 sm:text-base">Track your leads, follow-ups, and property inventory.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {hasRole("SALES_MANAGER", "SALES_EXECUTIVE", "PARTNER_USER") && (
              <Link href="/leads" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                <UsersIcon className="h-4 w-4" /> View leads
              </Link>
            )}
            <Link href="/properties" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <BuildingIcon className="h-4 w-4" /> View properties
            </Link>
          </div>
        </div>
        {canUseAgent && (
          <div className="rounded-2xl border border-white/30 bg-white/10 p-3 sm:p-4">
            <Link href="/ai-agent" className="flex min-h-14 items-center gap-3 rounded-xl bg-white p-2.5 text-sm font-semibold text-orange-950 transition hover:bg-orange-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-orange-100 text-orange-800"><SparklesIcon className="h-5 w-5" /></span>
              <span className="flex-1">Ask the AI Operating Agent</span>
              <span aria-hidden="true" className="px-1 text-lg">&nearr;</span>
            </Link>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { action: "sales-pitch", label: "Draft a pitch" },
                { action: "investment-proposal", label: "Create a proposal" },
                { action: "price-predictor", label: "Estimate price" },
              ].map(({ action, label }) => (
                <Link key={action} href={`/ai-agent?action=${action}`} className="rounded-full border border-white/40 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  {label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
      <section aria-labelledby="dashboard-metrics">
        <h2 id="dashboard-metrics" className="mb-3 text-base font-semibold tracking-tight text-slate-900">Key metrics</h2>
        <div className="grid grid-cols-2 items-stretch gap-3 md:grid-cols-4 xl:gap-4">
          <Stat icon={UsersIcon} tone="blue" label="Total leads" value={data.totalLeads} href="/leads" />
          <Stat icon={SparklesIcon} tone="emerald" label="New today" value={data.newToday} />
          <Stat icon={CalendarIcon} tone="amber" label="Follow-ups due" value={data.followUpsDueToday} hint="today" href="/leads?followUpDue=true" />
          <Stat icon={TargetIcon} tone="violet" label="Conversion rate" value={`${data.conversionRate}%`} />
          <Stat icon={BuildingIcon} tone="cyan" label="Properties available" value={data.propertiesAvailable} href="/properties" />
          <Stat icon={SendIcon} tone="indigo" label="Shared today" value={data.propertiesSharedToday} hint="via WhatsApp" href="/whatsapp-log" />
          <Stat icon={MessageCircleIcon} tone="green" label="WhatsApp sent today" value={data.whatsappSentToday} href="/whatsapp-log" />
          <Stat icon={BriefcaseIcon} tone="fuchsia" label="Partner-shared leads" value={data.partnerSharedLeads} href="/partners" />
        </div>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <BarList icon={BarChartIcon} title="Leads by source" rows={data.leadsBySource.map((s) => ({ label: labelize(s.source), count: s.count }))} />
        <BarList icon={KanbanIcon} title="Leads by pipeline stage" rows={data.leadsByStage.filter((s) => s.count > 0).map((s) => ({ label: labelize(s.stage), count: s.count }))} />
      </div>
      {data.leadsByStaff.length > 0 && (
        <BarList icon={UsersIcon} title="Leads per staff member" rows={data.leadsByStaff.map((s) => ({ label: s.name, count: s.count }))} />
      )}
    </div>
  );
}
