"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, downloadFile, qs, resolveMediaUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Input, PageHeader, Pagination, Select, Spinner } from "@/components/ui";
import { AVAILABILITY, PROPERTY_CATEGORIES, PROPERTY_TYPES, Paginated, Property, fmtMoney, labelize } from "@/lib/types";
import { BuildingIcon, DownloadIcon, EyeIcon, PencilIcon, SearchIcon, TrashIcon, UploadCloudIcon } from "@/components/icons";
import { useToast } from "@/components/toast";

type InventoryResult = Paginated<Property> & {
  statusCounts?: Partial<Record<(typeof AVAILABILITY)[number], number>>;
};

export default function PropertiesPage() {
  const { hasRole } = useAuth();
  const canEdit = hasRole("PROPERTY_STAFF", "SALES_MANAGER");
  const canExport = hasRole();
  const toast = useToast();
  const [result, setResult] = useState<InventoryResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [plotsOnly, setPlotsOnly] = useState(false);
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [importResult, setImportResult] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<{ row: number; message: string }[]>([]);
  const [importing, setImporting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingProperty, setDeletingProperty] = useState<Property | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      api.get<InventoryResult>(`/properties${qs({ q, type: plotsOnly ? "PLOT" : type, category, status, bedrooms: plotsOnly ? undefined : bedrooms, priceMax, page, pageSize: 12, includeStatusCounts: true })}`)
        .then((res) => {
          if (cancelled) return;
          if (page > 1 && res.total <= (page - 1) * res.pageSize) {
            setPage(Math.max(1, Math.ceil(res.total / res.pageSize)));
            return;
          }
          setResult(res);
          setError(null);
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load properties");
        })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, q ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, type, plotsOnly, category, status, bedrooms, priceMax, page, refresh]);

  async function importCsv(file: File) {
    setImporting(true);
    setImportErrors([]);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await api.post<{ created: number; failed: number; errors?: { row: number; message: string }[] }>("/properties/import", fd);
      setImportResult(`Imported ${res.created} properties (${res.failed} failed)`);
      setImportErrors(res.errors ?? []);
      setPage(1);
      setRefresh((value) => value + 1);
    } catch (err) {
      setImportResult(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  async function exportCsv() {
    try {
      await downloadFile(`/properties/export${qs({ type: plotsOnly ? "PLOT" : undefined })}`, `${plotsOnly ? "plots" : "properties"}-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    }
  }

  async function downloadSampleCsv() {
    try {
      await downloadFile("/properties/import/sample", "properties-import-sample.csv");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed");
    }
  }

  async function deleteProperty(property: Property) {
    try {
      await api.del(`/properties/${property.id}`);
      toast(`Deleted "${property.title}"`);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingProperty(null);
    }
  }

  async function updateStatus(property: Property, nextStatus: string) {
    setUpdatingStatus(property.id);
    try {
      await api.put(`/properties/${property.id}`, { status: nextStatus });
      toast(`"${property.title}" marked ${labelize(nextStatus)}`);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setUpdatingStatus(null);
    }
  }

  const statusCounts = result?.statusCounts;
  const inventoryTotal = statusCounts && Object.values(statusCounts).reduce((total, count) => total + count, 0);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={BuildingIcon}
        title={plotsOnly ? "Plot Inventory" : "Properties Inventory"}
        subtitle="Browse, list, and manage your property catalog"
        actions={(canEdit || canExport) && (
          <>
            {canEdit && (
              <>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (file) void importCsv(file);
                }} />
                <Button variant="secondary" disabled={importing} onClick={() => fileRef.current?.click()}><UploadCloudIcon className="h-4 w-4" />{importing ? "Importing…" : "Import CSV"}</Button>
                <Button variant="ghost" size="sm" onClick={downloadSampleCsv}><DownloadIcon className="mr-1.5 inline h-3.5 w-3.5" />Sample CSV</Button>
              </>
            )}
            {canExport && <Button variant="secondary" onClick={exportCsv}><DownloadIcon className="mr-1.5 inline h-3.5 w-3.5" />Export CSV</Button>}
            {canEdit && <Link href={plotsOnly ? "/properties/new?type=PLOT" : "/properties/new"} className="inline-flex min-h-10 items-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">{plotsOnly ? "Add plot" : "Add property"}</Link>}
          </>
        )}
      />

      {importResult && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          <div role="status">{importResult} <button className="ml-2 underline" onClick={() => setImportResult(null)}>Dismiss</button></div>
          {importErrors.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5">
            {importErrors.map(({ row, message }) => <li key={row}>Row {row}: {message}</li>)}
          </ul>}
        </div>
      )}
      <ErrorBanner message={error} />

      <div role="group" aria-label="Inventory view" className="flex gap-2">
        <Button variant={plotsOnly ? "secondary" : "primary"} aria-pressed={!plotsOnly} onClick={() => { setPlotsOnly(false); setPage(1); }}>All properties</Button>
        <Button variant={plotsOnly ? "primary" : "secondary"} aria-pressed={plotsOnly} onClick={() => { setPlotsOnly(true); setPage(1); }}>Plots</Button>
      </div>

      <div role="group" aria-label="Inventory availability" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {(["", ...AVAILABILITY] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => { setStatus(value); setPage(1); }}
            className={`flex min-w-0 flex-wrap items-center justify-between gap-1.5 rounded-xl border px-3 py-3 text-left text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-700 ${status === value ? "border-indigo-300 bg-indigo-50 text-indigo-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
          >
            {value ? labelize(value) : "All inventory"}
            {statusCounts && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs tabular-nums text-slate-700">{value ? statusCounts[value] ?? 0 : inventoryTotal}</span>}
          </button>
        ))}
      </div>

      <Card className="p-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-5">
          <div className="relative sm:col-span-2">
            <SearchIcon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
            <Input aria-label="Search properties" placeholder="Search name, project, unit or location…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="!pl-9" />
          </div>
          {!plotsOnly && <Select aria-label="Property type" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
            <option value="">All types</option>
            {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{labelize(t)}</option>)}
          </Select>}
          <Select aria-label="Property category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {PROPERTY_CATEGORIES.map((c) => <option key={c} value={c}>{labelize(c)}</option>)}
          </Select>
          <div className="flex gap-2">
            {!plotsOnly && <Input type="number" aria-label="Bedrooms" placeholder="Beds" className="min-w-0" value={bedrooms} onChange={(e) => { setBedrooms(e.target.value); setPage(1); }} />}
            <Input type="number" aria-label="Maximum price" placeholder="Max price" className="min-w-0" value={priceMax} onChange={(e) => { setPriceMax(e.target.value); setPage(1); }} />
          </div>
        </div>
        {(q || (!plotsOnly && (type || bedrooms)) || category || status || priceMax) && (
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>{result ? `${result.total} ${result.total === 1 ? "property matches" : "properties match"} your filters` : "Filtering…"}</span>
            <button
              className="font-medium text-brand-600 hover:underline"
              onClick={() => { setQ(""); setType(""); setCategory(""); setStatus(""); setBedrooms(""); setPriceMax(""); setPage(1); }}
            >
              Clear all filters
            </button>
          </div>
        )}
      </Card>

      {loading ? (
        <Spinner />
      ) : !result || result.data.length === 0 ? (
        <Card><EmptyState message="No properties match your filters." /></Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {result.data.map((p) => (
              <Card key={p.id} className="flex h-full flex-col overflow-hidden hover:shadow-card-hover">
                <Link href={`/properties/${p.id}`} className="block flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-700">
                  {p.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={resolveMediaUrl(p.images[0].url)} alt="" className="aspect-[16/9] w-full object-cover" />
                  ) : (
                    <div className="grid aspect-[16/9] w-full place-items-center bg-gradient-to-br from-indigo-50 to-slate-100 text-indigo-500"><BuildingIcon className="h-9 w-9" /></div>
                  )}
                  <div className="p-4">
                    <div className="mb-1 flex items-start justify-between gap-2">
                      <h3 className="line-clamp-2 min-w-0 break-words text-sm font-semibold text-slate-950">{p.title}</h3>
                      <Badge value={p.status} />
                    </div>
                    <p className="text-xs text-slate-500">{p.location} · {labelize(p.type)} · {labelize(p.category)}</p>
                    {(p.projectName || p.buildingName || p.unitNumber) && (
                      <p className="mt-1 break-words text-xs font-medium text-indigo-800">
                        {[p.projectName, p.buildingName, p.unitNumber && `${p.type === "PLOT" ? "Plot" : "Unit"} ${p.unitNumber}`].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    <p className="mt-2 text-base font-semibold text-brand-700">{fmtMoney(p.price, p.currency)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {p.bedrooms != null && `${p.bedrooms} bed · `}
                      {p.bathrooms != null && `${p.bathrooms} bath · `}
                      {p.areaSqft && `${p.areaSqft.toLocaleString()} sqft`}
                    </p>
                  </div>
                </Link>
                {canEdit && (
                  <div className="flex items-center justify-between gap-1 border-t border-slate-100 px-2 py-1.5">
                    <Select
                      className="!w-auto !py-1.5 !text-xs"
                      value={p.status}
                      disabled={updatingStatus !== null}
                      title="Update availability"
                      onChange={(e) => updateStatus(p, e.target.value)}
                    >
                      {AVAILABILITY.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
                    </Select>
                    <div className="flex items-center gap-1">
                      <Link href={`/properties/${p.id}`} title="View" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700">
                        <EyeIcon className="h-4 w-4" />
                      </Link>
                      <Link href={`/properties/${p.id}?edit=true`} title="Edit" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700">
                        <PencilIcon className="h-4 w-4" />
                      </Link>
                      <button title="Delete" className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" onClick={() => setDeletingProperty(p)}>
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </Card>
            ))}
          </div>
          <Card>
            <Pagination page={result.page} pageSize={result.pageSize} total={result.total} onPage={setPage} />
          </Card>
        </>
      )}

      <ConfirmDialog
        open={!!deletingProperty}
        title="Delete property"
        message={`Delete "${deletingProperty?.title}" and all its photos and video? This cannot be undone.`}
        onConfirm={() => deletingProperty && deleteProperty(deletingProperty)}
        onCancel={() => setDeletingProperty(null)}
      />
    </div>
  );
}
