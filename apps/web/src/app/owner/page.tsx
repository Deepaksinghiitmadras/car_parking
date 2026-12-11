'use client';

import React, { useEffect, useState } from 'react';
import { Plus, ImagePlus, LocateFixed } from 'lucide-react';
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
  const [payoutSummary, setPayoutSummary] = useState<{
    grossInr: number;
    feesInr: number;
    totalEarnedInr: number;
    paidInr: number;
    pendingInr: number;
  } | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [managingSpace, setManagingSpace] = useState<OwnerSpace | null>(null);
  const [availStart, setAvailStart] = useState(() => new Date().toISOString().slice(0, 16));
  const [availEnd, setAvailEnd] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16));
  const [blockReason, setBlockReason] = useState('Personal use');
  const [photoUrl, setPhotoUrl] = useState('');
  const [showKyc, setShowKyc] = useState(false);
  const [kycAddress, setKycAddress] = useState('');
  const [kycAccountHolder, setKycAccountHolder] = useState('');
  const [kycAccountNo, setKycAccountNo] = useState('');
  const [kycIfsc, setKycIfsc] = useState('');
  const [kycUpi, setKycUpi] = useState('');
  const [kycStatus, setKycStatus] = useState('PENDING');
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    societyName: '',
    address: '',
    locality: '',
    city: 'Noida',
    pinCode: '',
    lat: 28.6279,
    lng: 77.3649,
    title: '',
    slotReference: '',
    parkingType: 'BASEMENT',
    dimensions: '15ft x 8ft',
    accessInstructions: '',
    permissionDocUrl: '',
    availableFrom: new Date().toISOString().slice(0, 16),
    availableUntil: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 16),
    photos: [] as {
      storageUrl: string;
      photoType: 'BAY' | 'ENTRY' | 'EXIT' | 'SURROUNDINGS';
      isPrimary?: boolean;
    }[],
    supportedVehicles: ['HATCHBACK', 'SEDAN', 'SUV'] as string[],
    facilities: ['CCTV', 'SECURITY_DESK'] as string[],
  });

  async function loadOwnerData() {
    try {
      const [s, b, p, prof] = await Promise.all([
        apiFetch<OwnerSpace[]>('/spaces/owner/my-spaces'),
        apiFetch<OwnerBooking[]>('/bookings/owner'),
        apiFetch<{
          grossInr: number;
          feesInr: number;
          totalEarnedInr: number;
          paidInr: number;
          pendingInr: number;
        }>('/bookings/owner/payouts'),
        apiFetch<{ address?: string; payout_profile_reference?: string; identity_status?: string }>(
          '/auth/owner-profile',
        ),
      ]);
      setSpaces(s);
      setBookings(b);
      setPayoutSummary(p);
      if (prof) {
        setKycAddress(prof.address || '');
        const rawRef = prof.payout_profile_reference || '';
        setKycStatus(prof.identity_status || 'PENDING');
        if (rawRef.includes('|')) {
          const [holder, acc, ifsc, upi] = rawRef.split('|');
          setKycAccountHolder(holder || '');
          setKycAccountNo(acc || '');
          setKycIfsc(ifsc || '');
          setKycUpi(upi || '');
        } else {
          setKycUpi(rawRef);
        }
      }
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'Unable to load owner data');
    }
  }

  useEffect(() => {
    if (user && (user.role === 'OWNER' || user.role === 'ADMIN')) {
      loadOwnerData();
    }
  }, [user]);

  async function uploadSingleFile(file: File): Promise<string> {
    const res = await apiFetch<{
      configured: boolean;
      uploadUrl: string | null;
      publicUrl: string | null;
    }>('/spaces/upload-url', {
      method: 'POST',
      body: JSON.stringify({ filename: file.name, contentType: file.type || 'image/jpeg' }),
    });

    if (res.configured && res.uploadUrl && res.publicUrl) {
      await fetch(res.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: file,
      });
      return res.publicUrl;
    }
    return compressImageToDataUrl(file);
  }

  async function handleFormPhotoUpload(
    photoType: 'BAY' | 'ENTRY' | 'EXIT' | 'SURROUNDINGS',
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadSingleFile(file);
      setForm((prev) => {
        const filtered = prev.photos.filter((p) => p.photoType !== photoType);
        return {
          ...prev,
          photos: [
            ...filtered,
            { storageUrl: url, photoType, isPrimary: photoType === 'BAY' },
          ],
        };
      });
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Photo upload failed');
    }
  }

  function handleDetectOwnerLocation() {
    if (!navigator.geolocation) {
      setMessage('Geolocation is not supported by your browser.');
      return;
    }
    setMessage('Detecting your current location & address...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        let address = '';
        let locality = '';
        let city = '';
        let pinCode = '';
        try {
          const rev = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
          );
          if (rev.ok) {
            const data = (await rev.json()) as {
              display_name?: string;
              address?: {
                suburb?: string;
                neighbourhood?: string;
                city?: string;
                town?: string;
                state_district?: string;
                postcode?: string;
              };
            };
            address = data.display_name || '';
            locality =
              data.address?.suburb ||
              data.address?.neighbourhood ||
              data.address?.town ||
              '';
            city = data.address?.city || data.address?.state_district || '';
            pinCode = data.address?.postcode || '';
          }
        } catch {
          // keep lat/lng even if reverse geocode fails
        }
        setForm((prev) => ({
          ...prev,
          lat,
          lng,
          address: address || prev.address,
          locality: locality || prev.locality,
          city: city || prev.city,
          pinCode: pinCode || prev.pinCode,
        }));
        setMessage('Location & address auto-filled! Please verify and complete bay details.');
      },
      () => {
        setMessage('Location permission denied. Please enter your address manually.');
      },
    );
  }

  async function handleSaveKyc(e: React.FormEvent) {
    e.preventDefault();
    const payoutRef = `${kycAccountHolder.trim()}|${kycAccountNo.trim()}|${kycIfsc.trim().toUpperCase()}|${kycUpi.trim()}`;
    await apiFetch('/auth/owner-profile', {
      method: 'PUT',
      body: JSON.stringify({
        address: kycAddress,
        payoutProfileReference: payoutRef,
      }),
    });
    setKycStatus('SUBMITTED');
    setShowKyc(false);
    setMessage('Bank account & UPI payout details saved for weekly settlement!');
  }

  async function handleCreateSpace(e: React.FormEvent) {
    e.preventDefault();
    setMessage('');
    try {
      await apiFetch('/spaces', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          availableFrom: new Date(form.availableFrom).toISOString(),
          availableUntil: new Date(form.availableUntil).toISOString(),
          submitForReview: true,
        }),
      });
      setShowAddForm(false);
      setMessage('Space & availability submitted for Admin approval!');
      loadOwnerData();
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Failed to create space');
    }
  }

  async function handleCustomAvailability(e: React.FormEvent) {
    e.preventDefault();
    if (!managingSpace) return;
    await apiFetch(`/spaces/${managingSpace.id}/availability`, {
      method: 'POST',
      body: JSON.stringify({
        startAt: new Date(availStart).toISOString(),
        endAt: new Date(availEnd).toISOString(),
      }),
    });
    setMessage('Custom availability window added.');
    setManagingSpace(null);
  }

  async function handleCustomBlockOut() {
    if (!managingSpace) return;
    await apiFetch(`/spaces/${managingSpace.id}/block-out`, {
      method: 'POST',
      body: JSON.stringify({
        startAt: new Date(availStart).toISOString(),
        endAt: new Date(availEnd).toISOString(),
        reason: blockReason,
      }),
    });
    setMessage('Personal block-out period saved.');
    setManagingSpace(null);
  }

  async function handleAddPhoto(e: React.FormEvent) {
    e.preventDefault();
    if (!managingSpace || !photoUrl.trim()) return;
    await apiFetch(`/spaces/${managingSpace.id}/photos`, {
      method: 'POST',
      body: JSON.stringify({
        storageUrl: photoUrl.trim(),
        photoType: 'BAY',
        isPrimary: true,
      }),
    });
    setPhotoUrl('');
    setMessage('Primary parking photo added!');
    setManagingSpace(null);
  }

  function compressImageToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const maxW = 800;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas unavailable'));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.75));
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !managingSpace) return;
    try {
      const res = await apiFetch<{
        configured: boolean;
        uploadUrl: string | null;
        publicUrl: string | null;
      }>('/spaces/upload-url', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, contentType: file.type || 'image/jpeg' }),
      });

      let finalUrl: string;
      if (res.configured && res.uploadUrl && res.publicUrl) {
        await fetch(res.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type || 'image/jpeg' },
          body: file,
        });
        finalUrl = res.publicUrl;
      } else {
        finalUrl = await compressImageToDataUrl(file);
      }

      await apiFetch(`/spaces/${managingSpace.id}/photos`, {
        method: 'POST',
        body: JSON.stringify({ storageUrl: finalUrl, photoType: 'BAY', isPrimary: true }),
      });
      setMessage(
        res.configured
          ? 'Photo uploaded to Cloudflare R2 and saved!'
          : 'Photo compressed and saved to space!',
      );
      setManagingSpace(null);
      loadOwnerData();
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Upload failed');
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

  async function handleTogglePause(space: OwnerSpace) {
    const pause = space.status === 'APPROVED';
    await apiFetch(`/spaces/${space.id}/pause`, {
      method: 'PATCH',
      body: JSON.stringify({ pause }),
    });
    setMessage(pause ? 'Listing paused.' : 'Listing resumed & live!');
    loadOwnerData();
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
            <div className="flex gap-2">
              <button
                onClick={() => setShowKyc(!showKyc)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Payout & KYC ({kycStatus})
              </button>
              <button
                onClick={() => setShowAddForm(!showAddForm)}
                className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Add Parking Space
              </button>
            </div>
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

            {payoutSummary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Gross Bookings</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">₹{payoutSummary.grossInr}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Net Earned</p>
                  <p className="mt-1 text-xl font-bold text-emerald-700">₹{payoutSummary.totalEarnedInr}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Settled / Paid</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">₹{payoutSummary.paidInr}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Pending Payout</p>
                  <p className="mt-1 text-xl font-bold text-blue-600">₹{payoutSummary.pendingInr}</p>
                </div>
              </div>
            )}

            {!kycAccountNo && !kycUpi && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span>
                  <strong>Add your Bank Account or UPI ID</strong> to receive weekly payouts (80% owner share, settled after booking completion).
                </span>
                <button
                  onClick={() => setShowKyc(true)}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                >
                  Add Bank / UPI Details
                </button>
              </div>
            )}

            {showKyc && (
              <form
                onSubmit={handleSaveKyc}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900">Owner Bank Account &amp; UPI Payout Details</h2>
                  <p className="text-xs text-slate-500">
                    Payments from drivers are collected by Parking Spot via Razorpay and settled to your verified bank/UPI account weekly.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Account Holder Full Name"
                    value={kycAccountHolder}
                    onChange={(e) => setKycAccountHolder(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="UPI ID (e.g. rajesh@okicici)"
                    value={kycUpi}
                    onChange={(e) => setKycUpi(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Bank Account Number"
                    value={kycAccountNo}
                    onChange={(e) => setKycAccountNo(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="IFSC Code (e.g. HDFC0001234)"
                    value={kycIfsc}
                    onChange={(e) => setKycIfsc(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                  />
                  <input
                    required
                    placeholder="Residential / Society Address"
                    value={kycAddress}
                    onChange={(e) => setKycAddress(e.target.value)}
                    className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowKyc(false)}
                    className="rounded-lg border border-slate-300 px-4 py-1.5 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Save Bank &amp; Payout Profile
                  </button>
                </div>
              </form>
            )}

            {showAddForm && (
              <form
                onSubmit={handleCreateSpace}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    Submit New Parking Space for Admin Review
                  </h2>
                  <button
                    type="button"
                    onClick={handleDetectOwnerLocation}
                    className="flex items-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <LocateFixed className="h-4 w-4" /> Detect My Location &amp; Auto-Fill Address
                  </button>
                </div>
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
                  placeholder="Locality (e.g. Sector 62)"
                  value={form.locality}
                  onChange={(e) => setForm({ ...form, locality: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="City"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="PIN Code"
                    value={form.pinCode}
                    onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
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
                <div className="flex gap-2 items-center">
                  <input
                    placeholder="Dimensions (e.g. 15ft x 8ft)"
                    value={form.dimensions}
                    onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleDetectOwnerLocation}
                    className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 shrink-0"
                  >
                    <LocateFixed className="h-3.5 w-3.5" /> GPS ({form.lat.toFixed(2)}, {form.lng.toFixed(2)})
                  </button>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Available From
                    </label>
                    <input
                      type="datetime-local"
                      value={form.availableFrom}
                      onChange={(e) => setForm({ ...form, availableFrom: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Available Until (Expiry)
                    </label>
                    <input
                      type="datetime-local"
                      value={form.availableUntil}
                      onChange={(e) => setForm({ ...form, availableUntil: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800">
                      Upload 3–4 Photos (Bay, Entry Gate, Exit Route, Surroundings)
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Clear multi-angle photos speed up Admin approval and help earn a higher hourly rate.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        { type: 'BAY', label: '1. Parking Bay (Primary)' },
                        { type: 'ENTRY', label: '2. Entry Gate / Ramp' },
                        { type: 'EXIT', label: '3. Exit Route' },
                        { type: 'SURROUNDINGS', label: '4. Surroundings (Optional)' },
                      ] as const
                    ).map((slot) => {
                      const existing = form.photos.find((p) => p.photoType === slot.type);
                      return (
                        <div key={slot.type} className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5">
                          <span className="block text-[11px] font-semibold text-slate-700">
                            {slot.label}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleFormPhotoUpload(slot.type, e)}
                            className="block w-full text-[11px] text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-blue-50 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-blue-700"
                          />
                          {existing && (
                            <img
                              src={existing.storageUrl}
                              alt={slot.label}
                              className="h-20 w-full rounded-md object-cover border border-slate-100"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2 flex flex-wrap gap-3 text-xs">
                  <span className="font-semibold text-slate-700">Vehicles:</span>
                  {['HATCHBACK', 'SEDAN', 'SUV', 'TWO_WHEELER'].map((v) => (
                    <label key={v} className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.supportedVehicles.includes(v)}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            supportedVehicles: e.target.checked
                              ? [...form.supportedVehicles, v]
                              : form.supportedVehicles.filter((x) => x !== v),
                          })
                        }
                      />
                      {v}
                    </label>
                  ))}
                  <span className="font-semibold text-slate-700 ml-2">Facilities:</span>
                  {['CCTV', 'COVERED', 'EV_CHARGING', 'SECURITY_DESK'].map((f) => (
                    <label key={f} className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.facilities.includes(f)}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            facilities: e.target.checked
                              ? [...form.facilities, f]
                              : form.facilities.filter((x) => x !== f),
                          })
                        }
                      />
                      {f.replace('_', ' ')}
                    </label>
                  ))}
                </div>
                <input
                  placeholder="RWA / Society Permission Document URL (optional)"
                  value={form.permissionDocUrl}
                  onChange={(e) => setForm({ ...form, permissionDocUrl: e.target.value })}
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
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
                        onClick={() => setManagingSpace(s)}
                        className="flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <ImagePlus className="h-3.5 w-3.5" /> Manage Availability &amp; Photos
                      </button>
                      {(s.status === 'APPROVED' || s.status === 'PAUSED') && (
                        <button
                          onClick={() => handleTogglePause(s)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {s.status === 'APPROVED' ? 'Pause Listing' : 'Resume Listing'}
                        </button>
                      )}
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

      {managingSpace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{managingSpace.title}</h3>
                <p className="text-xs text-slate-500">Custom Availability, Block-Outs & Photos</p>
              </div>
              <button onClick={() => setManagingSpace(null)} className="text-xs text-slate-500">
                Close
              </button>
            </div>

            <form onSubmit={handleCustomAvailability} className="space-y-3 border-b border-slate-200 pb-4">
              <h4 className="text-xs font-bold uppercase text-slate-600">Time Window / Block-Out</h4>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Start</label>
                  <input
                    type="datetime-local"
                    value={availStart}
                    onChange={(e) => setAvailStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">End</label>
                  <input
                    type="datetime-local"
                    value={availEnd}
                    onChange={(e) => setAvailEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
              </div>
              <input
                placeholder="Block-out reason (optional)"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Save Available Window
                </button>
                <button
                  type="button"
                  onClick={handleCustomBlockOut}
                  className="flex-1 rounded-lg bg-amber-600 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  Block Period
                </button>
              </div>
            </form>

            <form onSubmit={handleAddPhoto} className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase text-slate-600">Add Primary Bay Photo</h4>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700"
              />
              <input
                type="url"
                placeholder="Or paste image URL (https://...)"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={!photoUrl.trim()}
                className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
              >
                Save Image URL
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
