"use client";

import { useCallback, useEffect, useState } from "react";
import { api, qs } from "@/lib/api";
import { Badge, Button, Card, ErrorBanner, Input, PageHeader, Spinner } from "@/components/ui";
import { BuildingIcon, SparklesIcon, TrendingUpIcon, UsersIcon, ZapIcon } from "@/components/icons";
import { fmtDate, labelize } from "@/lib/types";

interface LeadReport {
  bySource: { source: string; _count: number }[];
  byStatus: { status: string; _count: number }[];
  visaLeadCount: number;
  lostLeads: { id: string; fullName: string; source: string; assignedTo?: { name: string } | null; updatedAt: string }[];
}

interface StaffRow {
  staffId: string; name: string; leadsAssigned: number; converted: number;
  conversionRate: number; whatsappSent: number; partnerShares: number; siteVisitsCompleted: number;
}

interface PartnerRow {
  partnerId: string; name: string; leadsReceived: number; converted: number;
  conversionRate: number; byStatus: { status: string; count: number }[];
}

interface MonthRow { month: string; total: number; converted: number; pipelineValue: number }

interface PropertyEngagementRow { propertyId: string; title: string; location: string; status: string; views: number; shortlists: number }

interface BuyerBehavior { repeatInquirers: number; convertedLeadCount: number; avgDecisionDays: number; avgShortlistSize: number }
interface AiBriefing { healthScore:number; headline:string; executiveSummary:string; risks:{title:string;severity:string;evidence:string;action:string}[]; opportunities:{title:string;evidence:string;action:string}[]; priorities:string[]; forecastNote:string; generatedAt:string; model:string }

