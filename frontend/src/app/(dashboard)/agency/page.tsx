"use client";

import { useCallback, useEffect, useState } from "react";
import { api, qs } from "@/lib/api";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Textarea } from "@/components/ui";
import { BriefcaseIcon } from "@/components/icons";
import { fmtDate, fmtMoney, labelize, Lead, Paginated, Property, User } from "@/lib/types";

type Tab = "overview" | "deals" | "owners" | "branches";
interface Summary { owners: number; activeDeals: number; overduePayments: number; expiringAgreements: number; completedDealsThisMonth: number; brokerageThisMonth: number; collectionsThisMonth: number; commissionsPayable: number }
interface Owner { id: string; name: string; phone: string; whatsapp?: string; email?: string; kycStatus: string; brokeragePercent?: number; agreementType?: string; agreementExpiresAt?: string; notes?: string; _count: { properties: number; documents: number } }
interface Branch { id: string; name: string; code: string; city?: string; phone?: string; isActive: boolean; _count: { users: number; leads: number; properties: number; deals: number } }
interface Payment { id: string; label: string; amount: number; paidAmount: number; status: string; dueAt?: string }
interface Commission { id: string; amount: number; status: string; agent: { name: string } }
interface Deal { id: string; reference: string; status: string; bookingApproval: "PENDING" | "APPROVED" | "REJECTED" | "LEGACY" | null; bookingReviewedAt: string | null; agreedValue: number; currency: string; brokerageAmount?: number; tokenAmount?: number; expectedCloseAt?: string; lead: { id: string; fullName: string }; property: { id: string; title: string; location: string; type: Property["type"] }; agent: { id: string; name: string }; branch?: { id: string; name: string }; payments: Payment[]; commissions: Commission[] }

const dealStatuses = ["DRAFT","OFFER","NEGOTIATION","TOKEN_PAID","AGREEMENT","LOAN_PROCESSING","REGISTRATION_SCHEDULED","COMPLETED","CANCELLED"];
const bookingStages = new Set(["TOKEN_PAID", "AGREEMENT", "LOAN_PROCESSING", "REGISTRATION_SCHEDULED", "COMPLETED"]);
const ownerBlank = { name: "", phone: "", whatsapp: "", email: "", kycStatus: "PENDING", brokeragePercent: "", agreementType: "EXCLUSIVE", agreementExpiresAt: "", notes: "" };
const branchBlank = { name: "", code: "", phone: "", email: "", address: "", city: "", isActive: true };
const dealBlank = { leadId: "", propertyId: "", agentId: "", branchId: "", status: "DRAFT", agreedValue: "", brokerageAmount: "", tokenAmount: "", expectedCloseAt: "", notes: "" };

