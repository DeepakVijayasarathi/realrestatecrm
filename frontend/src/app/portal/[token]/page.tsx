"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api, resolveMediaUrl } from "@/lib/api";
import { Badge, Card, EmptyState, ErrorBanner, Spinner } from "@/components/ui";
import { ArrowUpRightIcon, BuildingIcon, CalendarIcon } from "@/components/icons";
import { fmtDate, fmtMoney, labelize } from "@/lib/types";

interface PortalProperty {
  id: string;
  title: string;
  location: string;
  price: string | number | null;
  currency: string;
  status: string;
  images: { url: string }[];
}

type PortalData = { profile: { name: string } } & (
  | {
      kind: "buyer";
      lead: {
        status: string;
        stage: string;
        followUpAt: string | null;
        matches: { property: PortalProperty }[];
        offers: { id: string; version: number; status: string; property: { title: string } }[];
        tasks: { title: string; dueAt: string | null }[];
      };
    }
  | {
      kind: "owner";
      owner: {
        properties: (PortalProperty & { _count: { viewEvents: number; matches: number }; deals: unknown[] })[];
        documents: { name: string; type: string; status: string }[];
      };
    }
);

function PortalPropertyCard({ property, children }: { property: PortalProperty; children?: React.ReactNode }) {
  const cover = property.images[0];
  return (
    <Card className="h-full overflow-hidden group-hover:shadow-card-hover">
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={resolveMediaUrl(cover.url)} alt="" className="aspect-[16/9] w-full object-cover" />
      ) : (
        <div className="grid aspect-[16/9] place-items-center bg-gradient-to-br from-indigo-50 to-slate-100 text-indigo-600"><BuildingIcon className="h-8 w-8" /></div>
      )}
      <div className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="min-w-0 break-words text-base font-semibold text-slate-950">{property.title}</h3>
          <Badge value={property.status} />
        </div>
        <p className="mt-1 text-sm text-slate-600">{property.location}</p>
        <p className="mt-3 text-lg font-semibold text-indigo-800">{fmtMoney(property.price, property.currency)}</p>
        {children}
      </div>
    </Card>
  );
}

export default function PortalPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<{ data: PortalData }>(`/growth/portal/${token}`).then((response) => setData(response.data)).catch((err: Error) => setError(err.message));
  }, [token]);

  return (
    <main className="public-surface min-h-dvh">
      <header className="border-b border-indigo-100 bg-white/85">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/branding/proppilot-logo-sidebar-transparent.png" alt="PropPilot" className="h-11 max-w-full object-contain" />
          {data && <p className="text-sm font-semibold text-slate-700">{data.kind === "buyer" ? "Buyer portal" : "Owner portal"}</p>}
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-9">
        {error ? (
          <Card className="mx-auto max-w-lg p-5 sm:p-7">
            <h1 className="mb-4 text-xl font-semibold text-slate-950">Portal link unavailable</h1>
            <ErrorBanner message={error} />
          </Card>
        ) : !data ? <Spinner /> : (
          <>
            <section className="rounded-3xl border border-indigo-100 bg-white/75 p-5 sm:p-8">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{data.kind === "buyer" ? "Your property journey" : "Owner performance centre"}</h1>
              <p className="mt-2 text-sm text-slate-600">Welcome, {data.profile.name}</p>
              {data.kind === "buyer" && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Badge value={data.lead.status} />
                  <Badge value={data.lead.stage} />
                  {data.lead.followUpAt && (
                    <span className="inline-flex items-center gap-1.5 text-sm text-slate-600">
                      <CalendarIcon className="h-4 w-4 text-indigo-700" /> Next appointment {fmtDate(data.lead.followUpAt, true)}
                    </span>
                  )}
                </div>
              )}
            </section>
            {data.kind === "buyer" ? (
              <>
                <section aria-labelledby="portal-matches">
                  <h2 id="portal-matches" className="mb-3 text-lg font-semibold text-slate-950">Matched properties</h2>
                  {data.lead.matches.length ? (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {data.lead.matches.map(({ property }) => (
                        <Link key={property.id} href={`/property/${property.id}`} className="group rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700">
                          <PortalPropertyCard property={property}>
                            <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-indigo-700">View property <ArrowUpRightIcon className="h-4 w-4" /></span>
                          </PortalPropertyCard>
                        </Link>
                      ))}
                    </div>
                  ) : <Card><EmptyState message="Your property matches will appear here." /></Card>}
                </section>
                <Card className="p-4 sm:p-5">
                  <h2 className="text-lg font-semibold text-slate-950">Offers and next actions</h2>
                  {data.lead.offers.length || data.lead.tasks.length ? (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {data.lead.offers.map((offer) => (
                        <li key={offer.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                          <span>{offer.property.title} · Version {offer.version}</span><Badge value={offer.status} />
                        </li>
                      ))}
                      {data.lead.tasks.map((task, index) => (
                        <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                          <span>{task.title}</span><span className="text-slate-600">{fmtDate(task.dueAt)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <EmptyState message="No offers or next actions yet." />}
                </Card>
              </>
            ) : (
              <>
                <section aria-labelledby="portal-listings">
                  <h2 id="portal-listings" className="mb-3 text-lg font-semibold text-slate-950">Your listings</h2>
                  {data.owner.properties.length ? (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {data.owner.properties.map((property) => (
                        <PortalPropertyCard key={property.id} property={property}>
                          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                            <span>{property._count.viewEvents} views</span>
                            <span>{property._count.matches} shortlists</span>
                            <span>{property.deals.length} deals</span>
                          </div>
                        </PortalPropertyCard>
                      ))}
                    </div>
                  ) : <Card><EmptyState message="Your listings will appear here." /></Card>}
                </section>
                <Card className="p-4 sm:p-5">
                  <h2 className="text-lg font-semibold text-slate-950">Documents</h2>
                  {data.owner.documents.length ? (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {data.owner.documents.map((document, index) => (
                        <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                          <span>{document.name} · {labelize(document.type)}</span><Badge value={document.status} />
                        </li>
                      ))}
                    </ul>
                  ) : <EmptyState message="No documents yet." />}
                </Card>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
