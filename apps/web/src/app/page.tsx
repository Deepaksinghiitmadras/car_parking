'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { QRCodeSVG } from 'qrcode.react';
import {
  MapPin,
  Clock,
  Car,
  Shield,
  CheckCircle2,
  Search,
  Map as MapIcon,
  List,
  LocateFixed,
  Sparkles,
  Zap,
  Camera,
  Building2,
  SlidersHorizontal,
  ArrowUpDown,
  Star,
  Navigation,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, getStoredUser } from '@/lib/api';
import type { PriceBreakdown, VehicleType, ParkingType } from '@parkingspot/shared';

const ParkingMap = dynamic(
  () => import('@/components/ParkingMap').then((m) => m.ParkingMap),
  { ssr: false, loading: () => <div className="h-[420px] rounded-2xl bg-sky-100 animate-pulse" /> },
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
  ev_charging_cost_inr?: number;
  car_cleaning_cost_inr?: number;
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
  supports_monthly?: boolean;
  monthly_rate_inr?: number | null;
}

interface SpaceFullDetails extends SpaceResult {
  flat_number?: string | null;
  pin_code?: string;
  guard_name?: string | null;
  guard_contact?: string | null;
  access_instructions?: string | null;
  weekday_schedule?: Record<string, string> | null;
  photos?: { id: string; storage_url: string; photo_type: string; is_primary: boolean }[];
  reviews?: { id: string; rating: number; comment: string; created_at: string; customer_name: string }[];
  canReview?: boolean;
}

const BANNER_HIGHLIGHTS = [
  { icon: Shield, label: 'Secure & Verified' },
  { icon: Camera, label: 'Under CCTV Surveillance' },
  { icon: Building2, label: 'Guarded Society' },
  { icon: CheckCircle2, label: 'Easy Pay & Park' },
  { icon: Clock, label: 'Last Minute Parking' },
  { icon: Sparkles, label: 'Instant Booking (10 min before)' },
  { icon: Zap, label: 'EV Charging' },
  { icon: Sparkles, label: 'Car Cleaning Facility' },
];

