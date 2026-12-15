'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  X,
  Search,
  MessageSquare,
  History,
  PauseCircle,
  Ban,
  Send,
  Trash2,
  Power,
  Megaphone,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, AuthUser, saveAuth } from '@/lib/api';

interface AdminSpace {
  id: string;
  listing_code: string;
  title: string;
  slot_reference: string;
  flat_number: string | null;
  society_name: string;
  address: string;
  locality: string;
  city: string;
  state: string | null;
  pin_code: string;
  space_type: string;
  status: string;
  permission_status: string;
  permission_doc_url: string | null;
  hourly_rate_inr: number;
  estimated_rate_inr: number | null;
  proposed_rate_inr: number | null;
  commission_percent: number;
  admin_remarks: string | null;
  owner_id: string;
  owner_name: string;
  owner_mobile: string;
  owner_contact: string | null;
  guard_name: string | null;
  guard_contact: string | null;
  ev_charging_cost_inr: number | null;
  car_cleaning_cost_inr: number | null;
  supports_monthly: boolean;
  monthly_rate_inr: number | null;
  weekday_schedule: Record<string, string> | null;
  aadhaar_name: string | null;
  kyc_doc_type: string | null;
  kyc_doc_url: string | null;
  kyc_status: string | null;
  photos?: { id: string; storage_url: string; photo_type: string; is_primary: boolean }[];
}

interface AdminBooking {
  id: string;
  booking_code: string;
  listing_code: string;
  space_title: string;
  customer_name: string;
  customer_mobile: string;
  vehicle_registration: string | null;
  verification_code: string | null;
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
  metadata: Record<string, unknown> | null;
  created_at: string;
}

interface AdminPayoutRow {
  space_id: string;
  listing_code: string;
  space_title: string;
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
  user_email: string | null;
  category: string;
  description: string;
  status: string;
  resolution: string | null;
  created_at: string;
}

interface TicketMessage {
  id: string;
  sender_name: string;
  sender_role: string;
  message: string;
  created_at: string;
}

interface AdminPromo {
  id: string;
  code: string;
  discount_percent: number;
  max_discount_inr: number;
  max_uses: number | null;
  used_count: number;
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
  const [newPromo, setNewPromo] = useState({ code: '', discountPercent: 20, maxDiscountInr: 50, maxUses: '' });
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Offer Banner
  const [offerBanner, setOfferBanner] = useState('');
  const [savingBanner, setSavingBanner] = useState(false);

  // Space filters
  const [filters, setFilters] = useState({
    status: 'ALL',
    state: '',
    city: '',
    locality: '',
    pinCode: '',
    q: '',
  });

