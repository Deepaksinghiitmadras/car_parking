'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Plus, ImagePlus, LocateFixed, CheckCircle2, AlertTriangle, Download, Eye } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, AuthUser } from '@/lib/api';

const PinPickerMap = dynamic(
  () => import('@/components/PinPickerMap').then((m) => m.PinPickerMap),
  { ssr: false, loading: () => <div className="h-48 rounded-xl bg-sky-100 animate-pulse" /> },
);

interface OwnerSpace {
  id: string;
  listing_code: string;
  title: string;
  slot_reference: string;
  flat_number?: string | null;
  society_name: string;
  locality: string;
  city: string;
  status: string;
  permission_status: string;
  hourly_rate_inr: number;
  proposed_rate_inr?: number | null;
  estimated_rate_inr?: number | null;
  admin_remarks?: string | null;
}

interface OwnerBooking {
  id: string;
  booking_code: string;
  verification_code?: string | null;
  space_title: string;
  customer_name: string;
  vehicle_registration: string;
  start_at: string;
  end_at: string;
  status: string;
  owner_share_inr: number;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
}

interface VerifiedCustomerResult {
  id: string;
  booking_code: string;
  verification_code: string;
  status: string;
  vehicle_registration: string;
  vehicle_type: string;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
  start_at: string;
  end_at: string;
  slot_reference: string;
  space_title: string;
  customer_name: string;
  customer_mobile: string;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function OwnerPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [offerBanner, setOfferBanner] = useState('');
  const [spaces, setSpaces] = useState<OwnerSpace[]>([]);
  const [bookings, setBookings] = useState<OwnerBooking[]>([]);
  const [payoutSummary, setPayoutSummary] = useState<{
    grossInr: number;
    feesInr: number;
    totalEarnedInr: number;
    paidInr: number;
    pendingInr: number;
    payouts?: { id: string; batch_reference: string; net_inr: number; status: string; created_at: string }[];
    payoutRequests?: { id: string; amount_inr: number; status: string; note: string | null; created_at: string }[];
  } | null>(null);
  const [payoutRequestAmt, setPayoutRequestAmt] = useState('');
  const [bookingFilterStatus, setBookingFilterStatus] = useState('ALL');
  const [bookingSearch, setBookingSearch] = useState('');
  const [selectedBookingDetail, setSelectedBookingDetail] = useState<OwnerBooking | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingSpace, setEditingSpace] = useState<OwnerSpace | null>(null);
  const [managingSpace, setManagingSpace] = useState<OwnerSpace | null>(null);
  const [availStart, setAvailStart] = useState(() => new Date().toISOString().slice(0, 16));
  const [availEnd, setAvailEnd] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16));
  const [blockReason, setBlockReason] = useState('Personal use');
  const [photoUrl, setPhotoUrl] = useState('');

  const [showKyc, setShowKyc] = useState(false);
  const [kycAadhaarName, setKycAadhaarName] = useState('');
  const [kycAddress, setKycAddress] = useState('');
  const [kycDocType, setKycDocType] = useState('AADHAAR');
  const [kycOtherDocName, setKycOtherDocName] = useState('');
  const [kycDocUrl, setKycDocUrl] = useState('');
  const [kycAccountHolder, setKycAccountHolder] = useState('');
  const [kycAccountNo, setKycAccountNo] = useState('');
  const [kycIfsc, setKycIfsc] = useState('');
  const [kycUpi, setKycUpi] = useState('');
  const [kycStatus, setKycStatus] = useState('PENDING');
  const [kycError, setKycError] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [listingOtp, setListingOtp] = useState('');
  const [listingOtpSent, setListingOtpSent] = useState(false);

  const [form, setForm] = useState({
    societyName: '',
    address: '',
    locality: '',
    city: 'Noida',
    state: 'Uttar Pradesh',
    pinCode: '',
    lat: 28.6279,
    lng: 77.3649,
    title: '',
    slotReference: '',
    flatNumber: '',
    ownerContact: '',
    guardName: '',
    guardContact: '',
    parkingType: 'BASEMENT',
    dimensions: '15ft x 8ft',
    accessInstructions: '',
    permissionDocUrl: '',
    evChargingCostInr: 40,
    carCleaningCostInr: 150,
    supportsMonthly: false,
    monthlyRateInr: 2500,
    estimatedRateInr: 30,
    weekdayDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    weekdayOpen: '08:00',
    weekdayClose: '22:00',
    daySchedule: {
      Mon: { enabled: true, open: '08:00', close: '22:00' },
      Tue: { enabled: true, open: '08:00', close: '22:00' },
      Wed: { enabled: true, open: '08:00', close: '22:00' },
      Thu: { enabled: true, open: '08:00', close: '22:00' },
      Fri: { enabled: true, open: '08:00', close: '22:00' },
      Sat: { enabled: true, open: '08:00', close: '22:00' },
      Sun: { enabled: true, open: '08:00', close: '22:00' },
    } as Record<string, { enabled: boolean; open: string; close: string }>,
    availableFrom: new Date().toISOString().slice(0, 16),
    availableUntil: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 16),
    photos: [] as {
      storageUrl: string;
      photoType: 'BAY' | 'ENTRY' | 'EXIT' | 'SURROUNDINGS';
      isPrimary?: boolean;
    }[],
    supportedVehicles: [
      'ALL',
      'TWO_WHEELER',
      'FOUR_WHEELER_SMALL',
      'FOUR_WHEELER_MEDIUM',
      'FOUR_WHEELER_BIG',
    ] as string[],
    facilities: ['CCTV', 'SECURITY_DESK'] as string[],
  });

  const hasPayoutMethod = Boolean(
    kycUpi.trim() || (kycAccountHolder.trim() && kycAccountNo.trim() && kycIfsc.trim()),
  );
  const kycComplete = Boolean(kycAadhaarName.trim() && kycAddress.trim() && kycDocUrl && hasPayoutMethod);
  const [showQrScanner, setShowQrScanner] = useState(false);

  async function loadOwnerData(includeProfile = false) {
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
          payouts?: { id: string; batch_reference: string; net_inr: number; status: string; created_at: string }[];
          payoutRequests?: { id: string; amount_inr: number; status: string; note: string | null; created_at: string }[];
        }>('/bookings/owner/payouts'),
        apiFetch<{
          aadhaar_name?: string;
          address?: string;
          doc_type?: string;
          doc_url?: string;
          payout_profile_reference?: string;
          identity_status?: string;
        }>('/auth/owner-profile'),
      ]);
      setSpaces(s);
      setBookings(b);
      setPayoutSummary(p);
      if (prof && includeProfile) {
        setKycAadhaarName(prof.aadhaar_name || '');
        setKycAddress(prof.address || '');
        setKycDocType(prof.doc_type || 'AADHAAR');
        setKycDocUrl(prof.doc_url || '');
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
    apiFetch<{ banner: string }>('/spaces/offer-banner')
      .then((r) => setOfferBanner(r.banner))
      .catch(() => undefined);
    if (user && (user.role === 'OWNER' || user.role === 'ADMIN')) {
      loadOwnerData(true);
      const timer = setInterval(() => {
        loadOwnerData(false);
      }, 6000);
      return () => clearInterval(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  function compressImageToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const maxW = 640;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas unavailable'));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.65));
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  }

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
          photos: [...filtered, { storageUrl: url, photoType, isPrimary: photoType === 'BAY' }],
        };
      });
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Photo upload failed');
    }
  }

  async function handleKycDocUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadSingleFile(file);
      setKycDocUrl(url);
      setMessage('KYC Document uploaded!');
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Document upload failed');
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
        await reverseFillAddress(lat, lng);
      },
      () => {
        setMessage('Location permission denied. Please click on the map or enter address manually.');
      },
    );
  }

  async function reverseFillAddress(lat: number, lng: number) {
    let address = '';
    let locality = '';
    let city = '';
    let state = '';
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
            state?: string;
            state_district?: string;
            postcode?: string;
          };
        };
        address = data.display_name || '';
        locality =
          data.address?.suburb || data.address?.neighbourhood || data.address?.town || '';
        city = data.address?.city || data.address?.state_district || '';
        state = data.address?.state || '';
        pinCode = data.address?.postcode || '';
      }
    } catch {
      // ignore
    }
    setForm((prev) => ({
      ...prev,
      lat,
      lng,
      address: address || prev.address,
      locality: locality || prev.locality,
      city: city || prev.city,
      state: state || prev.state,
      pinCode: pinCode || prev.pinCode,
    }));
    setMessage('Map pin & address updated!');
  }

  async function handleSaveKyc(e: React.FormEvent) {
    e.preventDefault();
    setKycError('');
    if (!kycAadhaarName.trim() || !kycAddress.trim()) {
      setKycError('Please enter your Full Name (as per ID) and Full Residential Address.');
      return;
    }
    if (!kycDocUrl) {
      setKycError('Please upload at least one ownership/ID document to verify your parking space.');
      return;
    }
    if (kycDocType === 'OTHER' && !kycOtherDocName.trim()) {
      setKycError('Please enter the document name for "Other Document".');
      return;
    }
    if (!hasPayoutMethod) {
      setKycError('Please enter either your UPI ID or complete Bank Account (Holder, Account No & IFSC).');
      return;
    }
    const finalDocType =
      kycDocType === 'OTHER' ? `OTHER: ${kycOtherDocName.trim()}` : kycDocType;
    const payoutRef = `${kycAccountHolder.trim()}|${kycAccountNo.trim()}|${kycIfsc.trim().toUpperCase()}|${kycUpi.trim()}`;
    try {
      await apiFetch('/auth/owner-profile', {
        method: 'PUT',
        body: JSON.stringify({
          aadhaarName: kycAadhaarName.trim(),
          address: kycAddress.trim(),
          docType: finalDocType,
          docUrl: kycDocUrl,
          payoutProfileReference: payoutRef,
        }),
      });
      setKycStatus('SUBMITTED');
      setShowKyc(false);
      setMessage('Owner KYC & Bank/UPI details submitted! Pending Admin approval.');
    } catch (err: unknown) {
      setKycError(err instanceof Error ? err.message : 'Failed to save KYC details');
    }
  }

  async function handleSendListingOtp() {
    setFormError('');
    const target = user?.email || user?.mobile;
    if (!target) {
      setFormError('Your account must have an email or mobile to send listing OTP.');
      return;
    }
    try {
      await apiFetch('/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier: target, email: user?.email || undefined }),
      });
      setListingOtpSent(true);
      setMessage(`Listing verification OTP sent to ${target}`);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to send Listing OTP');
    }
  }

  async function handleCreateSpace(e: React.FormEvent) {
    e.preventDefault();
    setMessage('');
    setFormError('');
    const missing: string[] = [];
    if (!form.title.trim()) missing.push('Listing Title');
    if (!form.societyName.trim()) missing.push('Society / Apartment Name');
    if (!form.slotReference.trim()) missing.push('Parking Number');
    if (!form.flatNumber.trim()) missing.push('Flat Number');
    if (!/^[6-9]\d{9}$/.test(form.ownerContact.replace(/\D/g, '').slice(-10))) {
      missing.push('Valid 10-digit Owner Contact');
    }
    if (
      form.guardContact.trim() &&
      !/^[6-9]\d{9}$/.test(form.guardContact.replace(/\D/g, '').slice(-10))
    ) {
      missing.push('Valid 10-digit Guard Phone (or leave blank)');
    }
    if (!form.address.trim()) missing.push('Full Address');
    if (!form.locality.trim()) missing.push('Locality / Sector');
    if (!form.city.trim()) missing.push('City');
    if (!form.pinCode.trim()) missing.push('PIN Code');
    if (!listingOtp.trim()) missing.push('Listing Verification OTP');

    if (missing.length > 0) {
      setFormError(`Please complete: ${missing.join(', ')}`);
      return;
    }

    try {
      await apiFetch('/spaces', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          listingOtp: listingOtp.trim(),
          weekdaySchedule: {
            days: Object.entries(form.daySchedule)
              .filter(([, v]) => v.enabled)
              .map(([k]) => k),
            perDay: form.daySchedule,
          },
          availableFrom: new Date(form.availableFrom).toISOString(),
          availableUntil: new Date(form.availableUntil).toISOString(),
          submitForReview: true,
        }),
      });
      setShowAddForm(false);
      setListingOtp('');
      setListingOtpSent(false);
      setMessage('Space submitted for Admin verification & rate confirmation!');
      loadOwnerData(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to create space');
    }
  }

  async function handleResubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSpace) return;
    await apiFetch(`/spaces/${editingSpace.id}/resubmit`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: form.title || editingSpace.title,
        slotReference: form.slotReference || editingSpace.slot_reference,
        flatNumber: form.flatNumber || undefined,
        dimensions: form.dimensions || undefined,
        accessInstructions: form.accessInstructions || undefined,
        estimatedRateInr: form.estimatedRateInr || undefined,
      }),
    });
    setEditingSpace(null);
    setMessage('Updated & resubmitted for Admin review!');
    loadOwnerData();
  }

  async function handleRateResponse(spaceId: string, accept: boolean) {
    await apiFetch(`/spaces/${spaceId}/rate-response`, {
      method: 'PATCH',
      body: JSON.stringify({ accept }),
    });
    setMessage(accept ? 'Rate accepted! Your parking space is now LIVE.' : 'Requested rate revision from Admin.');
    loadOwnerData();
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

  async function handleRequestPayout(e: React.FormEvent) {
    e.preventDefault();
    setMessage('');
    const amt = Number(payoutRequestAmt);
    if (!amt || amt <= 0) {
      setMessage('Enter a valid payout amount.');
      return;
    }
    try {
      await apiFetch('/bookings/owner/payout-request', {
        method: 'POST',
        body: JSON.stringify({ amountInr: amt }),
      });
      setPayoutRequestAmt('');
      setMessage(`Payout request for ₹${amt} submitted to Admin!`);
      loadOwnerData(false);
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Payout request failed');
    }
  }

  function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
    const csv = [
      headers.join(','),
      ...rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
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
    setMessage('Availability window added.');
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
    setMessage('Personal block-out saved.');
    setManagingSpace(null);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !managingSpace) return;
    const url = await uploadSingleFile(file);
    await apiFetch(`/spaces/${managingSpace.id}/photos`, {
      method: 'POST',
      body: JSON.stringify({ storageUrl: url, photoType: 'BAY', isPrimary: true }),
    });
    setMessage('Photo uploaded!');
    setManagingSpace(null);
    loadOwnerData();
  }

  async function handleAddPhoto(e: React.FormEvent) {
    e.preventDefault();
    if (!managingSpace || !photoUrl.trim()) return;
    await apiFetch(`/spaces/${managingSpace.id}/photos`, {
      method: 'POST',
      body: JSON.stringify({ storageUrl: photoUrl.trim(), photoType: 'BAY', isPrimary: true }),
    });
    setPhotoUrl('');
    setMessage('Photo URL saved!');
    setManagingSpace(null);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar onAuthChange={setUser} />
      {offerBanner && (
        <div className="bg-sky-50 border-b border-sky-200 px-4 py-2 text-center text-xs font-semibold text-[#0A2E5C]">
          {offerBanner}
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0A2E5C]">Parking Owner Portal</h1>
            <p className="text-sm text-slate-600">
              Same-day payout processing, credited within 3 business days.
            </p>
          </div>
          {user && (user.role === 'OWNER' || user.role === 'ADMIN') && (
            <div className="flex gap-2">
              <button
                onClick={() => setShowKyc(!showKyc)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Owner KYC &amp; Bank ({kycStatus})
              </button>
              <button
                onClick={() => {
                  if (!kycComplete) {
                    setShowKyc(true);
                    setMessage('Please complete your Owner KYC Details & Document before listing a parking space.');
                    return;
                  }
                  setShowAddForm(!showAddForm);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[#0052A5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A2E5C]"
              >
                <Plus className="h-4 w-4" /> Add Parking Space
              </button>
            </div>
          )}
        </div>

        {!user || (user.role !== 'OWNER' && user.role !== 'ADMIN') ? (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <img
              src="/banners/earn-income.png"
              alt="Turn Your Unused Parking Space Into Extra Income"
              className="w-full max-h-[360px] object-contain bg-white"
            />
            <div className="p-6 text-center text-slate-600 border-t border-slate-100">
              Please sign in using <strong>Owner Sign In</strong> (top-right) to list and manage your parking spaces.
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {message && (
              <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-sm text-[#0A2E5C]">
                {message}
              </div>
            )}

            {!kycComplete ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span>
                  <strong>Action Required:</strong> Complete your Owner KYC (Name, Address, ID/Property Document Upload, &amp; Bank/UPI) before listing a parking space.
                </span>
                <button
                  onClick={() => setShowKyc(true)}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                >
                  Complete Owner KYC Now
                </button>
              </div>
            ) : kycStatus === 'SUBMITTED' ? (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0A2E5C]">
                <span>
                  <strong>KYC &amp; Bank Details Submitted:</strong> Your verification documents are under Admin review for approval. You can now submit parking spaces.
                </span>
              </div>
            ) : null}

            {payoutSummary && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Your Earning</p>
                    <p className="mt-1 text-xl font-bold text-[#56B400]">₹{payoutSummary.totalEarnedInr}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Settled / Paid</p>
                    <p className="mt-1 text-xl font-bold text-[#0A2E5C]">₹{payoutSummary.paidInr}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Pending (3-day credit)</p>
                    <p className="mt-1 text-xl font-bold text-[#0052A5]">₹{payoutSummary.pendingInr}</p>
                  </div>
                </div>

                {/* Request Payout Form */}
                <form
                  onSubmit={handleRequestPayout}
                  className="rounded-2xl border border-sky-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <h3 className="text-sm font-bold text-[#0A2E5C]">Request Payout</h3>
                    <p className="text-xs text-slate-500">
                      Available to redeem: <strong>₹{payoutSummary.pendingInr}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={payoutSummary.pendingInr || undefined}
                      placeholder="Amount ₹"
                      value={payoutRequestAmt}
                      onChange={(e) => setPayoutRequestAmt(e.target.value)}
                      className="w-32 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={payoutSummary.pendingInr <= 0}
                      className="rounded-xl bg-[#56B400] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                    >
                      Request Payout
                    </button>
                  </div>
                </form>
              </div>
            )}

            {showKyc && (
              <form
                onSubmit={handleSaveKyc}
                className="rounded-2xl border border-sky-200 bg-white p-6 shadow-xs space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-[#0A2E5C]">
                    Owner Verification (KYC) &amp; Bank / UPI Payout Details
                  </h2>
                  <p className="text-xs text-slate-500">
                    Required before submitting a parking space. Payments are processed same-day and credited within 3 days.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Full Name as per Aadhaar"
                    value={kycAadhaarName}
                    onChange={(e) => setKycAadhaarName(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="Full Residential Address"
                    value={kycAddress}
                    onChange={(e) => setKycAddress(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={kycDocType}
                    onChange={(e) => setKycDocType(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="AADHAAR">Aadhaar Card</option>
                    <option value="PAN_CARD">PAN Card</option>
                    <option value="PASSPORT">Passport</option>
                    <option value="DRIVING_LICENSE">Driving License</option>
                    <option value="RENT_AGREEMENT">Rent Agreement</option>
                    <option value="PROPERTY_TAX_RECEIPT">Property Tax / Registry</option>
                    <option value="ELECTRICITY_BILL">Electricity Bill</option>
                    <option value="WATER_BILL">Water Bill</option>
                    <option value="RWA_NOC">RWA / Society NOC</option>
                    <option value="OTHER">Other Document</option>
                  </select>
                  {kycDocType === 'OTHER' && (
                    <input
                      placeholder="Specify document name *"
                      value={kycOtherDocName}
                      onChange={(e) => setKycOtherDocName(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleKycDocUpload}
                      className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#0052A5]"
                    />
                    {kycDocUrl && <CheckCircle2 className="h-5 w-5 text-[#56B400] shrink-0" />}
                  </div>
                  <input
                    placeholder="Bank Account Holder Name"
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
                </div>
                {kycError && <p className="text-xs font-semibold text-red-600">{kycError}</p>}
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
                    className="rounded-lg bg-[#56B400] px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Save KYC &amp; Bank Details
                  </button>
                </div>
              </form>
            )}

            {/* Verify Arriving Driver removed per Phase 3 */}

            {showAddForm && (
              <form
                noValidate
                onSubmit={handleCreateSpace}
                className="rounded-2xl border border-sky-200 bg-white p-6 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#0A2E5C]">
                    Submit New Parking Space for Admin Review
                  </h2>
                  <button
                    type="button"
                    onClick={handleDetectOwnerLocation}
                    className="flex items-center gap-1.5 rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2 text-xs font-semibold text-[#0052A5] hover:bg-sky-100"
                  >
                    <LocateFixed className="h-4 w-4" /> Detect Location &amp; Auto-Fill Address
                  </button>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Click on Map to Pin Exact Society Gate / Parking Location ({form.lat}, {form.lng})
                  </label>
                  <PinPickerMap
                    lat={form.lat}
                    lng={form.lng}
                    onPick={(newLat, newLng) => reverseFillAddress(newLat, newLng)}
                  />
                </div>

                <input
                  required
                  placeholder="Listing Title (e.g. Covered Basement Spot B1-22)"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Society / Apartment Name *"
                  value={form.societyName}
                  onChange={(e) => setForm({ ...form, societyName: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Parking Number * (e.g. B2-047)"
                  value={form.slotReference}
                  onChange={(e) => setForm({ ...form, slotReference: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Flat Number * (e.g. Tower C - 804)"
                  value={form.flatNumber}
                  onChange={(e) => setForm({ ...form, flatNumber: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Owner Contact Number *"
                  value={form.ownerContact}
                  onChange={(e) => setForm({ ...form, ownerContact: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Security Guard Name (optional)"
                    value={form.guardName}
                    onChange={(e) => setForm({ ...form, guardName: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Guard Phone (optional)"
                    value={form.guardContact}
                    onChange={(e) => setForm({ ...form, guardContact: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <input
                  required
                  placeholder="Full Address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Locality / Sector"
                  value={form.locality}
                  onChange={(e) => setForm({ ...form, locality: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    required
                    placeholder="State"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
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
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Dimensions</label>
                    <input
                      placeholder="Dimensions (15ft x 8ft)"
                      value={form.dimensions}
                      onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Est. Hourly Rate (₹/hr)</label>
                    <input
                      type="number"
                      placeholder="Est. Hourly Rate ₹"
                      value={form.estimatedRateInr}
                      onChange={(e) => setForm({ ...form, estimatedRateInr: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Per-Day Weekly Availability Schedule */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Weekly Availability Schedule (Set open/close time per day)
                  </label>
                  <div className="space-y-1.5">
                    {WEEKDAYS.map((day) => {
                      const cfg = form.daySchedule[day] || { enabled: true, open: '08:00', close: '22:00' };
                      return (
                        <div key={day} className="flex flex-wrap items-center gap-2 text-xs bg-white rounded-lg border border-slate-200 px-3 py-1.5">
                          <label className="flex items-center gap-1.5 w-16 font-semibold text-[#0A2E5C] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cfg.enabled}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  daySchedule: {
                                    ...form.daySchedule,
                                    [day]: { ...cfg, enabled: e.target.checked },
                                  },
                                })
                              }
                            />
                            {day}
                          </label>
                          {cfg.enabled ? (
                            <>
                              <input
                                type="time"
                                value={cfg.open}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    daySchedule: {
                                      ...form.daySchedule,
                                      [day]: { ...cfg, open: e.target.value },
                                    },
                                  })
                                }
                                className="rounded border border-slate-300 px-2 py-0.5 text-xs"
                              />
                              <span className="text-slate-400">to</span>
                              <input
                                type="time"
                                value={cfg.close}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    daySchedule: {
                                      ...form.daySchedule,
                                      [day]: { ...cfg, close: e.target.value },
                                    },
                                  })
                                }
                                className="rounded border border-slate-300 px-2 py-0.5 text-xs"
                              />
                            </>
                          ) : (
                            <span className="text-slate-400 italic">Closed</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <span className="block text-[11px] text-slate-500">Listing Start Date</span>
                      <input
                        type="datetime-local"
                        value={form.availableFrom}
                        onChange={(e) => setForm({ ...form, availableFrom: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">Listing Expiry Date</span>
                      <input
                        type="datetime-local"
                        value={form.availableUntil}
                        onChange={(e) => setForm({ ...form, availableUntil: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Vehicles & Facilities + Facility Costs + Monthly Subscription */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3 text-xs">
                  <div className="flex flex-wrap gap-3">
                    <span className="font-bold text-slate-700">Vehicles Supported:</span>
                    {(
                      [
                        { id: 'ALL', label: 'All Vehicles' },
                        { id: 'TWO_WHEELER', label: '2-Wheeler (Bike / Scooter)' },
                        { id: 'FOUR_WHEELER_SMALL', label: '4-Wheeler Small (Hatchback)' },
                        { id: 'FOUR_WHEELER_MEDIUM', label: '4-Wheeler Medium (Sedan)' },
                        { id: 'FOUR_WHEELER_BIG', label: '4-Wheeler Big (SUV / MPV)' },
                        { id: 'COMMERCIAL_AUTO_TRUCK', label: 'Auto / Tempo / Truck' },
                      ] as const
                    ).map((v) => (
                      <label key={v.id} className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.supportedVehicles.includes(v.id)}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              supportedVehicles: e.target.checked
                                ? [...form.supportedVehicles, v.id]
                                : form.supportedVehicles.filter((x) => x !== v.id),
                            })
                          }
                        />
                        {v.label}
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-bold text-slate-700">Facilities:</span>
                    {['CCTV', 'COVERED', 'EV_CHARGING', 'CAR_CLEANING', 'SECURITY_DESK'].map((f) => (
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
                  {(form.facilities.includes('EV_CHARGING') ||
                    form.facilities.includes('CAR_CLEANING')) && (
                    <div className="grid grid-cols-2 gap-2">
                      {form.facilities.includes('EV_CHARGING') && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                            EV Charging Fee (₹ per session)
                          </label>
                          <input
                            type="number"
                            placeholder="e.g. 40"
                            value={form.evChargingCostInr}
                            onChange={(e) =>
                              setForm({ ...form, evChargingCostInr: Number(e.target.value) })
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      )}
                      {form.facilities.includes('CAR_CLEANING') && (
                        <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-[#0A2E5C]">
                          <strong>Car Cleaning:</strong> Managed &amp; priced by City Parking India Admin when a driver selects Car Cleaning.
                        </div>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="flex items-center gap-1.5 font-semibold text-[#0A2E5C] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.supportsMonthly}
                        onChange={(e) => setForm({ ...form, supportsMonthly: e.target.checked })}
                      />
                      Offer Monthly Subscription Pass
                    </label>
                    {form.supportsMonthly && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-600">Monthly Rate (₹/mo):</span>
                        <input
                          type="number"
                          placeholder="e.g. 2500"
                          value={form.monthlyRateInr}
                          onChange={(e) => setForm({ ...form, monthlyRateInr: Number(e.target.value) })}
                          className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* 4-Angle Photos */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800">
                      Upload 3–4 Different View Photos (Extra photos optional)
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Different view images help Admin approve faster and set a higher hourly rate.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        { type: 'BAY', label: '1. Parking Spot (Primary)' },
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
                            className="block w-full text-[11px] text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-sky-50 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-[#0052A5]"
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

                <textarea
                  placeholder="Access instructions for confirmed drivers"
                  value={form.accessInstructions}
                  onChange={(e) => setForm({ ...form, accessInstructions: e.target.value })}
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                {/* Listing OTP Verification */}
                <div className="sm:col-span-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3 flex flex-wrap items-center gap-2">
                  <div>
                    <span className="block text-xs font-bold text-[#0A2E5C]">Listing Verification OTP *:</span>
                    <span className="block text-[11px] text-slate-600">
                      OTP will be sent to <strong>{user?.email || user?.mobile}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendListingOtp}
                    className="rounded-lg bg-[#0052A5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A2E5C]"
                  >
                    {listingOtpSent ? 'Resend Listing OTP' : 'Send Listing OTP'}
                  </button>
                  <input
                    value={listingOtp}
                    onChange={(e) => setListingOtp(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="w-40 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>

                {formError && (
                  <div className="sm:col-span-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
                    {formError}
                  </div>
                )}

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
                    className="rounded-lg bg-[#0052A5] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0A2E5C]"
                  >
                    Submit for Admin Verification
                  </button>
                </div>
              </form>
            )}

            {/* My Parking Spaces */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-lg font-bold text-[#0A2E5C]">
                  My Parking Spaces ({spaces.length})
                </h2>
                {spaces.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'my-parking-spaces.csv',
                        ['ListingCode', 'Title', 'Society', 'Slot', 'Locality', 'City', 'RateINR', 'Status'],
                        spaces.map((s) => [
                          s.listing_code,
                          s.title,
                          s.society_name,
                          s.slot_reference,
                          s.locality,
                          s.city,
                          s.hourly_rate_inr,
                          s.status,
                        ]),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Spaces CSV
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {spaces.map((s) => (
                  <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-mono text-xs text-slate-500">{s.listing_code}</span>
                        <h3 className="font-bold text-[#0A2E5C]">{s.title}</h3>
                        <p className="text-xs text-slate-600">
                          {s.society_name}, {s.locality} • Slot {s.slot_reference}
                          {s.flat_number ? ` • Flat ${s.flat_number}` : ''}
                        </p>
                      </div>
                      <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-xs font-semibold text-[#0052A5]">
                        {s.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500">
                      Rate: <strong>₹{s.hourly_rate_inr}/hr</strong> • RWA: <strong>{s.permission_status}</strong>
                    </p>

                    {s.status === 'RATE_PROPOSED' && s.proposed_rate_inr && (
                      <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs space-y-2">
                        <p className="font-bold text-[#0A2E5C]">
                          Admin Proposed Rate: ₹{s.proposed_rate_inr}/hr
                        </p>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleRateResponse(s.id, true)}
                            className="rounded-lg bg-[#56B400] px-3 py-1.5 font-semibold text-white"
                          >
                            Accept ₹{s.proposed_rate_inr}/hr &amp; Go Live
                          </button>
                          <button
                            onClick={() => handleRateResponse(s.id, false)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700"
                          >
                            Request Revision
                          </button>
                        </div>
                      </div>
                    )}

                    {(s.status === 'CHANGES_REQUIRED' || s.status === 'REJECTED') && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs space-y-2">
                        <p className="flex items-center gap-1 font-bold text-amber-900">
                          <AlertTriangle className="h-3.5 w-3.5" /> Admin Remarks:
                        </p>
                        <p className="text-amber-800">{s.admin_remarks || 'Please review and update details.'}</p>
                        <button
                          onClick={() => {
                            setEditingSpace(s);
                            setForm((prev) => ({
                              ...prev,
                              title: s.title,
                              slotReference: s.slot_reference,
                              flatNumber: s.flat_number || '',
                            }));
                          }}
                          className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white"
                        >
                          Edit &amp; Resubmit
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setManagingSpace(s)}
                        className="flex items-center gap-1 rounded-lg bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-semibold text-[#0052A5] hover:bg-sky-100"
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

            {/* Reservations */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-lg font-bold text-[#0A2E5C]">
                  Reservations &amp; Earnings ({bookings.length})
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={bookingSearch}
                    onChange={(e) => setBookingSearch(e.target.value)}
                    placeholder="Filter by code, driver, plate..."
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <select
                    value={bookingFilterStatus}
                    onChange={(e) => setBookingFilterStatus(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="CHECKED_IN">Checked In</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="EXPIRED">Expired</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                  {bookings.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          'owner-bookings.csv',
                          ['BookingCode', 'Space', 'Driver', 'Vehicle', 'Start', 'End', 'Status', 'EarningINR'],
                          bookings.map((b) => [
                            b.booking_code,
                            b.space_title,
                            b.customer_name,
                            b.vehicle_registration,
                            b.start_at,
                            b.end_at,
                            b.status,
                            b.owner_share_inr,
                          ]),
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" /> Export CSV
                    </button>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Booking / Code</th>
                      <th className="px-4 py-3">Space</th>
                      <th className="px-4 py-3">Driver / Vehicle</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Earning</th>
                      <th className="px-4 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings
                      .filter((b) =>
                        bookingFilterStatus === 'ALL' ? true : b.status === bookingFilterStatus,
                      )
                      .filter((b) => {
                        if (!bookingSearch.trim()) return true;
                        const q = bookingSearch.trim().toLowerCase();
                        return (
                          b.booking_code.toLowerCase().includes(q) ||
                          b.customer_name.toLowerCase().includes(q) ||
                          (b.vehicle_registration || '').toLowerCase().includes(q) ||
                          b.space_title.toLowerCase().includes(q)
                        );
                      })
                      .map((b) => (
                        <tr key={b.id}>
                          <td className="px-4 py-3 font-mono text-xs">
                            {b.booking_code}
                            {b.verification_code && (
                              <div className="text-[#0052A5] font-bold">Code: {b.verification_code}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium">{b.space_title}</td>
                          <td className="px-4 py-3 text-xs">
                            {b.customer_name} ({b.vehicle_registration})
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] ${
                                b.status === 'CONFIRMED' || b.status === 'COMPLETED'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : b.status === 'EXPIRED' || b.status === 'CANCELLED'
                                    ? 'bg-slate-100 text-slate-500'
                                    : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {b.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-bold text-[#56B400]">₹{b.owner_share_inr}</td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setSelectedBookingDetail(b)}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-[#0052A5]"
                            >
                              <Eye className="h-3 w-3" /> Details
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Payment History & Payout Requests */}
            {payoutSummary && (
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="text-lg font-bold text-[#0A2E5C]">Payment History &amp; Payout Requests</h2>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'owner-payment-history.csv',
                        ['Type', 'Reference', 'AmountINR', 'Status', 'Date'],
                        [
                          ...(payoutSummary.payoutRequests || []).map((r) => [
                            'REQUEST',
                            r.id.slice(0, 8),
                            r.amount_inr,
                            r.status,
                            r.created_at,
                          ]),
                          ...(payoutSummary.payouts || []).map((p) => [
                            'SETTLEMENT',
                            p.batch_reference,
                            p.net_inr,
                            p.status,
                            p.created_at,
                          ]),
                        ],
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Payment History
                  </button>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Type / Reference</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(payoutSummary.payoutRequests || []).map((r) => (
                        <tr key={r.id}>
                          <td className="px-4 py-2.5 text-slate-500">{new Date(r.created_at).toLocaleString()}</td>
                          <td className="px-4 py-2.5 font-semibold text-[#0A2E5C]">
                            Payout Request {r.note ? `• ${r.note}` : ''}
                          </td>
                          <td className="px-4 py-2.5 font-bold">₹{r.amount_inr}</td>
                          <td className="px-4 py-2.5 font-semibold">{r.status}</td>
                        </tr>
                      ))}
                      {(payoutSummary.payouts || []).map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-2.5 text-slate-500">{new Date(p.created_at).toLocaleString()}</td>
                          <td className="px-4 py-2.5 font-mono">{p.batch_reference}</td>
                          <td className="px-4 py-2.5 font-bold text-[#56B400]">₹{p.net_inr}</td>
                          <td className="px-4 py-2.5 font-semibold text-emerald-700">{p.status}</td>
                        </tr>
                      ))}
                      {(payoutSummary.payoutRequests || []).length === 0 &&
                        (payoutSummary.payouts || []).length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                              No payout requests or settlements yet.
                            </td>
                          </tr>
                        )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {selectedBookingDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-3 text-xs text-slate-700">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-[#0A2E5C]">
                Booking {selectedBookingDetail.booking_code}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedBookingDetail(null)}
                className="font-semibold text-slate-500"
              >
                Close
              </button>
            </div>
            <p><strong>Space:</strong> {selectedBookingDetail.space_title}</p>
            <p><strong>Driver:</strong> {selectedBookingDetail.customer_name}</p>
            <p><strong>Vehicle:</strong> {selectedBookingDetail.vehicle_registration}</p>
            <p>
              <strong>Schedule:</strong> {new Date(selectedBookingDetail.start_at).toLocaleString()} →{' '}
              {new Date(selectedBookingDetail.end_at).toLocaleString()}
            </p>
            <p>
              <strong>Status:</strong> {selectedBookingDetail.status}{' '}
              {selectedBookingDetail.status === 'EXPIRED' && '(Driver did not complete payment in 5 mins)'}
            </p>
            <p><strong>Your Earning:</strong> <span className="font-bold text-[#56B400]">₹{selectedBookingDetail.owner_share_inr}</span></p>
          </div>
        </div>
      )}

      {editingSpace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleResubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-3"
          >
            <h3 className="text-base font-bold text-[#0A2E5C]">Edit &amp; Resubmit Listing</h3>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Title"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              value={form.slotReference}
              onChange={(e) => setForm({ ...form, slotReference: e.target.value })}
              placeholder="Parking Number"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={form.flatNumber}
              onChange={(e) => setForm({ ...form, flatNumber: e.target.value })}
              placeholder="Flat Number"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              value={form.accessInstructions}
              onChange={(e) => setForm({ ...form, accessInstructions: e.target.value })}
              placeholder="Access Instructions"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditingSpace(null)}
                className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[#0052A5] py-2 text-xs font-semibold text-white"
              >
                Resubmit for Verification
              </button>
            </div>
          </form>
        </div>
      )}

      {managingSpace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0A2E5C]">{managingSpace.title}</h3>
                <p className="text-xs text-slate-500">
                  Add custom open dates, block out personal dates, or upload extra parking spot photos
                </p>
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
                  className="flex-1 rounded-lg bg-[#56B400] py-2 text-xs font-semibold text-white"
                >
                  Save Available Window
                </button>
                <button
                  type="button"
                  onClick={handleCustomBlockOut}
                  className="flex-1 rounded-lg bg-amber-600 py-2 text-xs font-semibold text-white"
                >
                  Block Period
                </button>
              </div>
            </form>

            <form onSubmit={handleAddPhoto} className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase text-slate-600">Add Primary Parking Spot Photo</h4>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#0052A5]"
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
                className="w-full rounded-lg bg-[#0052A5] py-2 text-xs font-semibold text-white disabled:opacity-40"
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