export default function HomePage() {
  const [query, setQuery] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('ALL');
  const [customVehicleText, setCustomVehicleText] = useState('');
  const [parkingType, setParkingType] = useState<string>('');
  const [evOnly, setEvOnly] = useState(false);
  const [cleanOnly, setCleanOnly] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [maxPriceInr, setMaxPriceInr] = useState<number>(0);
  const [facilityFilter, setFacilityFilter] = useState<string>('');
  const [minRating, setMinRating] = useState<number>(0);
  const [monthlyOnly, setMonthlyOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'NEAREST' | 'PRICE_ASC' | 'PRICE_DESC' | 'RATING_DESC'>('NEAREST');
  const [includeEvCharging, setIncludeEvCharging] = useState(false);
  const [includeCarCleaning, setIncludeCarCleaning] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [durationHours, setDurationHours] = useState(4);
  const [startDateTime, setStartDateTime] = useState(() => {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });

  const [offerBanner, setOfferBanner] = useState('');
  const [spaces, setSpaces] = useState<SpaceResult[]>([]);
  const [authUser, setAuthUser] = useState<ReturnType<typeof getStoredUser>>(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'BOTH' | 'LIST' | 'MAP'>('BOTH');
  const [selectedSpace, setSelectedSpace] = useState<SpaceResult | null>(null);
  const [spaceDetails, setSpaceDetails] = useState<SpaceFullDetails | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');
  const [quote, setQuote] = useState<PriceBreakdown | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [vehicleReg, setVehicleReg] = useState('DL 01 AB 1234');
  const [savedVehicles, setSavedVehicles] = useState<
    { id: string; registration_number: string; vehicle_type: VehicleType }[]
  >([]);
  const [bookingStep, setBookingStep] = useState<'QUOTE' | 'PAYMENT' | 'CONFIRMED'>('QUOTE');
  const [confirmedBooking, setConfirmedBooking] = useState<{
    id: string;
    booking_code: string;
    verification_code?: string;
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
    if (!getStoredUser()) return;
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
      if (cleanOnly) params.set('carCleaning', 'true');
      const data = await apiFetch<SpaceResult[]>(`/spaces/search?${params.toString()}`);
      setSpaces(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load spaces');
    } finally {
      setLoading(false);
    }
  }

  function handleNearMe(silent = false) {
    if (!navigator.geolocation) {
      if (!silent) setError('Geolocation is not supported by your browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(coords);
        setQuery('');
        searchSpaces(coords);
      },
      () => {
        if (!silent) setError('Location permission denied. Search by locality name instead.');
        searchSpaces();
      },
    );
  }

  useEffect(() => {
    apiFetch<{ banner: string }>('/spaces/offer-banner')
      .then((r) => setOfferBanner(r.banner))
      .catch(() => undefined);

    const current = getStoredUser();
    setAuthUser(current);
    if (current?.role === 'OWNER') {
      window.location.replace('/owner');
      return;
    }
    if (current) {
      handleNearMe(true);
    }
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<ReturnType<typeof getStoredUser>>;
      setAuthUser(custom.detail);
      if (custom.detail?.role === 'OWNER') {
        window.location.replace('/owner');
        return;
      }
      if (custom.detail) {
        handleNearMe(true);
      } else {
        setSpaces([]);
      }
    };
    window.addEventListener('ps-auth-changed', handler);
    return () => window.removeEventListener('ps-auth-changed', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshQuote(
    space: SpaceResult,
    ev = includeEvCharging,
    clean = includeCarCleaning,
    promo = promoCode,
  ) {
    const { startAt, endAt } = computeWindow();
    const isMonthly = durationHours === 720;
    const q = await apiFetch<PriceBreakdown>(
      `/bookings/quote?spaceId=${space.id}&startAt=${encodeURIComponent(startAt)}&endAt=${encodeURIComponent(endAt)}${promo ? `&promoCode=${encodeURIComponent(promo)}` : ''}${ev ? '&evCharging=true' : ''}${clean ? '&carCleaning=true' : ''}${isMonthly ? '&monthlyPass=true' : ''}`,
    );
    setQuote(q);
  }

  async function openReserveModal(space: SpaceResult) {
    setSelectedSpace(space);
    setSpaceDetails(null);
    setReviewMsg('');
    setBookingStep('QUOTE');
    setConfirmedBooking(null);
    setHoldData(null);
    setIncludeEvCharging(false);
    setIncludeCarCleaning(false);
    setError('');
    try {
      const [details] = await Promise.all([
        apiFetch<SpaceFullDetails>(`/spaces/${space.id}`).catch(() => null),
        refreshQuote(space, false, false, promoCode),
      ]);
      if (details) setSpaceDetails(details);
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

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSpace) return;
    setReviewMsg('');
    try {
      await apiFetch(`/spaces/${selectedSpace.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      });
      setReviewComment('');
      setReviewMsg('Review saved! Thank you for your feedback.');
      const updated = await apiFetch<SpaceFullDetails>(`/spaces/${selectedSpace.id}`);
      setSpaceDetails(updated);
      searchSpaces();
    } catch (err: unknown) {
      setReviewMsg(err instanceof Error ? err.message : 'Could not submit review');
    }
  }

  const displayedSpaces = [...spaces]
    .filter((s) => (maxPriceInr > 0 ? s.hourly_rate_inr <= maxPriceInr : true))
    .filter((s) => (facilityFilter ? s.facilities.includes(facilityFilter) : true))
    .filter((s) => (minRating > 0 ? (s.avg_rating || 0) >= minRating : true))
    .filter((s) => (monthlyOnly ? Boolean(s.supports_monthly) : true))
    .sort((a, b) => {
      if (sortBy === 'PRICE_ASC') return a.hourly_rate_inr - b.hourly_rate_inr;
      if (sortBy === 'PRICE_DESC') return b.hourly_rate_inr - a.hourly_rate_inr;
      if (sortBy === 'RATING_DESC') return (b.avg_rating || 0) - (a.avg_rating || 0);
      return (a.distance_meters || 0) - (b.distance_meters || 0);
    });

  async function handleHoldAndPay() {
    if (!selectedSpace) return;
    if (!getStoredUser()) {
      setError('Please Sign In first.');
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
          includeCarCleaning,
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
      name: 'City Parking India',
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
            verification_code?: string;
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
      theme: { color: '#0052A5' },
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
        verification_code?: string;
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
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-slate-50">
      <Navbar />

      {offerBanner && (
        <div className="bg-gradient-to-r from-sky-100 via-lime-50 to-sky-100 border-b border-sky-200 px-4 py-2 text-center text-xs sm:text-sm font-semibold text-[#0A2E5C]">
          {offerBanner}
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* Top Feature Highlights Strip */}
        <section className="mb-6 flex flex-wrap items-center justify-center gap-2">
          {BANNER_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <span
                key={item.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0A2E5C] shadow-xs"
              >
                <Icon className="h-3.5 w-3.5 text-[#56B400]" />
                {item.label}
              </span>
            );
          })}
        </section>

        {!authUser ? (
          /* Welcome Page for Visitors (Light Theme) */
          <section className="space-y-8">
            <div className="overflow-hidden rounded-3xl border border-sky-200 bg-white shadow-sm">
              <img
                src="/banner.png"
                alt="City Parking India — Find Your Spot. Park with Ease."
                className="w-full max-h-[340px] object-cover"
              />
              <div className="p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="max-w-xl">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A2E5C]">
                    India&apos;s Smart Marketplace for Verified Society Parking
                  </h1>
                  <p className="mt-2 text-sm text-slate-600">
                    Book secure, CCTV-monitored residential &amp; society parking bays up to 10 minutes before arrival — or turn your unused parking slot into steady monthly income.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 shrink-0">
                  <button
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent('ps-open-signin', { detail: { role: 'CUSTOMER', tab: 'SIGNIN' } }),
                      )
                    }
                    className="rounded-xl bg-[#0052A5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0A2E5C] shadow-sm"
                  >
                    Driver Sign In / Book Now
                  </button>
                  <button
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent('ps-open-signin', { detail: { role: 'OWNER', tab: 'SIGNUP' } }),
                      )
                    }
                    className="rounded-xl border border-[#56B400] bg-lime-50 px-5 py-3 text-sm font-semibold text-[#3a7a00] hover:bg-lime-100"
                  >
                    List Your Parking Space
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-xs">
                <h3 className="font-bold text-[#0A2E5C]">1. Find Nearby Verified Bays</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Auto-detect your location, filter by 2-wheeler / 4-wheeler, EV charging, or Car Cleaning.
                </p>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-xs">
                <h3 className="font-bold text-[#0A2E5C]">2. Pay &amp; Get Signed QR + Entry Code</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Instant UPI/Card checkout via Razorpay with anti-fraud signed QR pass &amp; 6-digit code sent to your email.
                </p>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-xs">
                <h3 className="font-bold text-[#0A2E5C]">3. Earn From Unused Spaces</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Set weekday hours, accept monthly passes, and receive payouts within 3 days.
                </p>
              </div>
            </div>

            {/* Dual-Sided Marketplace Overview (Inspired by City Parking India profile) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-sky-100 bg-white p-6 shadow-xs">
                <span className="inline-block rounded-full bg-sky-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0052A5]">
                  For Drivers
                </span>
                <h3 className="mt-2 text-lg font-bold text-[#0A2E5C]">
                  Plan Ahead or Park On-The-Spot
                </h3>
                <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <li>• Instant location-based discovery near offices, metros, and markets</li>
                  <li>• Advance reservations or last-minute hourly &amp; daily bookings</li>
                  <li>• Transparent hourly pricing with optional EV charging &amp; car wash</li>
                  <li>• Live drive-time estimate and tamper-proof QR check-in</li>
                </ul>
              </div>
              <div className="rounded-2xl border border-lime-200 bg-white p-6 shadow-xs">
                <span className="inline-block rounded-full bg-lime-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#3a7a00]">
                  For Space Owners
                </span>
                <h3 className="mt-2 text-lg font-bold text-[#0A2E5C]">
                  Turn Idle Parking Bays Into Steady Income
                </h3>
                <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <li>• Monetize unused residential, society, or commercial bays</li>
                  <li>• Full control over weekday schedules, block-outs &amp; monthly passes</li>
                  <li>• Built-in driver verification via 6-digit code or camera QR scan</li>
                  <li>• Keep 90% of earnings with same-day settlement processing</li>
                </ul>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div>
                <strong className="text-[#0A2E5C]">City Parking India</strong> — Find Your Spot. Book Your Space. Earn from Your Space.
              </div>
              <div className="text-slate-500">
                Headquarters: New Delhi, India • <span className="font-semibold text-[#0052A5]">cityparking.in</span>
              </div>
            </div>
          </section>
        ) : (
          /* Logged-in Customer Search & Map */
          <>
            <section className="rounded-2xl border border-sky-200 bg-white p-5 sm:p-6 shadow-sm mb-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Locality / Landmark
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        if (userCoords) setUserCoords(null);
                      }}
                      placeholder="e.g. Sector 62, Sector 18, Noida..."
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleNearMe(false)}
                      title="Use my current location"
                      className={`flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold shrink-0 transition ${
                        userCoords
                          ? 'bg-[#56B400] text-white'
                          : 'bg-sky-50 border border-sky-200 text-[#0052A5] hover:bg-sky-100'
                      }`}
                    >
                      <LocateFixed className="h-4 w-4" />
                      <span className="hidden sm:inline">Near Me</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Arrival
                  </label>
                  <input
                    type="datetime-local"
                    value={startDateTime}
                    onChange={(e) => setStartDateTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Duration &amp; Vehicle
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={durationHours}
                      onChange={(e) => setDurationHours(Number(e.target.value))}
                      className="w-2/5 rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 text-sm text-slate-900"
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
                      className="w-3/5 rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 text-sm text-slate-900"
                    >
                      <option value="ALL">All Vehicles</option>
                      <option value="TWO_WHEELER">2-Wheeler (Bike / Scooter)</option>
                      <option value="FOUR_WHEELER_SMALL">4-Wheeler Small (Hatchback)</option>
                      <option value="FOUR_WHEELER_MEDIUM">4-Wheeler Medium (Sedan)</option>
                      <option value="FOUR_WHEELER_BIG">4-Wheeler Big (SUV / MPV)</option>
                      <option value="COMMERCIAL_AUTO_TRUCK">Auto / Tempo / Truck</option>
                      <option value="OTHER">Other (Custom)</option>
                    </select>
                  </div>
                  {vehicleType === 'OTHER' && (
                    <input
                      value={customVehicleText}
                      onChange={(e) => setCustomVehicleText(e.target.value)}
                      placeholder="Specify vehicle (e.g. EV Van, Tempo)"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                    />
                  )}
                </div>

                <div className="flex items-end">
                  <button
                    onClick={() => searchSpaces()}
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0052A5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A2E5C] transition"
                  >
                    <Search className="h-4 w-4" />
                    {loading ? 'Searching...' : 'Search'}
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-slate-500">Parking Type:</span>
                {['', 'OPEN', 'COVERED', 'STILT', 'BASEMENT'].map((t) => (
                  <button
                    key={t || 'ALL'}
                    onClick={() => setParkingType(t)}
                    className={`rounded-full px-3 py-1 border transition ${
                      parkingType === t
                        ? 'bg-[#0052A5] text-white border-[#0052A5] font-semibold'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-sky-50'
                    }`}
                  >
                    {t || 'All Types'}
                  </button>
                ))}
                <span className="font-semibold text-slate-500 ml-2">Features:</span>
                <button
                  onClick={() => setEvOnly(!evOnly)}
                  className={`rounded-full px-3 py-1 border transition ${
                    evOnly
                      ? 'bg-[#56B400] text-white border-[#56B400] font-semibold'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-lime-50'
                  }`}
                >
                  ⚡ EV Charging
                </button>
                <button
                  onClick={() => setCleanOnly(!cleanOnly)}
                  className={`rounded-full px-3 py-1 border transition ${
                    cleanOnly
                      ? 'bg-[#56B400] text-white border-[#56B400] font-semibold'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-lime-50'
                  }`}
                >
                  🧼 Car Cleaning
                </button>
                <button
                  type="button"
                  onClick={() => setShowMoreFilters(!showMoreFilters)}
                  className={`ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1 border font-semibold transition ${
                    showMoreFilters
                      ? 'bg-[#0A2E5C] text-white border-[#0A2E5C]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" /> More Filters
                </button>
              </div>

              {showMoreFilters && (
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Max Hourly Rate</label>
                    <select
                      value={maxPriceInr}
                      onChange={(e) => setMaxPriceInr(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    >
                      <option value={0}>Any Price</option>
                      <option value={30}>Up to ₹30/hr</option>
                      <option value={50}>Up to ₹50/hr</option>
                      <option value={100}>Up to ₹100/hr</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Facility</label>
                    <select
                      value={facilityFilter}
                      onChange={(e) => setFacilityFilter(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    >
                      <option value="">All Facilities</option>
                      <option value="CCTV">CCTV Surveillance</option>
                      <option value="SECURITY_DESK">Guarded Society</option>
                      <option value="COVERED">Covered Bay</option>
                      <option value="LIGHTING">24x7 Lighting</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Minimum Rating</label>
                    <select
                      value={minRating}
                      onChange={(e) => setMinRating(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    >
                      <option value={0}>All Ratings</option>
                      <option value={4}>4★ &amp; above</option>
                      <option value={3}>3★ &amp; above</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 w-full cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={monthlyOnly}
                        onChange={(e) => setMonthlyOnly(e.target.checked)}
                      />
                      Monthly Pass Only
                    </label>
                  </div>
                </div>
              )}
            </section>

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <section>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-lg font-bold text-[#0A2E5C]">
                  Available Verified Spaces ({displayedSpaces.length})
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
                    <ArrowUpDown className="h-3.5 w-3.5 text-[#0052A5]" />
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as 'NEAREST' | 'PRICE_ASC' | 'PRICE_DESC' | 'RATING_DESC')
                      }
                      className="bg-transparent outline-none"
                    >
                      <option value="NEAREST">Sort: Nearest First</option>
                      <option value="PRICE_ASC">Sort: Price Low → High</option>
                      <option value="PRICE_DESC">Sort: Price High → Low</option>
                      <option value="RATING_DESC">Sort: Highest Rated</option>
                    </select>
                  </div>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
                  <button
                    onClick={() => setViewMode('BOTH')}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      viewMode === 'BOTH' ? 'bg-[#0052A5] text-white' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Map + List
                  </button>
                  <button
                    onClick={() => setViewMode('MAP')}
                    className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                      viewMode === 'MAP' ? 'bg-[#0052A5] text-white' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <MapIcon className="h-3.5 w-3.5" /> Map
                  </button>
                  <button
                    onClick={() => setViewMode('LIST')}
                    className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                      viewMode === 'LIST' ? 'bg-[#0052A5] text-white' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" /> List
                  </button>
                </div>
                </div>
              </div>

              {displayedSpaces.length > 0 && (viewMode === 'BOTH' || viewMode === 'MAP') && (
                <div className="mb-6">
                  <ParkingMap
                    spaces={displayedSpaces}
                    durationHours={durationHours}
                    onSelectSpace={(id) => {
                      const found = displayedSpaces.find((s) => s.id === id);
                      if (found) openReserveModal(found);
                    }}
                  />
                </div>
              )}

              {displayedSpaces.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
                  No spaces match your selected window and filters. Try adjusting the time or clearing filters.
                </div>
              ) : viewMode === 'MAP' ? null : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {displayedSpaces.map((space) => {
                    const etaMins =
                      space.distance_meters && space.distance_meters > 0
                        ? Math.max(3, Math.round((space.distance_meters / 1000 / 22) * 60))
                        : null;
                    return (
                      <div
                        key={space.id}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:shadow-md transition"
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
                              <span className="inline-flex items-center gap-1 rounded-full bg-lime-50 border border-lime-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#3a7a00]">
                                <Shield className="h-3 w-3" /> RWA Verified • {space.parking_type}
                              </span>
                              {space.review_count && space.review_count > 0 ? (
                                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                                  ★ {space.avg_rating} ({space.review_count})
                                </span>
                              ) : null}
                              <h3 className="mt-2 text-base font-bold text-[#0A2E5C]">
                                {space.title}
                              </h3>
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                {space.society_name}, {space.locality}, {space.city}
                                {space.distance_meters && space.distance_meters > 0 ? (
                                  <span className="ml-1 font-semibold text-[#0052A5]">
                                    ({(space.distance_meters / 1000).toFixed(1)} km
                                    {etaMins ? ` • ~${etaMins}m` : ''})
                                  </span>
                                ) : null}
                              </p>
                            </div>

                            <div className="text-right shrink-0">
                              <p className="text-xl font-bold text-[#0A2E5C]">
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
                                <Car className="h-3 w-3" /> {v.replace('_', ' ')}
                              </span>
                            ))}
                            {space.facilities.map((f) => (
                              <span
                                key={f}
                                className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-[#0052A5]"
                              >
                                {f.replace('_', ' ')}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                          <span className="flex items-center gap-1 text-xs text-slate-500">
                            <Clock className="h-3.5 w-3.5" /> Slot {space.slot_reference}
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${space.lat},${space.lng}&travelmode=driving`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-[#0052A5] hover:bg-sky-100"
                            >
                              <Navigation className="h-3.5 w-3.5" /> Traffic &amp; Maps
                            </a>
                            <button
                              onClick={() => openReserveModal(space)}
                              className="rounded-xl bg-[#0052A5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A2E5C] transition"
                            >
                              View &amp; Reserve
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Checkout / Reserve Modal */}
      {selectedSpace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-[#0A2E5C]">{selectedSpace.title}</h3>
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

            {/* Full Photo Gallery & Space Details */}
            {spaceDetails?.photos && spaceDetails.photos.length > 0 ? (
              <div className="mb-4 grid grid-cols-2 gap-2">
                {spaceDetails.photos.map((p) => (
                  <img
                    key={p.id}
                    src={p.storage_url}
                    alt={p.photo_type}
                    className="h-28 w-full rounded-xl object-cover border border-slate-200"
                  />
                ))}
              </div>
            ) : selectedSpace.primary_photo_url ? (
              <img
                src={selectedSpace.primary_photo_url}
                alt={selectedSpace.title}
                className="mb-4 h-40 w-full rounded-xl object-cover border border-slate-200"
              />
            ) : null}

            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0A2E5C]">
                  {selectedSpace.society_name} • Slot {selectedSpace.slot_reference}
                  {spaceDetails?.flat_number ? ` • Flat ${spaceDetails.flat_number}` : ''}
                </span>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${selectedSpace.lat},${selectedSpace.lng}&travelmode=driving`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#0052A5] underline"
                >
                  <Navigation className="h-3 w-3" /> Open in Google Maps
                </a>
              </div>
              <p>{selectedSpace.address}, {selectedSpace.locality}, {selectedSpace.city}</p>
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
                <span>Type: <strong>{selectedSpace.parking_type}</strong></span>
                {selectedSpace.dimensions && <span>Size: <strong>{selectedSpace.dimensions}</strong></span>}
                {spaceDetails?.guard_name && (
                  <span>Guard: <strong>{spaceDetails.guard_name}</strong> ({spaceDetails.guard_contact || '—'})</span>
                )}
                {selectedSpace.supports_monthly && selectedSpace.monthly_rate_inr ? (
                  <span className="text-emerald-700 font-semibold">Monthly Pass: ₹{selectedSpace.monthly_rate_inr}/mo</span>
                ) : null}
              </div>
              {spaceDetails?.access_instructions && (
                <p className="text-slate-600"><strong>Entry Instructions:</strong> {spaceDetails.access_instructions}</p>
              )}
            </div>

            {bookingStep === 'QUOTE' && quote && (
              <div className="space-y-4">
                <div className="rounded-xl bg-sky-50/60 border border-sky-100 p-4 text-sm space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Parking &amp; Add-ons ({durationHours} hrs)</span>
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
                  <div className="flex justify-between border-t border-sky-200 pt-2 text-base font-bold text-[#0A2E5C]">
                    <span>Total Payable</span>
                    <span>₹{quote.totalInr}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeEvCharging}
                      onChange={(e) => {
                        setIncludeEvCharging(e.target.checked);
                        refreshQuote(selectedSpace, e.target.checked, includeCarCleaning, promoCode);
                      }}
                    />
                    <span>⚡ EV Charging (+₹{selectedSpace.ev_charging_cost_inr || 40})</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeCarCleaning}
                      onChange={(e) => {
                        setIncludeCarCleaning(e.target.checked);
                        refreshQuote(selectedSpace, includeEvCharging, e.target.checked, promoCode);
                      }}
                    />
                    <span>🧼 Car Cleaning (+₹{selectedSpace.car_cleaning_cost_inr || 150})</span>
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="Promo code (try FIRST50)"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs uppercase"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      refreshQuote(selectedSpace, includeEvCharging, includeCarCleaning, promoCode)
                    }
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
                              ? 'border-[#0052A5] bg-sky-50 text-[#0052A5]'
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
                  <p className="rounded-lg bg-sky-50 p-3 text-xs text-[#0A2E5C]">
                    <strong>Society Rules:</strong> {selectedSpace.visitor_rules}
                  </p>
                )}

                {error && <p className="text-xs text-red-600">{error}</p>}

                <button
                  onClick={handleHoldAndPay}
                  className="w-full rounded-xl bg-[#0052A5] py-3 text-sm font-semibold text-white hover:bg-[#0A2E5C]"
                >
                  Lock Slot (7 min Hold) &amp; Proceed to Razorpay
                </button>
                <p className="text-center text-[11px] text-slate-500">
                  By booking, you agree to our{' '}
                  <a href="/legal" target="_blank" className="text-[#0052A5] underline">
                    Terms &amp; Cancellation Policy
                  </a>
                  .
                </p>

                {/* Driver Reviews & Ratings */}
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#0A2E5C] flex items-center gap-1.5">
                      <Star className="h-4 w-4 text-amber-500 fill-amber-400" />
                      Reviews &amp; Ratings ({spaceDetails?.reviews?.length ?? selectedSpace.review_count ?? 0})
                    </h4>
                    {selectedSpace.avg_rating ? (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                        ★ {selectedSpace.avg_rating} / 5
                      </span>
                    ) : null}
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-2">
                    {spaceDetails?.reviews && spaceDetails.reviews.length > 0 ? (
                      spaceDetails.reviews.map((r) => (
                        <div key={r.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                          <div className="flex justify-between font-semibold text-slate-800">
                            <span>{r.customer_name}</span>
                            <span className="text-amber-600">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                          </div>
                          {r.comment && <p className="mt-1 text-slate-600">{r.comment}</p>}
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400">No reviews yet. Be the first to rate this spot!</p>
                    )}
                  </div>
                  {spaceDetails?.canReview ? (
                    <form onSubmit={handleSubmitReview} className="flex flex-wrap gap-2">
                      <select
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-semibold"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>{n} ★</option>
                        ))}
                      </select>
                      <input
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Write a review comment..."
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#56B400] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Post
                      </button>
                    </form>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Rating &amp; review is enabled after you complete a parking booking at this spot.
                    </p>
                  )}
                  {reviewMsg && <p className="text-[11px] text-emerald-700">{reviewMsg}</p>}
                </div>
              </div>
            )}

            {bookingStep === 'PAYMENT' && holdData && (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="font-semibold">Slot Locked for 7 Minutes</p>
                  <p className="text-xs mt-1">
                    Booking Ref: <strong>{holdData.booking.booking_code}</strong> • Order:{' '}
                    <code>{holdData.razorpayOrderId}</code>
                  </p>
                </div>

                <p className="text-sm text-slate-700">
                  Amount to pay: <strong>₹{holdData.booking.total_inr}</strong> (UPI, Cards, NetBanking via Razorpay)
                </p>

                {holdData.devMode ? (
                  <button
                    onClick={handleDevConfirm}
                    className="w-full rounded-xl bg-[#56B400] py-3 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    Simulate Razorpay Payment Success (Dev Mode)
                  </button>
                ) : (
                  <button
                    onClick={handleOpenRazorpay}
                    className="w-full rounded-xl bg-[#0052A5] py-3 text-sm font-semibold text-white hover:bg-[#0A2E5C]"
                  >
                    Pay ₹{holdData.booking.total_inr} with Razorpay (UPI / Card)
                  </button>
                )}
                {error && <p className="text-xs text-red-600">{error}</p>}
              </div>
            )}

            {bookingStep === 'CONFIRMED' && confirmedBooking && (
              <div className="text-center space-y-4 py-2">
                <CheckCircle2 className="mx-auto h-12 w-12 text-[#56B400]" />
                <div>
                  <h4 className="text-lg font-bold text-[#0A2E5C]">Booking Confirmed!</h4>
                  <p className="text-xs text-slate-500">
                    Booking ID: <strong>{confirmedBooking.booking_code}</strong>
                  </p>
                </div>

                {confirmedBooking.verification_code && (
                  <div className="mx-auto max-w-xs rounded-2xl bg-sky-50 border border-sky-200 p-4">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">
                      6-Digit Entry Verification Code
                    </p>
                    <p className="mt-1 font-mono text-3xl font-extrabold tracking-widest text-[#0052A5]">
                      {confirmedBooking.verification_code}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Share this code with the Parking Owner on arrival
                    </p>
                  </div>
                )}

                <div className="mx-auto max-w-xs rounded-2xl border border-slate-200 bg-white p-4">
                  <QRCodeSVG value={confirmedBooking.qr_token} size={120} className="mx-auto mb-2" />
                  <p className="font-mono text-xs text-slate-600">{confirmedBooking.qr_token}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
