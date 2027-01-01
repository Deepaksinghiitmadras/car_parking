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
  Eye,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sparkles,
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
  include_car_cleaning?: boolean;
  include_ev_charging?: boolean;
  coins_used?: number;
  start_at?: string;
  end_at?: string;
  created_at?: string;
}

interface AdminPayoutRequest {
  id: string;
  owner_id: string;
  owner_name: string;
  owner_mobile: string;
  owner_email: string | null;
  aadhaar_name: string | null;
  identity_status: string | null;
  payout_profile_reference: string | null;
  owner_address: string | null;
  amount_inr: number;
  status: string;
  note: string | null;
  created_at: string;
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
  revenue: { gross_inr: string; platform_fee_inr: string; owner_payouts_inr?: string };
  pendingKycCount?: number;
  pendingPayoutRequestsCount?: number;
  carWashBookingsCount?: number;
}

interface CarCleaningPrice {
  id: string;
  city: string;
  locality: string;
  price_inr: number;
  is_active: boolean;
}

export default function AdminPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tab, setTab] = useState<'SPACES' | 'BOOKINGS' | 'PAYOUTS' | 'CAR_WASH' | 'PROMOS' | 'SUPPORT' | 'AUDIT'>('SPACES');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [carCleaningPrices, setCarCleaningPrices] = useState<CarCleaningPrice[]>([]);
  const [newCleanPrice, setNewCleanPrice] = useState({ city: 'Noida', locality: '', priceInr: 150 });
  const [spaces, setSpaces] = useState<AdminSpace[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [payouts, setPayouts] = useState<AdminPayoutRow[]>([]);
  const [payoutRequests, setPayoutRequests] = useState<AdminPayoutRequest[]>([]);
  const [promos, setPromos] = useState<AdminPromo[]>([]);
  const [newPromo, setNewPromo] = useState({ code: '', discountPercent: 20, maxDiscountInr: 50, maxUses: '' });
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Per-tab search & filters
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [bookingCarWashOnly, setBookingCarWashOnly] = useState(false);
  const [payoutSearch, setPayoutSearch] = useState('');
  const [payoutKycFilter, setPayoutKycFilter] = useState('ALL');
  const [promoSearch, setPromoSearch] = useState('');
  const [supportSearch, setSupportSearch] = useState('');
  const [supportStatusFilter, setSupportStatusFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  // Modals
  const [fullDetailSpace, setFullDetailSpace] = useState<AdminSpace | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [detailBooking, setDetailBooking] = useState<AdminBooking | null>(null);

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
      const [st, sp, bk, py, prReq, pr, tx, al, ob, cw] = await Promise.all([
        apiFetch<AdminStats>('/admin/stats'),
        apiFetch<AdminSpace[]>('/admin/spaces'),
        apiFetch<AdminBooking[]>('/admin/bookings'),
        apiFetch<AdminPayoutRow[]>('/admin/payouts'),
        apiFetch<AdminPayoutRequest[]>('/admin/payout-requests').catch(() => []),
        apiFetch<AdminPromo[]>('/admin/promos'),
        apiFetch<AdminTicket[]>('/support/admin'),
        apiFetch<AuditLog[]>('/admin/audit-logs'),
        apiFetch<{ banner: string }>('/spaces/offer-banner').catch(() => ({ banner: '' })),
        apiFetch<CarCleaningPrice[]>('/admin/car-cleaning-pricing').catch(() => []),
      ]);
      setStats(st);
      setSpaces(sp);
      setBookings(bk);
      setPayouts(py);
      setPayoutRequests(prReq);
      setPromos(pr);
      setTickets(tx);
      setAuditLogs(al);
      setOfferBanner(ob.banner || '');
      setCarCleaningPrices(cw);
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

  async function handleProcessPayoutRequest(requestId: string, status: 'PAID' | 'REJECTED') {
    await apiFetch(`/admin/payout-requests/${requestId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setMessage(`Payout request marked ${status}`);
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
              <div className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500">Gross Value</div>
                  <div className="mt-1 text-xl font-bold text-[#0A2E5C]">₹{stats.revenue.gross_inr}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500">Platform Fee</div>
                  <div className="mt-1 text-xl font-bold text-emerald-700">₹{stats.revenue.platform_fee_inr}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500">Owner Earnings</div>
                  <div className="mt-1 text-xl font-bold text-[#0052A5]">₹{stats.revenue.owner_payouts_inr ?? 0}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500">Listings / Bookings</div>
                  <div className="mt-1 text-xl font-bold text-slate-900">
                    {spaces.length} / {bookings.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
                  <div className="text-[11px] font-semibold uppercase text-amber-800">Pending KYC / Payouts</div>
                  <div className="mt-1 text-xl font-bold text-amber-900">
                    {stats.pendingKycCount ?? 0} / {stats.pendingPayoutRequestsCount ?? 0}
                  </div>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                  <div className="text-[11px] font-semibold uppercase text-emerald-800">Car Wash Orders</div>
                  <div className="mt-1 text-xl font-bold text-emerald-700">
                    {stats.carWashBookingsCount ?? 0}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-2">
              {(['SPACES', 'BOOKINGS', 'PAYOUTS', 'CAR_WASH', 'PROMOS', 'SUPPORT', 'AUDIT'] as const).map((t) => (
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
                        : t === 'CAR_WASH'
                          ? `Car Wash Pricing (${carCleaningPrices.length})`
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

                        <div className="flex flex-col gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setFullDetailSpace(s)}
                            className="inline-flex items-center gap-1 rounded-xl bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-semibold text-[#0052A5] hover:bg-sky-100"
                          >
                            <Eye className="h-3.5 w-3.5" /> View Full Details
                          </button>
                          <button
                            type="button"
                            onClick={() => handleViewSpaceLogs(s)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <History className="h-3.5 w-3.5" /> View Logs
                          </button>
                        </div>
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
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={bookingSearch}
                      onChange={(e) => setBookingSearch(e.target.value)}
                      placeholder="Search code, driver, mobile, plate..."
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs w-56"
                    />
                    <select
                      value={bookingStatusFilter}
                      onChange={(e) => setBookingStatusFilter(e.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="CONFIRMED">Confirmed</option>
                      <option value="CHECKED_IN">Checked In</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="HOLD">Hold</option>
                      <option value="EXPIRED">Expired</option>
                      <option value="CANCELLED">Cancelled</option>
                    </select>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer px-2">
                      <input
                        type="checkbox"
                        checked={bookingCarWashOnly}
                        onChange={(e) => setBookingCarWashOnly(e.target.checked)}
                      />
                      Car Wash Requested Only
                    </label>
                  </div>
                  <button
                    onClick={handleExportBookingsCsv}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Export Bookings CSV
                  </button>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Booking</th>
                        <th className="px-4 py-3">Customer / Vehicle</th>
                        <th className="px-4 py-3">Add-ons / Code</th>
                        <th className="px-4 py-3">Breakdown</th>
                        <th className="px-4 py-3">Payment</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bookings
                        .filter((b) =>
                          bookingStatusFilter === 'ALL' ? true : b.status === bookingStatusFilter,
                        )
                        .filter((b) => (bookingCarWashOnly ? Boolean(b.include_car_cleaning) : true))
                        .filter((b) => {
                          if (!bookingSearch.trim()) return true;
                          const q = bookingSearch.trim().toLowerCase();
                          return (
                            b.booking_code.toLowerCase().includes(q) ||
                            b.customer_name.toLowerCase().includes(q) ||
                            b.customer_mobile.toLowerCase().includes(q) ||
                            (b.vehicle_registration || '').toLowerCase().includes(q) ||
                            b.space_title.toLowerCase().includes(q)
                          );
                        })
                        .map((b) => (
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
                            <td className="px-4 py-3 text-xs space-y-1">
                              <div className="font-mono font-bold text-[#0052A5]">
                                {b.verification_code || '—'}
                              </div>
                              {b.include_car_cleaning && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                  <Sparkles className="h-2.5 w-2.5" /> Car Wash
                                </span>
                              )}
                              {b.include_ev_charging && (
                                <span className="ml-1 inline-flex rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                                  ⚡ EV
                                </span>
                              )}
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
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => setDetailBooking(b)}
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-[#0052A5]"
                              >
                                <Eye className="h-3 w-3" /> View
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'PAYOUTS' && (
              <div className="mt-4 space-y-5">
                {/* Owner Payout Requests Queue */}
                <div className="rounded-2xl border border-amber-200 bg-white overflow-hidden">
                  <div className="bg-amber-50 px-4 py-3 border-b border-amber-200 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-amber-900">
                      Owner Payout Requests ({payoutRequests.length})
                    </h3>
                    <span className="text-xs text-amber-800">Full Bank/UPI &amp; KYC details shown below</span>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5">Owner &amp; KYC</th>
                        <th className="px-4 py-2.5">Full Bank / UPI Details</th>
                        <th className="px-4 py-2.5">Amount</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payoutRequests.map((pr) => (
                        <tr key={pr.id}>
                          <td className="px-4 py-3">
                            <div className="font-bold text-[#0A2E5C]">{pr.owner_name}</div>
                            <div className="text-slate-500">{pr.owner_mobile} {pr.owner_email ? `· ${pr.owner_email}` : ''}</div>
                            <div className="text-slate-500">Aadhaar Name: {pr.aadhaar_name || '—'} · KYC: <strong>{pr.identity_status || 'PENDING'}</strong></div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                            {pr.payout_profile_reference || 'No bank/UPI saved'}
                            {pr.owner_address && <div className="font-sans text-slate-400 mt-0.5">{pr.owner_address}</div>}
                          </td>
                          <td className="px-4 py-3 font-bold text-[#0052A5] text-sm">₹{pr.amount_inr}</td>
                          <td className="px-4 py-3 font-semibold">{pr.status}</td>
                          <td className="px-4 py-3">
                            {pr.status === 'PENDING' ? (
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => handleProcessPayoutRequest(pr.id, 'PAID')}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                                >
                                  Mark Paid
                                </button>
                                <button
                                  onClick={() => handleProcessPayoutRequest(pr.id, 'REJECTED')}
                                  className="rounded-lg border border-red-200 px-2.5 py-1 font-semibold text-red-600 hover:bg-red-50"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-400">Processed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {payoutRequests.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-4 py-5 text-center text-slate-400">
                            No payout requests submitted yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Per-Listing Payout Filters */}
                <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                  <input
                    value={payoutSearch}
                    onChange={(e) => setPayoutSearch(e.target.value)}
                    placeholder="Search listing, owner, mobile..."
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs w-60"
                  />
                  <select
                    value={payoutKycFilter}
                    onChange={(e) => setPayoutKycFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  >
                    <option value="ALL">All KYC Statuses</option>
                    <option value="VERIFIED">Verified</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="PENDING">Pending</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Listing</th>
                        <th className="px-4 py-3">Owner, KYC &amp; Bank/UPI</th>
                        <th className="px-4 py-3">Gross</th>
                        <th className="px-4 py-3">10% Fee</th>
                        <th className="px-4 py-3">Owner Share</th>
                        <th className="px-4 py-3">Paid</th>
                        <th className="px-4 py-3">Pending</th>
                        <th className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payouts
                        .filter((p) =>
                          payoutKycFilter === 'ALL'
                            ? true
                            : (p.identity_status || 'PENDING') === payoutKycFilter,
                        )
                        .filter((p) => {
                          if (!payoutSearch.trim()) return true;
                          const q = payoutSearch.trim().toLowerCase();
                          return (
                            p.listing_code.toLowerCase().includes(q) ||
                            p.space_title.toLowerCase().includes(q) ||
                            p.owner_name.toLowerCase().includes(q) ||
                            p.owner_mobile.toLowerCase().includes(q)
                          );
                        })
                        .map((p) => (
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
                                <div className="text-xs font-mono text-slate-500">{p.payout_profile_reference}</div>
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
              </div>
            )}

            {tab === 'CAR_WASH' && (
              <div className="mt-4 space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiFetch('/admin/car-cleaning-pricing', {
                      method: 'POST',
                      body: JSON.stringify(newCleanPrice),
                    });
                    setMessage(`Saved Car Wash price ₹${newCleanPrice.priceInr} for ${newCleanPrice.city}`);
                    loadAdmin();
                  }}
                  className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div>
                    <label className="text-xs font-semibold text-slate-600">City (or DEFAULT)</label>
                    <input
                      required
                      value={newCleanPrice.city}
                      onChange={(e) => setNewCleanPrice({ ...newCleanPrice, city: e.target.value })}
                      placeholder="e.g. Noida, Gurgaon, DEFAULT"
                      className="mt-1 block rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Sector / Locality (optional)</label>
                    <input
                      value={newCleanPrice.locality}
                      onChange={(e) => setNewCleanPrice({ ...newCleanPrice, locality: e.target.value })}
                      placeholder="Leave blank for whole city"
                      className="mt-1 block rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Car Wash Price ₹</label>
                    <input
                      type="number"
                      min={10}
                      required
                      value={newCleanPrice.priceInr}
                      onChange={(e) => setNewCleanPrice({ ...newCleanPrice, priceInr: Number(e.target.value) })}
                      className="mt-1 block w-28 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#0052A5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A2E5C]"
                  >
                    Save Location Price
                  </button>
                </form>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">City</th>
                        <th className="px-4 py-3">Sector / Locality</th>
                        <th className="px-4 py-3">Price</th>
                        <th className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {carCleaningPrices.map((cp) => (
                        <tr key={cp.id}>
                          <td className="px-4 py-3 font-bold text-[#0A2E5C]">{cp.city}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{cp.locality || 'All Localities'}</td>
                          <td className="px-4 py-3 font-bold text-emerald-700">₹{cp.price_inr}</td>
                          <td className="px-4 py-3">
                            {cp.city !== 'DEFAULT' ? (
                              <button
                                onClick={async () => {
                                  await apiFetch(`/admin/car-cleaning-pricing/${cp.id}`, { method: 'DELETE' });
                                  loadAdmin();
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Default Fallback</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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

                <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                  <input
                    value={promoSearch}
                    onChange={(e) => setPromoSearch(e.target.value)}
                    placeholder="Search promo code..."
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs w-56"
                  />
                </div>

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
                      {promos
                        .filter((pr) =>
                          !promoSearch.trim()
                            ? true
                            : pr.code.toLowerCase().includes(promoSearch.trim().toLowerCase()),
                        )
                        .map((pr) => (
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
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                  <input
                    value={supportSearch}
                    onChange={(e) => setSupportSearch(e.target.value)}
                    placeholder="Search user, mobile, email, booking..."
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs w-64"
                  />
                  <select
                    value={supportStatusFilter}
                    onChange={(e) => setSupportStatusFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="OPEN">Open</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="RESOLVED">Resolved</option>
                  </select>
                </div>
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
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
                      {tickets
                        .filter((t) =>
                          supportStatusFilter === 'ALL' ? true : t.status === supportStatusFilter,
                        )
                        .filter((t) => {
                          if (!supportSearch.trim()) return true;
                          const q = supportSearch.trim().toLowerCase();
                          return (
                            t.user_name.toLowerCase().includes(q) ||
                            t.user_mobile.toLowerCase().includes(q) ||
                            (t.user_email || '').toLowerCase().includes(q) ||
                            (t.booking_code || '').toLowerCase().includes(q) ||
                            t.description.toLowerCase().includes(q)
                          );
                        })
                        .map((t) => (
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
              </div>
            )}

            {tab === 'AUDIT' && (
              <div className="mt-4 space-y-3">
                <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                  <input
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Search actor, action, entity..."
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs w-64"
                  />
                </div>
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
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
                      {auditLogs
                        .filter((l) => {
                          if (!auditSearch.trim()) return true;
                          const q = auditSearch.trim().toLowerCase();
                          return (
                            l.action.toLowerCase().includes(q) ||
                            (l.actor_name || '').toLowerCase().includes(q) ||
                            l.entity_type.toLowerCase().includes(q) ||
                            l.entity_id.toLowerCase().includes(q)
                          );
                        })
                        .map((l) => (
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
              </div>
            )}
          </>
        )}
      </main>

      {/* Listing Full Details & Photo Viewer Modal */}
      {fullDetailSpace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-mono text-slate-500">{fullDetailSpace.listing_code}</span>
                <h3 className="text-lg font-bold text-[#0A2E5C]">{fullDetailSpace.title}</h3>
                <p className="text-xs text-slate-500">
                  {fullDetailSpace.society_name} · Slot {fullDetailSpace.slot_reference}
                  {fullDetailSpace.flat_number ? ` · Flat ${fullDetailSpace.flat_number}` : ''}
                </p>
              </div>
              <button
                onClick={() => setFullDetailSpace(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700 bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div><strong>Address:</strong> {fullDetailSpace.address}, {fullDetailSpace.locality}, {fullDetailSpace.city}, {fullDetailSpace.state} - {fullDetailSpace.pin_code}</div>
              <div><strong>Owner:</strong> {fullDetailSpace.owner_name} ({fullDetailSpace.owner_contact || fullDetailSpace.owner_mobile})</div>
              <div><strong>Guard:</strong> {fullDetailSpace.guard_name || '—'} ({fullDetailSpace.guard_contact || '—'})</div>
              <div><strong>KYC:</strong> {fullDetailSpace.aadhaar_name || '—'} ({fullDetailSpace.kyc_doc_type || 'N/A'} · {fullDetailSpace.kyc_status || 'PENDING'})</div>
              <div><strong>Rates:</strong> Current ₹{fullDetailSpace.hourly_rate_inr}/hr · Est ₹{fullDetailSpace.estimated_rate_inr ?? '—'} · Proposed ₹{fullDetailSpace.proposed_rate_inr ?? '—'}</div>
              <div><strong>Monthly Pass:</strong> {fullDetailSpace.supports_monthly ? `Yes (₹${fullDetailSpace.monthly_rate_inr}/mo)` : 'No'}</div>
              {fullDetailSpace.kyc_doc_url && (
                <div>
                  <strong>KYC Document:</strong>{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setZoomLevel(1);
                      setZoomImageUrl(fullDetailSpace.kyc_doc_url);
                    }}
                    className="text-[#0052A5] underline font-semibold mr-2"
                  >
                    Preview Fullscreen
                  </button>
                  <a href={fullDetailSpace.kyc_doc_url} target="_blank" rel="noreferrer" className="text-[#0052A5] underline">
                    New Tab
                  </a>
                </div>
              )}
              {fullDetailSpace.permission_doc_url && (
                <div>
                  <strong>RWA Document:</strong>{' '}
                  <a href={fullDetailSpace.permission_doc_url} target="_blank" rel="noreferrer" className="text-[#0052A5] underline">
                    Open Document
                  </a>
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-600 mb-2">
                Submitted Photos ({fullDetailSpace.photos?.length || 0}) — Click any image to Zoom / Fullscreen
              </h4>
              {fullDetailSpace.photos && fullDetailSpace.photos.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {fullDetailSpace.photos.map((p) => (
                    <div key={p.id} className="space-y-1">
                      <img
                        src={p.storage_url}
                        alt={p.photo_type}
                        onClick={() => {
                          setZoomLevel(1);
                          setZoomImageUrl(p.storage_url);
                        }}
                        className="h-32 w-full cursor-zoom-in rounded-xl border border-slate-200 object-cover hover:opacity-90"
                      />
                      <span className="block text-[10px] font-semibold text-center text-slate-500">
                        {p.photo_type}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No photos uploaded.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen / Zoom Image Lightbox */}
      {zoomImageUrl && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950/90 p-4">
          <div className="flex items-center justify-between text-white pb-3 border-b border-white/10">
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(0.5, z - 0.25))}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20"
              >
                <ZoomOut className="h-4 w-4" /> Zoom Out
              </button>
              <span className="font-mono px-2">{Math.round(zoomLevel * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(3, z + 0.25))}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20"
              >
                <ZoomIn className="h-4 w-4" /> Zoom In
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(1)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20"
              >
                <Maximize2 className="h-4 w-4" /> Reset
              </button>
              <a
                href={zoomImageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0052A5] px-3 py-1.5 hover:bg-blue-700"
              >
                <ExternalLink className="h-4 w-4" /> Open in New Tab
              </a>
            </div>
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
            >
              Close
            </button>
          </div>
          <div className="flex-1 overflow-auto flex items-center justify-center p-4">
            <img
              src={zoomImageUrl}
              alt="Full review"
              style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'center center' }}
              className="max-h-full max-w-full rounded-lg transition-transform duration-150"
            />
          </div>
        </div>
      )}

      {/* Booking Forensic Detail Modal */}
      {detailBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-2.5 text-xs text-slate-700">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-[#0A2E5C]">
                Booking {detailBooking.booking_code}
              </h3>
              <button onClick={() => setDetailBooking(null)} className="font-semibold text-slate-500">
                Close
              </button>
            </div>
            <p><strong>Space:</strong> {detailBooking.space_title} ({detailBooking.listing_code})</p>
            <p><strong>Customer:</strong> {detailBooking.customer_name} ({detailBooking.customer_mobile})</p>
            <p><strong>Vehicle:</strong> {detailBooking.vehicle_registration || '—'}</p>
            <p><strong>Entry Code:</strong> <span className="font-mono font-bold">{detailBooking.verification_code || '—'}</span></p>
            <p><strong>Status:</strong> {detailBooking.status} · <strong>Payment:</strong> {detailBooking.payment_status || 'PENDING'}</p>
            {detailBooking.razorpay_order_id && <p><strong>Order ID:</strong> <code>{detailBooking.razorpay_order_id}</code></p>}
            {detailBooking.razorpay_payment_id && <p><strong>Payment ID:</strong> <code>{detailBooking.razorpay_payment_id}</code></p>}
            <p><strong>Add-ons:</strong> {detailBooking.include_ev_charging ? '⚡ EV Charging ' : ''}{detailBooking.include_car_cleaning ? '🧼 Car Wash ' : ''}{!detailBooking.include_ev_charging && !detailBooking.include_car_cleaning ? 'None' : ''}</p>
            <p><strong>Financials:</strong> Total ₹{detailBooking.total_inr} · Platform Fee ₹{detailBooking.platform_fee_inr} · Owner Share ₹{detailBooking.owner_share_inr}</p>
            {detailBooking.coins_used ? <p><strong>Wallet Coins Used:</strong> {detailBooking.coins_used}</p> : null}
          </div>
        </div>
      )}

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
