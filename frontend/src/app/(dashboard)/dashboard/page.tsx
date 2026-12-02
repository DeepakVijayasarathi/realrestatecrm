"use client";

import { type FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button, Card, Spinner } from "@/components/ui";
import {
  ArrowUpRightIcon, BarChartIcon, BriefcaseIcon, BuildingIcon, CalendarIcon, FileTextIcon,
  IconType, KanbanIcon, MessageCircleIcon, SendIcon, SparklesIcon, TargetIcon, TrendingUpIcon, UsersIcon,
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
    <Card className={`flex h-full flex-col bg-gradient-to-br from-white to-slate-50 p-4 sm:p-5 ${href ? "group-hover:shadow-card-hover" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${t.bg} ring-1 ring-inset ${t.ring}`}>
          <Icon className={`h-[18px] w-[18px] ${t.text}`} />
        </div>
        {href && <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-brand-800" />}
      </div>
      <div className="mt-4 break-words text-2xl font-semibold tabular-nums tracking-tight text-slate-950 sm:text-3xl">
        {typeof value === "number" ? value.toLocaleString() : value}
      </div>
      <div className="mt-1 text-sm font-medium text-slate-600">{label}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </Card>
  );
  return href ? <Link href={href} className="group block h-full min-w-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 motion-safe:transition-transform motion-safe:hover:-translate-y-0.5">{inner}</Link> : inner;
}

function BarList({ icon: Icon, title, rows }: { icon: IconType; title: string; rows: { label: string; count: number }[] }) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <Card className="min-w-0 bg-white">
      <h2 className="flex items-center gap-2 border-b border-slate-100 px-5 py-4 text-sm font-semibold text-slate-900">
        <Icon className="h-[18px] w-[18px] text-indigo-700" /> {title}
      </h2>
      <div className="space-y-4 px-5 py-5">
        {rows.length === 0 && <p className="rounded-lg bg-indigo-50 px-4 py-5 text-center text-sm text-slate-500">No data yet</p>}
        {rows.map((r) => (
          <div key={r.label} className="space-y-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words text-slate-600">{r.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-slate-900">{r.count.toLocaleString()}</span>
            </div>
            <div aria-hidden="true" className="h-1.5 rounded-full bg-indigo-100">
              <div className="dashboard-bar-fill h-full rounded-full bg-brand-700" style={{ width: `${(r.count / max) * 100}%` }} />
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

function DashboardAssistant() {
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState<{ query: string; text: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = query.trim();
    if (!question || busy) return;
    setError("");
    setBusy(true);
    try {
      const result = await api.post<{ data: { text: string } }>("/ai/ask", { query: question });
      setAnswer({ query: question, text: result.data.text });
      setQuery("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not get an AI response. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="dashboard-assistant" className="dashboard-overview rounded-[1.5rem] border border-indigo-100 p-4 sm:p-7">
      <div className="mx-auto max-w-4xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-700 text-white shadow-sm">
              <SparklesIcon className="dashboard-assistant-sparkle h-5 w-5" />
            </span>
            <div>
              <h2 id="dashboard-assistant" className="text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">What can I help you with?</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">Ask about leads, listings, or client follow-ups.</p>
            </div>
          </div>
          <Link href="/ai-agent" className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-white/70 px-3 text-xs font-semibold text-indigo-800 transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-700">
            Open AI console <ArrowUpRightIcon className="h-4 w-4" />
          </Link>
        </div>
        <form onSubmit={ask} data-busy={busy} className="dashboard-prompt flex flex-col rounded-2xl border-2 bg-white p-3 shadow-card-hover focus-within:ring-4 focus-within:ring-indigo-100 motion-safe:transition-shadow motion-safe:duration-300 sm:p-4">
          <textarea
            aria-label="Ask the AI Operating Agent"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="How should I follow up after a property visit?"
            rows={2}
            maxLength={2000}
            readOnly={busy}
            className="w-full resize-y rounded-lg bg-transparent px-2 py-2 text-sm leading-relaxed text-slate-900 outline-none placeholder:text-slate-500 sm:text-base"
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={busy || !query.trim()} className="min-h-10">
              <SendIcon aria-hidden="true" className="h-4 w-4" /> Ask AI
            </Button>
          </div>
        </form>
        <div role="status">
          {busy && <p className="sr-only">Waiting for an AI response.</p>}
          {answer && !busy && (
            <div className="dashboard-reveal mt-4 max-h-72 overflow-y-auto rounded-2xl border border-indigo-100 bg-white p-4 text-sm text-slate-700 sm:p-5">
              <p className="mb-2 break-words font-semibold text-indigo-950">{answer.query}</p>
              <p className="whitespace-pre-wrap break-words leading-relaxed">{answer.text.trim()}</p>
            </div>
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="dashboard-stagger mt-4 grid gap-2.5 sm:grid-cols-3">
          {[
            { action: "sales-pitch", label: "Draft a pitch", detail: "WhatsApp-ready copy", icon: MessageCircleIcon },
            { action: "investment-proposal", label: "Create a proposal", detail: "One-page investor brief", icon: FileTextIcon },
            { action: "price-predictor", label: "Estimate price", detail: "Compare similar listings", icon: TrendingUpIcon },
          ].map(({ action, label, detail, icon: Icon }) => (
            <Link key={action} href={`/ai-agent?action=${action}`} className="group flex min-w-0 items-center gap-2.5 rounded-xl border border-indigo-100 bg-white/80 p-3 transition-colors hover:border-indigo-300 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-700">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-700 group-hover:bg-indigo-100"><Icon aria-hidden="true" className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">{label}</span>
                <span className="mt-0.5 block text-xs text-slate-600">{detail}</span>
              </span>
              <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-indigo-700 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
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

  const canUseAgent = hasRole("SALES_MANAGER", "SALES_EXECUTIVE", "PROPERTY_STAFF");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            {greeting()}{user ? `, ${user.name.trim().split(/\s+/)[0]}` : ""}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">Track your leads, follow-ups, and property inventory.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasRole("SALES_MANAGER", "SALES_EXECUTIVE", "PARTNER_USER") && (
            <Link href="/leads" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-indigo-100 bg-white/70 px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700">
              <UsersIcon className="h-4 w-4" /> View leads
            </Link>
          )}
          <Link href="/properties" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-indigo-100 bg-white/70 px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700">
            <BuildingIcon className="h-4 w-4" /> View properties
          </Link>
        </div>
      </header>
      {canUseAgent && <DashboardAssistant />}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {!error && !data && <Spinner />}
      {data && (
        <div className="space-y-6">
          <section aria-labelledby="dashboard-metrics">
            <h2 id="dashboard-metrics" className="mb-3 text-base font-semibold tracking-tight text-slate-900">Key metrics</h2>
            <div className="dashboard-stagger grid grid-cols-2 items-stretch gap-3 md:grid-cols-4 xl:gap-4">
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
      )}
    </div>
  );
}
