"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, resolveMediaUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import LeadForm from "@/components/LeadForm";
import {
  Badge, Button, Card, ErrorBanner, Field, Input, Modal, Select, Spinner, Textarea,
} from "@/components/ui";
import {
  AI_LANGUAGES, AUTO_MESSAGE_STAGES, Lead, PIPELINE_STAGES, PartnerCompany, Property, User,
  fmtDate, fmtMoney, labelize,
} from "@/lib/types";
import { ArrowRightLeftIcon, BuildingIcon, CalendarIcon, SearchIcon, SendIcon } from "@/components/icons";
import { useToast } from "@/components/toast";

interface LeadDetail extends Lead {
  notes: { id: string; body: string; createdAt: string; author: { name: string } }[];
  activities: { id: string; type: string; message: string; createdAt: string; actor?: { name: string } | null; meta?: { status?: string } | null }[];
  pipelineHistory: { id: string; fromStage?: string | null; toStage: string; createdAt: string; changedBy?: { name: string } | null }[];
  whatsappLogs: { id: string; body: string; status: string; toNumber: string; createdAt: string; sentBy: { name: string }; template?: { name: string } | null; propertyIds: string[] }[];
  inboundMessages: { id: string; body: string; fromNumber: string; createdAt: string; autoRepliedAt?: string | null }[];
  partnerShares: { id: string; status: string; createdAt: string; notesShared?: string | null; partner: { id: string; name: string }; sharedBy: { name: string } }[];
  shortlist: { id: string; score: number; sharedViaWhatsApp: boolean; property: Property }[];
  aiInsight?: { score: number; temperature: string; conversionProbability: number; nextBestAction: string; reasons: string[]; risks: string[]; objections: string[]; dealRisks: string[]; suggestedMessage?: string | null; conversationSummary?: string | null; scoredAt: string } | null;
}

interface Match {
  property: Property;
  score: number;
  reasons: string[];
}

interface Template { id: string; key: string; name: string; body: string; isActive: boolean }

function bubbleTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function sameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

/** WhatsApp-style day chip between messages from different days — bubbles only carry a
 * time, so without these a multi-day conversation loses all date information. */
function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** WhatsApp's own tick language: single grey = sent, double grey = delivered,
 * double blue = read, red mark = failed — matched here so the status reads the same
 * way staff already expect from the WhatsApp app itself. */
