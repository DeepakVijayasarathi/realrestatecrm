"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { api, resolveMediaUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import PropertyForm from "@/components/PropertyForm";
import ApartmentRegulatoryDocuments from "@/components/ApartmentRegulatoryDocuments";
import { Badge, Button, Card, ConfirmDialog, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner } from "@/components/ui";
import { useToast } from "@/components/toast";
import { AI_LANGUAGES, Lead, Property, fmtDate, fmtMoney, labelize } from "@/lib/types";
import { BuildingIcon, CopyIcon, DownloadIcon, EyeIcon, MapPinIcon, MessageCircleIcon, SendIcon, SparklesIcon, VideoIcon } from "@/components/icons";
import { youtubeEmbedUrl } from "@/lib/youtube";
import { inventoryFields } from "@/lib/propertyInventory";

function PropertyDetailContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, hasRole } = useAuth();
  const canEdit = hasRole("PROPERTY_STAFF", "SALES_MANAGER");
  const canSend = user?.role !== "PARTNER_USER";
  const canMessageLead = hasRole("SALES_MANAGER", "SALES_EXECUTIVE");
  const toast = useToast();
  const [property, setProperty] = useState<Property | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(searchParams.get("uploadError"));
  const [editing, setEditing] = useState(searchParams.get("edit") === "true");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showSend, setShowSend] = useState(false);
  const [shareChannel, setShareChannel] = useState<"menu"|"whatsapp"|"email">("menu");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [leadQuery, setLeadQuery] = useState("");
  const [leadId, setLeadId] = useState("");
  const [language, setLanguage] = useState<(typeof AI_LANGUAGES)[number]["value"]>("English");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [emailTo, setEmailTo] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    api.get<{ data: Property }>(`/properties/${id}`).then((r) => setProperty(r.data)).catch((e) => setError(e.message));
  }, [id, editing]);

  useEffect(() => {
    if (!showSend) return;
    const t = setTimeout(() => {
      api.get<{ data: Lead[] }>(`/leads${leadQuery ? `?q=${encodeURIComponent(leadQuery)}` : "?pageSize=25"}`)
        .then((r) => setLeads(r.data))
        .catch(() => {});
    }, leadQuery ? 300 : 0);
    return () => clearTimeout(t);
  }, [showSend, leadQuery]);

  async function sendToLead() {
    if (!leadId || !property) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await api.post<{ message?: string }>(`/leads/${leadId}/send-whatsapp`, { propertyIds: [property.id], language });
      const lead = leads.find((l) => l.id === leadId);
      toast(res.message ?? `Sent "${property.title}" to ${lead?.fullName ?? "client"} on WhatsApp`);
      setShowSend(false);
      setLeadId("");
      setLeadQuery("");
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setSending(false);
    }
  }

  function publicUrl() { return `${window.location.origin}/property/${id}`; }
  async function copyPublicLink() { await navigator.clipboard.writeText(publicUrl()); toast("Public property link copied"); }
  async function nativeShare() {
    if (!property) return;
    if (navigator.share) await navigator.share({ title: property.title, text: `${property.title} · ${fmtMoney(property.price, property.currency)} · ${property.location}`, url: publicUrl() }).catch(() => {});
    else await copyPublicLink();
  }
  function printBrochure() {
    const page = window.open(publicUrl(), "_blank");
    if (page) setTimeout(() => page.print(), 900);
  }
  async function sendEmail() {
    if (!property || !emailTo) return;
    setSending(true); setSendError(null);
    try {
      const res = await api.post<{message:string}>(`/properties/${property.id}/share-email`, { email: emailTo, recipientName: recipientName || null, message: emailMessage || null, leadId: leadId || null });
      toast(res.message); setShowSend(false); setShareChannel("menu"); setEmailTo(""); setRecipientName(""); setEmailMessage(""); setLeadId("");
    } catch (err) { setSendError(err instanceof Error ? err.message : "Email failed"); }
    finally { setSending(false); }
  }
  async function generateAiPresentation() {
    setAiBusy(true); setActionError(null);
    try { const result=await api.post<{data:Property["aiPresentation"]}>(`/properties/${id}/ai-presentation`,{}); setProperty(p=>p?{...p,aiPresentation:result.data}:p); toast("AI property presentation generated and published"); }
    catch(err){setActionError(err instanceof Error?err.message:"AI generation failed");}
    finally{setAiBusy(false);}
  }

  async function remove() {
    try {
      await api.del(`/properties/${id}`);
      toast(`Deleted "${property?.title}"`);
      router.push("/properties");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setConfirmingDelete(false);
    }
  }

  if (error) return <ErrorBanner message={error} />;
  if (!property) return <Spinner />;

  if (editing) {
    return (
      <div className="space-y-4">
        <PageHeader icon={BuildingIcon} title="Edit property" subtitle={property.title} />
        <Card className="p-5">
          <PropertyForm
            initial={property}
            onSaved={(updated) => { setProperty(updated); setEditing(false); }}
          />
        </Card>
        <Button variant="secondary" onClick={() => setEditing(false)}>← Back to detail</Button>
      </div>
    );
  }

  const inventory = inventoryFields(property.type, property.category)
    .filter(({ key }) => property[key] != null && property[key] !== "");

  return (
    <div className="space-y-4">
      <ErrorBanner message={actionError} />
      <Link href="/properties" className="inline-block text-sm text-slate-500 hover:text-brand-600 hover:underline">← Back to properties</Link>
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-br from-white to-indigo-50/65 p-4 sm:p-5">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">{property.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <Badge value={property.status} />
            {property.location} · {labelize(property.type)} · {labelize(property.category)}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canSend && (
            <Button onClick={() => { setShareChannel("menu"); setShowSend(true); }}>
              <SendIcon className="mr-1.5 inline h-3.5 w-3.5" />Share property
            </Button>
          )}
          {canEdit && (
            <>
              <Button variant="secondary" loading={aiBusy} onClick={generateAiPresentation}><SparklesIcon className="h-4 w-4"/>{property.aiPresentation?"Regenerate AI":"Generate AI presentation"}</Button>
              <Button variant="secondary" onClick={() => setEditing(true)}>Edit</Button>
              <Button variant="danger" onClick={() => setConfirmingDelete(true)}>Delete</Button>
            </>
          )}
        </div>
      </header>

      <Modal open={showSend} onClose={() => setShowSend(false)} title={shareChannel === "menu" ? "Share property" : shareChannel === "whatsapp" ? "Share via WhatsApp" : "Share via email"} wide>
        <div className="space-y-4">
          {shareChannel === "menu" && <>
            <p className="text-sm text-slate-500">Choose how you want to share &ldquo;{property.title}&rdquo;.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {canMessageLead && <button onClick={() => setShareChannel("whatsapp")} className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50"><MessageCircleIcon className="h-5 w-5 text-emerald-600"/><div className="mt-2 font-medium">WhatsApp</div><div className="text-xs text-slate-500">Send to a CRM lead and track delivery</div></button>}
              {hasRole("SALES_MANAGER","SALES_EXECUTIVE") && <button onClick={() => setShareChannel("email")} className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50"><SendIcon className="h-5 w-5 text-blue-600"/><div className="mt-2 font-medium">Email</div><div className="text-xs text-slate-500">Send a branded property email</div></button>}
              <button onClick={copyPublicLink} className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-brand-300 hover:bg-brand-50"><CopyIcon className="h-5 w-5 text-brand-600"/><div className="mt-2 font-medium">Copy public link</div><div className="text-xs text-slate-500">Privacy-safe page without owner details</div></button>
              <button onClick={() => window.open(publicUrl(),"_blank")} className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-violet-300 hover:bg-violet-50"><EyeIcon className="h-5 w-5 text-violet-600"/><div className="mt-2 font-medium">Open web page</div><div className="text-xs text-slate-500">Preview the customer-facing listing</div></button>
              <button onClick={nativeShare} className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-cyan-300 hover:bg-cyan-50"><SendIcon className="h-5 w-5 text-cyan-600"/><div className="mt-2 font-medium">More apps</div><div className="text-xs text-slate-500">Phone share sheet, SMS, social apps and more</div></button>
              <button onClick={printBrochure} className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-amber-300 hover:bg-amber-50"><DownloadIcon className="h-5 w-5 text-amber-600"/><div className="mt-2 font-medium">Print / Save PDF</div><div className="text-xs text-slate-500">Create a printable property brochure</div></button>
            </div>
          </>}
          {shareChannel === "whatsapp" && <>
          <p className="text-xs text-slate-500">Sends &ldquo;{property.title}&rdquo; to a lead&apos;s WhatsApp, same as sending from their profile.</p>
          <Field label="Client">
            <Input placeholder="Search leads by name / phone…" value={leadQuery} onChange={(e) => { setLeadQuery(e.target.value); setLeadId(""); }} />
            {leads.length > 0 && (
              <Select className="mt-2" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                <option value="">Select a lead…</option>
                {leads.map((l) => <option key={l.id} value={l.id}>{l.fullName} — {l.mobile}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Language">
            <Select value={language} onChange={(e) => setLanguage(e.target.value as (typeof AI_LANGUAGES)[number]["value"])}>
              {AI_LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </Select>
          </Field>
          <ErrorBanner message={sendError} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShareChannel("menu")}>Back</Button>
            <Button onClick={sendToLead} disabled={!leadId || sending}>
              {sending ? "Sending…" : <><SendIcon className="mr-1.5 inline h-3.5 w-3.5" />Send</>}
            </Button>
          </div>
          </>}
          {shareChannel === "email" && <>
            <p className="text-xs text-slate-500">The email includes a property summary, primary image, and the privacy-safe public web page.</p>
            <Field label="CRM lead (optional)"><Input placeholder="Search leads by name / phone..." value={leadQuery} onChange={(e)=>{setLeadQuery(e.target.value);setLeadId("");}}/>{leads.length>0&&<Select className="mt-2" value={leadId} onChange={(e)=>{const value=e.target.value;setLeadId(value);const lead=leads.find(x=>x.id===value);if(lead){setEmailTo(lead.email||"");setRecipientName(lead.fullName);}}}><option value="">Select a lead...</option>{leads.map(l=><option key={l.id} value={l.id}>{l.fullName} — {l.email||"no email"}</option>)}</Select>}</Field>
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Recipient name"><Input value={recipientName} onChange={e=>setRecipientName(e.target.value)}/></Field><Field label="Email address *"><Input required type="email" value={emailTo} onChange={e=>setEmailTo(e.target.value)}/></Field></div>
            <Field label="Personal message"><textarea className="min-h-24 w-full rounded-lg border border-slate-200 p-3 text-sm" value={emailMessage} onChange={e=>setEmailMessage(e.target.value)} placeholder="I selected this property based on your requirements..."/></Field>
            <ErrorBanner message={sendError}/><div className="flex justify-end gap-2"><Button variant="secondary" onClick={()=>setShareChannel("menu")}>Back</Button><Button disabled={!emailTo||sending} onClick={sendEmail}>{sending?"Sending...":"Send email"}</Button></div>
          </>}
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmingDelete}
        title="Delete property"
        message={`Delete "${property.title}" and all its photos and video? This cannot be undone.`}
        onConfirm={remove}
        onCancel={() => setConfirmingDelete(false)}
      />

      {property.aiPresentation&&<Card className="border-violet-200 bg-gradient-to-br from-violet-50 to-white p-5"><div className="flex items-center gap-2"><SparklesIcon className="h-5 w-5 text-violet-600"/><h2 className="font-semibold text-violet-950">AI buyer presentation</h2></div><p className="mt-3 text-sm leading-6 text-slate-700">{property.aiPresentation.executiveSummary}</p><div className="mt-3 flex flex-wrap gap-2">{property.aiPresentation.highlights.map(x=><span key={x} className="rounded-full bg-white px-3 py-1 text-xs text-violet-700 ring-1 ring-violet-200">{x}</span>)}</div><p className="mt-3 text-xs text-slate-400">Review generated claims before sharing · {property.aiPresentation.model}</p></Card>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          {property.images.length > 0 ? (
            <div className="grid grid-cols-2 gap-1">
              {property.images.map((img, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={img.id} src={resolveMediaUrl(img.url)} alt="" className={`w-full object-cover ${i === 0 ? "col-span-2 h-80" : "h-40"}`} />
              ))}
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center bg-slate-100 text-slate-300"><BuildingIcon className="h-16 w-16" /></div>
          )}
          {property.youtubeUrl && youtubeEmbedUrl(property.youtubeUrl) && (
            <div className="aspect-video w-full">
              <iframe
                src={youtubeEmbedUrl(property.youtubeUrl)!}
                title="Property video"
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}
          {property.description && <p className="p-4 text-sm text-slate-600">{property.description}</p>}
        </Card>

        <div className="space-y-4">
          {property.type === "APARTMENT" && canEdit && <ApartmentRegulatoryDocuments key={property.id} propertyId={property.id} canReview={hasRole("SALES_MANAGER")} />}
          {inventory.length > 0 && (
            <Card className="p-4">
              <h2 className="text-base font-semibold text-slate-950">Inventory details</h2>
              <dl className="mt-3 divide-y divide-slate-100 text-sm">
                {inventory.map(({ key, label, type }) => {
                  const value = property[key];
                  return (
                    <div key={key} className="flex justify-between gap-3 py-2">
                      <dt className="text-slate-600">{label}</dt>
                      <dd className="min-w-0 break-words text-right font-medium text-slate-900">
                        {type === "number" ? fmtMoney(value, property.currency) : type === "date" ? String(value).slice(0, 10) : value}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </Card>
          )}
          <Card className="p-4">
            <div className="text-2xl font-bold text-brand-700">{fmtMoney(property.price, property.currency)}</div>
            <dl className="mt-3 space-y-2 text-sm">
              {([
                ["Bedrooms", property.bedrooms?.toString() ?? "—"],
                ["Bathrooms", property.bathrooms?.toString() ?? "—"],
                ["Area", property.areaSqft ? `${property.areaSqft.toLocaleString()} sqft` : "—"],
                ["Furnishing", labelize(property.furnishing)],
                ["Address", property.address || "—"],
                ["Owner", property.ownerName || "—"],
                ["Contact", property.contactName ? `${property.contactName} (${property.contactPhone ?? "—"})` : "—"],
                ["Managed by", property.assignedTo?.name ?? "—"],
                ["Added", fmtDate(property.createdAt)],
              ] as [string, string][]).map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="font-medium text-slate-700">{v}</dd>
                </div>
              ))}
            </dl>
            {property.latitude != null && property.longitude != null && (
              <a
                href={`https://www.google.com/maps?q=${property.latitude},${property.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 flex items-center gap-1.5 text-sm text-brand-600 hover:underline"
              >
                <MapPinIcon className="h-4 w-4" /> View on Google Maps
              </a>
            )}
            {property.videoUrl && (
              property.videoUrl.startsWith("/uploads/") ? (
                <div className="mt-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <VideoIcon className="h-3.5 w-3.5" /> Video tour
                  </div>
                  <video src={resolveMediaUrl(property.videoUrl)} controls className="w-full rounded-lg bg-slate-900" />
                </div>
              ) : (
                <a href={property.videoUrl ?? undefined} target="_blank" rel="noreferrer" className="mt-3 flex items-center gap-1.5 text-sm text-brand-600 hover:underline">
                  <VideoIcon className="h-4 w-4" /> Watch video tour
                </a>
              )
            )}
          </Card>
          {property.amenities.length > 0 && (
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Amenities</h3>
              <div className="flex flex-wrap gap-1.5">
                {property.amenities.map((a) => (
                  <span key={a} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{a}</span>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PropertyDetailPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <PropertyDetailContent />
    </Suspense>
  );
}
