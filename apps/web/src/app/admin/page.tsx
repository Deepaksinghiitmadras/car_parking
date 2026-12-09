'use client';

import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, AuthUser } from '@/lib/api';

interface AdminSpace {
  id: string;
  listing_code: string;
  title: string;
  society_name: string;
  locality: string;
  city: string;
  status: string;
  permission_status: string;
  hourly_rate_inr: number;
  commission_percent: number;
  owner_name: string;
  owner_mobile: string;
}

interface AdminStats {
  spacesByStatus: { status: string; count: string }[];
  bookingsByStatus: { status: string; count: string }[];
  revenue: { gross_inr: string; platform_fee_inr: string };
}

export default function AdminPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [spaces, setSpaces] = useState<AdminSpace[]>([]);
  const [message, setMessage] = useState('');

  async function loadAdmin() {
    try {
      const [st, sp] = await Promise.all([
        apiFetch<AdminStats>('/admin/stats'),
        apiFetch<AdminSpace[]>('/admin/spaces'),
      ]);
      setStats(st);
      setSpaces(sp);
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'Admin access required');
    }
  }

  useEffect(() => {
    if (user && user.role === 'ADMIN') {
      loadAdmin();
    }
  }, [user]);

  async function handleReview(
    id: string,
    status: 'APPROVED' | 'REJECTED' | 'PAUSED',
    hourlyRateInr?: number,
  ) {
    try {
      await apiFetch(`/admin/spaces/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          permissionStatus: status === 'APPROVED' ? 'VERIFIED' : undefined,
          hourlyRateInr,
          commissionPercent: 20,
        }),
      });
      setMessage(`Space ${status}`);
      loadAdmin();
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'Review update failed');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar onAuthChange={setUser} />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-6">Admin & Operations Panel</h1>

        {!user || user.role !== 'ADMIN' ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
            Sign in using the <strong>Admin Ops</strong> demo account (top-right Sign In) to manage approvals, pricing, and reconciliation.
          </div>
        ) : (
          <div className="space-y-8">
            {message && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-800">
                {message}
              </div>
            )}

            {stats && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase text-slate-500">Gross Booking Value</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">₹{stats.revenue.gross_inr}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase text-slate-500">Platform Commission</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">
                    ₹{stats.revenue.platform_fee_inr}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase text-slate-500">Total Listings</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{spaces.length}</p>
                </div>
              </div>
            )}

            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-3">
                Listing Review & Pricing Queue
              </h2>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Listing</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Rate / Comm</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {spaces.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{s.title}</p>
                          <p className="text-xs text-slate-500">
                            {s.listing_code} • {s.society_name}, {s.locality}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {s.owner_name}
                          <br />
                          <span className="text-slate-500">{s.owner_mobile}</span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold">
                            {s.status}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-1">
                            RWA: {s.permission_status}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          ₹{s.hourly_rate_inr}/hr ({s.commission_percent}%)
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1.5">
                            <button
                              onClick={() => handleReview(s.id, 'APPROVED', s.hourly_rate_inr || 30)}
                              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3.5 w-3.5" /> Approve
                            </button>
                            <button
                              onClick={() => handleReview(s.id, 'REJECTED')}
                              className="flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                            >
                              <X className="h-3.5 w-3.5" /> Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