  // Per-space rate & remarks inputs
  const [rateOverrides, setRateOverrides] = useState<Record<string, number>>({});
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});

  // Space Audit Logs Modal
  const [spaceLogsModal, setSpaceLogsModal] = useState<{ title: string; logs: AuditLog[] } | null>(null);

  // Support Thread Modal
  const [activeTicket, setActiveTicket] = useState<AdminTicket | null>(null);
  const [ticketMessages, setTicketMessages] = useState<TicketMessage[]>([]);
  const [replyText, setReplyText] = useState('');

  // Admin Login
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

  async function loadSpacesOnly(customFilters = filters) {
    const qs = new URLSearchParams();
    if (customFilters.status && customFilters.status !== 'ALL') qs.set('status', customFilters.status);
    if (customFilters.state.trim()) qs.set('state', customFilters.state.trim());
    if (customFilters.city.trim()) qs.set('city', customFilters.city.trim());
    if (customFilters.locality.trim()) qs.set('locality', customFilters.locality.trim());
    if (customFilters.pinCode.trim()) qs.set('pinCode', customFilters.pinCode.trim());
    if (customFilters.q.trim()) qs.set('q', customFilters.q.trim());
    const sp = await apiFetch<AdminSpace[]>(`/admin/spaces?${qs.toString()}`);
    setSpaces(sp);
  }

  async function loadAdmin() {
    try {
      const [st, sp, bk, py, pr, tx, al, ob] = await Promise.all([
        apiFetch<AdminStats>('/admin/stats'),
        apiFetch<AdminSpace[]>('/admin/spaces'),
        apiFetch<AdminBooking[]>('/admin/bookings'),
        apiFetch<AdminPayoutRow[]>('/admin/payouts'),
        apiFetch<AdminPromo[]>('/admin/promos'),
        apiFetch<AdminTicket[]>('/support/admin'),
        apiFetch<AuditLog[]>('/admin/audit-logs'),
        apiFetch<{ banner: string }>('/spaces/offer-banner').catch(() => ({ banner: '' })),
      ]);
      setStats(st);
      setSpaces(sp);
      setBookings(bk);
      setPayouts(py);
      setPromos(pr);
      setTickets(tx);
      setAuditLogs(al);
      setOfferBanner(ob.banner || '');
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'Admin access required');
    }
  }

  useEffect(() => {
    if (user && user.role === 'ADMIN') {
      loadAdmin();
    }
  }, [user]);

  async function handleSaveOfferBanner(e: React.FormEvent) {
    e.preventDefault();
    setSavingBanner(true);
    try {
      await apiFetch('/admin/offer-banner', {
        method: 'PUT',
        body: JSON.stringify({ banner: offerBanner }),
      });
      setMessage('Live Offer Banner updated for all customers!');
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Failed to update offer banner');
    } finally {
      setSavingBanner(false);
    }
  }

  async function handleReview(
    id: string,
    status: 'APPROVED' | 'RATE_PROPOSED' | 'CHANGES_REQUIRED' | 'PAUSED' | 'SUSPENDED' | 'REJECTED',
    defaultRate: number,
  ) {
    const rate = rateOverrides[id] ?? defaultRate;
    const remarks = remarksMap[id]?.trim() || undefined;
    if ((status === 'CHANGES_REQUIRED' || status === 'REJECTED') && !remarks) {
      setMessage('Please enter Admin Remarks explaining what the owner needs to correct.');
      return;
    }
    try {
      await apiFetch(`/admin/spaces/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          permissionStatus: status === 'APPROVED' ? 'VERIFIED' : undefined,
          hourlyRateInr: status === 'RATE_PROPOSED' ? undefined : rate,
          proposedRateInr: status === 'RATE_PROPOSED' ? rate : undefined,
          commissionPercent: 10,
          adminRemarks: remarks,
        }),
      });
      setMessage(
        status === 'RATE_PROPOSED'
          ? `Proposed ₹${rate}/hr to owner for confirmation.`
          : `Space updated to ${status}${status === 'APPROVED' ? ` at ₹${rate}/hr (10% fee)` : ''}.`,
      );
      loadAdmin();
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'Review update failed');
    }
  }

  async function handleViewSpaceLogs(space: AdminSpace) {
    try {
      const logs = await apiFetch<AuditLog[]>(`/admin/spaces/${space.id}/logs`);
      setSpaceLogsModal({ title: `${space.listing_code} · ${space.title}`, logs });
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'Could not fetch listing logs');
    }
  }

  async function handleSettlePayout(ownerId: string, spaceId: string, amountInr: number) {
    if (amountInr <= 0) return;
    await apiFetch('/admin/payouts/settle', {
      method: 'POST',
      body: JSON.stringify({ ownerId, spaceId, amountInr }),
    });
    setMessage(`Settled ₹${amountInr} payout (same-day processed, credits within 3 days)`);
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
      'Vehicle',
      'EntryCode',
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
        b.vehicle_registration || '',
        b.verification_code || '',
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
    a.download = `cityparking-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function openTicketThread(ticket: AdminTicket) {
    setActiveTicket(ticket);
    setReplyText('');
    const msgs = await apiFetch<TicketMessage[]>(`/support/${ticket.id}/messages`);
    setTicketMessages(msgs);
  }

  async function handleSendTicketReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    await apiFetch(`/support/${activeTicket.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message: replyText }),
    });
    setReplyText('');
    const msgs = await apiFetch<TicketMessage[]>(`/support/${activeTicket.id}/messages`);
    setTicketMessages(msgs);
    setMessage('Reply sent & auto-email triggered to customer.');
    loadAdmin();
  }

  async function handleResolveTicket(id: string) {
    await apiFetch(`/support/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify({ resolution: 'Resolved by Admin Operations' }),
    });
    setMessage('Support ticket marked as RESOLVED');
    setActiveTicket(null);
    loadAdmin();
  }

  async function handleCreatePromo(e: React.FormEvent) {
    e.preventDefault();
    if (!newPromo.code.trim()) return;
    await apiFetch('/admin/promos', {
      method: 'POST',
      body: JSON.stringify({
        code: newPromo.code,
        discountPercent: newPromo.discountPercent,
        maxDiscountInr: newPromo.maxDiscountInr,
        maxUses: newPromo.maxUses ? Number(newPromo.maxUses) : undefined,
      }),
    });
    setNewPromo({ code: '', discountPercent: 20, maxDiscountInr: 50, maxUses: '' });
    setMessage('Promo code saved!');
    loadAdmin();
  }

  async function handleTogglePromo(promo: AdminPromo) {
    await apiFetch(`/admin/promos/${promo.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !promo.is_active }),
    });
    setMessage(`Promo ${promo.code} ${!promo.is_active ? 'activated' : 'paused'}.`);
    loadAdmin();
  }

  async function handleDeletePromo(id: string) {
    await apiFetch(`/admin/promos/${id}`, { method: 'DELETE' });
    setMessage('Promo code deleted.');
    loadAdmin();
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar onAuthChange={setUser} />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-bold text-[#0A2E5C]">Admin & Operations Panel</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review listings, propose rates, verify KYC, settle per-listing payouts (10% platform fee), regulate offer banners & promos, and resolve support threads.
        </p>

        {message && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
            {message}
          </div>
        )}

        {!user || user.role !== 'ADMIN' ? (
          <div className="mx-auto mt-8 max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-[#0A2E5C]">Operations Admin Sign In</h2>
            <p className="mt-1 text-xs text-slate-500">
              Restricted portal. Enter your Operations Admin credentials to manage listings and payouts.
            </p>
            <form onSubmit={handleAdminSignIn} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Admin Email or Mobile</label>
                <input
                  value={adminIdentifier}
                  onChange={(e) => setAdminIdentifier(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Admin Passcode</label>
                <input
                  type="password"
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder="Enter admin passcode"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#0052A5] py-2.5 text-sm font-semibold text-white hover:bg-[#0A2E5C]"
              >
                Access Operations Console
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Offer Banner Control */}
            <form
              onSubmit={handleSaveOfferBanner}
              className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                <Megaphone className="h-4 w-4" />
                Live Offer Banner
              </div>
              <input
                value={offerBanner}
                onChange={(e) => setOfferBanner(e.target.value)}
                placeholder="e.g. 🎉 Flat 20% OFF on your first booking with code FIRST20!"
                className="min-w-[260px] flex-1 rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={savingBanner}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {savingBanner ? 'Saving...' : 'Update Banner'}
              </button>
            </form>

            {stats && (
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold uppercase text-slate-500">Gross Booking Value</div>
                  <div className="mt-1 text-2xl font-bold text-[#0A2E5C]">₹{stats.revenue.gross_inr}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold uppercase text-slate-500">Platform Commission (10%)</div>
                  <div className="mt-1 text-2xl font-bold text-emerald-700">₹{stats.revenue.platform_fee_inr}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold uppercase text-slate-500">Total Listings / Bookings</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {spaces.length} / {bookings.length}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-2">
              {(['SPACES', 'BOOKINGS', 'PAYOUTS', 'PROMOS', 'SUPPORT', 'AUDIT'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold ${
                    tab === t
                      ? 'bg-[#0052A5] text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t === 'SPACES'
                    ? `Listing Queue (${spaces.length})`
                    : t === 'BOOKINGS'
                      ? `Bookings & Payments (${bookings.length})`
                      : t === 'PAYOUTS'
                        ? `Per-Listing Payouts (${payouts.length})`
                        : t === 'PROMOS'
                          ? `Promos (${promos.length})`
                          : t === 'SUPPORT'
                            ? `Support (${tickets.length})`
                            : `Audit Logs (${auditLogs.length})`}
                </button>
              ))}
            </div>

            {tab === 'SPACES' && (
              <div className="mt-4 space-y-4">
                {/* Multi-field Filter & Search Bar */}
                <div className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
                  <select
                    value={filters.status}
                    onChange={(e) => {
                      const next = { ...filters, status: e.target.value };
                      setFilters(next);
                      loadSpacesOnly(next);
                    }}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium outline-none"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="SUBMITTED">Submitted (Pending)</option>
                    <option value="RATE_PROPOSED">Rate Proposed</option>
                    <option value="CHANGES_REQUIRED">Changes Required</option>
                    <option value="APPROVED">Live / Approved</option>
                    <option value="PAUSED">On Hold (Paused)</option>
                    <option value="SUSPENDED">Blocked (Suspended)</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                  <input
                    placeholder="State"
                    value={filters.state}
                    onChange={(e) => setFilters({ ...filters, state: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                  />
                  <input
                    placeholder="City"
                    value={filters.city}
                    onChange={(e) => setFilters({ ...filters, city: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                  />
                  <input
                    placeholder="Sector / Locality"
                    value={filters.locality}
                    onChange={(e) => setFilters({ ...filters, locality: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                  />
                  <input
                    placeholder="PIN Code"
                    value={filters.pinCode}
                    onChange={(e) => setFilters({ ...filters, pinCode: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                  />
                  <div className="flex gap-1.5">
                    <input
                      placeholder="Mobile / Car / Code"
                      value={filters.q}
                      onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => loadSpacesOnly()}
                      className="rounded-xl bg-[#0052A5] px-3 py-2 text-white hover:bg-[#0A2E5C]"
                      title="Apply filters"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Listing Cards */}
                <div className="space-y-3">
                  {spaces.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex flex-1 gap-4">
                          <div className="flex flex-col gap-1.5">
                            {s.photos && s.photos.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {s.photos.slice(0, 4).map((p) => (
                                  <a
                                    key={p.id}
                                    href={p.storage_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    title={p.photo_type}
                                  >
                                    <img
                                      src={p.storage_url}
                                      alt={p.photo_type}
                                      className="h-14 w-16 rounded-lg border border-slate-200 object-cover"
                                    />
                                  </a>
                                ))}
                              </div>
                            ) : (
                              <div className="flex h-14 w-16 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-[10px] text-slate-400">
                                No photos
                              </div>
                            )}
                          </div>

                          <div className="min-w-[260px] flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                {s.listing_code}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  s.status === 'APPROVED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : s.status === 'RATE_PROPOSED'
                                      ? 'bg-blue-100 text-blue-800'
                                      : s.status === 'CHANGES_REQUIRED'
                                        ? 'bg-amber-100 text-amber-800'
                                        : s.status === 'SUSPENDED' || s.status === 'REJECTED'
                                          ? 'bg-red-100 text-red-700'
                                          : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {s.status}
                              </span>
                              <span className="text-xs text-slate-400">{s.space_type}</span>
                            </div>

                            <h3 className="mt-1 text-base font-bold text-[#0A2E5C]">{s.title}</h3>
                            <p className="text-xs text-slate-600">
                              {s.society_name} · Slot: <b>{s.slot_reference}</b>
                              {s.flat_number ? ` · Flat: ${s.flat_number}` : ''} · {s.address}, {s.locality}, {s.city}
                              {s.state ? `, ${s.state}` : ''} - {s.pin_code}
                            </p>

                            <div className="mt-2 grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
                              <div>
                                <span className="font-semibold text-slate-800">Owner:</span> {s.owner_name} (
                                {s.owner_contact || s.owner_mobile})
                              </div>
                              <div>
                                <span className="font-semibold text-slate-800">Guard:</span>{' '}
                                {s.guard_name ? `${s.guard_name} (${s.guard_contact || '—'})` : 'Not specified'}
                              </div>
                              <div>
                                <span className="font-semibold text-slate-800">KYC:</span>{' '}
                                {s.aadhaar_name || '—'} ({s.kyc_doc_type || 'N/A'} ·{' '}
                                <span className="font-semibold">{s.kyc_status || 'PENDING'}</span>)
                                {s.kyc_doc_url && (
                                  <a
                                    href={s.kyc_doc_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="ml-1 inline-flex items-center gap-0.5 font-semibold text-blue-600 underline"
                                  >
                                    Doc <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            </div>

                            <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-slate-500">
                              <span>Current Rate: ₹{s.hourly_rate_inr}/hr</span>
                              {s.estimated_rate_inr && <span>Owner Est: ₹{s.estimated_rate_inr}/hr</span>}
                              {s.proposed_rate_inr && (
                                <span className="font-semibold text-blue-700">Proposed: ₹{s.proposed_rate_inr}/hr</span>
                              )}
                              {s.ev_charging_cost_inr ? <span>EV: ₹{s.ev_charging_cost_inr}/hr</span> : null}
                              {s.car_cleaning_cost_inr ? <span>Cleaning: ₹{s.car_cleaning_cost_inr}</span> : null}
                              {s.supports_monthly && s.monthly_rate_inr ? (
                                <span className="font-semibold text-emerald-700">
                                  Monthly: ₹{s.monthly_rate_inr}/mo
                                </span>
                              ) : null}
                              {s.permission_doc_url && (
                                <a
                                  href={s.permission_doc_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 font-semibold text-blue-600 underline"
                                >
                                  <FileText className="h-3 w-3" /> RWA Doc
                                </a>
                              )}
                            </div>

                            {s.admin_remarks && (
                              <div className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                                <b>Last Remark:</b> {s.admin_remarks}
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleViewSpaceLogs(s)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <History className="h-3.5 w-3.5" /> View Logs
                        </button>
                      </div>

                      {/* Review Controls */}
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-600">Rate ₹/hr:</span>
                          <input
                            type="number"
                            min={10}
                            max={500}
                            defaultValue={s.proposed_rate_inr ?? s.estimated_rate_inr ?? s.hourly_rate_inr}
                            onChange={(e) =>
                              setRateOverrides({
                                ...rateOverrides,
                                [s.id]: Number(e.target.value),
                              })
                            }
                            className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold"
                          />
                        </div>
                        <input
                          placeholder="Admin remarks (required for Changes / Reject)"
                          value={remarksMap[s.id] ?? ''}
                          onChange={(e) => setRemarksMap({ ...remarksMap, [s.id]: e.target.value })}
                          className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                        />
                        <button
                          onClick={() => handleReview(s.id, 'RATE_PROPOSED', s.hourly_rate_inr)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0052A5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A2E5C]"
                        >
                          <Send className="h-3.5 w-3.5" /> Propose Rate
                        </button>
                        <button
                          onClick={() => handleReview(s.id, 'APPROVED', s.hourly_rate_inr)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" /> Approve Live
                        </button>
                        <button
                          onClick={() => handleReview(s.id, 'CHANGES_REQUIRED', s.hourly_rate_inr)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          Request Changes
                        </button>
                        <button
                          onClick={() => handleReview(s.id, 'PAUSED', s.hourly_rate_inr)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <PauseCircle className="h-3.5 w-3.5" /> Hold
                        </button>
                        <button
                          onClick={() => handleReview(s.id, 'SUSPENDED', s.hourly_rate_inr)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Ban className="h-3.5 w-3.5" /> Block
                        </button>
                        <button
                          onClick={() => handleReview(s.id, 'REJECTED', s.hourly_rate_inr)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          <X className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                  {spaces.length === 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                      No parking spaces match the current filters.
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'BOOKINGS' && (
              <div className="mt-4">
                <div className="mb-3 flex justify-end">
                  <button
                    onClick={handleExportBookingsCsv}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Export Bookings CSV
                  </button>
                </div>
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Booking</th>
                        <th className="px-4 py-3">Customer / Vehicle</th>
                        <th className="px-4 py-3">Entry Code</th>
                        <th className="px-4 py-3">Breakdown</th>
                        <th className="px-4 py-3">Payment</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bookings.map((b) => (
                        <tr key={b.id}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{b.booking_code}</div>
                            <div className="text-xs text-slate-500">{b.space_title}</div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="font-medium text-slate-800">{b.customer_name}</div>
                            <div className="text-slate-500">{b.customer_mobile}</div>
                            {b.vehicle_registration && (
                              <div className="font-semibold text-slate-700">{b.vehicle_registration}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-bold text-[#0052A5]">
                            {b.verification_code || '—'}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div>Total: ₹{b.total_inr}</div>
                            <div className="text-slate-500">
                              Fee (10%): ₹{b.platform_fee_inr} · Owner: ₹{b.owner_share_inr}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="font-medium">{b.payment_status || 'PENDING'}</div>
                            {b.razorpay_payment_id && (
                              <div className="text-slate-400">{b.razorpay_payment_id}</div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {b.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'PAYOUTS' && (
              <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Listing</th>
                      <th className="px-4 py-3">Owner & KYC</th>
                      <th className="px-4 py-3">Gross</th>
                      <th className="px-4 py-3">10% Fee</th>
                      <th className="px-4 py-3">Owner Share</th>
                      <th className="px-4 py-3">Paid</th>
                      <th className="px-4 py-3">Pending</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payouts.map((p) => (
                      <tr key={p.space_id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#0A2E5C]">{p.space_title}</div>
                          <div className="text-xs text-slate-500">{p.listing_code}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{p.owner_name}</div>
                          <div className="text-xs text-slate-500">
                            {p.owner_mobile} · KYC: {p.identity_status || 'PENDING'}
                          </div>
                          {p.payout_profile_reference && (
                            <div className="text-xs text-slate-400">{p.payout_profile_reference}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">₹{p.gross_inr}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">₹{p.fees_inr}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-emerald-700">₹{p.earned_inr}</td>
                        <td className="px-4 py-3 text-xs">₹{p.paid_inr}</td>
                        <td className="px-4 py-3 text-xs font-bold text-blue-700">₹{p.pending_inr}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {p.identity_status !== 'VERIFIED' && (
                              <button
                                onClick={() => handleVerifyOwnerKyc(p.owner_id, 'VERIFIED')}
                                className="rounded-lg border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                              >
                                Verify KYC
                              </button>
                            )}
                            <button
                              disabled={p.pending_inr <= 0}
                              onClick={() => handleSettlePayout(p.owner_id, p.space_id, p.pending_inr)}
                              className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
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
              <div className="mt-4 space-y-4">
                <form
                  onSubmit={handleCreatePromo}
                  className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Promo Code</label>
                    <input
                      value={newPromo.code}
                      onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value })}
                      placeholder="FIRST100"
                      className="mt-1 block rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Discount %</label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={newPromo.discountPercent}
                      onChange={(e) => setNewPromo({ ...newPromo, discountPercent: Number(e.target.value) })}
                      className="mt-1 block w-24 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Max Cap ₹</label>
                    <input
                      type="number"
                      min={10}
                      max={2000}
                      value={newPromo.maxDiscountInr}
                      onChange={(e) => setNewPromo({ ...newPromo, maxDiscountInr: Number(e.target.value) })}
                      className="mt-1 block w-24 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Max Users Limit (optional)</label>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 100"
                      value={newPromo.maxUses}
                      onChange={(e) => setNewPromo({ ...newPromo, maxUses: e.target.value })}
                      className="mt-1 block w-36 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#0052A5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A2E5C]"
                  >
                    Save Promo
                  </button>
                </form>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Discount</th>
                        <th className="px-4 py-3">Max Cap</th>
                        <th className="px-4 py-3">Usage / Limit</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {promos.map((pr) => (
                        <tr key={pr.id}>
                          <td className="px-4 py-3 font-bold text-[#0A2E5C]">{pr.code}</td>
                          <td className="px-4 py-3">{pr.discount_percent}%</td>
                          <td className="px-4 py-3">₹{pr.max_discount_inr}</td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            {pr.used_count} / {pr.max_uses ?? 'Unlimited'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                pr.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {pr.is_active ? 'ACTIVE' : 'PAUSED / EXPIRED'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleTogglePromo(pr)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <Power className="h-3.5 w-3.5" /> {pr.is_active ? 'Pause' : 'Activate'}
                              </button>
                              <button
                                onClick={() => handleDeletePromo(pr.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'SUPPORT' && (
              <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Category / Booking</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tickets.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-medium text-slate-900">{t.user_name}</div>
                          <div className="text-slate-500">{t.user_mobile}</div>
                          {t.user_email && <div className="text-slate-400">{t.user_email}</div>}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold">{t.category}</div>
                          {t.booking_code && <div className="text-slate-500">{t.booking_code}</div>}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">{t.description}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              t.status === 'RESOLVED'
                                ? 'bg-emerald-100 text-emerald-700'
                                : t.status === 'IN_PROGRESS'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2">
                            <button
                              onClick={() => openTicketThread(t)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0052A5] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0A2E5C]"
                            >
                              <MessageSquare className="h-3.5 w-3.5" /> Thread
                            </button>
                            {t.status !== 'RESOLVED' && (
                              <button
                                onClick={() => handleResolveTicket(t.id)}
                                className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Resolve
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {tickets.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-400">
                          No support tickets submitted yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'AUDIT' && (
              <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Entity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {new Date(l.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-800">
                          {l.actor_name || 'System'} ({l.actor_role || 'SYSTEM'})
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{l.action}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {l.entity_type} · {l.entity_id.slice(0, 8)}...
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>

      {/* Per-Listing Audit Logs Modal */}
      {spaceLogsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0A2E5C]">Audit Logs: {spaceLogsModal.title}</h3>
              <button
                onClick={() => setSpaceLogsModal(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {spaceLogsModal.logs.map((l) => (
                <div key={l.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between font-semibold text-[#0A2E5C]">
                    <span>{l.action}</span>
                    <span className="text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
                  </div>
                  <div className="mt-1 text-slate-600">
                    By: {l.actor_name || 'System'} ({l.actor_role || 'SYSTEM'})
                  </div>
                  {l.metadata && (
                    <pre className="mt-1.5 overflow-x-auto rounded bg-white p-2 text-[10px] text-slate-600">
                      {JSON.stringify(l.metadata, null, 2)}
                    </pre>
                  )}
                </div>
              ))}
              {spaceLogsModal.logs.length === 0 && (
                <p className="py-4 text-center text-xs text-slate-400">No audit logs recorded for this listing yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Support Single-Thread Modal */}
      {activeTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0A2E5C]">
                  {activeTicket.category} · {activeTicket.user_name}
                </h3>
                <p className="text-xs text-slate-500">
                  {activeTicket.user_mobile} {activeTicket.user_email ? `· ${activeTicket.user_email}` : ''}
                </p>
              </div>
              <button
                onClick={() => setActiveTicket(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            <div className="my-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {ticketMessages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-3 text-xs ${
                    m.sender_role === 'ADMIN'
                      ? 'ml-6 border border-blue-200 bg-blue-50 text-blue-950'
                      : 'mr-6 border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>
                      {m.sender_name} ({m.sender_role})
                    </span>
                    <span className="text-[10px] font-normal text-slate-400">
                      {new Date(m.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap">{m.message}</p>
                </div>
              ))}
            </div>

            {activeTicket.status !== 'RESOLVED' ? (
              <form onSubmit={handleSendTicketReply} className="space-y-2 border-t border-slate-100 pt-3">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write reply (triggers automatic email to user via Resend)..."
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-xs outline-none focus:border-blue-500"
                  required
                />
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => handleResolveTicket(activeTicket.id)}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    Mark Resolved
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#0052A5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0A2E5C]"
                  >
                    <Send className="h-3.5 w-3.5" /> Send Reply & Email
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-700">
                Ticket Resolved
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
