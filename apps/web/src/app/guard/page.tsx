'use client';

import React, { useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, Search } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch } from '@/lib/api';

interface VerifyQrResult {
  booking_code: string;
  status: string;
  vehicle_registration: string;
  vehicle_type: string;
  start_at: string;
  end_at: string;
  slot_reference: string;
  space_title: string;
  society_name: string;
  isValidForEntry: boolean;
}

export default function GuardPage() {
  const [qrToken, setQrToken] = useState('');
  const [result, setResult] = useState<VerifyQrResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!qrToken.trim()) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await apiFetch<VerifyQrResult>('/bookings/verify-qr', {
        method: 'POST',
        body: JSON.stringify({ qrToken: qrToken.trim() }),
      });
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleGuardAction(action: 'CHECK_IN' | 'CHECK_OUT') {
    if (!result) return;
    setError('');
    try {
      const updated = await apiFetch<{ status: string }>('/bookings/guard-action', {
        method: 'POST',
        body: JSON.stringify({ qrToken: result.booking_code, action }),
      });
      setResult({ ...result, status: updated.status, isValidForEntry: false });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Guard action failed');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-xl px-4 py-10">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5 mb-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Society Security Gate Check-In</h1>
              <p className="text-xs text-slate-500">
                Enter or scan a driver&apos;s QR pass token (`PS-QR-...`) or Booking ID (`PS-BKG-...`)
              </p>
            </div>
          </div>

          <form onSubmit={handleVerify} className="mt-5 flex gap-2">
            <input
              value={qrToken}
              onChange={(e) => setQrToken(e.target.value)}
              placeholder="PS-QR-XXXXXX or PS-BKG-XXXXXX"
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase"
            />
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Checking...' : 'Verify'}
            </button>
          </form>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {result && (
            <div
              className={`mt-5 rounded-2xl border p-5 ${
                result.isValidForEntry
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : 'border-amber-200 bg-amber-50/70'
              }`}
            >
              <div className="flex items-center gap-2 mb-3">
                {result.isValidForEntry ? (
                  <>
                    <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                    <span className="text-base font-bold text-emerald-800">VALID FOR ENTRY</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-6 w-6 text-amber-600" />
                    <span className="text-base font-bold text-amber-800">
                      NOT ACTIVE NOW ({result.status})
                    </span>
                  </>
                )}
              </div>

              <div className="space-y-1.5 text-sm text-slate-800">
                <p>
                  <strong>Society:</strong> {result.society_name}
                </p>
                <p>
                  <strong>Assigned Slot:</strong> {result.slot_reference} ({result.space_title})
                </p>
                <p>
                  <strong>Vehicle Plate:</strong>{' '}
                  <span className="font-mono font-bold">{result.vehicle_registration}</span> (
                  {result.vehicle_type})
                </p>
                <p className="text-xs text-slate-600 pt-1">
                  Window: {new Date(result.start_at).toLocaleString()} →{' '}
                  {new Date(result.end_at).toLocaleString()}
                </p>
                <div className="pt-3 flex gap-2">
                  {result.status === 'CONFIRMED' && (
                    <button
                      onClick={() => handleGuardAction('CHECK_IN')}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Mark Checked-In
                    </button>
                  )}
                  {result.status === 'CHECKED_IN' && (
                    <button
                      onClick={() => handleGuardAction('CHECK_OUT')}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Mark Checked-Out (Complete)
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