function StatusTicks({ status }: { status: string }) {
  if (status === "FAILED") return <span className="text-red-500" title="Failed">!</span>;
  if (status === "QUEUED") return <span className="text-slate-400" title="Queued">🕐</span>;
  const color = status === "READ" ? "text-sky-500" : "text-slate-400";
  const ticks = status === "SENT" ? "✓" : "✓✓";
  return <span className={color} title={labelize(status)}>{ticks}</span>;
}

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, hasRole } = useAuth();
  const toast = useToast();
  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [matching, setMatching] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<Match[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateKey, setTemplateKey] = useState("property_shortlist");
  const [whatsAppLanguage, setWhatsAppLanguage] = useState<(typeof AI_LANGUAGES)[number]["value"]>("English");
  const [showSendModal, setShowSendModal] = useState(false);
  const [sendMode, setSendMode] = useState<"template" | "custom">("template");
  const [customMessage, setCustomMessage] = useState("");
  const [partners, setPartners] = useState<PartnerCompany[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [noteBody, setNoteBody] = useState("");
  const [followUpAt, setFollowUpAt] = useState("");
  const [showEdit, setShowEdit] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [shareForm, setShareForm] = useState({ partnerId: "", notesShared: "", sendWhatsApp: true });
  const [sending, setSending] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [scoring, setScoring] = useState(false);
  // Inline reply box in the conversation view — replying previously meant leaving the
  // thread entirely to open the Send WhatsApp modal, picking a template or writing a
  // message there, and coming back to see it. This sends a plain message right from
  // where you're already reading the conversation, like an actual chat.
  const [replyText, setReplyText] = useState("");
  const [replySending, setReplySending] = useState(false);
  // Moving a lead to Site Visit Scheduled fires an automated WhatsApp confirming the
  // date/time — previously it silently reused whatever followUpAt happened to already be
  // set (often an unrelated earlier reminder), so the client got confirmed for a time
  // nobody actually picked. This prompts for the real visit time first.
  const [showSiteVisitPrompt, setShowSiteVisitPrompt] = useState(false);
  const [siteVisitDateTime, setSiteVisitDateTime] = useState("");
  const isPartner = user?.role === "PARTNER_USER";
  // Partners only get the partner-share history; internal tabs would always be empty for them
  const [tab, setTab] = useState<"timeline" | "whatsapp" | "partners" | "pipeline">(isPartner ? "partners" : "timeline");

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ data: LeadDetail }>(`/leads/${id}`);
      setLead(res.data);
      setError(null);
      return res.data;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load lead");
      return null;
    }
  }, [id]);

  // Chat behaviors for the WhatsApp tab:
  //  - Poll while it's open so a client's reply appears without a manual page reload
  //    (same 20s cadence the pipeline board uses). Only while open — no point refreshing
  //    a conversation nobody is looking at.
  //  - Keep the view pinned to the newest message: scroll to bottom when the tab opens
  //    and again when a new message arrives. Message count (not the whole lead object)
  //    is the dependency, so a poll that brings nothing new doesn't yank the scroll
  //    position away from someone reading older history.
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const conversationCount = lead ? lead.whatsappLogs.length + lead.inboundMessages.length : 0;
  useEffect(() => {
    if (tab !== "whatsapp") return;
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [tab, load]);
  useEffect(() => {
    if (tab !== "whatsapp") return;
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [tab, conversationCount]);

  useEffect(() => {
    load();
    if (!isPartner) {
      api.get<{ data: Template[] }>("/whatsapp/templates").then((r) => {
        const active = r.data.filter((t) => t.isActive);
        setTemplates(active);
        // Keep the default only if that template actually exists and is active
        setTemplateKey((k) => (active.some((t) => t.key === k) ? k : ""));
      }).catch(() => {});
      api.get<{ data: PartnerCompany[] }>("/partners").then((r) => setPartners(r.data.filter((p) => p.status === "ACTIVE"))).catch(() => {});
    }
    if (hasRole("SALES_MANAGER", "SALES_EXECUTIVE")) {
      api.get<{ data: User[] }>("/users?active=true").then((r) =>
        setStaff(r.data.filter((u) => ["SALES_EXECUTIVE", "SALES_MANAGER"].includes(u.role)))
      ).catch(() => {});
    }
  }, [load, isPartner, hasRole]);

  async function runMatching() {
    setMatching(true);
    setActionError(null);
    try {
      const res = await api.post<{ data: Match[] }>(`/leads/${id}/match-properties`);
      setMatches(res.data);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Matching failed");
    } finally {
      setMatching(false);
    }
  }

  async function scoreLead() {
    setScoring(true); setActionError(null);
    try { await api.post(`/operations/ai/copilot/${id}`); await load(); toast("AI sales copilot updated"); }
    catch (e) { setActionError(e instanceof Error ? e.message : "AI scoring failed"); }
    finally { setScoring(false); }
  }

  async function runSearch() {
    if (!searchQ.trim()) return setSearchResults(null);
    setSearching(true);
    setActionError(null);
    try {
      const res = await api.get<{ data: Property[] }>(`/properties?q=${encodeURIComponent(searchQ.trim())}&status=AVAILABLE&pageSize=20`);
      setSearchResults(res.data.map((property) => ({ property, score: 0, reasons: ["Manual search"] })));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  function toggleSelect(propertyId: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(propertyId)) next.delete(propertyId);
      else next.add(propertyId);
      return next;
    });
  }

  async function act(fn: () => Promise<unknown>, after?: () => void, successMessage?: string) {
    setActionError(null);
    setActionBusy(true);
    try {
      await fn();
      await load();
      after?.();
      if (successMessage) toast(successMessage);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setActionBusy(false);
    }
  }

  // Converts an ISO string to the "YYYY-MM-DDTHH:mm" shape a datetime-local input needs,
  // in the browser's own local time — so rescheduling shows the existing time correctly
  // instead of a blank field (or worse, a shifted one).
  function toDateTimeLocal(iso?: string | null): string {
    if (!iso) return "";
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function openSiteVisitPrompt() {
    setSiteVisitDateTime(toDateTimeLocal(lead?.followUpAt));
    setShowSiteVisitPrompt(true);
  }

  function requestStageChange(stage: string) {
    if (stage === "SITE_VISIT_SCHEDULED") {
      openSiteVisitPrompt();
    } else {
      act(() => api.post(`/leads/${id}/change-stage`, { stage }), undefined, `Stage updated to ${labelize(stage)}`);
    }
  }

  function confirmSiteVisit() {
    act(
      () => api.post(`/leads/${id}/change-stage`, { stage: "SITE_VISIT_SCHEDULED", followUpAt: siteVisitDateTime || undefined }),
      () => setShowSiteVisitPrompt(false),
      "Stage updated to Site Visit Scheduled"
    );
  }

  async function sendWhatsApp() {
    if (sendMode === "custom" && !customMessage.trim() && selected.size === 0) {
      return setActionError("Write a message or select at least one property");
    }
    if (sendMode === "template" && !templateKey && selected.size === 0) {
      return setActionError("Choose a template or select at least one property");
    }
    setSending(true);
    setActionError(null);
    try {
      // Inspected directly (not via act()) because a translation-failure warning rides
      // along in the response body even on a 2xx — a plain success toast would hide it.
      const res = await api.post<{ message?: string }>(`/leads/${id}/send-whatsapp`, {
        propertyIds: [...selected],
        templateKey: sendMode === "template" ? (templateKey || undefined) : undefined,
        customMessage: sendMode === "custom" ? customMessage.trim() || undefined : undefined,
        language: whatsAppLanguage,
      });
      load();
      setSelected(new Set());
      setCustomMessage("");
      setShowSendModal(false);
      setTab("whatsapp");
      toast(res.message ?? `WhatsApp message sent to ${lead?.whatsappNumber || lead?.mobile || "the lead"}`);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Action failed");
    }
    setSending(false);
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    const body = replyText.trim();
    if (!body || replySending) return;
    setReplySending(true);
    setActionError(null);
    try {
      const res = await api.post<{ message?: string }>(`/leads/${id}/send-whatsapp`, { customMessage: body });
      setReplyText("");
      await load();
      // A plain successful send has no `message` in the response (only failures/warnings
      // do) — without a fallback here, sending a reply showed no confirmation at all.
      toast(res.message ?? "Message sent");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setReplySending(false);
    }
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!lead) return <Spinner />;

  const autoMatches: Match[] =
    matches ??
    lead.shortlist.map((s) => ({
      property: s.property,
      score: s.score,
      reasons: s.sharedViaWhatsApp ? ["Already shared via WhatsApp"] : ["Saved shortlist"],
    }));
  const manualResults = (searchResults ?? []).filter((m) => !autoMatches.some((x) => x.property.id === m.property.id));
  const propertyList = [...manualResults, ...autoMatches];

  // One chronological thread instead of two disconnected lists — otherwise there was no
  // way to see a client's reply next to what prompted it.
  const conversation = [
    ...lead.whatsappLogs.map((w) => ({ direction: "out" as const, id: w.id, body: w.body, createdAt: w.createdAt, meta: w })),
    ...lead.inboundMessages.map((m) => ({ direction: "in" as const, id: m.id, body: m.body, createdAt: m.createdAt, meta: m })),
  ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const info: [string, React.ReactNode][] = [
    ["Mobile", lead.mobile],
    ["WhatsApp", lead.whatsappNumber || lead.mobile],
    ["Email", lead.email || "—"],
    ["Country", lead.country || "—"],
    ["City / area", `${lead.city || "—"}${lead.preferredArea ? ` · ${lead.preferredArea}` : ""}`],
    ["Budget", lead.budgetMin || lead.budgetMax ? `${fmtMoney(lead.budgetMin, lead.currency)} – ${fmtMoney(lead.budgetMax, lead.currency)}` : "—"],
    ["Property type", `${labelize(lead.propertyType)}${lead.bedrooms != null ? ` · ${lead.bedrooms}BR` : ""}`],
    ["Source", <Badge key="src" value={lead.source} />],
    ["Priority", <Badge key="pri" value={lead.priority} />],
    ["Assigned to", lead.assignedTo?.name ?? "Unassigned"],
    ["Created", fmtDate(lead.createdAt, true)],
  ];

  return (
    <div className="space-y-4">
      {!isPartner && (
        <Link href="/leads" className="inline-block text-sm text-slate-500 hover:text-brand-600 hover:underline">← Back to leads</Link>
      )}
      {/* Header */}
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-br from-white to-indigo-50/65 p-4 sm:p-5">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">{lead.fullName}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge value={lead.status} />
            <span className="text-xs text-slate-500">Stage: {labelize(lead.stage)}</span>
            {lead.followUpAt && <span className="text-xs text-amber-600">Follow-up {fmtDate(lead.followUpAt, true)}</span>}
          </div>
        </div>
        {!isPartner && (
          <div className="flex min-w-0 flex-wrap gap-2">
            <Select
              className="!w-auto max-w-full"
              title="Stages marked ✉ send an automated WhatsApp to the client"
              value={lead.stage}
              disabled={actionBusy}
              onChange={(e) => requestStageChange(e.target.value)}
            >
              {PIPELINE_STAGES.map((s) => (
                <option key={s} value={s} disabled={s === "SHARED_TO_PARTNER"}>
                  {labelize(s)}
                  {AUTO_MESSAGE_STAGES.has(s) ? " ✉ sends WhatsApp" : ""}
                  {s === "SHARED_TO_PARTNER" ? " (use Share to partner below)" : ""}
                </option>
              ))}
            </Select>
            {staff.length > 0 && (
              <div className="flex items-center gap-1.5">
                {!hasRole("SALES_MANAGER") && <ArrowRightLeftIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                <Select
                  className="!w-auto max-w-full"
                  value={lead.assignedToId ?? ""}
                  disabled={actionBusy}
                  onChange={(e) => e.target.value && act(() => api.post(`/leads/${id}/assign`, { assignedToId: e.target.value, expectedAssignedToId: lead.assignedToId }), undefined, `Lead assigned to ${staff.find((s) => s.id === e.target.value)?.name ?? "staff member"}`)}
                  title={hasRole("SALES_MANAGER") ? "Assign to a staff member" : "Transfer this lead to a peer"}
                >
                  <option value="">{hasRole("SALES_MANAGER") ? "Assign to…" : "Transfer to…"}</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </div>
            )}
            <Button onClick={() => setShowSendModal(true)}>
              <SendIcon className="mr-1.5 inline h-3.5 w-3.5" />Send WhatsApp
            </Button>
            <Button variant="secondary" onClick={openSiteVisitPrompt}>
              <CalendarIcon className="mr-1.5 inline h-3.5 w-3.5" />Schedule visit
            </Button>
            <Button variant="secondary" onClick={() => setShowEdit(true)}>Edit</Button>
            {hasRole("SALES_MANAGER", "SALES_EXECUTIVE") && <Button variant="secondary" disabled={scoring} onClick={scoreLead}>{scoring ? "Analysing..." : "AI copilot"}</Button>}
            <Button variant="secondary" onClick={() => setShowShare(true)}>Share to partner</Button>
          </div>
        )}
      </header>

      <ErrorBanner message={actionError} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Left column: info + notes */}
        <div className="min-w-0 space-y-4">
          {lead.aiInsight && <Card className="p-4">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">AI conversion intelligence</h3><Badge value={lead.aiInsight.temperature} /></div>
            <div className="mt-3 grid grid-cols-2 gap-3"><div><div className="text-xs text-slate-500">Lead score</div><div className="text-2xl font-semibold">{lead.aiInsight.score}/100</div></div><div><div className="text-xs text-slate-500">Conversion probability</div><div className="text-2xl font-semibold">{lead.aiInsight.conversionProbability}%</div></div></div>
            <div className="mt-3 rounded-lg bg-brand-50 p-3 text-sm"><span className="font-medium">Next action: </span>{lead.aiInsight.nextBestAction}</div>
            {lead.aiInsight.conversationSummary && <p className="mt-3 text-xs text-slate-600"><span className="font-medium">Summary: </span>{lead.aiInsight.conversationSummary}</p>}
            {lead.aiInsight.objections?.length > 0 && <div className="mt-3"><div className="text-xs font-medium text-slate-500">Detected objections</div><div className="mt-1 flex flex-wrap gap-1">{lead.aiInsight.objections.map(x=><Badge key={x} value={x}/>)}</div></div>}
            {lead.aiInsight.dealRisks?.length > 0 && <div className="mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-700"><span className="font-medium">Deal risks: </span>{lead.aiInsight.dealRisks.join(" · ")}</div>}
            {lead.aiInsight.suggestedMessage && <div className="mt-3 rounded-lg border border-slate-200 p-3"><div className="text-xs font-medium text-slate-500">Suggested WhatsApp reply</div><p className="mt-1 whitespace-pre-wrap text-sm">{lead.aiInsight.suggestedMessage}</p><Button className="mt-2" size="sm" variant="secondary" onClick={()=>{setCustomMessage(lead.aiInsight?.suggestedMessage||"");setSendMode("custom");setShowSendModal(true);}}>Review and send</Button></div>}
            {lead.aiInsight.reasons.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-600">{lead.aiInsight.reasons.map((x)=><li key={x}>{x}</li>)}</ul>}
            <p className="mt-2 text-[11px] text-slate-400">AI recommendation; review before acting · updated {fmtDate(lead.aiInsight.scoredAt,true)}</p>
          </Card>}
          <Card className="p-4">
            <h3 className="mb-3 text-sm font-semibold">Lead details</h3>
            <dl className="space-y-2 text-sm">
              {info.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-slate-700">{value}</dd>
                </div>
              ))}
            </dl>
            {lead.requirementNotes && (
              <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{lead.requirementNotes}</p>
            )}
          </Card>

          {!isPartner && (
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Set follow-up</h3>
              <div className="flex gap-2">
                <Input type="datetime-local" value={followUpAt} onChange={(e) => setFollowUpAt(e.target.value)} />
                <Button
                  size="sm"
                  disabled={!followUpAt || actionBusy}
                  onClick={() => act(() => api.post(`/leads/${id}/follow-up`, { followUpAt }), () => setFollowUpAt(""), "Follow-up scheduled")}
                >
                  {actionBusy ? "Saving…" : "Set"}
                </Button>
              </div>
            </Card>
          )}

          {!isPartner && <Card className="p-4">
            <h3 className="mb-2 text-sm font-semibold">Notes</h3>
            <div className="mb-3 flex gap-2">
              <Textarea rows={2} placeholder="Add an internal note…" value={noteBody} onChange={(e) => setNoteBody(e.target.value)} />
            </div>
            <Button size="sm" disabled={!noteBody.trim() || actionBusy} onClick={() => act(() => api.post(`/leads/${id}/add-note`, { body: noteBody }), () => setNoteBody(""), "Note added")}>
              {actionBusy ? "Saving…" : "Add note"}
            </Button>
            <div className="mt-3 space-y-2">
              {lead.notes.map((n) => (
                <div key={n.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                  <p className="text-slate-700">{n.body}</p>
                  <p className="mt-1 text-xs text-slate-400">{n.author.name} · {fmtDate(n.createdAt, true)}</p>
                </div>
              ))}
              {lead.notes.length === 0 && <p className="text-xs text-slate-400">No notes yet.</p>}
            </div>
          </Card>}
        </div>

        {/* Middle+right: matching + history */}
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {!isPartner && (
            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Matching properties</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={runMatching} disabled={matching}>
                    {matching ? "Matching…" : <><SearchIcon className="mr-1.5 inline h-3.5 w-3.5" />Find matches</>}
                  </Button>
                  {selected.size > 0 && (
                    <>
                      <Button size="sm" onClick={() => setShowSendModal(true)}>
                        <SendIcon className="mr-1.5 inline h-3.5 w-3.5" />Send {selected.size} via WhatsApp
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => act(() => api.post(`/leads/${id}/shortlist`, { propertyIds: [...selected] }), undefined, `${selected.size} ${selected.size === 1 ? "property" : "properties"} shortlisted`)}>
                        Save shortlist
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Manual property search */}
              <div className="mb-3 flex gap-2">
                <Input
                  className="min-w-0"
                  placeholder="Search properties by title, location or description…"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); runSearch(); } }}
                />
                <Button variant="secondary" size="sm" className="shrink-0" onClick={runSearch} disabled={searching}>
                  {searching ? "Searching…" : "Search"}
                </Button>
                {searchResults !== null && (
                  <Button variant="ghost" size="sm" className="shrink-0" onClick={() => { setSearchQ(""); setSearchResults(null); }}>
                    Clear
                  </Button>
                )}
              </div>
              {searchResults !== null && searchResults.length === 0 && (
                <p className="mb-2 text-sm text-slate-500">No available properties found for “{searchQ}”.</p>
              )}

              {propertyList.length === 0 && searchResults === null && (
                <p className="text-sm text-slate-500">Click &ldquo;Find matches&rdquo; to score current inventory against this lead&apos;s requirements, or search properties manually above.</p>
              )}

              {propertyList.map((m) => (
                <div
                  key={m.property.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleSelect(m.property.id)}
                  onKeyDown={(e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      toggleSelect(m.property.id);
                    }
                  }}
                  className={`mb-2 flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition ${selected.has(m.property.id) ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:border-slate-300"}`}
                >
                  <input
                    type="checkbox"
                    checked={selected.has(m.property.id)}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(m.property.id);
                    }}
                    onChange={() => {}}
                    className="h-4 w-4 shrink-0"
                  />
                  {m.property.images?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={resolveMediaUrl(m.property.images[0].url)} alt="" className="h-14 w-20 rounded-lg object-cover" />
                  ) : (
                    <div className="flex h-14 w-20 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><BuildingIcon className="h-6 w-6" /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{m.property.title}</div>
                    <div className="text-xs text-slate-500">
                      {m.property.location} · {fmtMoney(m.property.price, m.property.currency)}
                      {m.property.bedrooms != null && ` · ${m.property.bedrooms}BR`}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-400">{m.reasons.join(" · ")}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`text-sm font-bold ${m.score >= 70 ? "text-emerald-600" : m.score >= 50 ? "text-amber-600" : "text-slate-500"}`}>
                      {m.score > 0 ? `${m.score}%` : "—"}
                    </div>
                    <div className="text-[10px] uppercase text-slate-400">{m.score > 0 ? "match" : "manual"}</div>
                  </div>
                </div>
              ))}
            </Card>
          )}

          {/* History tabs */}
          <Card>
            <div className="flex overflow-x-auto border-b border-slate-200">
              {(isPartner
                ? ([["partners", `Partner shares (${lead.partnerShares.length})`]] as const)
                : ([["timeline", "Activity timeline"], ["whatsapp", `WhatsApp (${conversation.length})`], ["partners", `Partner shares (${lead.partnerShares.length})`], ["pipeline", "Pipeline history"]] as const)
              ).map(([key, label]) => (
                <button
                  key={key}
                  className={`shrink-0 whitespace-nowrap px-4 py-2.5 text-sm font-medium ${tab === key ? "border-b-2 border-brand-600 text-brand-700" : "text-slate-500 hover:text-slate-700"}`}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div ref={chatScrollRef} className="max-h-96 overflow-y-auto p-4">
              {tab === "timeline" && (
                <ol className="space-y-3">
                  {lead.activities.map((a) => {
                    const failed = a.meta?.status === "FAILED";
                    return (
                      <li key={a.id} className="flex gap-3 text-sm">
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${failed ? "bg-red-500" : "bg-brand-500"}`} />
                        <div>
                          <p className={failed ? "text-red-700" : "text-slate-700"}>{a.message}</p>
                          <p className="text-xs text-slate-400">{a.actor?.name ?? "System"} · {fmtDate(a.createdAt, true)}</p>
                        </div>
                      </li>
                    );
                  })}
                  {lead.activities.length === 0 && <p className="text-sm text-slate-400">No activity yet.</p>}
                </ol>
              )}
              {tab === "whatsapp" && (
                <div className="-m-4 flex flex-col bg-[#e5ddd5] p-4">
                  <div className="space-y-1.5">
                    {conversation.map((entry, i) => (
                      <Fragment key={entry.id}>
                        {(i === 0 || !sameDay(conversation[i - 1].createdAt, entry.createdAt)) && (
                          <div className="flex justify-center py-1.5">
                            <span className="rounded-lg bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 shadow-sm">
                              {dayLabel(entry.createdAt)}
                            </span>
                          </div>
                        )}
                        {entry.direction === "out" ? (
                          <div className="ml-auto max-w-[85%] rounded-lg rounded-tr-none bg-[#dcf8c6] px-3 py-1.5 shadow-sm">
                            {entry.meta.template && (
                              <p className="text-[11px] font-medium text-emerald-700/70">template: {entry.meta.template.name}</p>
                            )}
                            <p className="whitespace-pre-wrap text-sm text-slate-800">{entry.body}</p>
                            <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-slate-500">
                              {bubbleTime(entry.createdAt)}
                              <StatusTicks status={entry.meta.status} />
                            </p>
                          </div>
                        ) : (
                          <div className="mr-auto max-w-[85%] rounded-lg rounded-tl-none bg-white px-3 py-1.5 shadow-sm">
                            <p className="whitespace-pre-wrap text-sm text-slate-800">{entry.body}</p>
                            <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                              {entry.meta.autoRepliedAt && <span>auto-replied ·</span>}
                              {bubbleTime(entry.createdAt)}
                            </p>
                          </div>
                        )}
                      </Fragment>
                    ))}
                    {conversation.length === 0 && <p className="text-center text-sm text-slate-500">No WhatsApp messages yet.</p>}
                  </div>
                  {!isPartner && (
                    <form onSubmit={sendReply} className="sticky bottom-0 mt-3 flex gap-2">
                      <Input
                        placeholder="Type a reply…"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        className="flex-1"
                      />
                      <Button type="submit" disabled={!replyText.trim() || replySending}>
                        {replySending ? "Sending…" : <><SendIcon className="mr-1.5 inline h-3.5 w-3.5" />Send</>}
                      </Button>
                    </form>
                  )}
                </div>
              )}
              {tab === "partners" && (
                <div className="space-y-3">
                  {lead.partnerShares.map((s) => (
                    <div key={s.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{s.partner.name}</span>
                        <span className="flex items-center gap-1 text-xs text-slate-400">Referral: <Badge value={s.status} /></span>
                      </div>
                      <p className="text-xs text-slate-400">Shared by {s.sharedBy.name} · {fmtDate(s.createdAt, true)}</p>
                      {s.notesShared && <p className="mt-1 text-xs text-slate-600">{s.notesShared}</p>}
                    </div>
                  ))}
                  {lead.partnerShares.length === 0 && <p className="text-sm text-slate-400">Not shared with any partner yet.</p>}
                </div>
              )}
              {tab === "pipeline" && (
                <ol className="space-y-2">
                  {lead.pipelineHistory.map((h) => (
                    <li key={h.id} className="text-sm text-slate-600">
                      {h.fromStage ? `${labelize(h.fromStage)} → ` : ""}<span className="font-medium">{labelize(h.toStage)}</span>
                      <span className="ml-2 text-xs text-slate-400">{h.changedBy?.name ?? "System"} · {fmtDate(h.createdAt, true)}</span>
                    </li>
                  ))}
                  {lead.pipelineHistory.length === 0 && <p className="text-sm text-slate-400">No stage changes yet.</p>}
                </ol>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Edit modal */}
      <Modal open={showEdit} onClose={() => setShowEdit(false)} title="Edit lead" wide>
        <LeadForm initial={lead} onSaved={() => { setShowEdit(false); load(); }} onCancel={() => setShowEdit(false)} />
      </Modal>

      {/* Site visit date/time prompt — the automated confirmation WhatsApp needs a real
          value here, not whatever the general follow-up date happens to be. */}
      <Modal open={showSiteVisitPrompt} onClose={() => setShowSiteVisitPrompt(false)} title="Schedule site visit">
        <div className="space-y-4">
          <Field label="Visit date & time *">
            <Input type="datetime-local" value={siteVisitDateTime} onChange={(e) => setSiteVisitDateTime(e.target.value)} />
          </Field>
          <p className="text-xs text-slate-500">This sends the site visit confirmation WhatsApp to the client with this date/time.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowSiteVisitPrompt(false)}>Cancel</Button>
            <Button disabled={!siteVisitDateTime || actionBusy} onClick={confirmSiteVisit}>
              {actionBusy ? "Sending…" : "Confirm & send"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Send WhatsApp modal — the one place to compose a message, whether or not any
          properties are attached. Property attachment happens via the checkboxes in the
          Matching properties list; this modal just shows how many are currently picked. */}
      <Modal open={showSendModal} onClose={() => setShowSendModal(false)} title="Send WhatsApp">
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            To <span className="font-medium text-slate-700">{lead.whatsappNumber || lead.mobile}</span>
          </p>

          <div className="flex rounded-lg border border-slate-200 p-0.5 text-sm">
            <button
              type="button"
              className={`flex-1 rounded-md py-1.5 font-medium transition ${sendMode === "template" ? "bg-brand-600 text-white" : "text-slate-500 hover:text-slate-700"}`}
              onClick={() => setSendMode("template")}
            >
              Use a template
            </button>
            <button
              type="button"
              className={`flex-1 rounded-md py-1.5 font-medium transition ${sendMode === "custom" ? "bg-brand-600 text-white" : "text-slate-500 hover:text-slate-700"}`}
              onClick={() => setSendMode("custom")}
            >
              Write custom message
            </button>
          </div>

          {sendMode === "template" ? (
            <Field label="Template">
              <Select value={templateKey} onChange={(e) => setTemplateKey(e.target.value)}>
                <option value="">No template (auto message)</option>
                {templates.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
              </Select>
            </Field>
          ) : (
            <Field label="Message">
              <Textarea rows={4} placeholder="Type your message…" value={customMessage} onChange={(e) => setCustomMessage(e.target.value)} />
            </Field>
          )}

          <Field label="Language">
            <Select value={whatsAppLanguage} onChange={(e) => setWhatsAppLanguage(e.target.value as (typeof AI_LANGUAGES)[number]["value"])}>
              {AI_LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </Select>
          </Field>

          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {selected.size > 0 ? (
              <span>
                📎 {selected.size} propert{selected.size === 1 ? "y" : "ies"} attached ·{" "}
                <button type="button" className="text-brand-600 hover:underline" onClick={() => setSelected(new Set())}>clear</button>
              </span>
            ) : (
              "No properties attached — tick properties in the Matching properties list below to include them."
            )}
          </div>

          <ErrorBanner message={actionError} />

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowSendModal(false)}>Cancel</Button>
            <Button onClick={sendWhatsApp} disabled={sending}>
              {sending ? "Sending…" : <><SendIcon className="mr-1.5 inline h-3.5 w-3.5" />Send</>}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Share to partner modal */}
      <Modal open={showShare} onClose={() => setShowShare(false)} title="Share lead with partner company">
        <div className="space-y-4">
          <Field label="Partner company">
            <Select value={shareForm.partnerId} onChange={(e) => setShareForm((f) => ({ ...f, partnerId: e.target.value }))}>
              <option value="">Select partner…</option>
              {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Notes to share">
            <Textarea rows={3} value={shareForm.notesShared} onChange={(e) => setShareForm((f) => ({ ...f, notesShared: e.target.value }))} placeholder="Context for the partner team…" />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500/40"
              checked={shareForm.sendWhatsApp}
              onChange={(e) => setShareForm((f) => ({ ...f, sendWhatsApp: e.target.checked }))}
            />
            Send requirement &amp; shortlisted properties to the partner on WhatsApp
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowShare(false)}>Cancel</Button>
            <Button
              disabled={!shareForm.partnerId}
              onClick={() => act(
                () => api.post(`/leads/${id}/share-partner`, shareForm),
                () => { setShowShare(false); setShareForm({ partnerId: "", notesShared: "", sendWhatsApp: true }); setTab("partners"); },
                `Lead shared with ${partners.find((p) => p.id === shareForm.partnerId)?.name ?? "partner"}`
              )}
            >
              Share lead
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
