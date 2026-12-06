'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { vendorApi } from '@/lib/api';

interface BrandRow {
  brand: { id: number; uuid: string; name: string };
  class: string | null;
  gross_sales_gmv: number;
  refunds_total: number;
  settled_ncs: number;
  brand_payout_amount: number;
  order_count: number;
  items_sold: number;
}

interface Totals {
  gross_sales_gmv: number;
  refunds_total: number;
  settled_ncs: number;
  brand_payout_amount: number;
  order_count: number;
  items_sold: number;
}

interface Summary {
  vendors: { vendor: { uuid: string; name: string } | null; brands: BrandRow[]; totals: Totals }[];
  totals: Totals;
  brand_count: number;
}

const RANGES = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: '', label: 'All time' },
];

const rm = (n: number) => `RM ${Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Sales and payouts across every brand the signed-in owner manages. */
export default function AllBrandsReportPage() {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await vendorApi.getVendorSummary(range ? { start_date: range } : undefined);
      setData(res?.data || null);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not load the report.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const totalsRow = (t: Totals, label: string) => (
    <tr className="font-bold bg-base-200/50">
      <td>{label}</td>
      <td></td>
      <td className="text-right tabular-nums">{t.order_count}</td>
      <td className="text-right tabular-nums">{t.items_sold}</td>
      <td className="text-right tabular-nums">{rm(t.gross_sales_gmv)}</td>
      <td className="text-right tabular-nums">{rm(t.settled_ncs)}</td>
      <td className="text-right tabular-nums">{rm(t.brand_payout_amount)}</td>
    </tr>
  );

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-base-content">All Brands</h1>
          <p className="text-xs text-base-content/60 mt-1">
            Sales and payouts for every brand you manage, added up per vendor business.
          </p>
        </div>
        <select className="select select-sm select-bordered" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Date range">
          {RANGES.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
      </div>

      {error && <div className="alert alert-error text-sm">{error}</div>}

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-base-300 bg-base-100 p-4">
            <div className="text-xs uppercase text-base-content/60">Brands</div>
            <div className="text-2xl font-bold">{data.brand_count}</div>
          </div>
          <div className="rounded-2xl border border-base-300 bg-base-100 p-4">
            <div className="text-xs uppercase text-base-content/60">Orders</div>
            <div className="text-2xl font-bold">{data.totals.order_count}</div>
          </div>
          <div className="rounded-2xl border border-base-300 bg-base-100 p-4">
            <div className="text-xs uppercase text-base-content/60">Gross sales</div>
            <div className="text-xl font-bold">{rm(data.totals.gross_sales_gmv)}</div>
          </div>
          <div className="rounded-2xl border border-base-300 bg-base-100 p-4">
            <div className="text-xs uppercase text-base-content/60">Your payout</div>
            <div className="text-xl font-bold text-primary">{rm(data.totals.brand_payout_amount)}</div>
          </div>
        </div>
      )}

      <div className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-4 overflow-x-auto">
          {loading ? (
            <span className="loading loading-spinner loading-sm" />
          ) : !data || data.brand_count === 0 ? (
            <p className="text-xs text-base-content/60">No active brands yet.</p>
          ) : (
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Brand</th>
                  <th>Class</th>
                  <th className="text-right">Orders</th>
                  <th className="text-right">Items</th>
                  <th className="text-right">Gross sales</th>
                  <th className="text-right">Settled NCS</th>
                  <th className="text-right">Payout</th>
                </tr>
              </thead>
              <tbody>
                {data.vendors.map((v) => (
                  <React.Fragment key={v.vendor?.uuid || 'none'}>
                    {data.vendors.length > 1 && (
                      <tr>
                        <td colSpan={7} className="text-xs uppercase text-base-content/50 pt-4">{v.vendor?.name || 'Brands you own directly'}</td>
                      </tr>
                    )}
                    {v.brands.map((b) => (
                      <tr key={b.brand.uuid}>
                        <td>{b.brand.name}</td>
                        <td>{b.class || '—'}</td>
                        <td className="text-right tabular-nums">{b.order_count}</td>
                        <td className="text-right tabular-nums">{b.items_sold}</td>
                        <td className="text-right tabular-nums">{rm(b.gross_sales_gmv)}</td>
                        <td className="text-right tabular-nums">{rm(b.settled_ncs)}</td>
                        <td className="text-right tabular-nums">{rm(b.brand_payout_amount)}</td>
                      </tr>
                    ))}
                    {data.vendors.length > 1 && totalsRow(v.totals, `${v.vendor?.name || 'Direct'} total`)}
                  </React.Fragment>
                ))}
                {totalsRow(data.totals, 'Total')}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
