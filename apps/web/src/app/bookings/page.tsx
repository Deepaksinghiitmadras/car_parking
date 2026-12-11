'use client';

import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { MapPin, Calendar, Car, Trash2, Plus } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, AuthUser } from '@/lib/api';
import type { VehicleType } from '@parkingspot/shared';

interface SavedVehicle {
  id: string;
  registration_number: string;
  make: string | null;
  model: string | null;
  vehicle_type: VehicleType;
  colour: string | null;
}

interface CustomerBooking {
  id: string;
  booking_code: string;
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
  lat?: number;
  lng?: number;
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

export default function BookingsPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [vehicles, setVehicles] = useState<SavedVehicle[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [supportBookingId, setSupportBookingId] = useState<string | null>(null);
  const [ticketCategory, setTicketCategory] = useState('ACCESS_FAILURE');
  const [ticketDesc, setTicketDesc] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [newVehicle, setNewVehicle] = useState({
    registrationNumber: '',
    make: '',
    model: '',
    vehicleType: 'HATCHBACK' as VehicleType,
    colour: '',
  });
  const [error, setError] = useState('');
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  async function loadBookings() {
    try {
      const [data, veh, tix] = await Promise.all([
        apiFetch<CustomerBooking[]>('/bookings/my'),
        apiFetch<SavedVehicle[]>('/vehicles'),
        apiFetch<SupportTicket[]>('/support/my'),
      ]);
      setBookings(data);
      setVehicles(veh);
      setTickets(tix);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Sign in to view your bookings');
    }
  }

  async function handleAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!newVehicle.registrationNumber.trim()) return;
    await apiFetch('/vehicles', {
      method: 'POST',
      body: JSON.stringify(newVehicle),
    });
    setNewVehicle({ registrationNumber: '', make: '', model: '', vehicleType: 'HATCHBACK', colour: '' });
    loadBookings();
  }

  async function handleDeleteVehicle(id: string) {
    await apiFetch(`/vehicles/${id}`, { method: 'DELETE' });
    loadBookings();
  }

  useEffect(() => {
    if (user) loadBookings();
  }, [user]);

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

  function handleDownloadReceipt(b: CustomerBooking) {
    const text = [
      'PARKING SPOT — BOOKING RECEIPT',
      '================================',
      `Booking ID : ${b.booking_code}`,
      `Status     : ${b.status}`,
      `Space      : ${b.space_title} (Slot ${b.slot_reference})`,
      `Society    : ${b.society_name}, ${b.locality}, ${b.city}`,
      `Vehicle    : ${b.vehicle_registration}`,
      `Window     : ${new Date(b.start_at).toLocaleString()} -> ${new Date(b.end_at).toLocaleString()}`,
      `Total Paid : INR ${b.total_inr}`,
      `QR Pass    : ${b.qr_token || 'N/A'}`,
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
        <h1 className="text-2xl font-bold text-slate-900 mb-6">My Bookings & Digital Passes</h1>

        {!user ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
            Please sign in (top-right) to view your upcoming and past parking reservations.
          </div>
        ) : (
          <div className="space-y-8">
            {/* Saved Vehicles Section */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 mb-3">
                <Car className="h-4 w-4 text-blue-600" /> My Saved Vehicles ({vehicles.length})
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
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                >
                  <option value="HATCHBACK">Hatchback</option>
                  <option value="SEDAN">Sedan</option>
                  <option value="SUV">SUV</option>
                  <option value="TWO_WHEELER">2-Wheeler</option>
                </select>
                <button
                  type="submit"
                  className="flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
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
                        {v.make} {v.model} ({v.vehicle_type})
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

            <div className="space-y-4">
            {error && <p className="text-sm text-red-600">{error}</p>}
            {infoMessage && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                {infoMessage}
              </div>
            )}
            {bookings.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
                No bookings yet. Search for a parking space on the home page!
              </div>
            ) : (
              bookings.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col sm:flex-row justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-700">
                        {b.booking_code}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          b.status === 'CONFIRMED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : b.status === 'CANCELLED' || b.status === 'EXPIRED'
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {b.status}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{b.space_title}</h2>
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
                    {b.access_instructions && b.status === 'CONFIRMED' && (
                      <p className="mt-2 rounded-lg bg-blue-50 p-2.5 text-xs text-blue-800">
                        <strong>Access:</strong> {b.access_instructions}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-end justify-between gap-3 shrink-0">
                    {b.qr_token && b.status === 'CONFIRMED' && (
                      <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
                        <QRCodeSVG value={b.qr_token} size={88} className="mx-auto" />
                        <p className="font-mono text-[11px] font-bold mt-1.5 text-slate-800">{b.qr_token}</p>
                      </div>
                    )}
                    {(b.status === 'CONFIRMED' || b.status === 'HOLD') && (
                      <button
                        onClick={() => handleCancel(b.id)}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        Cancel & Refund
                      </button>
                    )}
                    {(b.status === 'CONFIRMED' || b.status === 'COMPLETED') && (
                      <button
                        onClick={() => setReviewBookingId(b.id)}
                        className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        ★ Rate Space
                      </button>
                    )}
                    <button
                      onClick={() => setSupportBookingId(b.id)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Report Issue
                    </button>
                    {(b.status === 'CONFIRMED' || b.status === 'COMPLETED') && (
                      <button
                        onClick={() => handleDownloadReceipt(b)}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Download Receipt
                      </button>
                    )}
                    {b.status === 'CONFIRMED' && b.lat && b.lng && (
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 text-center"
                      >
                        Directions
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
            </div>

            {tickets.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900 mb-3">
                  My Support Tickets ({tickets.length})
                </h2>
                <div className="space-y-2.5">
                  {tickets.map((t) => (
                    <div key={t.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span>{t.category} {t.booking_code ? `• ${t.booking_code}` : ''}</span>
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
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {supportBookingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSubmitTicket}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Report Booking Issue</h3>
            <select
              value={ticketCategory}
              onChange={(e) => setTicketCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="ACCESS_FAILURE">Gate / Security Access Issue</option>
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
                className="flex-1 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Submit Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {reviewBookingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Rate Your Parking Experience</h3>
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
                className="flex-1 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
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
