'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Mail, Phone, FileText, HelpCircle, Download, Instagram, ShieldCheck } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function Footer() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installMsg, setInstallMsg] = useState('');

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function handleInstallPwa() {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallMsg('App installed!');
      }
      setInstallPrompt(null);
      return;
    }
    setInstallMsg('Use your browser menu ("Add to Home Screen" / "Install App") to install City Parking India.');
  }

  return (
    <footer className="mt-12 border-t border-slate-200 bg-white text-slate-600">
      <div className="mx-auto max-w-6xl px-4 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
        <div>
          <div className="font-bold text-sm text-[#0A2E5C]">City Parking India</div>
          <p className="mt-2 leading-relaxed text-slate-500">
            Find Your Spot. Book Your Space. Earn from Your Space. Technology-enabled marketplace for verified residential &amp; commercial parking across India.
          </p>
          <p className="mt-2 text-[11px] text-slate-400">New Delhi, India • cityparking.in</p>
        </div>

        <div>
          <div className="font-bold text-[#0A2E5C] uppercase tracking-wider text-[11px]">Quick Links &amp; Legal</div>
          <ul className="mt-2.5 space-y-2">
            <li>
              <Link href="/legal" className="inline-flex items-center gap-1.5 hover:text-[#0052A5]">
                <FileText className="h-3.5 w-3.5" /> Terms &amp; Conditions
              </Link>
            </li>
            <li>
              <Link href="/legal" className="inline-flex items-center gap-1.5 hover:text-[#0052A5]">
                <ShieldCheck className="h-3.5 w-3.5" /> Privacy &amp; Cancellation Policy
              </Link>
            </li>
            <li>
              <Link href="/bookings" className="inline-flex items-center gap-1.5 hover:text-[#0052A5]">
                <HelpCircle className="h-3.5 w-3.5" /> Driver &amp; Owner Guide / Support
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <div className="font-bold text-[#0A2E5C] uppercase tracking-wider text-[11px]">Support &amp; Social</div>
          <ul className="mt-2.5 space-y-2">
            <li>
              <a href="mailto:cityparkingindia@gmail.com" className="inline-flex items-center gap-1.5 hover:text-[#0052A5]">
                <Mail className="h-3.5 w-3.5" /> cityparkingindia@gmail.com
              </a>
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5" /> +91 1800-CITY-PARK
            </li>
            <li>
              <a
                href="https://www.instagram.com/cityparkingindia/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#0052A5]"
              >
                <Instagram className="h-3.5 w-3.5" /> @cityparkingindia
              </a>
            </li>
          </ul>
        </div>

        <div>
          <div className="font-bold text-[#0A2E5C] uppercase tracking-wider text-[11px]">Get the App</div>
          <p className="mt-2 text-slate-500">Install City Parking India for instant 1-tap booking &amp; QR pass access.</p>
          <button
            type="button"
            onClick={handleInstallPwa}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0052A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2E5C]"
          >
            <Download className="h-3.5 w-3.5" /> Install App (PWA)
          </button>
          {installMsg && <p className="mt-2 text-[11px] text-emerald-700">{installMsg}</p>}
        </div>
      </div>

      <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-center text-[11px] text-slate-500">
        © {new Date().getFullYear()} City Parking India. All rights reserved.
      </div>
    </footer>
  );
}
