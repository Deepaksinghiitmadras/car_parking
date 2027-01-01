'use client';

import React, { useEffect, useState } from 'react';
import { MapPin, Calendar, Car, Trash2, Plus, Coins, Copy, MessageSquare } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, AuthUser, getStoredToken, saveAuth } from '@/lib/api';
import type { VehicleType } from '@parkingspot/shared';

interface CustomerBooking {
  id: string;
  booking_code: string;
  verification_code?: string | null;
  status: string;
  space_title: string;
  slot_reference: string;
  society_name: string;
  locality: string;
  city: string;
  vehicle_registration: string;
  start_at: string;
  end_at: string;
  total_inr: number;
  qr_token: string | null;
  access_instructions: string | null;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
  lat?: number;
  lng?: number;
}

interface SavedVehicle {
  id: string;
  registration_number: string;
  make: string | null;
  model: string | null;
  vehicle_type: VehicleType;
  colour: string | null;
}

interface SupportTicket {
  id: string;
  booking_code: string | null;
  category: string;
  description: string;
  status: string;
  resolution: string | null;
  created_at: string;
}

interface SupportMessage {
  id: string;
  sender_name: string;
  sender_role: string;
  message: string;
  created_at: string;
}

export default function BookingsPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [vehicles, setVehicles] = useState<SavedVehicle[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [threadMessages, setThreadMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');

  const [newVehicle, setNewVehicle] = useState({
    registrationNumber: '',
    make: '',
    model: '',
    vehicleType: 'FOUR_WHEELER' as VehicleType,
    colour: '',
  });
  const [error, setError] = useState('');
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [supportBookingId, setSupportBookingId] = useState<string | null>(null);
  const [ticketCategory, setTicketCategory] = useState('ACCESS_FAILURE');
  const [ticketDesc, setTicketDesc] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [walletData, setWalletData] = useState<{
    coins: number;
    referralCode: string | null;
    referralCount: number;
    transactions: {
      id: string;
      type: 'CREDIT' | 'DEBIT';
      amount_coins: number;
      description: string;
      reference_id: string | null;
      created_at: string;
    }[];
  } | null>(null);

  async function loadBookings() {
    try {
      const [me, data, veh, tix, wal] = await Promise.all([
        apiFetch<AuthUser>('/auth/me'),
        apiFetch<CustomerBooking[]>('/bookings/my'),
        apiFetch<SavedVehicle[]>('/vehicles'),
        apiFetch<SupportTicket[]>('/support/my'),
        apiFetch<{
          coins: number;
          referralCode: string | null;
          referralCount: number;
          transactions: {
            id: string;
            type: 'CREDIT' | 'DEBIT';
            amount_coins: number;
            description: string;
            reference_id: string | null;
            created_at: string;
          }[];
        }>('/auth/wallet').catch(() => null),
      ]);
      setUser(me);
      const tok = getStoredToken();
      if (tok) saveAuth(tok, me);
      setBookings(data);
      setVehicles(veh);
      setTickets(tix);
      if (wal) setWalletData(wal);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Sign in to view your profile & bookings');
    }
  }

  useEffect(() => {
    if (user) {
      loadBookings();
      const timer = setInterval(() => {
        loadBookings();
      }, 6000);
      return () => clearInterval(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function handleProfilePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const scale = img.width > 240 ? 240 / img.width : 1;
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
        const updated = await apiFetch<AuthUser>('/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({ profilePhotoUrl: dataUrl }),
        });
        setUser(updated);
        const tok = getStoredToken();
        if (tok) saveAuth(tok, updated);
        setInfoMessage('Profile picture updated!');
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }

  async function handleAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!newVehicle.registrationNumber.trim()) return;
    await apiFetch('/vehicles', {
      method: 'POST',
      body: JSON.stringify(newVehicle),
    });
    setNewVehicle({ registrationNumber: '', make: '', model: '', vehicleType: 'FOUR_WHEELER', colour: '' });
    loadBookings();
  }

  async function handleDeleteVehicle(id: string) {
    await apiFetch(`/vehicles/${id}`, { method: 'DELETE' });
    loadBookings();
  }

  async function handleCancel(id: string) {
    try {
      const res = await apiFetch<{ refundAmountInr?: number; refundPercent?: number }>(
        `/bookings/${id}/cancel`,
        { method: 'POST' },
      );
      setInfoMessage(
        res.refundAmountInr && res.refundAmountInr > 0
          ? `Booking cancelled. ₹${res.refundAmountInr} (${res.refundPercent}%) refund initiated.`
          : 'Booking cancelled.',
      );
      loadBookings();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Cancel failed');
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewBookingId) return;
    try {
      await apiFetch(`/bookings/${reviewBookingId}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
      setReviewBookingId(null);
      setComment('');
      loadBookings();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save review');
    }
  }

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!ticketDesc.trim()) return;
    await apiFetch('/support', {
      method: 'POST',
      body: JSON.stringify({
        bookingId: supportBookingId || undefined,
        category: ticketCategory,
        description: ticketDesc,
      }),
    });
    setSupportBookingId(null);
    setTicketDesc('');
    loadBookings();
  }

  async function openThread(t: SupportTicket) {
    setActiveTicket(t);
    const msgs = await apiFetch<SupportMessage[]>(`/support/${t.id}/messages`);
    setThreadMessages(msgs);
  }

  async function handleCloseTicket(id: string) {
    await apiFetch(`/support/${id}/close`, { method: 'PATCH' });
    setInfoMessage('Support ticket closed.');
    setActiveTicket(null);
    loadBookings();
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    await apiFetch(`/support/${activeTicket.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message: replyText }),
    });
    setReplyText('');
    openThread(activeTicket);
  }

  function handleDownloadReceipt(b: CustomerBooking) {
    const text = [
      'CITY PARKING INDIA — BOOKING RECEIPT',
      '====================================',
      `Booking ID : ${b.booking_code}`,
      `Entry Code : ${b.verification_code || 'N/A'}`,
      `Status     : ${b.status}`,
      `Space      : ${b.space_title} (Slot ${b.slot_reference})`,
      `Society    : ${b.society_name}, ${b.locality}, ${b.city}`,
      `Vehicle    : ${b.vehicle_registration}`,
      `Window     : ${new Date(b.start_at).toLocaleString()} -> ${new Date(b.end_at).toLocaleString()}`,
      `Total Paid : INR ${b.total_inr}`,
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${b.booking_code}-receipt.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar onAuthChange={setUser} />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-bold text-[#0A2E5C] mb-6">My Profile, Rewards &amp; Bookings</h1>

        {!user ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
            Please sign in (top-right) to view your profile, coins, and parking reservations.
          </div>
        ) : (
          <div className="space-y-8">
            {error && <p className="text-sm text-red-600">{error}</p>}
            {infoMessage && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-[#0A2E5C]">
                {infoMessage}
              </div>
            )}

            {/* Profile & Refer/Rewards Card */}
            <section className="rounded-2xl border border-sky-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <label className="cursor-pointer relative group">
                  {user.profile_photo_url ? (
                    <img
                      src={user.profile_photo_url}
                      alt={user.name}
                      className="h-16 w-16 rounded-full object-cover border-2 border-[#0052A5]"
                    />
                  ) : (
                    <div className="h-16 w-16 rounded-full bg-sky-100 text-[#0052A5] flex items-center justify-center text-xl font-bold border-2 border-sky-200">
                      {user.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <input type="file" accept="image/*" onChange={handleProfilePhotoChange} className="hidden" />
                  <span className="block text-[10px] text-center text-[#0052A5] mt-1 font-semibold">
                    Edit Photo
                  </span>
                </label>
                <div>
                  <h2 className="text-lg font-bold text-[#0A2E5C]">{user.name}</h2>
                  <p className="text-xs text-slate-500">
                    {user.mobile} {user.email ? `• ${user.email}` : ''}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-lime-200 bg-lime-50 px-4 py-3 space-y-1.5 max-w-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#3a7a00]">
                    <Coins className="h-4 w-4" /> Rewards Wallet
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-[#0A2E5C] border border-lime-300">
                    {walletData?.coins ?? user.coins ?? 0} Coins (₹{walletData?.coins ?? user.coins ?? 0})
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">
                  Up to <strong>10 Coins</strong> auto-apply on every booking. Referrals completed: <strong>{walletData?.referralCount ?? 0}</strong> (+50 Coins per friend&apos;s 1st booking).
                </p>
                {user.referral_code && (
                  <div className="flex items-center gap-2 text-xs text-slate-700 pt-0.5">
                    <span>
                      Your Code: <strong className="font-mono text-[#0A2E5C]">{user.referral_code}</strong>
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(user.referral_code || '');
                        setInfoMessage('Referral code copied! Share with friends — you get +50 Coins after their 1st booking.');
                      }}
                      className="text-[#0052A5] hover:underline flex items-center gap-0.5 font-semibold"
                    >
                      <Copy className="h-3 w-3" /> Copy
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Wallet Transaction History */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#0A2E5C]">
                  <Coins className="h-4 w-4 text-[#56B400]" /> Wallet Ledger &amp; Coin History
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  Balance: {walletData?.coins ?? user.coins ?? 0} Coins
                </span>
              </div>
              {walletData?.transactions && walletData.transactions.length > 0 ? (
                <div className="divide-y divide-slate-100 text-xs">
                  {walletData.transactions.map((tx) => (
                    <div key={tx.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-800">{tx.description}</div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(tx.created_at).toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`font-bold ${
                          tx.type === 'CREDIT' ? 'text-[#56B400]' : 'text-red-600'
                        }`}
                      >
                        {tx.type === 'CREDIT' ? '+' : '-'}
                        {tx.amount_coins} Coins
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No wallet transactions yet. Refer friends or book a parking spot to earn and redeem coins!
                </p>
              )}
            </section>

            {/* Saved Vehicles Section */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#0A2E5C] mb-3">
                <Car className="h-4 w-4 text-[#0052A5]" /> My Saved Vehicles ({vehicles.length})
              </h2>
              <form onSubmit={handleAddVehicle} className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
                <input
                  required
                  placeholder="Plate (DL 01 AB 1234)"
                  value={newVehicle.registrationNumber}
                  onChange={(e) => setNewVehicle({ ...newVehicle, registrationNumber: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs uppercase"
                />
                <input
                  placeholder="Make (Maruti)"
                  value={newVehicle.make}
                  onChange={(e) => setNewVehicle({ ...newVehicle, make: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  placeholder="Model (Swift)"
                  value={newVehicle.model}
                  onChange={(e) => setNewVehicle({ ...newVehicle, model: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <select
                  value={newVehicle.vehicleType}
                  onChange={(e) => setNewVehicle({ ...newVehicle, vehicleType: e.target.value as VehicleType })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="FOUR_WHEELER">4-Wheeler (Car/SUV)</option>
                  <option value="TWO_WHEELER">2-Wheeler (Bike/Scooter)</option>
                  <option value="OTHER">Other (Enter in Model)</option>
                </select>
                <button
                  type="submit"
                  className="flex items-center justify-center gap-1 rounded-lg bg-[#0052A5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A2E5C]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Vehicle
                </button>
              </form>
              {vehicles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {vehicles.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                    >
                      <span className="font-mono font-bold text-slate-800">{v.registration_number}</span>
                      <span className="text-slate-500">
                        {v.make} {v.model} ({v.vehicle_type.replace('_', ' ')})
                      </span>
                      <button
                        onClick={() => handleDeleteVehicle(v.id)}
                        className="text-slate-400 hover:text-red-600"
                        title="Remove vehicle"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Bookings List */}
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0A2E5C]">My Bookings ({bookings.length})</h2>
              {bookings.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
                  No bookings yet. Search for a parking space on the home page!
                </div>
              ) : (
                bookings.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-700">
                          {b.booking_code}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            b.status === 'CONFIRMED'
                              ? 'bg-lime-50 text-[#3a7a00]'
                              : b.status === 'CANCELLED' || b.status === 'EXPIRED'
                              ? 'bg-slate-100 text-slate-500'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <h2 className="text-base font-bold text-[#0A2E5C]">{b.space_title}</h2>
                      <p className="flex items-center gap-1 text-xs text-slate-600">
                        <MapPin className="h-3.5 w-3.5" /> {b.society_name}, {b.locality}, {b.city} • Slot{' '}
                        {b.slot_reference}
                      </p>
                      <p className="flex items-center gap-1 text-xs text-slate-600">
                        <Calendar className="h-3.5 w-3.5" /> {new Date(b.start_at).toLocaleString()} →{' '}
                        {new Date(b.end_at).toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-500">
                        Vehicle: <strong>{b.vehicle_registration}</strong> • Paid:{' '}
                        <strong>₹{b.total_inr}</strong>
                      </p>
                      {b.checked_in_at && (
                        <p className="text-xs font-semibold text-emerald-700">
                          Parking Started: {new Date(b.checked_in_at).toLocaleTimeString()}
                          {b.checked_out_at && ` • Completed: ${new Date(b.checked_out_at).toLocaleTimeString()}`}
                        </p>
                      )}
                      {b.access_instructions && b.status === 'CONFIRMED' && (
                        <p className="mt-2 rounded-lg bg-sky-50 p-2.5 text-xs text-[#0A2E5C]">
                          <strong>Access:</strong> {b.access_instructions}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end justify-between gap-2 shrink-0">
                      {b.status === 'CONFIRMED' && b.verification_code && (
                        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-center">
                          <span className="block text-[10px] font-semibold uppercase text-slate-500">
                            Entry Code
                          </span>
                          <span className="font-mono text-lg font-extrabold tracking-widest text-[#0052A5]">
                            {b.verification_code}
                          </span>
                        </div>
                      )}
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {(b.status === 'CONFIRMED' || b.status === 'HOLD') && (
                          <button
                            onClick={() => handleCancel(b.id)}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            Cancel &amp; Refund
                          </button>
                        )}
                        {(b.status === 'CONFIRMED' || b.status === 'COMPLETED') && (
                          <>
                            <button
                              onClick={() => setReviewBookingId(b.id)}
                              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              ★ Rate
                            </button>
                            <button
                              onClick={() => handleDownloadReceipt(b)}
                              className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#0052A5] hover:bg-sky-100"
                            >
                              Receipt
                            </button>
                          </>
                        )}
                        {b.status === 'CONFIRMED' && b.lat && b.lng && (
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg bg-[#56B400] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Live Traffic
                          </a>
                        )}
                        <button
                          onClick={() => setSupportBookingId(b.id)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Help
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {tickets.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-base font-bold text-[#0A2E5C] mb-3">
                  My Support Tickets ({tickets.length})
                </h2>
                <div className="space-y-2.5">
                  {tickets.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs flex justify-between items-start gap-3"
                    >
                      <div>
                        <div className="font-semibold">
                          {t.category} {t.booking_code ? `• ${t.booking_code}` : ''} —{' '}
                          <span className={t.status === 'RESOLVED' ? 'text-emerald-700' : 'text-amber-700'}>
                            {t.status}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700">{t.description}</p>
                        {t.resolution && (
                          <p className="mt-1 text-emerald-700">
                            <strong>Resolution:</strong> {t.resolution}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => openThread(t)}
                          className="flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 font-semibold text-[#0052A5] hover:bg-sky-50"
                        >
                          <MessageSquare className="h-3.5 w-3.5" /> Thread
                        </button>
                        {t.status !== 'RESOLVED' && (
                          <button
                            onClick={() => handleCloseTicket(t.id)}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            Close Ticket
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Support Thread Modal */}
      {activeTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-[#0A2E5C]">
                Support Thread ({activeTicket.status})
              </h3>
              <button onClick={() => setActiveTicket(null)} className="text-xs text-slate-500">
                Close
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2 border-y border-slate-100 py-3">
              {threadMessages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-2.5 text-xs ${
                    m.sender_role === 'ADMIN'
                      ? 'bg-sky-50 border border-sky-100 text-[#0A2E5C]'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  <span className="font-bold">
                    {m.sender_name} ({m.sender_role}):
                  </span>{' '}
                  {m.message}
                </div>
              ))}
            </div>
            {activeTicket.status !== 'RESOLVED' && (
              <div className="space-y-2">
                <form onSubmit={sendReply} className="flex gap-2">
                  <input
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0052A5] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Send
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => handleCloseTicket(activeTicket.id)}
                  className="w-full rounded-lg border border-emerald-200 bg-emerald-50 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  Issue Resolved — Close Ticket
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {supportBookingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSubmitTicket}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-[#0A2E5C]">Report Booking Issue</h3>
            <select
              value={ticketCategory}
              onChange={(e) => setTicketCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="ACCESS_FAILURE">Gate / Entry Code Issue</option>
              <option value="REFUND">Payment / Refund Issue</option>
              <option value="DISPUTE">Space Occupied / Dispute</option>
              <option value="OTHER">Other</option>
            </select>
            <textarea
              required
              placeholder="Describe the issue..."
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              rows={3}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSupportBookingId(null)}
                className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[#0052A5] py-2 text-xs font-semibold text-white"
              >
                Submit Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {reviewBookingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-[#0A2E5C]">Rate Your Parking Experience</h3>
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>
                  {'★'.repeat(r)} ({r}/5)
                </option>
              ))}
            </select>
            <textarea
              placeholder="Share feedback on access, security, or space size..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              rows={3}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReviewBookingId(null)}
                className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[#0052A5] py-2 text-xs font-semibold text-white"
              >
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
