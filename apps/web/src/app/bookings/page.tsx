'use client';

import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { MapPin, Calendar } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, AuthUser } from '@/lib/api';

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
}

export default function BookingsPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [error, setError] = useState('');

  async function loadBookings() {
    try {
      const data = await apiFetch<CustomerBooking[]>('/bookings/my');
      setBookings(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Sign in to view your bookings');
    }
  }

  useEffect(() => {
    if (user) loadBookings();
  }, [user]);

  async function handleCancel(id: string) {
    try {
      await apiFetch(`/bookings/${id}/cancel`, { method: 'POST' });
      loadBookings();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Cancel failed');
    }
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
          <div className="space-y-4">
            {error && <p className="text-sm text-red-600">{error}</p>}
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
                        Cancel Booking
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
