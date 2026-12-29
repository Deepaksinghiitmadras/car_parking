'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { ShieldCheck, Building2, UserCircle, LogIn, LogOut, Bell, CheckCircle2 } from 'lucide-react';
import { apiFetch, AuthUser, clearAuth, getStoredUser, saveAuth } from '@/lib/api';

export function Navbar({ onAuthChange }: { onAuthChange?: (user: AuthUser | null) => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const isAdminPage = pathname?.startsWith('/admin');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [thankYouBanner, setThankYouBanner] = useState(false);

  const [authTab, setAuthTab] = useState<'SIGNIN' | 'SIGNUP'>('SIGNIN');
  const [loginMethod, setLoginMethod] = useState<'PASSWORD' | 'OTP'>('PASSWORD');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'CUSTOMER' | 'OWNER'>('CUSTOMER');
  const [referredBy, setReferredBy] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [signupOtpSent, setSignupOtpSent] = useState(false);
  const enableDemo = process.env.NEXT_PUBLIC_ENABLE_DEMO === 'true';

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [notifications, setNotifications] = useState<
    { id: string; title: string; body: string; is_read: boolean; created_at: string }[]
  >([]);
  const [showNotifs, setShowNotifs] = useState(false);

  function notifyAuthChanged(u: AuthUser | null) {
    setUser(u);
    onAuthChange?.(u);
    window.dispatchEvent(new CustomEvent('ps-auth-changed', { detail: u }));
    if (u?.role === 'OWNER' && typeof window !== 'undefined' && window.location.pathname === '/') {
      router.push('/owner');
    }
  }

  useEffect(() => {
    const u = getStoredUser();
    setUser(u);
    onAuthChange?.(u);
    if (u) {
      apiFetch<{ id: string; title: string; body: string; is_read: boolean; created_at: string }[]>(
        '/notifications',
      )
        .then(setNotifications)
        .catch(() => undefined);
    }
    const openListener = (ev: Event) => {
      const custom = ev as CustomEvent<{ role?: 'CUSTOMER' | 'OWNER'; tab?: 'SIGNIN' | 'SIGNUP' } | undefined>;
      if (custom.detail?.role) setRole(custom.detail.role);
      if (custom.detail?.tab) setAuthTab(custom.detail.tab);
      setShowModal(true);
    };
    window.addEventListener('ps-open-signin', openListener);
    return () => window.removeEventListener('ps-open-signin', openListener);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleToggleNotifs() {
    const next = !showNotifs;
    setShowNotifs(next);
    if (next && notifications.some((n) => !n.is_read)) {
      await apiFetch('/notifications/read-all', { method: 'PATCH' }).catch(() => undefined);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    }
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/login-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      saveAuth(res.accessToken, res.user);
      notifyAuthChanged(res.user);
      setShowModal(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  function validateAndFormatMobile(): string | null {
    const digits = mobile.replace(/\D/g, '');
    if (countryCode === '+91') {
      if (!/^[6-9]\d{9}$/.test(digits)) {
        setError('Please enter a valid 10-digit Indian mobile number (starting with 6–9).');
        return null;
      }
    } else if (digits.length < 7 || digits.length > 15) {
      setError('Please enter a valid mobile number (7–15 digits).');
      return null;
    }
    return `${countryCode}${digits}`;
  }

  async function handleSendSignupOtp() {
    const fullMobile = validateAndFormatMobile();
    if (!fullMobile) return;
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address to receive your verification OTP.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await apiFetch('/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier: email.trim().toLowerCase(), email: email.trim().toLowerCase() }),
      });
      setSignupOtpSent(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not send verification OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const fullMobile = validateAndFormatMobile();
    if (!fullMobile) return;
    if (!signupOtpSent || otp.trim().length < 4) {
      setError('Please click "Send OTP" and enter the Email OTP before creating your account.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          name,
          mobile: fullMobile,
          email: email.trim().toLowerCase(),
          password,
          role,
          otp: otp.trim(),
          referredBy: referredBy || undefined,
        }),
      });
      saveAuth(res.accessToken, res.user);
      notifyAuthChanged(res.user);
      setShowModal(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign up failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestOtp() {
    setError('');
    setLoading(true);
    try {
      await apiFetch('/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      });
      setOtpSent(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(customMobile?: string) {
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          identifier: customMobile || identifier,
          otp: customMobile ? '123456' : otp,
        }),
      });
      saveAuth(res.accessToken, res.user);
      notifyAuthChanged(res.user);
      setShowModal(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  }

  function confirmLogout() {
    clearAuth();
    notifyAuthChanged(null);
    setShowLogoutConfirm(false);
    setThankYouBanner(true);
    setTimeout(() => setThankYouBanner(false), 5000);
    router.push('/');
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-sky-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5">
          <Link
            href={user?.role === 'OWNER' ? '/owner' : '/'}
            className="flex items-center gap-2.5"
          >
            <img src="/logo.png" alt="City Parking India" className="h-9 w-auto object-contain" />
            <div className="leading-tight">
              <span className="block text-base font-extrabold text-[#0A2E5C]">
                City Parking <span className="text-[#56B400]">India</span>
              </span>
              <span className="hidden sm:block text-[10px] font-medium text-slate-500">
                Find Your Spot. Park with Ease.
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3 text-sm font-medium">
            {user?.role === 'CUSTOMER' && (
              <>
                <Link href="/" className="rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-sky-50">
                  Find Parking
                </Link>
                <Link
                  href="/bookings"
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-sky-50"
                >
                  <UserCircle className="h-4 w-4 text-[#0052A5]" />
                  <span>Profile</span>
                </Link>
              </>
            )}

            {user?.role === 'OWNER' && (
              <Link
                href="/owner"
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-sky-50"
              >
                <Building2 className="h-4 w-4 text-[#0052A5]" />
                <span>Owner Portal</span>
              </Link>
            )}

            {user?.role === 'ADMIN' && (
              <>
                <Link href="/" className="rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-sky-50">
                  Find Parking
                </Link>
                <Link href="/owner" className="rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-sky-50">
                  Owner Portal
                </Link>
                <Link
                  href="/admin"
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-sky-50"
                >
                  <ShieldCheck className="h-4 w-4 text-[#0052A5]" />
                  <span>Admin</span>
                </Link>
              </>
            )}

            {user ? (
              <div className="relative flex items-center gap-2 pl-2 border-l border-slate-200">
                <button
                  onClick={handleToggleNotifs}
                  className="relative rounded-lg p-1.5 text-slate-600 hover:bg-sky-50"
                  title="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {notifications.filter((n) => !n.is_read).length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-red-600 text-[9px] font-bold text-white flex items-center justify-center">
                      {notifications.filter((n) => !n.is_read).length}
                    </span>
                  )}
                </button>
                {showNotifs && (
                  <div className="absolute right-0 top-10 z-50 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                    <p className="text-xs font-bold text-slate-800 mb-2">Notifications</p>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500">No notifications yet.</p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto space-y-2">
                        {notifications.map((n) => (
                          <div key={n.id} className="rounded-lg bg-slate-50 p-2 text-xs">
                            <p className="font-semibold text-slate-900">{n.title}</p>
                            <p className="text-slate-600">{n.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <span className="hidden md:inline rounded-full bg-sky-50 border border-sky-200 px-2.5 py-1 text-xs font-semibold text-[#0A2E5C]">
                  {user.name}
                </span>
                <button
                  onClick={() => setShowLogoutConfirm(true)}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            ) : isAdminPage ? null : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setRole('CUSTOMER');
                    setAuthTab('SIGNIN');
                    setShowModal(true);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-[#0052A5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A2E5C]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Driver Sign In
                </button>
                <button
                  onClick={() => {
                    setRole('OWNER');
                    setAuthTab('SIGNIN');
                    setShowModal(true);
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-[#56B400] bg-lime-50 px-3 py-1.5 text-xs font-semibold text-[#3a7a00] hover:bg-lime-100"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Owner Sign In
                </button>
              </div>
            )}
          </nav>
        </div>
      </header>

      {thankYouBanner && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2.5 text-center text-sm text-emerald-800 flex items-center justify-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>Thank you for using City Parking India! Drive safe and see you again soon.</span>
        </div>
      )}

      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Confirm Logout</h3>
            <p className="text-sm text-slate-600">
              Are you sure you want to log out of your City Parking India account?
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Stay Signed In
              </button>
              <button
                onClick={confirmLogout}
                className="flex-1 rounded-xl bg-red-600 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Yes, Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setAuthTab('SIGNIN');
                    setError('');
                  }}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold ${
                    authTab === 'SIGNIN'
                      ? 'bg-[#0052A5] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {role === 'OWNER' ? 'Owner Sign In' : 'Driver Sign In'}
                </button>
                <button
                  onClick={() => {
                    setAuthTab('SIGNUP');
                    setError('');
                  }}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold ${
                    authTab === 'SIGNUP'
                      ? 'bg-[#56B400] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Create Account
                </button>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-sm text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>

            {enableDemo && (
              <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                <p className="font-semibold mb-1.5">Quick Demo Accounts:</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => handleVerifyOtp('+919999900003')}
                    className="rounded-md bg-white border border-amber-300 px-2 py-1 font-medium hover:bg-amber-100"
                  >
                    Customer
                  </button>
                  <button
                    onClick={() => handleVerifyOtp('+919999900002')}
                    className="rounded-md bg-white border border-amber-300 px-2 py-1 font-medium hover:bg-amber-100"
                  >
                    Space Owner
                  </button>
                </div>
              </div>
            )}

            {authTab === 'SIGNIN' ? (
              <div className="space-y-3">
                <div className="flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('PASSWORD');
                      setError('');
                    }}
                    className={`flex-1 rounded-md py-1.5 ${
                      loginMethod === 'PASSWORD'
                        ? 'bg-white shadow-sm text-slate-900'
                        : 'text-slate-600'
                    }`}
                  >
                    Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('OTP');
                      setOtpSent(false);
                      setError('');
                    }}
                    className={`flex-1 rounded-md py-1.5 ${
                      loginMethod === 'OTP'
                        ? 'bg-white shadow-sm text-slate-900'
                        : 'text-slate-600'
                    }`}
                  >
                    Email / Mobile OTP
                  </button>
                </div>

                {loginMethod === 'PASSWORD' ? (
                  <form onSubmit={handlePasswordLogin} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email or Mobile Number
                      </label>
                      <input
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        placeholder="you@example.com or +919876543210"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                      <input
                        required
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        placeholder="Enter your password"
                      />
                    </div>
                    <button
                      disabled={loading}
                      type="submit"
                      className="w-full rounded-lg bg-[#0052A5] py-2.5 text-sm font-semibold text-white hover:bg-[#0A2E5C] disabled:opacity-50"
                    >
                      {loading ? 'Signing In...' : 'Sign In'}
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email or Mobile Number
                      </label>
                      <input
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        placeholder="you@example.com or +919876543210"
                      />
                    </div>
                    {!otpSent ? (
                      <button
                        disabled={loading || !identifier.trim()}
                        onClick={handleRequestOtp}
                        className="w-full rounded-lg bg-[#0052A5] py-2.5 text-sm font-semibold text-white hover:bg-[#0A2E5C] disabled:opacity-50"
                      >
                        {loading ? 'Sending...' : 'Send OTP'}
                      </button>
                    ) : (
                      <>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Enter 6-Digit OTP
                          </label>
                          <input
                            value={otp}
                            onChange={(e) => setOtp(e.target.value)}
                            placeholder="6-digit code"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <button
                          disabled={loading}
                          onClick={() => handleVerifyOtp()}
                          className="w-full rounded-lg bg-[#56B400] py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {loading ? 'Verifying...' : 'Verify & Sign In'}
                        </button>
                      </>
                    )}
                  </div>
                )}
                {error && <p className="text-xs text-red-600">{error}</p>}
              </div>
            ) : (
              <form onSubmit={handleSignup} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder="Your name"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">I am a</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as 'CUSTOMER' | 'OWNER')}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="CUSTOMER">Driver / Customer</option>
                      <option value="OWNER">Parking Owner</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number {countryCode === '+91' ? '(10 digits)' : ''}
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-700"
                    >
                      <option value="+91">🇮🇳 +91</option>
                      <option value="+1">🇺🇸 +1</option>
                      <option value="+44">🇬🇧 +44</option>
                      <option value="+971">🇦🇪 +971</option>
                      <option value="+65">🇸🇬 +65</option>
                      <option value="+61">🇦🇺 +61</option>
                    </select>
                    <input
                      required
                      type="tel"
                      inputMode="numeric"
                      maxLength={countryCode === '+91' ? 10 : 15}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder={countryCode === '+91' ? '9876543210 (10 digits)' : 'Mobile digits'}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address (OTP Required)</label>
                  <div className="flex gap-1.5">
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder="you@example.com"
                    />
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleSendSignupOtp}
                      className="rounded-lg border border-blue-200 bg-sky-50 px-2.5 py-2 text-xs font-semibold text-[#0052A5] hover:bg-sky-100 shrink-0 disabled:opacity-50"
                    >
                      {signupOtpSent ? 'Resend OTP' : 'Send OTP'}
                    </button>
                  </div>
                </div>
                {signupOtpSent && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Verification OTP (sent to email/phone)
                    </label>
                    <input
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder="6-digit verification code"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password (min 6 chars)
                    </label>
                    <input
                      required
                      minLength={6}
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder="Create password"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Referral Code (Optional)
                    </label>
                    <input
                      value={referredBy}
                      onChange={(e) => setReferredBy(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                      placeholder="CITY-XXXXXX"
                    />
                  </div>
                </div>
                <button
                  disabled={loading}
                  type="submit"
                  className="w-full rounded-lg bg-[#56B400] py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {loading ? 'Creating Account...' : 'Create Account'}
                </button>
                {error && <p className="text-xs text-red-600">{error}</p>}
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
