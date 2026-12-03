"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { labelize } from "@/lib/types";
import { Badge, Button, Card, ErrorBanner, Field, Input, Select, Textarea } from "./ui";

const statuses = ["PENDING", "VERIFIED", "REJECTED", "EXPIRED"] as const;
type Record = {
  id: string;
  name: string;
  reference: string;
  expiresAt: string | null;
  notes: string | null;
  status: (typeof statuses)[number];
  verifiedBy: { name: string } | null;
};

export default function ApartmentRegulatoryDocuments({ propertyId, canReview }: { propertyId: string; canReview: boolean }) {
  const endpoint = `/properties/${propertyId}/regulatory-documents`;
  const [records, setRecords] = useState<Record[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.get<{ data: Record[] }>(endpoint)
      .then(({ data }) => { if (active) setRecords(data); })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [endpoint, revision]);

  async function save(action: () => Promise<unknown>) {
    setError(null);
    setBusy(true);
    try {
      await action();
      setRevision((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save regulatory record");
    } finally {
      setBusy(false);
    }
  }

  return <Card className="space-y-4 p-4">
    <h2 className="font-semibold">Apartment regulatory approvals</h2>
    <ErrorBanner message={error} />
    {records?.length === 0 && <p className="text-sm text-slate-500">No regulatory records have been added.</p>}
    {records?.map((record) => <div key={record.id} className="flex flex-wrap justify-between gap-3 border-b pb-3">
      <div className="min-w-0 break-words text-sm">
        <p className="font-medium">{record.name}</p>
        <p>{record.reference}{record.expiresAt && ` · Expires ${record.expiresAt.slice(0, 10)}`}</p>
        {record.notes && <p>{record.notes}</p>}
        {record.verifiedBy && <p className="text-slate-500">Reviewed by {record.verifiedBy.name}</p>}
      </div>
      {canReview ? <Select aria-label={`Status for ${record.name}`} disabled={busy} value={record.status} onChange={(event) => {
        const status = event.target.value;
        void save(() => api.put(`${endpoint}/${record.id}/status`, { status }));
      }}>{statuses.map((status) => <option key={status} value={status}>{labelize(status)}</option>)}</Select> : <Badge value={record.status} />}
    </div>)}
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      void save(async () => {
        await api.post(endpoint, { name: fields.get("name"), reference: fields.get("reference"), expiresAt: fields.get("expiresAt") || null, notes: fields.get("notes") });
        form.reset();
      });
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Approval name"><Input name="name" required minLength={2} maxLength={160} /></Field>
        <Field label="Reference number"><Input name="reference" required maxLength={120} /></Field>
        <Field label="Expiry date"><Input name="expiresAt" type="date" /></Field>
        <Field label="Notes"><Textarea name="notes" maxLength={2000} rows={2} /></Field>
      </div>
      <Button loading={busy}>Add regulatory record</Button>
    </form>
  </Card>;
}