export default function ReportsPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [leadReport, setLeadReport] = useState<LeadReport | null>(null);
  const [staffReport, setStaffReport] = useState<StaffRow[] | null>(null);
  const [partnerReport, setPartnerReport] = useState<PartnerRow[] | null>(null);
  const [monthly, setMonthly] = useState<MonthRow[] | null>(null);
  const [propertyEngagement, setPropertyEngagement] = useState<PropertyEngagementRow[] | null>(null);
  const [buyerBehavior, setBuyerBehavior] = useState<BuyerBehavior | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [briefing,setBriefing]=useState<AiBriefing|null>(null);
  const [aiBusy,setAiBusy]=useState(false);
  const [aiError,setAiError]=useState<string|null>(null);

  const load = useCallback(() => {
    const range = qs({ from, to });
    Promise.all([
      api.get<{ data: LeadReport }>(`/reports/leads${range}`),
      api.get<{ data: StaffRow[] }>(`/reports/staff${range}`),
      api.get<{ data: PartnerRow[] }>("/reports/partners"),
      api.get<{ data: MonthRow[] }>("/reports/monthly"),
      api.get<{ data: PropertyEngagementRow[] }>(`/reports/property-engagement${range}`),
      api.get<{ data: BuyerBehavior }>(`/reports/buyer-behavior${range}`),
    ])
      .then(([l, s, p, m, pe, bb]) => {
        setLeadReport(l.data);
        setStaffReport(s.data);
        setPartnerReport(p.data);
        setMonthly(m.data);
        setPropertyEngagement(pe.data);
        setBuyerBehavior(bb.data);
      })
      .catch((e) => setError(e.message));
  }, [from, to]);

  useEffect(load, [load]);
  async function generateBriefing(){setAiBusy(true);setAiError(null);try{const r=await api.post<{data:AiBriefing}>(`/reports/ai-briefing${qs({from,to})}`,{});setBriefing(r.data)}catch(e){setAiError(e instanceof Error?e.message:"AI briefing failed")}finally{setAiBusy(false)}}

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!leadReport || !staffReport || !partnerReport || !monthly || !propertyEngagement || !buyerBehavior) return <Spinner />;

  const maxMonth = Math.max(...monthly.map((m) => m.total), 1);
  const totalLeads=leadReport.byStatus.reduce((n,x)=>n+x._count,0),converted=leadReport.byStatus.find(x=>x.status==="CONVERTED")?._count||0,lost=leadReport.byStatus.find(x=>x.status==="CLOSED_LOST")?._count||0,pipelineValue=monthly.reduce((sum,m)=>sum+m.pipelineValue,0),maxSource=Math.max(...leadReport.bySource.map(x=>x._count),1),maxStatus=Math.max(...leadReport.byStatus.map(x=>x._count),1);
  const kpis:{label:string;value:string|number;detail:string;Icon:typeof UsersIcon;tone:string}[]=[
    {label:"Total leads",value:totalLeads,detail:"Across selected period",Icon:UsersIcon,tone:"from-blue-600 to-cyan-500"},
    {label:"Converted",value:converted,detail:totalLeads?`${Math.round(converted/totalLeads*1000)/10}% conversion`:"No lead data",Icon:TrendingUpIcon,tone:"from-emerald-600 to-teal-500"},
    {label:"Lost",value:lost,detail:totalLeads?`${Math.round(lost/totalLeads*1000)/10}% of leads`:"No lead data",Icon:ZapIcon,tone:"from-rose-600 to-orange-500"},
    {label:"Pipeline value",value:`₹${pipelineValue.toLocaleString('en-IN')}`,detail:"Combined lead budgets",Icon:TrendingUpIcon,tone:"from-violet-600 to-fuchsia-500"},
    {label:"Inventory traction",value:propertyEngagement.reduce((n,x)=>n+x.views,0),detail:`${propertyEngagement.reduce((n,x)=>n+x.shortlists,0)} shortlists`,Icon:BuildingIcon,tone:"from-amber-500 to-orange-500"},
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={TrendingUpIcon}
        title="Reports & Analytics"
        subtitle="Performance across leads, staff, partners, and inventory"
        actions={
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" />
            <span className="text-slate-400">to</span>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-auto" />
            {(from || to) && <Button variant="secondary" size="sm" onClick={() => { setFrom(""); setTo(""); }}>Clear</Button>}
            <Button loading={aiBusy} onClick={generateBriefing}><SparklesIcon className="h-4 w-4"/>AI executive briefing</Button>
          </div>
        }
      />
      <ErrorBanner message={aiError}/>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{kpis.map(({label,value,detail,Icon,tone})=><Card key={label} className="relative overflow-hidden p-4"><span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${tone}`}/><div className="flex items-start justify-between gap-2"><div><div className="text-xl font-bold tracking-tight text-slate-900">{value}</div><div className="mt-1 text-xs font-semibold text-slate-600">{label}</div></div><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${tone} text-white`}><Icon className="h-4 w-4"/></span></div><p className="mt-3 text-[11px] text-slate-400">{detail}</p></Card>)}</div>

      {briefing&&<Card className="overflow-hidden border-violet-200 shadow-lg shadow-violet-900/5"><div className="bg-gradient-to-r from-slate-950 via-violet-950 to-indigo-950 p-6 text-white"><div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center"><div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-violet-300"><SparklesIcon className="h-4 w-4"/>AI executive intelligence</div><h2 className="mt-2 text-2xl font-semibold">{briefing.headline}</h2><p className="mt-2 max-w-4xl text-sm leading-6 text-slate-300">{briefing.executiveSummary}</p></div><div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full" style={{background:`conic-gradient(#8b5cf6 ${briefing.healthScore*3.6}deg,rgba(255,255,255,.12) 0)`}}><div className="flex h-[78px] w-[78px] flex-col items-center justify-center rounded-full bg-slate-950"><span className="text-2xl font-bold">{briefing.healthScore}</span><span className="text-[9px] uppercase text-slate-400">Health score</span></div></div></div></div><div className="grid gap-6 p-5 lg:grid-cols-3"><div><h3 className="text-sm font-semibold">Priority actions</h3><ol className="mt-3 space-y-3">{briefing.priorities.map((x,i)=><li key={x} className="flex gap-3 text-sm text-slate-600"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-xs font-bold text-violet-700">{i+1}</span>{x}</li>)}</ol></div><div><h3 className="text-sm font-semibold">Risks requiring attention</h3><div className="mt-3 space-y-3">{briefing.risks.map(x=><div key={x.title} className="rounded-xl border border-rose-100 bg-rose-50/50 p-3"><div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{x.title}</span><Badge value={x.severity}/></div><p className="mt-1 text-xs text-slate-500">{x.evidence}</p><p className="mt-2 text-xs font-medium text-rose-700">Action: {x.action}</p></div>)}</div></div><div><h3 className="text-sm font-semibold">Growth opportunities</h3><div className="mt-3 space-y-3">{briefing.opportunities.map(x=><div key={x.title} className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3"><div className="text-sm font-semibold">{x.title}</div><p className="mt-1 text-xs text-slate-500">{x.evidence}</p><p className="mt-2 text-xs font-medium text-emerald-700">Action: {x.action}</p></div>)}</div></div></div><div className="border-t bg-slate-50 px-5 py-3 text-xs text-slate-500"><strong>Outlook:</strong> {briefing.forecastNote}<span className="ml-2 text-slate-400">· {briefing.model} · {fmtDate(briefing.generatedAt,true)}</span></div></Card>}

      {/* Monthly trend */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold">Monthly leads (last 12 months)</h3>
        {monthly.length === 0 ? <p className="text-sm text-slate-400">No data yet.</p> : (
          <div className="flex h-40 items-end gap-2 overflow-x-auto">
            {monthly.map((m) => (
              <div key={m.month} className="flex min-w-[28px] flex-1 flex-col items-center gap-1">
                <div className="flex w-full flex-1 items-end justify-center gap-0.5">
                  <div className="w-1/2 rounded-t bg-brand-400" style={{ height: `${(m.total / maxMonth) * 100}%` }} title={`${m.total} leads`} />
                  <div className="w-1/2 rounded-t bg-emerald-400" style={{ height: `${(m.converted / maxMonth) * 100}%` }} title={`${m.converted} converted`} />
                </div>
                <span className="text-[10px] text-slate-500">{m.month.slice(5)}</span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex gap-4">
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-brand-400" />Total</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" />Converted</span>
          </div>
          <span>
            Pipeline value (this period&apos;s budgets):{" "}
            <span className="font-semibold text-slate-700">
              {monthly.reduce((sum, m) => sum + m.pipelineValue, 0).toLocaleString("en-IN")}
            </span>
          </span>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Acquisition channels</h3><span className="text-xs text-slate-400">Lead volume</span></div><div className="mt-5 space-y-4">{leadReport.bySource.sort((a,b)=>b._count-a._count).map(r=><div key={r.source}><div className="mb-1.5 flex justify-between text-xs"><span className="font-medium text-slate-600">{labelize(r.source)}</span><span className="font-semibold">{r._count}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-gold-400" style={{width:`${r._count/maxSource*100}%`}}/></div></div>)}</div></Card>

        <Card className="p-5"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Pipeline distribution</h3><span className="text-xs text-slate-400">Current status</span></div><div className="mt-5 space-y-3">{leadReport.byStatus.sort((a,b)=>b._count-a._count).map((r,i)=><div key={r.status} className="flex items-center gap-3"><span className="w-28 truncate text-xs font-medium text-slate-600">{labelize(r.status)}</span><div className="h-7 flex-1 overflow-hidden rounded-lg bg-slate-100"><div className="flex h-full items-center rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-2 text-[10px] font-bold text-white" style={{width:`${Math.max(r._count/maxStatus*100,8)}%`}}>{r._count}</div></div><span className="w-10 text-right text-xs text-slate-400">{totalLeads?Math.round(r._count/totalLeads*100):0}%</span></div>)}</div></Card>
      </div>

      {/* Staff performance */}
      <Card>
        <div className="border-b border-slate-200 px-4 py-3"><h3 className="text-sm font-semibold">Staff performance</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="px-4 py-2.5">Staff</th>
                <th className="px-4 py-2.5 text-right">Leads</th>
                <th className="px-4 py-2.5 text-right">Converted</th>
                <th className="px-4 py-2.5 text-right">Conv. rate</th>
                <th className="px-4 py-2.5 text-right">WhatsApp sent</th>
                <th className="px-4 py-2.5 text-right">Partner shares</th>
                <th className="px-4 py-2.5 text-right">Site visits done</th>
              </tr>
            </thead>
            <tbody>
              {staffReport.map((r) => (
                <tr key={r.staffId} className="border-b border-slate-100">
                  <td className="px-4 py-2.5 font-medium">{r.name}</td>
                  <td className="px-4 py-2.5 text-right">{r.leadsAssigned}</td>
                  <td className="px-4 py-2.5 text-right">{r.converted}</td>
                  <td className="px-4 py-2.5 text-right">{r.conversionRate}%</td>
                  <td className="px-4 py-2.5 text-right">{r.whatsappSent}</td>
                  <td className="px-4 py-2.5 text-right">{r.partnerShares}</td>
                  <td className="px-4 py-2.5 text-right">{r.siteVisitsCompleted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Partner performance */}
      <Card>
        <div className="border-b border-slate-200 px-4 py-3"><h3 className="text-sm font-semibold">Partner company performance</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="px-4 py-2.5">Partner</th>
                <th className="px-4 py-2.5 text-right">Leads received</th>
                <th className="px-4 py-2.5 text-right">Converted</th>
                <th className="px-4 py-2.5 text-right">Conv. rate</th>
                <th className="px-4 py-2.5">Status breakdown</th>
              </tr>
            </thead>
            <tbody>
              {partnerReport.map((r) => (
                <tr key={r.partnerId} className="border-b border-slate-100">
                  <td className="px-4 py-2.5 font-medium">{r.name}</td>
                  <td className="px-4 py-2.5 text-right">{r.leadsReceived}</td>
                  <td className="px-4 py-2.5 text-right">{r.converted}</td>
                  <td className="px-4 py-2.5 text-right">{r.conversionRate}%</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">
                    {r.byStatus.map((s) => `${labelize(s.status)}: ${s.count}`).join(" · ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Buyer behavior */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold">Buyer behavior</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Repeat inquirers", buyerBehavior.repeatInquirers],
            ["Converted leads", buyerBehavior.convertedLeadCount],
            ["Avg. decision time", `${buyerBehavior.avgDecisionDays}d`],
            ["Avg. shortlist size", buyerBehavior.avgShortlistSize],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-lg bg-slate-50 p-3 text-center">
              <div className="text-lg font-semibold text-slate-800">{value}</div>
              <div className="text-xs text-slate-500">{label}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Property engagement */}
      <Card>
        <div className="border-b border-slate-200 px-4 py-3"><h3 className="text-sm font-semibold">Property engagement</h3></div>
        <div className="max-h-96 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="px-4 py-2.5">Property</th>
                <th className="px-4 py-2.5">Location</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Views</th>
                <th className="px-4 py-2.5 text-right">Shortlisted</th>
              </tr>
            </thead>
            <tbody>
              {propertyEngagement.slice(0, 25).map((r) => (
                <tr key={r.propertyId} className="border-b border-slate-100">
                  <td className="px-4 py-2.5 font-medium">{r.title}</td>
                  <td className="px-4 py-2.5 text-slate-500">{r.location}</td>
                  <td className="px-4 py-2.5 text-slate-500">{labelize(r.status)}</td>
                  <td className="px-4 py-2.5 text-right">{r.views}</td>
                  <td className="px-4 py-2.5 text-right">{r.shortlists}</td>
                </tr>
              ))}
              {propertyEngagement.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">No property views recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Lost leads */}
      <Card>
        <div className="border-b border-slate-200 px-4 py-3"><h3 className="text-sm font-semibold">Recently lost leads</h3></div>
        {leadReport.lostLeads.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-400">No lost leads in this range.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {leadReport.lostLeads.map((l) => (
              <div key={l.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="font-medium">{l.fullName}</span>
                <span className="text-xs text-slate-500">{labelize(l.source)} · {l.assignedTo?.name ?? "Unassigned"} · {fmtDate(l.updatedAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