export default function AgencyPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [owners, setOwners] = useState<Owner[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<"owner"|"branch"|"deal"|"payment"|"commission"|null>(null);
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [editingOwnerId, setEditingOwnerId] = useState<string | null>(null);
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [ownerForm, setOwnerForm] = useState({ ...ownerBlank });
  const [branchForm, setBranchForm] = useState({ ...branchBlank });
  const [dealForm, setDealForm] = useState({ ...dealBlank });
  const [paymentForm, setPaymentForm] = useState({ label: "Brokerage collection", amount: "", paidAmount: "", status: "PENDING", dueAt: "", reference: "" });
  const [commissionForm, setCommissionForm] = useState({ agentId: "", amount: "", status: "PENDING", notes: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, o, b, d] = await Promise.all([
        api.get<{data: Summary}>("/agency/summary"), api.get<{data: Owner[]}>("/agency/owners"),
        api.get<{data: Branch[]}>("/agency/branches"), api.get<{data: Deal[]}>("/agency/deals"),
      ]);
      setSummary(s.data); setOwners(o.data); setBranches(b.data); setDeals(d.data);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load agency operations"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function loadPickers() {
    if (leads.length || properties.length || users.length) return;
    try {
      const [l, p, u] = await Promise.all([
        api.get<Paginated<Lead>>(`/leads${qs({ pageSize: 100 })}`),
        api.get<Paginated<Property>>(`/properties${qs({ pageSize: 100 })}`),
        api.get<{data: User[]}>("/users"),
      ]);
      setLeads(l.data); setProperties(p.data); setUsers(u.data.filter((x) => ["SALES_MANAGER","SALES_EXECUTIVE"].includes(x.role)));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load form options"); }
  }
  async function openDeal() { await loadPickers(); setDealForm({ ...dealBlank }); setModal("deal"); }
  async function save(path: string, body: unknown, method: "post"|"put" = "post") {
    setBusy(true); setError(null);
    try { await api[method](path, body); setModal(null); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Save failed"); }
    finally { setBusy(false); }
  }
  async function changeDealStatus(deal: Deal, status: string) {
    try { await api.put(`/agency/deals/${deal.id}`, { status }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Update failed"); }
  }
  async function updatePayment(id: string, status: string) {
    try { await api.put(`/agency/payments/${id}`, { status, ...(status === "PAID" ? { paidAt: new Date().toISOString() } : {}) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Collection update failed"); }
  }
  async function updateCommission(id: string, status: string) {
    try { await api.put(`/agency/commissions/${id}/status`, { status }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Commission update failed"); }
  }

  if (loading && !summary) return <Spinner />;
  const stat = (label: string, value: string | number, warning = false) => <Card className="p-4"><div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div><div className={`mt-1 text-2xl font-semibold ${warning ? "text-red-600" : "text-slate-800"}`}>{value}</div></Card>;
  const tabs: {id: Tab; label: string}[] = [{id:"overview",label:"Owner overview"},{id:"deals",label:"Deals & collections"},{id:"owners",label:"Property owners"},{id:"branches",label:"Branches"}];

  return <div className="space-y-4">
    <PageHeader icon={BriefcaseIcon} title="Agency Operations" subtitle="Owner control centre for deals, collections, listings and branches" />
    <ErrorBanner message={error} />
    <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
      {tabs.map((x) => <button key={x.id} onClick={() => setTab(x.id)} className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium ${tab === x.id ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>{x.label}</button>)}
    </div>

    {tab === "overview" && summary && <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stat("Active deals", summary.activeDeals)} {stat("Owners", summary.owners)}
        {stat("Overdue collections", summary.overduePayments, summary.overduePayments > 0)} {stat("Agreements expiring", summary.expiringAgreements, summary.expiringAgreements > 0)}
        {stat("Deals closed this month", summary.completedDealsThisMonth)} {stat("Brokerage this month", fmtMoney(summary.brokerageThisMonth))}
        {stat("Collected this month", fmtMoney(summary.collectionsThisMonth))} {stat("Commission payable", fmtMoney(summary.commissionsPayable))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4"><h3 className="font-semibold">Owner action queue</h3><div className="mt-3 space-y-2 text-sm"><p>{summary.overduePayments} overdue or incomplete collections</p><p>{summary.expiringAgreements} listing agreements expire within 30 days</p><p>{summary.activeDeals} open deals need pipeline supervision</p></div></Card>
        <Card className="p-4"><h3 className="font-semibold">Quick actions</h3><div className="mt-3 flex flex-wrap gap-2"><Button onClick={openDeal}>+ New deal</Button><Button variant="secondary" onClick={() => { setOwnerForm({...ownerBlank}); setModal("owner"); }}>+ Property owner</Button><Button variant="secondary" onClick={() => { setBranchForm({...branchBlank}); setModal("branch"); }}>+ Branch</Button></div></Card>
      </div>
    </>}

    {tab === "deals" && <Card>
      <div className="flex items-center justify-between border-b border-slate-100 p-4"><div><h3 className="font-semibold">Deal pipeline</h3><p className="text-xs text-slate-500">Offers through registration, payment and commission</p></div><Button onClick={openDeal}>+ New deal</Button></div>
      {deals.length === 0 ? <EmptyState message="No deals created yet." /> : <div className="divide-y divide-slate-100">{deals.map((d) => <div key={d.id} className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="font-medium">{d.reference} · {d.property.title}</div><div className="text-sm text-slate-500">{d.lead.fullName} · {d.agent.name} · {d.property.location}</div><div className="mt-1 text-xs text-slate-400">Expected {fmtDate(d.expectedCloseAt)} · {d.branch?.name ?? "No branch"}</div></div><div className="text-right"><div className="font-semibold">{fmtMoney(d.agreedValue,d.currency)}</div><Select aria-label={`Stage for ${d.reference}`} className="mt-1 w-auto" value={d.status} onChange={(e) => changeDealStatus(d,e.target.value)}>{dealStatuses.map((s)=><option value={s} key={s} disabled={s !== d.status && d.property.type === "APARTMENT" && bookingStages.has(s) && d.bookingApproval !== "APPROVED" && d.bookingApproval !== "LEGACY"}>{labelize(s)}</option>)}</Select></div></div>
        {d.property.type === "APARTMENT" && d.status !== "CANCELLED" && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span>Booking approval</span>
            {d.bookingApproval === "LEGACY" ? <span>In progress before approval was introduced</span> : <Badge value={d.bookingApproval ?? "PENDING"} />}
            {d.bookingReviewedAt && <span className="text-slate-500">{fmtDate(d.bookingReviewedAt)}</span>}
            {!bookingStages.has(d.status) && (d.bookingApproval === "APPROVED" || d.bookingApproval === "REJECTED") && (
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => save(`/agency/deals/${d.id}/booking-approval`, { decision: "PENDING" }, "put")}>Reopen review</Button>
            )}
            {!bookingStages.has(d.status) && (!d.bookingApproval || d.bookingApproval === "PENDING") && (
              <>
                <Button size="sm" disabled={busy} onClick={() => save(`/agency/deals/${d.id}/booking-approval`, { decision: "APPROVED" }, "put")}>Approve booking</Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => save(`/agency/deals/${d.id}/booking-approval`, { decision: "REJECTED" }, "put")}>Reject booking</Button>
              </>
            )}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs"><Badge value={`${d.payments.length} payments`} /><Badge value={`${d.commissions.length} commissions`} /><span>Brokerage: {fmtMoney(d.brokerageAmount,d.currency)}</span><Button size="sm" variant="secondary" onClick={() => { setSelectedDeal(d); setPaymentForm({ label:"Brokerage collection",amount:String(d.brokerageAmount??""),paidAmount:"",status:"PENDING",dueAt:"",reference:""}); setModal("payment"); }}>Add collection</Button><Button size="sm" variant="secondary" onClick={async () => { await loadPickers(); setSelectedDeal(d); setCommissionForm({agentId:d.agent.id,amount:"",status:"PENDING",notes:""}); setModal("commission"); }}>Set commission</Button></div>
        {(d.payments.length > 0 || d.commissions.length > 0) && <div className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 lg:grid-cols-2">
          <div><div className="mb-2 text-xs font-semibold uppercase text-slate-500">Collections</div>{d.payments.length === 0 ? <p className="text-xs text-slate-400">None recorded</p> : d.payments.map((p) => <div key={p.id} className="mb-2 flex items-center justify-between gap-2 text-xs"><span>{p.label} · {fmtMoney(p.paidAmount,d.currency)} / {fmtMoney(p.amount,d.currency)}</span><Select className="w-auto py-1" value={p.status} onChange={(e)=>updatePayment(p.id,e.target.value)}>{["PENDING","PARTIAL","PAID","OVERDUE","CANCELLED"].map((x)=><option key={x}>{x}</option>)}</Select></div>)}</div>
          <div><div className="mb-2 text-xs font-semibold uppercase text-slate-500">Commissions</div>{d.commissions.length === 0 ? <p className="text-xs text-slate-400">None recorded</p> : d.commissions.map((c) => <div key={c.id} className="mb-2 flex items-center justify-between gap-2 text-xs"><span>{c.agent.name} · {fmtMoney(c.amount,d.currency)}</span><Select className="w-auto py-1" value={c.status} onChange={(e)=>updateCommission(c.id,e.target.value)}>{["PENDING","APPROVED","PAID","CANCELLED"].map((x)=><option key={x}>{x}</option>)}</Select></div>)}</div>
        </div>}
      </div>)}</div>}
    </Card>}

    {tab === "owners" && <Card><div className="flex items-center justify-between border-b p-4"><h3 className="font-semibold">Owners and listing agreements</h3><Button onClick={() => { setOwnerForm({...ownerBlank}); setModal("owner"); }}>+ Add owner</Button></div>{owners.length===0?<EmptyState message="No property owners yet."/>:<div className="divide-y">{owners.map((o)=><div key={o.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><div className="font-medium">{o.name}</div><div className="text-sm text-slate-500">{o.phone} · {o.email||"No email"}</div><div className="text-xs text-slate-400">{o._count.properties} properties · {o._count.documents} documents · expires {fmtDate(o.agreementExpiresAt)}</div></div><div className="flex items-center gap-2"><Badge value={o.kycStatus}/><span className="text-sm">{o.brokeragePercent ? `${o.brokeragePercent}% brokerage` : "No brokerage set"}</span></div></div>)}</div>}</Card>}

    {tab === "branches" && <Card><div className="flex items-center justify-between border-b p-4"><h3 className="font-semibold">Agency branches</h3><Button onClick={() => {setBranchForm({...branchBlank});setModal("branch");}}>+ Add branch</Button></div>{branches.length===0?<EmptyState message="No branches yet."/>:<div className="grid gap-3 p-4 md:grid-cols-2">{branches.map((b)=><Card key={b.id} className="p-4"><div className="flex justify-between"><div><div className="font-medium">{b.name} <span className="text-xs text-slate-400">({b.code})</span></div><div className="text-sm text-slate-500">{b.city||"City not set"}</div></div><Badge value={b.isActive?"ACTIVE":"INACTIVE"}/></div><div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs"><div><strong className="block text-base">{b._count.users}</strong>Staff</div><div><strong className="block text-base">{b._count.leads}</strong>Leads</div><div><strong className="block text-base">{b._count.properties}</strong>Listings</div><div><strong className="block text-base">{b._count.deals}</strong>Deals</div></div></Card>)}</div>}</Card>}

    <Modal open={modal==="owner"} onClose={()=>setModal(null)} title="Add property owner" wide><form className="space-y-3" onSubmit={(e)=>{e.preventDefault();save("/agency/owners",{...ownerForm,brokeragePercent:ownerForm.brokeragePercent?Number(ownerForm.brokeragePercent):null,agreementExpiresAt:ownerForm.agreementExpiresAt||null,email:ownerForm.email||null});}}><div className="grid gap-3 sm:grid-cols-2"><Field label="Owner name *"><Input required value={ownerForm.name} onChange={e=>setOwnerForm(f=>({...f,name:e.target.value}))}/></Field><Field label="Phone *"><Input required value={ownerForm.phone} onChange={e=>setOwnerForm(f=>({...f,phone:e.target.value}))}/></Field><Field label="WhatsApp"><Input value={ownerForm.whatsapp} onChange={e=>setOwnerForm(f=>({...f,whatsapp:e.target.value}))}/></Field><Field label="Email"><Input type="email" value={ownerForm.email} onChange={e=>setOwnerForm(f=>({...f,email:e.target.value}))}/></Field><Field label="KYC status"><Select value={ownerForm.kycStatus} onChange={e=>setOwnerForm(f=>({...f,kycStatus:e.target.value}))}>{["PENDING","VERIFIED","REJECTED","EXPIRED"].map(x=><option key={x}>{x}</option>)}</Select></Field><Field label="Brokerage %"><Input type="number" min="0" max="100" step="0.01" value={ownerForm.brokeragePercent} onChange={e=>setOwnerForm(f=>({...f,brokeragePercent:e.target.value}))}/></Field><Field label="Agreement type"><Select value={ownerForm.agreementType} onChange={e=>setOwnerForm(f=>({...f,agreementType:e.target.value}))}><option>EXCLUSIVE</option><option>NON_EXCLUSIVE</option></Select></Field><Field label="Agreement expiry"><Input type="date" value={ownerForm.agreementExpiresAt} onChange={e=>setOwnerForm(f=>({...f,agreementExpiresAt:e.target.value}))}/></Field></div><Field label="Notes"><Textarea value={ownerForm.notes} onChange={e=>setOwnerForm(f=>({...f,notes:e.target.value}))}/></Field><Button loading={busy}>Save owner</Button></form></Modal>

    <Modal open={modal==="branch"} onClose={()=>setModal(null)} title="Add branch"><form className="space-y-3" onSubmit={(e)=>{e.preventDefault();save("/agency/branches",{...branchForm,email:branchForm.email||null});}}><Field label="Branch name *"><Input required value={branchForm.name} onChange={e=>setBranchForm(f=>({...f,name:e.target.value}))}/></Field><Field label="Code *"><Input required value={branchForm.code} onChange={e=>setBranchForm(f=>({...f,code:e.target.value.toUpperCase()}))}/></Field><Field label="City"><Input value={branchForm.city} onChange={e=>setBranchForm(f=>({...f,city:e.target.value}))}/></Field><Field label="Phone"><Input value={branchForm.phone} onChange={e=>setBranchForm(f=>({...f,phone:e.target.value}))}/></Field><Field label="Email"><Input type="email" value={branchForm.email} onChange={e=>setBranchForm(f=>({...f,email:e.target.value}))}/></Field><Button loading={busy}>Save branch</Button></form></Modal>

    <Modal open={modal==="deal"} onClose={()=>setModal(null)} title="Create deal" wide><form className="space-y-3" onSubmit={(e)=>{e.preventDefault();save("/agency/deals",{...dealForm,agreedValue:Number(dealForm.agreedValue),brokerageAmount:dealForm.brokerageAmount?Number(dealForm.brokerageAmount):null,tokenAmount:dealForm.tokenAmount?Number(dealForm.tokenAmount):null,branchId:dealForm.branchId||null,expectedCloseAt:dealForm.expectedCloseAt||null});}}><div className="grid gap-3 sm:grid-cols-2"><Field label="Lead *"><Select required value={dealForm.leadId} onChange={e=>setDealForm(f=>({...f,leadId:e.target.value}))}><option value="">Select lead</option>{leads.map(x=><option value={x.id} key={x.id}>{x.fullName} · {x.mobile}</option>)}</Select></Field><Field label="Property *"><Select required value={dealForm.propertyId} onChange={e=>setDealForm(f=>({...f,propertyId:e.target.value}))}><option value="">Select property</option>{properties.map(x=><option value={x.id} key={x.id}>{x.title} · {x.location}</option>)}</Select></Field><Field label="Agent *"><Select required value={dealForm.agentId} onChange={e=>setDealForm(f=>({...f,agentId:e.target.value}))}><option value="">Select agent</option>{users.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</Select></Field><Field label="Branch"><Select value={dealForm.branchId} onChange={e=>setDealForm(f=>({...f,branchId:e.target.value}))}><option value="">No branch</option>{branches.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</Select></Field><Field label="Agreed property value *"><Input required type="number" min="0" value={dealForm.agreedValue} onChange={e=>setDealForm(f=>({...f,agreedValue:e.target.value}))}/></Field><Field label="Agency brokerage"><Input type="number" min="0" value={dealForm.brokerageAmount} onChange={e=>setDealForm(f=>({...f,brokerageAmount:e.target.value}))}/></Field><Field label="Token amount"><Input type="number" min="0" value={dealForm.tokenAmount} onChange={e=>setDealForm(f=>({...f,tokenAmount:e.target.value}))}/></Field><Field label="Expected close"><Input type="date" value={dealForm.expectedCloseAt} onChange={e=>setDealForm(f=>({...f,expectedCloseAt:e.target.value}))}/></Field></div><Button loading={busy}>Create deal</Button></form></Modal>

    <Modal open={modal==="payment"} onClose={()=>setModal(null)} title={`Add collection · ${selectedDeal?.reference??""}`}><form className="space-y-3" onSubmit={(e)=>{e.preventDefault();if(selectedDeal)save(`/agency/deals/${selectedDeal.id}/payments`,{...paymentForm,amount:Number(paymentForm.amount),paidAmount:Number(paymentForm.paidAmount||0),dueAt:paymentForm.dueAt||null,paidAt:paymentForm.status==="PAID"?new Date().toISOString():null});}}><Field label="Milestone"><Input required value={paymentForm.label} onChange={e=>setPaymentForm(f=>({...f,label:e.target.value}))}/></Field><Field label="Amount"><Input required type="number" min="0" value={paymentForm.amount} onChange={e=>setPaymentForm(f=>({...f,amount:e.target.value}))}/></Field><Field label="Amount paid"><Input type="number" min="0" value={paymentForm.paidAmount} onChange={e=>setPaymentForm(f=>({...f,paidAmount:e.target.value}))}/></Field><Field label="Status"><Select value={paymentForm.status} onChange={e=>setPaymentForm(f=>({...f,status:e.target.value}))}>{["PENDING","PARTIAL","PAID","OVERDUE","CANCELLED"].map(x=><option key={x}>{x}</option>)}</Select></Field><Field label="Due date"><Input type="date" value={paymentForm.dueAt} onChange={e=>setPaymentForm(f=>({...f,dueAt:e.target.value}))}/></Field><Button loading={busy}>Save collection</Button></form></Modal>

    <Modal open={modal==="commission"} onClose={()=>setModal(null)} title={`Agent commission · ${selectedDeal?.reference??""}`}><form className="space-y-3" onSubmit={(e)=>{e.preventDefault();if(selectedDeal)save(`/agency/deals/${selectedDeal.id}/commissions`,{...commissionForm,amount:Number(commissionForm.amount)});}}><Field label="Agent"><Select required value={commissionForm.agentId} onChange={e=>setCommissionForm(f=>({...f,agentId:e.target.value}))}>{users.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</Select></Field><Field label="Commission amount"><Input required type="number" min="0" value={commissionForm.amount} onChange={e=>setCommissionForm(f=>({...f,amount:e.target.value}))}/></Field><Button loading={busy}>Save commission</Button></form></Modal>
  </div>;
}
