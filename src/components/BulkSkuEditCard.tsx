'use client';

import React, { useRef, useState } from 'react';
import { Download, Upload, FileSpreadsheet } from 'lucide-react';
import { vendorApi } from '@/lib/api';

interface ImportResult {
  applied: boolean;
  rows: number;
  changes: { row: number; variant_uuid: string; name: string; field: string; from: any; to: any }[];
  errors: { row: number; message: string }[];
  notices: string[];
}

const FIELD_LABEL: Record<string, string> = {
  variant: 'Name',
  sku: 'SKU code',
  barcode: 'Barcode',
  price: 'Price',
  rrp: 'RRP',
  cost: 'Cost',
};

/**
 * Bulk SKU edit: download a CSV, change names/SKU codes/barcodes/prices in a spreadsheet,
 * upload it, check the preview, confirm. Stock in the file is for reference only.
 */
export default function BulkSkuEditCard({ onApplied }: { onApplied?: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const blob = await vendorApi.exportSkus();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `skus-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Could not download the SKU file.');
    } finally {
      setBusy(false);
    }
  };

  const run = async (f: File, confirm: boolean) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await vendorApi.importSkus(f, confirm);
      setResult(res?.data || null);
      setMessage(res?.message || null);
      if (confirm && res?.data?.applied) {
        setFile(null);
        if (fileRef.current) fileRef.current.value = '';
        onApplied?.();
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not read the file.');
    } finally {
      setBusy(false);
    }
  };

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    setFile(f);
    setResult(null);
    if (f) run(f, false);
  };

  const canApply = !!file && !!result && !result.applied && result.errors.length === 0 && result.changes.length > 0;

  return (
    <div className="card bg-base-100 border border-base-300 shadow-sm">
      <div className="card-body p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold flex items-center gap-2"><FileSpreadsheet className="w-4 h-4" /> Edit many SKUs at once</h2>
            <p className="text-xs text-base-content/60 max-w-xl">
              Download your SKUs, change names, SKU codes, barcodes or prices in Excel or Google Sheets, save as CSV
              and upload it. You will see every change before it is saved. Keep the variant_uuid column as it is.
              Stock in the file is for reference only.
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-sm btn-outline gap-1" onClick={download} disabled={busy}>
              <Download className="w-4 h-4" /> Download CSV
            </button>
            <label className={`btn btn-sm btn-outline gap-1 ${busy ? 'btn-disabled' : ''}`}>
              <Upload className="w-4 h-4" /> Upload CSV
              <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={pick} disabled={busy} />
            </label>
          </div>
        </div>

        {busy && <span className="loading loading-spinner loading-sm" />}
        {error && <div className="alert alert-error text-sm py-2">{error}</div>}
        {message && (
          <div className={`alert text-sm py-2 ${result?.errors.length ? 'alert-warning' : result?.applied ? 'alert-success' : 'alert-info'}`}>
            {message}
          </div>
        )}

        {result && result.errors.length > 0 && (
          <ul className="text-xs space-y-1 max-h-60 overflow-y-auto rounded-xl border border-warning/40 p-3">
            {result.errors.map((e, i) => (
              <li key={i}>
                <span className="font-semibold">Row {e.row}:</span> {e.message}
              </li>
            ))}
          </ul>
        )}

        {result && result.notices.length > 0 && (
          <ul className="text-xs text-base-content/60 list-disc pl-5">
            {result.notices.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        )}

        {result && result.errors.length === 0 && result.changes.length > 0 && (
          <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-xl border border-base-200">
            <table className="table table-xs">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>SKU</th>
                  <th>Field</th>
                  <th>Now</th>
                  <th>New</th>
                </tr>
              </thead>
              <tbody>
                {result.changes.map((c, i) => (
                  <tr key={i}>
                    <td>{c.row}</td>
                    <td className="max-w-xs truncate">{c.name}</td>
                    <td>{FIELD_LABEL[c.field] || c.field}</td>
                    <td className="text-base-content/50">{c.from ?? '—'}</td>
                    <td className="font-semibold">{c.to ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canApply && (
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setFile(null);
                setResult(null);
                setMessage(null);
                if (fileRef.current) fileRef.current.value = '';
              }}
            >
              Discard
            </button>
            <button type="button" className="btn btn-sm btn-primary text-white" onClick={() => file && run(file, true)} disabled={busy}>
              Save {result!.changes.length} change(s)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
