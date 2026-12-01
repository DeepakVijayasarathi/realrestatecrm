"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, downloadFile, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import LeadForm from "@/components/LeadForm";
import { useToast } from "@/components/toast";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Input, Modal, PageHeader, Pagination, Select, Spinner } from "@/components/ui";
import { CalendarIcon, DownloadIcon, EyeIcon, PencilIcon, SparklesIcon, TrashIcon, TrendingUpIcon, UploadCloudIcon, UsersIcon, ZapIcon } from "@/components/icons";
import {
  LEAD_SOURCES, LEAD_STATUSES, PRIORITIES, Lead, PROPERTY_TYPES, Paginated, User,
  fmtDate, fmtMoney, labelize,
} from "@/lib/types";

function LeadsContent() {
  const { hasRole } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const [result, setResult] = useState<Paginated<Lead> | null>(null);
  const [summary,setSummary]=useState<{total:number;active:number;newThisWeek:number;dueFollowUps:number;overdueFollowUps:number;unassigned:number;highPriority:number;convertedThisMonth:number;conversionRate:number}|null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  // All filters seed from the URL so browser Back / reload / a shared link land on the
  // same filtered view instead of silently resetting everything to blank.
  const [q, setQ] = useState(params.get("q") ?? "");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [source, setSource] = useState(params.get("source") ?? "");
  const [propertyType, setPropertyType] = useState(params.get("propertyType") ?? "");
  const [assignedToId, setAssignedToId] = useState(params.get("assignedToId") ?? "");
  const [followUpDue, setFollowUpDue] = useState(params.get("followUpDue") === "true");
  const [staff, setStaff] = useState<User[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [deletingLead, setDeletingLead] = useState<Lead | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected,setSelected]=useState<Set<string>>(new Set());
  const [bulkStatus,setBulkStatus]=useState("");
  const [bulkPriority,setBulkPriority]=useState("");
  const [bulkAssignee,setBulkAssignee]=useState("");
  const [bulkBusy,setBulkBusy]=useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const hasActiveFilters = !!(q || status || source || propertyType || assignedToId || followUpDue);

  function clearFilters() {
    setQ(""); setStatus(""); setSource(""); setPropertyType(""); setAssignedToId(""); setFollowUpDue(false);
    setPage(1);
  }

  const load = useCallback(() => {
    setLoading(true);
    api
      .get<Paginated<Lead>>(`/leads${qs({ q, status, source, propertyType, assignedToId, followUpDue: followUpDue || undefined, page, pageSize: 20 })}`)
      .then((res) => { setResult(res); setError(null); })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load leads"))
      .finally(() => setLoading(false));
  }, [q, status, source, propertyType, assignedToId, followUpDue, page]);
  const loadSummary=useCallback(()=>{api.get<{data:NonNullable<typeof summary>}>('/leads/summary').then(r=>setSummary(r.data)).catch(()=>{})},[]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);
  useEffect(()=>{loadSummary()},[loadSummary]);

  // Mirror filter state back into the URL (replace, not push, to avoid history spam) so
  // reload and back-navigation restore the filtered view.
  useEffect(() => {
    router.replace(`/leads${qs({ q, status, source, propertyType, assignedToId, followUpDue: followUpDue || undefined })}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, source, propertyType, assignedToId, followUpDue]);

  // Keep in sync with the header's global search — it navigates to /leads?q=... on
  // the same route, which doesn't remount this component, so the initial useState wouldn't pick it up.
  useEffect(() => {
    const urlQ = params.get("q") ?? "";
    if (urlQ !== q) { setQ(urlQ); setPage(1); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    if (hasRole("SALES_MANAGER")) {
      api.get<{ data: User[] }>("/users?active=true").then((res) =>
        setStaff(res.data.filter((u) => ["SALES_EXECUTIVE", "SALES_MANAGER"].includes(u.role)))
      ).catch(() => {});
    }
  }, [hasRole]);

  async function importCsv(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await api.post<{ created: number; failed: number }>("/leads/import", fd);
      setImportResult(`Imported ${res.created} leads (${res.failed} failed)`);
      load(); loadSummary();
    } catch (err) {
      setImportResult(err instanceof Error ? err.message : "Import failed");
    }
  }

  async function exportCsv() {
    try {
      await downloadFile("/leads/export", `leads-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    }
  }

  async function downloadSampleCsv() {
    try {
      await downloadFile("/leads/import/sample", "leads-import-sample.csv");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed");
    }
  }

  async function deleteLead(lead: Lead) {
    try {
      await api.del(`/leads/${lead.id}`);
      toast(`Deleted ${lead.fullName}`);
      load(); loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingLead(null);
    }
  }
  function toggleSelected(id:string){setSelected(current=>{const next=new Set(current);next.has(id)?next.delete(id):next.add(id);return next})}
  function togglePage(){if(!result)return;const ids=result.data.map(x=>x.id),all=ids.every(id=>selected.has(id));setSelected(current=>{const next=new Set(current);ids.forEach(id=>all?next.delete(id):next.add(id));return next})}
  async function applyBulk(){if(!selected.size||(!bulkStatus&&!bulkPriority&&!bulkAssignee))return;setBulkBusy(true);setError(null);try{const res=await api.post<{message:string}>('/leads/bulk-update',{ids:[...selected],...(bulkStatus?{status:bulkStatus}:{}),...(bulkPriority?{priority:bulkPriority}:{}),...(bulkAssignee?{assignedToId:bulkAssignee}: {})});toast(res.message);setSelected(new Set());setBulkStatus("");setBulkPriority("");setBulkAssignee("");load();loadSummary()}catch(err){setError(err instanceof Error?err.message:"Bulk update failed")}finally{setBulkBusy(false)}}

  return (
    <div className="space-y-4">
      <PageHeader
        icon={UsersIcon}
        title="CRM Pipeline"
        subtitle="Track leads from first contact through to conversion"
        actions={hasRole("SALES_MANAGER", "SALES_EXECUTIVE") && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0])}
            />
            <Button variant="secondary" onClick={() => fileRef.current?.click()}><UploadCloudIcon className="mr-1.5 inline h-3.5 w-3.5" />Import CSV</Button>
            <Button variant="ghost" size="sm" onClick={downloadSampleCsv}><DownloadIcon className="mr-1.5 inline h-3.5 w-3.5" />Sample CSV</Button>
            {hasRole() && <Button variant="secondary" onClick={exportCsv}><DownloadIcon className="mr-1.5 inline h-3.5 w-3.5" />Export CSV</Button>}
            <Button onClick={() => setShowCreate(true)}>+ New lead</Button>
          </>
        )}
      />

      {importResult && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">
          {importResult} <button className="ml-2 underline" onClick={() => setImportResult(null)}>dismiss</button>
        </div>
      )}
      <ErrorBanner message={error} />

      {summary&&<div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {[
          {label:"Active pipeline",value:summary.active,detail:`${summary.total} total leads`,icon:UsersIcon,tone:"from-slate-900 to-slate-700",action:()=>clearFilters()},
          {label:"New this week",value:summary.newThisWeek,detail:"Fresh opportunities",icon:SparklesIcon,tone:"from-blue-600 to-cyan-500"},
          {label:"Follow-ups overdue",value:summary.overdueFollowUps,detail:`${summary.dueFollowUps} more due today`,icon:CalendarIcon,tone:summary.overdueFollowUps?"from-rose-600 to-orange-500":"from-emerald-600 to-teal-500",action:()=>{setFollowUpDue(true);setPage(1)}},
          {label:"High priority",value:summary.highPriority,detail:`${summary.unassigned} unassigned`,icon:ZapIcon,tone:"from-amber-500 to-orange-500"},
          {label:"Converted this month",value:summary.convertedThisMonth,detail:`${summary.conversionRate}% of all leads`,icon:TrendingUpIcon,tone:"from-violet-600 to-fuchsia-500"},
        ].map((x)=><button key={x.label} onClick={x.action} className="group relative overflow-hidden rounded-2xl border border-white/80 bg-white p-4 text-left shadow-card ring-1 ring-slate-200/60 transition hover:-translate-y-0.5 hover:shadow-card-hover"><span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${x.tone}`}/><div className="flex items-start justify-between"><div><div className="text-2xl font-bold tracking-tight text-slate-900">{x.value}</div><div className="mt-0.5 text-xs font-semibold text-slate-600">{x.label}</div></div><span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${x.tone} text-white shadow-sm`}><x.icon className="h-4 w-4"/></span></div><div className="mt-3 text-[11px] text-slate-400">{x.detail}</div></button>)}
      </div>}

      <Card className="sticky top-20 z-10 border-white/80 bg-white/90 p-3 shadow-lg shadow-slate-900/5 backdrop-blur-xl">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-6">
          <Input placeholder="Search name / phone / email…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="col-span-2" />
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            {LEAD_STATUSES.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
          </Select>
          <Select value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }}>
            <option value="">All sources</option>
            {LEAD_SOURCES.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
          </Select>
          <Select value={propertyType} onChange={(e) => { setPropertyType(e.target.value); setPage(1); }}>
            <option value="">All property types</option>
            {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{labelize(t)}</option>)}
          </Select>
          <div className="flex items-center gap-3">
            {staff.length > 0 && (
              <Select value={assignedToId} onChange={(e) => { setAssignedToId(e.target.value); setPage(1); }}>
                <option value="">All staff</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            )}
            <label className="flex shrink-0 items-center gap-1.5 text-sm text-slate-600">
              <input type="checkbox" checked={followUpDue} onChange={(e) => { setFollowUpDue(e.target.checked); setPage(1); }} />
              Due
            </label>
          </div>
        </div>
        {hasActiveFilters && (
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>{result ? `${result.total} ${result.total === 1 ? "lead matches" : "leads match"} your filters` : "Filtering…"}</span>
            <button className="font-medium text-brand-600 hover:underline" onClick={clearFilters}>Clear all filters</button>
          </div>
        )}
      </Card>

      {selected.size>0&&<div className="animate-pop-in sticky top-[150px] z-20 flex flex-col gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-3 text-white shadow-pop sm:flex-row sm:items-center"><div className="flex items-center gap-3 px-1"><span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-brand-500 px-2 text-sm font-bold">{selected.size}</span><div><div className="text-sm font-semibold">Leads selected</div><button className="text-xs text-slate-400 hover:text-white" onClick={()=>setSelected(new Set())}>Clear selection</button></div></div><div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3"><Select value={bulkStatus} onChange={e=>setBulkStatus(e.target.value)}><option value="">Change status…</option>{LEAD_STATUSES.map(x=><option key={x} value={x}>{labelize(x)}</option>)}</Select><Select value={bulkPriority} onChange={e=>setBulkPriority(e.target.value)}><option value="">Change priority…</option>{PRIORITIES.map(x=><option key={x} value={x}>{labelize(x)}</option>)}</Select>{hasRole("SALES_MANAGER")&&<Select value={bulkAssignee} onChange={e=>setBulkAssignee(e.target.value)}><option value="">Assign to…</option>{staff.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</div><Button loading={bulkBusy} disabled={!bulkStatus&&!bulkPriority&&!bulkAssignee} onClick={applyBulk}>Apply changes</Button></div>}

      <Card className="overflow-hidden border-white/80 shadow-lg shadow-slate-900/[0.04]">
        {loading ? (
          <Spinner />
        ) : !result || result.data.length === 0 ? (
          <EmptyState message="No leads match your filters." />
        ) : (
          <>
            <div className="hidden max-h-[75vh] overflow-x-auto overflow-y-auto md:block">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur">
                  <tr className="border-b border-slate-200 text-left text-[10px] font-bold uppercase tracking-[.12em] text-slate-500">
                    <th className="w-10 px-4 py-3"><input aria-label="Select page" type="checkbox" checked={!!result.data.length&&result.data.every(x=>selected.has(x.id))} onChange={togglePage} className="h-4 w-4 rounded border-slate-300 accent-brand-600"/></th>
                    <th className="px-4 py-3">Lead</th>
                    <th className="px-4 py-3">Requirement</th>
                    <th className="px-4 py-3">Budget</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Assigned</th>
                    <th className="px-4 py-3">Follow-up</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((lead) => {const overdue=!!lead.followUpAt&&new Date(lead.followUpAt)<new Date()&&!['CONVERTED','CLOSED_LOST','INVALID'].includes(lead.status);return (
                    <tr key={lead.id} className={`group border-b border-slate-100 transition hover:bg-brand-50/30 ${overdue?'bg-rose-50/25':''}`}>
                      <td className="px-4 py-3"><input aria-label={`Select ${lead.fullName}`} type="checkbox" checked={selected.has(lead.id)} onChange={()=>toggleSelected(lead.id)} className="h-4 w-4 rounded border-slate-300 accent-brand-600"/></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-100 to-brand-50 text-xs font-bold text-brand-700 ring-1 ring-brand-200/60">{lead.fullName.slice(0,2).toUpperCase()}</div><div><Link href={`/leads/${lead.id}`} className="font-semibold text-slate-800 hover:text-brand-700">{lead.fullName}</Link><div className="text-xs text-slate-500">{lead.mobile}</div></div></div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {labelize(lead.propertyType)} {lead.bedrooms != null ? `· ${lead.bedrooms}BR` : ""}
                        <div className="text-xs text-slate-400">{lead.preferredArea || lead.city || "—"}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {lead.budgetMax ? fmtMoney(lead.budgetMax, lead.currency) : "—"}
                      </td>
                      <td className="px-4 py-3"><Badge value={lead.source} /></td>
                      <td className="px-4 py-3"><Badge value={lead.status} /></td>
                      <td className="px-4 py-3 text-slate-600">{lead.assignedTo?.name ?? "—"}</td>
                      <td className={`px-4 py-3 ${overdue?'font-semibold text-rose-600':'text-slate-600'}`}>{fmtDate(lead.followUpAt)}{overdue&&<div className="text-[10px] uppercase tracking-wide">Overdue</div>}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Link href={`/leads/${lead.id}`} title="View" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700">
                            <EyeIcon className="h-4 w-4" />
                          </Link>
                          {hasRole("SALES_MANAGER", "SALES_EXECUTIVE") && (
                            <>
                              <button title="Edit" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700" onClick={() => setEditingLead(lead)}>
                                <PencilIcon className="h-4 w-4" />
                              </button>
                              {hasRole("SALES_MANAGER") && (
                                <button title="Delete" className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" onClick={() => setDeletingLead(lead)}>
                                  <TrashIcon className="h-4 w-4" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>

            {/* Mobile card list — the wide table above is unusable below md, so this is
                the only view on a phone. */}
            <div className="max-h-[75vh] divide-y divide-slate-100 overflow-y-auto md:hidden">
              {result.data.map((lead) => (
                <div key={lead.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex gap-3"><input aria-label={`Select ${lead.fullName}`} type="checkbox" checked={selected.has(lead.id)} onChange={()=>toggleSelected(lead.id)} className="mt-1 h-4 w-4 accent-brand-600"/><div>
                      <Link href={`/leads/${lead.id}`} className="font-medium text-brand-700 hover:underline">{lead.fullName}</Link>
                      <div className="text-xs text-slate-500">{lead.mobile}</div>
                    </div></div>
                    <Badge value={lead.status} />
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600">
                    {labelize(lead.propertyType)} {lead.bedrooms != null ? `· ${lead.bedrooms}BR` : ""}
                    {(lead.preferredArea || lead.city) && <> · {lead.preferredArea || lead.city}</>}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>{lead.budgetMax ? fmtMoney(lead.budgetMax, lead.currency) : "—"}</span>
                    <span>{lead.assignedTo?.name ?? "Unassigned"}</span>
                    <span>Follow-up: {fmtDate(lead.followUpAt)}</span>
                    <Badge value={lead.source} />
                  </div>
                  <div className="mt-2 flex items-center justify-end gap-1">
                    <Link href={`/leads/${lead.id}`} title="View" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700">
                      <EyeIcon className="h-4 w-4" />
                    </Link>
                    {hasRole("SALES_MANAGER", "SALES_EXECUTIVE") && (
                      <>
                        <button title="Edit" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700" onClick={() => setEditingLead(lead)}>
                          <PencilIcon className="h-4 w-4" />
                        </button>
                        {hasRole("SALES_MANAGER") && (
                          <button title="Delete" className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" onClick={() => setDeletingLead(lead)}>
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <Pagination page={result.page} pageSize={result.pageSize} total={result.total} onPage={setPage} />
          </>
        )}
      </Card>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="New lead" wide>
        <LeadForm onSaved={() => { setShowCreate(false); load(); loadSummary(); }} onCancel={() => setShowCreate(false)} />
      </Modal>

      <Modal open={!!editingLead} onClose={() => setEditingLead(null)} title="Edit lead" wide>
        {editingLead && (
          <LeadForm initial={editingLead} onSaved={() => { setEditingLead(null); load(); loadSummary(); }} onCancel={() => setEditingLead(null)} />
        )}
      </Modal>

      <ConfirmDialog
        open={!!deletingLead}
        title="Delete lead"
        message={`Delete "${deletingLead?.fullName}" and all their notes, activity, and WhatsApp history? This cannot be undone.`}
        onConfirm={() => deletingLead && deleteLead(deletingLead)}
        onCancel={() => setDeletingLead(null)}
      />
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <LeadsContent />
    </Suspense>
  );
}
