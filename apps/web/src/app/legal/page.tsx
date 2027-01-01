'use client';

import React from 'react';
import { Navbar } from '@/components/Navbar';

export default function LegalPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-10 space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">
          Terms, Privacy &amp; Cancellation Policy
        </h1>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2 text-sm text-slate-700">
          <h2 className="text-base font-bold text-slate-900">1. Cancellation &amp; Refund Policy</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>2+ hours before arrival:</strong> 100% refund to your original Razorpay payment method.
            </li>
            <li>
              <strong>Less than 2 hours before arrival:</strong> 50% refund.
            </li>
            <li>
              <strong>After arrival window starts / No-show:</strong> No refund.
            </li>
            <li>
              <strong>Access denied at gate:</strong> Report an issue in My Bookings for immediate support &amp; full refund upon verification.
            </li>
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2 text-sm text-slate-700">
          <h2 className="text-base font-bold text-slate-900">2. Society &amp; RWA Compliance</h2>
          <p>
            Parking owners must hold valid ownership, lease, or written RWA/society permission before listing any parking spot. Drivers must follow society speed limits, parking spot boundaries, and security entry verification procedures.
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2 text-sm text-slate-700">
          <h2 className="text-base font-bold text-slate-900">3. Privacy &amp; Data Security</h2>
          <p>
            Security personnel only see your booking ID, assigned parking spot, time window, and vehicle registration number. Personal contact details and payment credentials are never shared or stored in raw form.
          </p>
        </section>
      </main>
    </div>
  );
}
