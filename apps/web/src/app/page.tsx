'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { QRCodeSVG } from 'qrcode.react';
import { MapPin, Clock, Car, Shield, CheckCircle2, Search, Map as MapIcon, List, LocateFixed } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, getStoredUser } from '@/lib/api';
import type { PriceBreakdown, VehicleType, ParkingType } from '@parkingspot/shared';

const ParkingMap = dynamic(
  () => import('@/components/ParkingMap').then((m) => m.ParkingMap),
  { ssr: false, loading: () => <div className="h-[420px] rounded-2xl bg-slate-200 animate-pulse" /> },
);

interface SpaceResult {
  id: string;
  listing_code: string;
  title: string;
  slot_reference: string;
  floor_label: string | null;
  parking_type: ParkingType;
  supported_vehicles: VehicleType[];
  dimensions: string | null;
  facilities: string[];
  hourly_rate_inr: number;
  society_name: string;
  address: string;
  locality: string;
  city: string;
  lat: number;
  lng: number;
  visitor_rules: string | null;
  primary_photo_url?: string | null;
  avg_rating?: number | null;
  review_count?: number;
  distance_meters?: number;
}

export default function HomePage() {
  const [query, setQuery] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('HATCHBACK');
  const [parkingType, setParkingType] = useState<string>('');
  const [evOnly, setEvOnly] = useState(false);
  const [includeEvCharging, setIncludeEvCharging] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [durationHours, setDurationHours] = useState(4);
  const [startDateTime, setStartDateTime] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });

  const [spaces, setSpaces] = useState<SpaceResult[]>([]);
  const [authUser, setAuthUser] = useState<ReturnType<typeof getStoredUser>>(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'BOTH' | 'LIST' | 'MAP'>('BOTH');
  const [selectedSpace, setSelectedSpace] = useState<SpaceResult | null>(null);
  const [quote, setQuote] = useState<PriceBreakdown | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [vehicleReg, setVehicleReg] = useState('DL 01 AB 1234');
  const [savedVehicles, setSavedVehicles] = useState<{ id: string; registration_number: string; vehicle_type: VehicleType }[]>([]);
  const [bookingStep, setBookingStep] = useState<'QUOTE' | 'PAYMENT' | 'CONFIRMED'>('QUOTE');
  const [confirmedBooking, setConfirmedBooking] = useState<{
    id: string;
    booking_code: string;
    qr_token: string;
    total_inr: number;
  } | null>(null);
  const [holdData, setHoldData] = useState<{
    booking: { id: string; booking_code: string; total_inr: number };
    razorpayKeyId: string | null;
    razorpayOrderId: string;
    devMode: boolean;
  } | null>(null);
  const [error, setError] = useState('');

  function computeWindow() {
    const start = new Date(startDateTime);
    const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
    return { startAt: start.toISOString(), endAt: end.toISOString() };
  }

  async function searchSpaces(overrideCoords?: { lat: number; lng: number } | null) {
    setLoading(true);
    setError('');
    try {
      const { startAt, endAt } = computeWindow();
      const params = new URLSearchParams({
        vehicleType,
        startAt,
        endAt,
      });
      const coords = overrideCoords !== undefined ? overrideCoords : userCoords;
      if (coords) {
        params.set('lat', String(coords.lat));
        params.set('lng', String(coords.lng));
        params.set('radiusKm', '25');
      }
      if (query.trim()) params.set('q', query.trim());
      if (parkingType) params.set('parkingType', parkingType);
      if (evOnly) params.set('evCharging', 'true');
      const data = await apiFetch<SpaceResult[]>(`/spaces/search?${params.toString()}`);
      setSpaces(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load spaces');
    } finally {
      setLoading(false);
    }
  }

  function handleNearMe() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(coords);
        setQuery('');
        searchSpaces(coords);
      },
      () => {
        setLoading(false);
        setError('Location permission denied. You can still search by locality name.');
      },
    );
  }

  useEffect(() => {
    const current = getStoredUser();
    setAuthUser(current);
    if (current) {
      searchSpaces();
    }
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<ReturnType<typeof getStoredUser>>;
      setAuthUser(custom.detail);
      if (custom.detail) {
        searchSpaces();
      } else {
        setSpaces([]);
      }
    };
    window.addEventListener('ps-auth-changed', handler);
    return () => window.removeEventListener('ps-auth-changed', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openReserveModal(space: SpaceResult) {
    setSelectedSpace(space);
    setBookingStep('QUOTE');
    setConfirmedBooking(null);
    setHoldData(null);
    setError('');
    try {
      const { startAt, endAt } = computeWindow();
      const isMonthly = durationHours === 720;
      const q = await apiFetch<PriceBreakdown>(
        `/bookings/quote?spaceId=${space.id}&startAt=${encodeURIComponent(startAt)}&endAt=${encodeURIComponent(endAt)}${promoCode ? `&promoCode=${encodeURIComponent(promoCode)}` : ''}${includeEvCharging ? '&evCharging=true' : ''}${isMonthly ? '&monthlyPass=true' : ''}`,
      );
      setQuote(q);
      if (getStoredUser()) {
        apiFetch<{ id: string; registration_number: string; vehicle_type: VehicleType }[]>('/vehicles')
          .then((list) => {
            setSavedVehicles(list);
            if (list.length > 0) setVehicleReg(list[0].registration_number);
          })
          .catch(() => undefined);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not fetch quote');
    }
  }

  async function handleHoldAndPay() {
    if (!selectedSpace) return;
    if (!getStoredUser()) {
      setError('Please Sign In first using the top-right Sign In button.');
      return;
    }
    setError('');
    try {
      const { startAt, endAt } = computeWindow();
      const res = await apiFetch<{
        booking: { id: string; booking_code: string; total_inr: number };
        razorpayKeyId: string | null;
        razorpayOrderId: string;
        devMode: boolean;
      }>('/bookings/hold', {
        method: 'POST',
        body: JSON.stringify({
          spaceId: selectedSpace.id,
          startAt,
          endAt,
          vehicleRegistration: vehicleReg,
          vehicleType,
          promoCode: promoCode.trim() || undefined,
          includeEvCharging,
          isMonthlyPass: durationHours === 720,
        }),
      });
      setHoldData(res);
      setBookingStep('PAYMENT');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not reserve slot');
    }
  }

  async function handleOpenRazorpay() {
    if (!holdData || !holdData.razorpayKeyId) return;
    setError('');
    await new Promise<void>((resolve) => {
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve();
      document.body.appendChild(script);
    });

    const RazorpayCtor = (window as unknown as {
      Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
    }).Razorpay;

    const rzp = new RazorpayCtor({
      key: holdData.razorpayKeyId,
      amount: holdData.booking.total_inr * 100,
      currency: 'INR',
      name: 'Parking Spot',
      description: `Booking ${holdData.booking.booking_code}`,
      order_id: holdData.razorpayOrderId,
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const confirmed = await apiFetch<{
            id: string;
            booking_code: string;
            qr_token: string;
            total_inr: number;
          }>('/bookings/verify-payment', {
            method: 'POST',
            body: JSON.stringify({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          setConfirmedBooking(confirmed);
          setBookingStep('CONFIRMED');
          searchSpaces();
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : 'Payment verification failed');
        }
      },
      theme: { color: '#2563eb' },
    });
    rzp.open();
  }

  async function handleDevConfirm() {
    if (!holdData) return;
    setError('');
    try {
      const confirmed = await apiFetch<{
        id: string;
        booking_code: string;
        qr_token: string;
        total_inr: number;
      }>(`/bookings/${holdData.booking.id}/dev-confirm`, {
        method: 'POST',
      });
      setConfirmedBooking(confirmed);
      setBookingStep('CONFIRMED');
      searchSpaces();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Payment confirmation failed');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8">
        {/* Hero & Search Bar */}
        <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-6 sm:p-8 text-white shadow-lg mb-8">
          <div className="max-w-2xl mb-6">
            <span className="inline-block rounded-full bg-blue-500/20 border border-blue-400/30 px-3 py-1 text-xs font-semibold text-blue-200 mb-3">
              Verified Residential & Society Parking • Hourly & Daily
            </span>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
              Find & reserve private parking near your destination.
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Society-approved bays, guaranteed time-slot locks, transparent Razorpay checkout, and instant QR gate pass.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-white/10 backdrop-blur rounded-xl p-3 border border-white/15">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-blue-200 mb-1">
                Locality / Society
              </label>
              <div className="flex gap-1.5">
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (userCoords) setUserCoords(null);
                  }}
                  placeholder="e.g. Sector 62, Sector 18, Noida..."
                  className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={handleNearMe}
                  title="Use my current location"
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold shrink-0 transition ${
                    userCoords
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/20 text-white hover:bg-white/30'
                  }`}
                >
                  <LocateFixed className="h-4 w-4" />
                  <span className="hidden sm:inline">Near Me</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-blue-200 mb-1">
                Arrival
              </label>
              <input
                type="datetime-local"
                value={startDateTime}
                onChange={(e) => setStartDateTime(e.target.value)}
                className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-blue-200 mb-1">
                Duration & Vehicle
              </label>
              <div className="flex gap-1.5">
                <select
                  value={durationHours}
                  onChange={(e) => setDurationHours(Number(e.target.value))}
                  className="w-1/2 rounded-lg bg-white px-2 py-2 text-sm text-slate-900"
                >
                  {[1, 2, 4, 6, 8, 12, 24].map((h) => (
                    <option key={h} value={h}>
                      {h}h
                    </option>
                  ))}
                  <option value={720}>30d Pass</option>
                </select>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="w-1/2 rounded-lg bg-white px-2 py-2 text-sm text-slate-900"
                >
                  <option value="HATCHBACK">Hatchback</option>
                  <option value="SEDAN">Sedan</option>
                  <option value="SUV">SUV</option>
                  <option value="TWO_WHEELER">2-Wheeler</option>
                </select>
              </div>
            </div>

            <div className="flex items-end">
              <button
                onClick={() => searchSpaces()}
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-400 transition"
              >
                <Search className="h-4 w-4" />
                {loading ? 'Searching...' : 'Search'}
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span>Filter type:</span>
            {['', 'BASEMENT', 'COVERED', 'STILT', 'OPEN'].map((t) => (
              <button
                key={t || 'ALL'}
                onClick={() => setParkingType(t)}
                className={`rounded-full px-3 py-1 border transition ${
                  parkingType === t
                    ? 'bg-white text-slate-900 border-white font-semibold'
                    : 'border-white/25 hover:bg-white/10'
                }`}
              >
                {t || 'All Types'}
              </button>
            ))}
            <button
              onClick={() => setEvOnly(!evOnly)}
              className={`rounded-full px-3 py-1 border transition ${
                evOnly
                  ? 'bg-emerald-400 text-slate-950 border-emerald-300 font-semibold'
                  : 'border-white/25 hover:bg-white/10'
              }`}
            >
              ⚡ EV Charging
            </button>
          </div>
        </section>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Results Grid + Map */}
        {!authUser ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              Sign in to view verified parking spaces
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Create an account once or sign in with your password or OTP to browse available society bays, prices, and map pins.
            </p>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent('ps-open-signin'))}
              className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Sign In / Create Account
            </button>
          </section>
        ) : (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-bold text-slate-900">
              Available Verified Spaces ({spaces.length})
            </h2>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
              <button
                onClick={() => setViewMode('BOTH')}
                className={`rounded-lg px-3 py-1.5 transition ${
                  viewMode === 'BOTH' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Map + List
              </button>
              <button
                onClick={() => setViewMode('MAP')}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                  viewMode === 'MAP' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" /> Map
              </button>
              <button
                onClick={() => setViewMode('LIST')}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                  viewMode === 'LIST' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
            </div>
          </div>

          {spaces.length > 0 && (viewMode === 'BOTH' || viewMode === 'MAP') && (
            <div className="mb-6">
              <ParkingMap
                spaces={spaces}
                durationHours={durationHours}
                onSelectSpace={(id) => {
                  const found = spaces.find((s) => s.id === id);
                  if (found) openReserveModal(found);
                }}
              />
            </div>
          )}

          {spaces.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
              No spaces match your selected window and filters. Try adjusting the time or clearing the locality filter.
            </div>
          ) : viewMode === 'MAP' ? null : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {spaces.map((space) => (
                <div
                  key={space.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition"
                >
                  <div>
                    {space.primary_photo_url && (
                      <img
                        src={space.primary_photo_url}
                        alt={space.title}
                        className="mb-3 h-40 w-full rounded-xl object-cover border border-slate-100"
                      />
                    )}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <Shield className="h-3 w-3" /> RWA Verified • {space.parking_type}
                        </span>
                        {space.review_count && space.review_count > 0 ? (
                          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                            ★ {space.avg_rating} ({space.review_count})
                          </span>
                        ) : null}
                        <h3 className="mt-2 text-base font-bold text-slate-900">{space.title}</h3>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {space.society_name}, {space.locality}, {space.city}
                          {space.distance_meters && space.distance_meters > 0 ? (
                            <span className="ml-1 font-semibold text-blue-600">
                              ({(space.distance_meters / 1000).toFixed(1)} km)
                            </span>
                          ) : null}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-xl font-bold text-slate-900">
                          ₹{space.hourly_rate_inr * durationHours}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          ₹{space.hourly_rate_inr}/hr • {durationHours}h
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {space.supported_vehicles.map((v) => (
                        <span
                          key={v}
                          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          <Car className="h-3 w-3" /> {v}
                        </span>
                      ))}
                      {space.facilities.map((f) => (
                        <span
                          key={f}
                          className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"
                        >
                          {f.replace('_', ' ')}
                        </span>
                      ))}
                    </div>

                    {space.dimensions && (
                      <p className="mt-2 text-xs text-slate-500">Dimensions: {space.dimensions}</p>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <span className="flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" /> Slot {space.slot_reference}
                    </span>
                    <button
                      onClick={() => openReserveModal(space)}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition"
                    >
                      View & Reserve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        )}
      </main>

      {/* Checkout / Reserve Modal */}
      {selectedSpace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{selectedSpace.title}</h3>
                <p className="text-xs text-slate-500">
                  {selectedSpace.society_name}, {selectedSpace.locality}
                </p>
              </div>
              <button
                onClick={() => setSelectedSpace(null)}
                className="text-sm text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>

            {selectedSpace.primary_photo_url && (
              <img
                src={selectedSpace.primary_photo_url}
                alt={selectedSpace.title}
                className="mb-4 h-40 w-full rounded-xl object-cover border border-slate-200"
              />
            )}

            {bookingStep === 'QUOTE' && quote && (
              <div className="space-y-4">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Parking Charge ({durationHours} hrs)</span>
                    <span className="font-medium">₹{quote.parkingChargeInr}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">GST (18% on platform fee)</span>
                    <span className="font-medium">₹{quote.gstInr}</span>
                  </div>
                  {quote.discountInr && quote.discountInr > 0 ? (
                    <div className="flex justify-between text-emerald-700">
                      <span>Promo Discount ({promoCode.toUpperCase()})</span>
                      <span className="font-semibold">-₹{quote.discountInr}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                    <span>Total Payable</span>
                    <span>₹{quote.totalInr}</span>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeEvCharging}
                    onChange={(e) => {
                      setIncludeEvCharging(e.target.checked);
                      if (selectedSpace) {
                        const { startAt, endAt } = computeWindow();
                        apiFetch<PriceBreakdown>(
                          `/bookings/quote?spaceId=${selectedSpace.id}&startAt=${encodeURIComponent(startAt)}&endAt=${encodeURIComponent(endAt)}${promoCode ? `&promoCode=${encodeURIComponent(promoCode)}` : ''}${e.target.checked ? '&evCharging=true' : ''}`,
                        ).then(setQuote).catch(() => undefined);
                      }
                    }}
                  />
                  <span>⚡ Add EV Charging (+₹40 flat)</span>
                </label>

                <div className="flex gap-2">
                  <input
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="Promo code (try FIRST50)"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => selectedSpace && openReserveModal(selectedSpace)}
                    className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Apply
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle Registration Number
                  </label>
                  {savedVehicles.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {savedVehicles.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setVehicleReg(v.registration_number)}
                          className={`rounded-md border px-2 py-1 text-[11px] font-mono font-semibold ${
                            vehicleReg === v.registration_number
                              ? 'border-blue-600 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {v.registration_number}
                        </button>
                      ))}
                    </div>
                  )}
                  <input
                    value={vehicleReg}
                    onChange={(e) => setVehicleReg(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                    placeholder="DL 01 AB 1234"
                  />
                </div>

                {selectedSpace.visitor_rules && (
                  <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-800">
                    <strong>Society Rules:</strong> {selectedSpace.visitor_rules}
                  </p>
                )}

                {error && <p className="text-xs text-red-600">{error}</p>}

                <button
                  onClick={handleHoldAndPay}
                  className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Lock Slot (7 min Hold) &amp; Proceed to Razorpay
                </button>
                <p className="text-center text-[11px] text-slate-500">
                  By booking, you agree to our{' '}
                  <a href="/legal" target="_blank" className="text-blue-600 underline">
                    Terms &amp; Cancellation Policy
                  </a>
                  .
                </p>
              </div>
            )}

            {bookingStep === 'PAYMENT' && holdData && (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="font-semibold">Slot Locked for 7 Minutes</p>
                  <p className="text-xs mt-1">
                    Booking Ref: <strong>{holdData.booking.booking_code}</strong> • Razorpay Order:{' '}
                    <code>{holdData.razorpayOrderId}</code>
                  </p>
                </div>

                <p className="text-sm text-slate-700">
                  Amount to pay: <strong>₹{holdData.booking.total_inr}</strong> (UPI, Cards, NetBanking via Razorpay)
                </p>

                {holdData.devMode ? (
                  <button
                    onClick={handleDevConfirm}
                    className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    Simulate Razorpay Payment Success (Dev Mode)
                  </button>
                ) : (
                  <button
                    onClick={handleOpenRazorpay}
                    className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Pay ₹{holdData.booking.total_inr} with Razorpay (UPI / Card)
                  </button>
                )}
                {error && <p className="text-xs text-red-600">{error}</p>}
              </div>
            )}

            {bookingStep === 'CONFIRMED' && confirmedBooking && (
              <div className="text-center space-y-4 py-2">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <div>
                  <h4 className="text-lg font-bold text-slate-900">Booking Confirmed!</h4>
                  <p className="text-xs text-slate-500">
                    Booking ID: <strong>{confirmedBooking.booking_code}</strong>
                  </p>
                </div>

                <div className="mx-auto max-w-xs rounded-2xl border-2 border-dashed border-slate-300 bg-white p-5">
                  <QRCodeSVG value={confirmedBooking.qr_token} size={136} className="mx-auto mb-3" />
                  <p className="font-mono text-sm font-bold text-slate-900">
                    {confirmedBooking.qr_token}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Show this digital pass to society security at entry
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
