'use client';

import React, { useEffect, useState } from 'react';
import { Plus, CalendarPlus, Ban } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, AuthUser } from '@/lib/api';

interface OwnerSpace {
  id: string;
  listing_code: string;
  title: string;
  slot_reference: string;
  society_name: string;
  locality: string;
  city: string;
  status: string;
  permission_status: string;
  hourly_rate_inr: number;
}

interface OwnerBooking {
  id: string;
  booking_code: string;
  space_title: string;
  customer_name: string;
  vehicle_registration: string;
  start_at: string;
  end_at: string;
  status: string;
  owner_share_inr: number;
}

export default function OwnerPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [spaces, setSpaces] = useState<OwnerSpace[]>([]);
  const [bookings, setBookings] = useState<OwnerBooking[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    societyName: '',
    address: '',
    locality: 'Sector 62',
    city: 'Noida',
    pinCode: '201309',
    lat: 28.6279,
    lng: 77.3649,
    title: '',
    slotReference: '',
    parkingType: 'BASEMENT',
    dimensions: '15ft x 8ft',
    accessInstructions: '',
  });

  async function loadOwnerData() {
    try {
      const [s, b] = await Promise.all([
        apiFetch<OwnerSpace[]>('/spaces/owner/my-spaces'),
        apiFetch<OwnerBooking[]>('/bookings/owner'),
      ]);
      setSpaces(s);
      setBookings(b);
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'Unable to load owner data');
    }
  }

  useEffect(() => {
    if (user && (user.role === 'OWNER' || user.role === 'ADMIN')) {
      loadOwnerData();
    }
  }, [user]);

  async function handleCreateSpace(e: React.FormEvent) {
    e.preventDefault();
    setMessage('');
    try {
      await apiFetch('/spaces', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          supportedVehicles: ['HATCHBACK', 'SEDAN', 'SUV'],
          facilities: ['CCTV', 'SECURITY_DESK'],
          submitForReview: true,
        }),
      });
      setShowAddForm(false);
      setMessage('Space submitted for Admin approval!');
      loadOwnerData();
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Failed to create space');
    }
  }

  async function quickAddAvailability(spaceId: string) {
    const start = new Date();
    const end = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await apiFetch(`/spaces/${spaceId}/availability`, {
      method: 'POST',
      body: JSON.stringify({ startAt: start.toISOString(), endAt: end.toISOString() }),
    });
    setMessage('Added 7-day availability window.');
  }

  async function quickBlockOut(spaceId: string) {
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
    await apiFetch(`/spaces/${spaceId}/block-out`, {
      method: 'POST',
      body: JSON.stringify({
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        reason: 'Personal family visit',
      }),
    });
    setMessage('Blocked 4 hours tomorrow for personal use.');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar onAuthChange={setUser} />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Owner Portal</h1>
            <p className="text-sm text-slate-600">
              List verified society parking spaces, manage availability windows, and track earnings.
            </p>
          </div>
          {user && (user.role === 'OWNER' || user.role === 'ADMIN') && (
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Add Parking Space
            </button>
          )}
        </div>

        {!user || (user.role !== 'OWNER' && user.role !== 'ADMIN') ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
            Sign in using the <strong>Space Owner</strong> demo account (top-right Sign In) to access Owner tools.
          </div>
        ) : (
          <div className="space-y-8">
            {message && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-800">
                {message}
              </div>
            )}

            {showAddForm && (
              <form
                onSubmit={handleCreateSpace}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <h2 className="sm:col-span-2 text-lg font-bold text-slate-900">
                  Submit New Parking Space for Admin Review
                </h2>
                <input
                  required
                  placeholder="Listing Title (e.g. Covered Basement Bay B1-22)"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Slot Reference (e.g. B1-22)"
                  value={form.slotReference}
                  onChange={(e) => setForm({ ...form, slotReference: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Society / Apartment Name"
                  value={form.societyName}
                  onChange={(e) => setForm({ ...form, societyName: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Full Address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Locality"
                  value={form.locality}
                  onChange={(e) => setForm({ ...form, locality: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={form.parkingType}
                  onChange={(e) => setForm({ ...form, parkingType: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="BASEMENT">Basement</option>
                  <option value="COVERED">Covered</option>
                  <option value="STILT">Stilt</option>
                  <option value="OPEN">Open</option>
                </select>
                <textarea
                  placeholder="Access instructions for confirmed drivers"
                  value={form.accessInstructions}
                  onChange={(e) => setForm({ ...form, accessInstructions: e.target.value })}
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="sm:col-span-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Submit for Approval
                  </button>
                </div>
              </form>
            )}

            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-3">My Parking Spaces ({spaces.length})</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {spaces.map((s) => (
                  <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-mono text-xs text-slate-500">{s.listing_code}</span>
                        <h3 className="font-bold text-slate-900">{s.title}</h3>
                        <p className="text-xs text-slate-600">
                          {s.society_name}, {s.locality} • Slot {s.slot_reference}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {s.status}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      Admin Rate: <strong>₹{s.hourly_rate_inr}/hr</strong> • Permission:{' '}
                      <strong>{s.permission_status}</strong>
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        onClick={() => quickAddAvailability(s.id)}
                        className="flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" /> +7d Availability
                      </button>
                      <button
                        onClick={() => quickBlockOut(s.id)}
                        className="flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                      >
                        <Ban className="h-3.5 w-3.5" /> Block 4h Tomorrow
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-3">
                Reservations & Earnings ({bookings.length})
              </h2>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Booking</th>
                      <th className="px-4 py-3">Space</th>
                      <th className="px-4 py-3">Driver / Vehicle</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Your Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-3 font-mono text-xs">{b.booking_code}</td>
                        <td className="px-4 py-3">{b.space_title}</td>
                        <td className="px-4 py-3 text-xs">
                          {b.customer_name} ({b.vehicle_registration})
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">{b.status}</td>
                        <td className="px-4 py-3 font-bold text-emerald-700">₹{b.owner_share_inr}</td>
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
