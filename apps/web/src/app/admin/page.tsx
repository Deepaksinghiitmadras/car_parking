'use client';

import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, AuthUser, saveAuth } from '@/lib/api';

interface AdminSpace {
  id: string;
  listing_code: string;
  title: string;
  society_name: string;
  locality: string;
  city: string;
  status: string;
  permission_status: string;
  permission_doc_url: string | null;
  hourly_rate_inr: number;
  commission_percent: number;
  owner_name: string;
  owner_mobile: string;
  photos?: { id: string; storage_url: string; photo_type: string; is_primary: boolean }[];
}

interface AdminBooking {
  id: string;
  booking_code: string;
  listing_code: string;
  space_title: string;
  customer_name: string;
  customer_mobile: string;
  status: string;
  total_inr: number;
  platform_fee_inr: number;
  owner_share_inr: number;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payment_status: string | null;
}

interface AuditLog {
  id: string;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

interface AdminPayoutRow {
  owner_id: string;
  owner_name: string;
  owner_mobile: string;
  identity_status: string | null;
  payout_profile_reference: string | null;
  owner_address: string | null;
  gross_inr: number;
  fees_inr: number;
  earned_inr: number;
  paid_inr: number;
  pending_inr: number;
}

interface AdminTicket {
  id: string;
  booking_code: string | null;
  user_name: string;
  user_mobile: string;
  category: string;
  description: string;
  status: string;
  resolution: string | null;
}

interface AdminPromo {
  id: string;
  code: string;
  discount_percent: number;
  max_discount_inr: number;
  is_active: boolean;
}

interface AdminStats {
  spacesByStatus: { status: string; count: string }[];
  bookingsByStatus: { status: string; count: string }[];
  revenue: { gross_inr: string; platform_fee_inr: string };
}

export default function AdminPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tab, setTab] = useState<'SPACES' | 'BOOKINGS' | 'PAYOUTS' | 'PROMOS' | 'SUPPORT' | 'AUDIT'>('SPACES');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [spaces, setSpaces] = useState<AdminSpace[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [payouts, setPayouts] = useState<AdminPayoutRow[]>([]);
  const [promos, setPromos] = useState<AdminPromo[]>([]);
  const [newPromo, setNewPromo] = useState({ code: '', discountPercent: 20, maxDiscountInr: 50 });
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [rateOverrides, setRateOverrides] = useState<Record<string, number>>({});
  const [adminIdentifier, setAdminIdentifier] = useState('ops@parkingspot.in');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [message, setMessage] = useState('');

  async function handleAdminSignIn(e: React.FormEvent) {
    e.preventDefault();
    setMessage('');
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/admin-login', {
        method: 'POST',
        body: JSON.stringify({ identifier: adminIdentifier, passcode: adminPasscode }),
      });
      saveAuth(res.accessToken, res.user);
      setUser(res.user);
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Admin sign-in failed');
    }
  }

  async function loadAdmin() {
    try {
      const [st, sp, bk, py, pr, tx, al] = await Promise.all([
        apiFetch<AdminStats>('/admin/stats'),
        apiFetch<AdminSpace[]>('/admin/spaces'),
        apiFetch<AdminBooking[]>('/admin/bookings'),
        apiFetch<AdminPayoutRow[]>('/admin/payouts'),
        apiFetch<AdminPromo[]>('/admin/promos'),
        apiFetch<AdminTicket[]>('/support/admin'),
        apiFetch<AuditLog[]>('/admin/audit-logs'),
      ]);
      setStats(st);
      setSpaces(sp);
      setBookings(bk);
      setPayouts(py);
      setPromos(pr);
      setTickets(tx);
      setAuditLogs(al);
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
    defaultRate: number,
  ) {
    const hourlyRateInr = rateOverrides[id] ?? defaultRate;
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
      setMessage(`Space ${status} at ₹${hourlyRateInr}/hr`);
      loadAdmin();
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'Review update failed');
    }
  }

  async function handleSettlePayout(ownerId: string, amountInr: number) {
    if (amountInr <= 0) return;
    await apiFetch('/admin/payouts/settle', {
      method: 'POST',
      body: JSON.stringify({ ownerId, amountInr }),
    });
    setMessage(`Settled ₹${amountInr} payout`);
    loadAdmin();
  }

  async function handleVerifyOwnerKyc(ownerId: string, identityStatus: 'VERIFIED' | 'REJECTED') {
    await apiFetch(`/admin/owners/${ownerId}/kyc`, {
      method: 'PATCH',
      body: JSON.stringify({ identityStatus }),
    });
    setMessage(`Owner KYC marked ${identityStatus}`);
    loadAdmin();
  }

  function handleExportBookingsCsv() {
    const header = [
      'BookingCode',
      'Space',
      'Customer',
      'Mobile',
      'Status',
      'TotalINR',
      'PlatformFeeINR',
      'OwnerShareINR',
      'PaymentStatus',
      'RazorpayPaymentId',
    ];
    const rows = bookings.map((b) =>
      [
        b.booking_code,
        `"${b.space_title.replace(/"/g, '""')}"`,
        `"${b.customer_name.replace(/"/g, '""')}"`,
        b.customer_mobile,
        b.status,
        b.total_inr,
        b.platform_fee_inr,
        b.owner_share_inr,
        b.payment_status || 'PENDING',
        b.razorpay_payment_id || '',
      ].join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `parkingspot-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleResolveTicket(id: string) {
    await apiFetch(`/support/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify({ resolution: 'Resolved by Admin Operations' }),
    });
    setMessage('Support ticket marked as RESOLVED');
    loadAdmin();
  }

  async function handleCreatePromo(e: React.FormEvent) {
    e.preventDefault();
    if (!newPromo.code.trim()) return;
    await apiFetch('/admin/promos', {
      method: 'POST',
      body: JSON.stringify(newPromo),
    });
    setNewPromo({ code: '', discountPercent: 20, maxDiscountInr: 50 });
    setMessage('Promo code saved!');
    loadAdmin();
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar onAuthChange={setUser} />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-6">Admin & Operations Panel</h1>

        {!user || user.role !== 'ADMIN' ? (
          <form
            onSubmit={handleAdminSignIn}
            className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900">Internal Operations Sign-In</h2>
            <p className="text-xs text-slate-500">
              Restricted to Parking Spot operations team. Public users cannot access this portal.
            </p>
            {message && <p className="text-xs text-red-600">{message}</p>}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Email or Mobile
              </label>
              <input
                required
                value={adminIdentifier}
                onChange={(e) => setAdminIdentifier(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Passcode
              </label>
              <input
                required
                type="password"
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Enter ADMIN_PASSCODE"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Sign In to Admin Ops
            </button>
          </form>
        ) : (
          <div className="space-y-6">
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
                  <p className="text-xs font-semibold uppercase text-slate-500">Total Listings / Bookings</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {spaces.length} / {bookings.length}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
              {(['SPACES', 'BOOKINGS', 'PAYOUTS', 'PROMOS', 'SUPPORT', 'AUDIT'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                    tab === t
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t === 'SPACES'
                    ? `Listing Queue (${spaces.length})`
                    : t === 'BOOKINGS'
                    ? `Bookings & Payments (${bookings.length})`
                    : t === 'PAYOUTS'
                    ? `Owner Payouts (${payouts.length})`
                    : t === 'PROMOS'
                    ? `Promos (${promos.length})`
                    : t === 'SUPPORT'
                    ? `Support (${tickets.length})`
                    : `Audit Logs (${auditLogs.length})`}
                </button>
              ))}
            </div>

            {tab === 'SPACES' && (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Listing</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Hourly Rate (₹)</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {spaces.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3">
                          <div className="flex items-start gap-3">
                            {s.photos && s.photos.length > 0 ? (
                              <div className="flex gap-1 shrink-0">
                                {s.photos.slice(0, 4).map((ph) => (
                                  <a key={ph.id} href={ph.storage_url} target="_blank" rel="noreferrer" title={ph.photo_type}>
                                    <img
                                      src={ph.storage_url}
                                      alt={ph.photo_type}
                                      className="h-14 w-14 rounded-lg object-cover border border-slate-200"
                                    />
                                  </a>
                                ))}
                              </div>
                            ) : (
                              <div className="flex h-14 w-20 items-center justify-center rounded-lg bg-slate-100 text-[10px] text-slate-400 shrink-0">
                                No photo
                              </div>
                            )}
                            <div>
                              <p className="font-semibold text-slate-900">{s.title}</p>
                              <p className="text-xs text-slate-500">
                                {s.listing_code} • {s.society_name}, {s.locality}
                              </p>
                              {s.permission_doc_url && (
                                <a
                                  href={s.permission_doc_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[11px] font-semibold text-blue-600 hover:underline"
                                >
                                  View RWA Doc
                                </a>
                              )}
                            </div>
                          </div>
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
                          <input
                            type="number"
                            value={rateOverrides[s.id] ?? s.hourly_rate_inr}
                            onChange={(e) =>
                              setRateOverrides({
                                ...rateOverrides,
                                [s.id]: Number(e.target.value),
                              })
                            }
                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {s.status !== 'APPROVED' ? (
                              <>
                                <button
                                  onClick={() => handleReview(s.id, 'APPROVED', s.hourly_rate_inr || 30)}
                                  className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                  <Check className="h-3.5 w-3.5" /> Approve
                                </button>
                                <button
                                  onClick={() => handleReview(s.id, 'REJECTED', s.hourly_rate_inr)}
                                  className="flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                                >
                                  <X className="h-3.5 w-3.5" /> Reject
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => handleReview(s.id, 'APPROVED', s.hourly_rate_inr || 30)}
                                  className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                                >
                                  Update Rate
                                </button>
                                <button
                                  onClick={() => handleReview(s.id, 'PAUSED', s.hourly_rate_inr)}
                                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                                >
                                  Pause
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'BOOKINGS' && (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <button
                    onClick={handleExportBookingsCsv}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Export Bookings CSV
                  </button>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Booking</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Total / Fee / Owner</th>
                      <th className="px-4 py-3">Razorpay Ref</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs font-bold">{b.booking_code}</span>
                          <div className="text-xs text-slate-500">{b.space_title}</div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {b.customer_name}
                          <div className="text-slate-500">{b.customer_mobile}</div>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">{b.status}</td>
                        <td className="px-4 py-3 text-xs">
                          <strong>₹{b.total_inr}</strong> (Fee ₹{b.platform_fee_inr} / Owner ₹
                          {b.owner_share_inr})
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                          {b.payment_status || 'PENDING'}
                          <br />
                          {b.razorpay_payment_id || b.razorpay_order_id || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}

            {tab === 'PAYOUTS' && (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Owner &amp; KYC</th>
                      <th className="px-4 py-3">Payout UPI/Bank</th>
                      <th className="px-4 py-3">Earned</th>
                      <th className="px-4 py-3">Paid</th>
                      <th className="px-4 py-3">Pending</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payouts.map((p) => (
                      <tr key={p.owner_id}>
                        <td className="px-4 py-3 text-xs">
                          <strong>{p.owner_name}</strong>
                          <div className="text-slate-500">{p.owner_mobile}</div>
                          <span className="inline-block mt-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">
                            KYC: {p.identity_status || 'PENDING'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-700">
                          {p.payout_profile_reference || 'Not submitted'}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">₹{p.earned_inr}</td>
                        <td className="px-4 py-3 text-xs">₹{p.paid_inr}</td>
                        <td className="px-4 py-3 text-xs font-bold text-blue-600">₹{p.pending_inr}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {p.identity_status !== 'VERIFIED' && (
                              <button
                                onClick={() => handleVerifyOwnerKyc(p.owner_id, 'VERIFIED')}
                                className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                              >
                                Verify KYC
                              </button>
                            )}
                            <button
                              disabled={p.pending_inr <= 0}
                              onClick={() => handleSettlePayout(p.owner_id, p.pending_inr)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                            >
                              Settle ₹{p.pending_inr}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'PROMOS' && (
              <div className="space-y-4">
                <form
                  onSubmit={handleCreatePromo}
                  className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <input
                    required
                    placeholder="CODE (e.g. NOIDA25)"
                    value={newPromo.code}
                    onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs uppercase"
                  />
                  <input
                    type="number"
                    placeholder="Discount %"
                    value={newPromo.discountPercent}
                    onChange={(e) => setNewPromo({ ...newPromo, discountPercent: Number(e.target.value) })}
                    className="w-28 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Max ₹"
                    value={newPromo.maxDiscountInr}
                    onChange={(e) => setNewPromo({ ...newPromo, maxDiscountInr: Number(e.target.value) })}
                    className="w-28 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Save Promo
                  </button>
                </form>
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Discount</th>
                        <th className="px-4 py-3">Max Cap</th>
                        <th className="px-4 py-3">Active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {promos.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-mono font-bold text-xs">{p.code}</td>
                          <td className="px-4 py-3 text-xs">{p.discount_percent}%</td>
                          <td className="px-4 py-3 text-xs">₹{p.max_discount_inr}</td>
                          <td className="px-4 py-3 text-xs">{p.is_active ? 'Active' : 'Inactive'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'SUPPORT' && (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">User / Booking</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tickets.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-3 text-xs">
                          <strong>{t.user_name}</strong> ({t.user_mobile})
                          <div className="font-mono text-slate-500">{t.booking_code || 'General'}</div>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">{t.category}</td>
                        <td className="px-4 py-3 text-xs text-slate-700">{t.description}</td>
                        <td className="px-4 py-3 text-xs font-semibold">{t.status}</td>
                        <td className="px-4 py-3">
                          <button
                            disabled={t.status === 'RESOLVED'}
                            onClick={() => handleResolveTicket(t.id)}
                            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                          >
                            Resolve
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'AUDIT' && (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Entity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {new Date(a.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {a.actor_name || 'System'} ({a.actor_role || 'SYSTEM'})
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold">{a.action}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {a.entity_type} • {a.entity_id}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
