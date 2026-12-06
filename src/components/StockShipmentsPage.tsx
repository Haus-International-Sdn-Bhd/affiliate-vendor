'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, PackageX, Plus, Trash2, Truck, RefreshCw } from 'lucide-react';
import { vendorApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import BulkSkuEditCard from '@/components/BulkSkuEditCard';

interface SkuStock {
  variant_uuid: string;
  product: string;
  variant: string;
  sku: string | null;
  sellable: number;
  threshold: number;
  level: 'out' | 'low' | 'ok';
}

interface InboundNotice {
  uuid: string;
  status: 'submitted' | 'received' | 'cancelled';
  expected_at: string | null;
  courier: string | null;
  tracking_no: string | null;
  note: string | null;
  lines: { variant_uuid: string; sku: string | null; name: string; qty: number }[];
  total_qty: number;
  warehouse?: { code: string; name: string } | null;
  received_at: string | null;
  receive_note: string | null;
  created_at: string;
}

const STATUS_BADGE: Record<string, string> = {
  submitted: 'badge-info',
  received: 'badge-success',
  cancelled: 'badge-ghost',
};

const STATUS_TEXT: Record<string, string> = {
  submitted: 'On the way',
  received: 'Arrived',
  cancelled: 'Cancelled',
};

function skuLabel(s: Pick<SkuStock, 'product' | 'variant' | 'sku'>) {
  const name = s.variant && s.variant !== s.product ? `${s.product} / ${s.variant}` : s.product;
  return s.sku ? `${name} (${s.sku})` : name;
}

/**
 * Stock & Shipments: vendors see sellable stock per SKU (read-only) and tell the
 * warehouse when a shipment is coming. Stock goes up only after the warehouse counts it.
 */
export default function StockShipmentsPage() {
  const { brand } = useAuth() as any;
  const [skus, setSkus] = useState<SkuStock[]>([]);
  const [summary, setSummary] = useState({ out: 0, low: 0, total: 0 });
  const [notices, setNotices] = useState<InboundNotice[]>([]);
  const [filter, setFilter] = useState<'attention' | 'all'>('attention');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [lines, setLines] = useState<{ variant_uuid: string; qty: string }[]>([{ variant_uuid: '', qty: '' }]);
  const [expectedAt, setExpectedAt] = useState('');
  const [courier, setCourier] = useState('');
  const [trackingNo, setTrackingNo] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stock, inbound] = await Promise.all([vendorApi.getStockAlerts(true), vendorApi.getInboundNotices()]);
      setSkus(stock?.data || []);
      setSummary(stock?.summary || { out: 0, low: 0, total: 0 });
      setNotices(inbound?.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not load stock.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, brand?.id]);

  const visible = useMemo(
    () => (filter === 'all' ? skus : skus.filter((s) => s.level !== 'ok')),
    [skus, filter],
  );

  const openForm = (prefill?: SkuStock[]) => {
    setLines(
      prefill && prefill.length
        ? prefill.map((s) => ({ variant_uuid: s.variant_uuid, qty: '' }))
        : [{ variant_uuid: '', qty: '' }],
    );
    setExpectedAt('');
    setCourier('');
    setTrackingNo('');
    setNote('');
    setShowForm(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = lines
      .filter((l) => l.variant_uuid && Number(l.qty) > 0)
      .map((l) => ({ variant_uuid: l.variant_uuid, qty: Math.floor(Number(l.qty)) }));
    if (clean.length === 0) {
      setError('Add at least one SKU with a quantity.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await vendorApi.createInboundNotice({
        lines: clean,
        expected_at: expectedAt || null,
        courier: courier || null,
        tracking_no: trackingNo || null,
        note: note || null,
      });
      setMessage(res?.message || 'Shipment notice sent.');
      setShowForm(false);
      load();
    } catch (err: any) {
      const errors = err?.response?.data?.errors;
      setError((errors && (Object.values(errors)[0] as string[])?.[0]) || err?.response?.data?.message || 'Could not send the notice.');
    } finally {
      setSubmitting(false);
    }
  };

  const cancel = async (uuid: string) => {
    try {
      await vendorApi.cancelInboundNotice(uuid);
      setMessage('Shipment notice cancelled.');
      load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not cancel the notice.');
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-base-content">Stock & Shipments</h1>
          <p className="text-xs text-base-content/60 mt-1 max-w-2xl">
            Stock is counted by the warehouse, per SKU. Sending more? Tell us here so the warehouse expects it. Your
            stock goes up once the units are counted in. Bundles sell from their item SKUs, so send the items.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn btn-sm btn-ghost gap-1" onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button type="button" className="btn btn-sm btn-primary gap-1 text-white" onClick={() => openForm()}>
            <Truck className="w-4 h-4" /> Send stock
          </button>
        </div>
      </div>

      {message && <div className="alert alert-success text-sm">{message}</div>}
      {error && <div className="alert alert-error text-sm">{error}</div>}

      <div className="grid grid-cols-3 gap-3 max-w-xl">
        <div className="rounded-2xl border border-base-300 bg-base-100 p-4">
          <div className="text-xs uppercase text-base-content/60 flex items-center gap-1"><PackageX className="w-3.5 h-3.5" /> Out of stock</div>
          <div className={`text-2xl font-bold ${summary.out > 0 ? 'text-error' : ''}`}>{summary.out}</div>
        </div>
        <div className="rounded-2xl border border-base-300 bg-base-100 p-4">
          <div className="text-xs uppercase text-base-content/60 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Running low</div>
          <div className={`text-2xl font-bold ${summary.low > 0 ? 'text-warning' : ''}`}>{summary.low}</div>
        </div>
        <div className="rounded-2xl border border-base-300 bg-base-100 p-4">
          <div className="text-xs uppercase text-base-content/60">SKUs</div>
          <div className="text-2xl font-bold">{summary.total}</div>
        </div>
      </div>

      <div className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" className="tabs tabs-box tabs-sm">
              <button type="button" role="tab" className={`tab ${filter === 'attention' ? 'tab-active' : ''}`} onClick={() => setFilter('attention')}>
                Needs stock ({summary.out + summary.low})
              </button>
              <button type="button" role="tab" className={`tab ${filter === 'all' ? 'tab-active' : ''}`} onClick={() => setFilter('all')}>
                All SKUs
              </button>
            </div>
            {filter === 'attention' && visible.length > 0 && (
              <button type="button" className="btn btn-xs btn-outline gap-1" onClick={() => openForm(visible)}>
                <Truck className="w-3.5 h-3.5" /> Send stock for these
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th className="text-right">Can sell</th>
                  <th className="text-right">Alert at</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.variant_uuid}>
                    <td className="text-xs">{skuLabel(s)}</td>
                    <td className="text-right font-bold tabular-nums">{s.sellable}</td>
                    <td className="text-right tabular-nums text-base-content/60">{s.threshold}</td>
                    <td className="text-right">
                      {s.level === 'out' && <span className="badge badge-error badge-sm">Out</span>}
                      {s.level === 'low' && <span className="badge badge-warning badge-sm">Low</span>}
                    </td>
                  </tr>
                ))}
                {!loading && visible.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center text-xs text-base-content/60 py-6">
                      {filter === 'attention' ? 'Every SKU has enough stock.' : 'No SKUs yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-4 space-y-3">
          <h2 className="font-bold">Shipments you told us about</h2>
          {notices.length === 0 ? (
            <p className="text-xs text-base-content/60">None yet.</p>
          ) : (
            <ul className="divide-y divide-base-200">
              {notices.map((n) => (
                <li key={n.uuid} className="py-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`badge badge-sm ${STATUS_BADGE[n.status] || ''}`}>{STATUS_TEXT[n.status] || n.status}</span>
                      <span className="font-semibold">{n.total_qty} units</span>
                      {n.warehouse && <span className="text-base-content/50">to {n.warehouse.name}</span>}
                    </div>
                    <div className="text-base-content/70">
                      {n.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}
                    </div>
                    <div className="text-base-content/50">
                      Sent {new Date(n.created_at).toLocaleDateString()}
                      {n.expected_at && ` · expected ${n.expected_at}`}
                      {n.courier && ` · ${n.courier}`}
                      {n.tracking_no && ` ${n.tracking_no}`}
                      {n.received_at && ` · arrived ${new Date(n.received_at).toLocaleDateString()}`}
                      {n.receive_note && ` · ${n.receive_note}`}
                    </div>
                  </div>
                  {n.status === 'submitted' && (
                    <button type="button" className="btn btn-xs btn-ghost text-error" onClick={() => cancel(n.uuid)}>
                      Cancel
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <BulkSkuEditCard onApplied={load} />

      {showForm && (
        <div className="modal modal-open">
          <form className="modal-box max-w-2xl space-y-4" onSubmit={submit} noValidate>
            <h3 className="font-bold text-lg flex items-center gap-2"><Truck className="w-5 h-5" /> Send stock to the warehouse</h3>
            <p className="text-xs text-base-content/60">
              List what is in the shipment. This does not change your stock: the warehouse counts the units when they
              arrive.
            </p>

            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <select
                    className="select select-bordered select-sm flex-1 text-xs"
                    value={line.variant_uuid}
                    onChange={(e) => setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, variant_uuid: e.target.value } : l)))}
                    aria-label="SKU"
                  >
                    <option value="">Choose a SKU…</option>
                    {skus.map((s) => (
                      <option key={s.variant_uuid} value={s.variant_uuid}>
                        {skuLabel(s)} (can sell {s.sellable})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    className="input input-bordered input-sm w-24 text-right"
                    placeholder="Qty"
                    value={line.qty}
                    onChange={(e) => setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l)))}
                    aria-label="Quantity"
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-square text-error"
                    onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, i) => i !== idx) : ls))}
                    disabled={lines.length <= 1}
                    aria-label="Remove line"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn-xs btn-ghost gap-1" onClick={() => setLines((ls) => [...ls, { variant_uuid: '', qty: '' }])}>
                <Plus className="w-3.5 h-3.5" /> Add SKU
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="form-control">
                <span className="label-text text-xs">Expected arrival</span>
                <input type="date" className="input input-bordered input-sm" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
              </label>
              <label className="form-control">
                <span className="label-text text-xs">Courier</span>
                <input className="input input-bordered input-sm" value={courier} onChange={(e) => setCourier(e.target.value)} maxLength={100} />
              </label>
              <label className="form-control">
                <span className="label-text text-xs">Tracking no.</span>
                <input className="input input-bordered input-sm" value={trackingNo} onChange={(e) => setTrackingNo(e.target.value)} maxLength={100} />
              </label>
            </div>
            <label className="form-control">
              <span className="label-text text-xs">Note for the warehouse</span>
              <textarea className="textarea textarea-bordered textarea-sm" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
            </label>

            <div className="modal-action">
              <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary text-white" disabled={submitting}>
                {submitting ? <span className="loading loading-spinner loading-sm" /> : 'Send notice'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
