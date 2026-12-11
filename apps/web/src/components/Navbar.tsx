'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Car, ShieldCheck, Building2, CalendarCheck, LogIn, LogOut, Bell } from 'lucide-react';
import { apiFetch, AuthUser, clearAuth, getStoredUser, saveAuth } from '@/lib/api';

export function Navbar({ onAuthChange }: { onAuthChange?: (user: AuthUser | null) => void }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [authTab, setAuthTab] = useState<'SIGNIN' | 'SIGNUP'>('SIGNIN');
  const [loginMethod, setLoginMethod] = useState<'PASSWORD' | 'OTP'>('PASSWORD');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'CUSTOMER' | 'OWNER' | 'GUARD'>('CUSTOMER');
  const [otpSent, setOtpSent] = useState(false);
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
    const openListener = () => setShowModal(true);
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

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ name, mobile, email: email || undefined, password, role }),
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

  function handleLogout() {
    clearAuth();
    notifyAuthChanged(null);
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Car className="h-5 w-5" />
            </span>
            <span>Parking Spot</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-4 text-sm font-medium">
            <Link href="/" className="rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100">
              Find Parking
            </Link>
            {user && (
              <Link href="/bookings" className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100">
                <CalendarCheck className="h-4 w-4" />
                <span className="hidden sm:inline">My Bookings</span>
              </Link>
            )}
            {(user?.role === 'OWNER' || user?.role === 'ADMIN') && (
              <Link href="/owner" className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100">
                <Building2 className="h-4 w-4" />
                <span className="hidden sm:inline">Owner Portal</span>
              </Link>
            )}
            {user?.role === 'ADMIN' && (
              <Link href="/admin" className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100">
                <ShieldCheck className="h-4 w-4" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}
            {(user?.role === 'GUARD' || user?.role === 'ADMIN') && (
              <Link href="/guard" className="rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100">
                <span className="hidden sm:inline">Guard Gate</span>
              </Link>
            )}

            {user ? (
              <div className="relative flex items-center gap-2 pl-2 border-l border-slate-200">
                <button
                  onClick={handleToggleNotifs}
                  className="relative rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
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
                <span className="hidden md:inline rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                  {user.name} ({user.role})
                </span>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowModal(true)}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </button>
            )}
          </nav>
        </div>
      </header>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex gap-2">
                <button
                  onClick={() => { setAuthTab('SIGNIN'); setError(''); }}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold ${
                    authTab === 'SIGNIN' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Sign In
                </button>
                <button
                  onClick={() => { setAuthTab('SIGNUP'); setError(''); }}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold ${
                    authTab === 'SIGNUP' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Create Account
                </button>
              </div>
              <button onClick={() => setShowModal(false)} className="text-sm text-slate-500 hover:text-slate-700">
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
                  <button
                    onClick={() => handleVerifyOtp('+919999900004')}
                    className="rounded-md bg-white border border-amber-300 px-2 py-1 font-medium hover:bg-amber-100"
                  >
                    Security Guard
                  </button>
                </div>
              </div>
            )}

            {authTab === 'SIGNIN' ? (
              <div className="space-y-3">
                <div className="flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => { setLoginMethod('PASSWORD'); setError(''); }}
                    className={`flex-1 rounded-md py-1.5 ${
                      loginMethod === 'PASSWORD' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    Password
                  </button>
                  <button
                    type="button"
                    onClick={() => { setLoginMethod('OTP'); setOtpSent(false); setError(''); }}
                    className={`flex-1 rounded-md py-1.5 ${
                      loginMethod === 'OTP' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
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
                      className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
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
                        className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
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
                          className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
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
                      onChange={(e) => setRole(e.target.value as 'CUSTOMER' | 'OWNER' | 'GUARD')}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="CUSTOMER">Driver / Customer</option>
                      <option value="OWNER">Parking Owner</option>
                      <option value="GUARD">Security Guard</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="+919876543210"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="you@example.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Create Password (min 6 chars)
                  </label>
                  <input
                    required
                    minLength={6}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="Create a password"
                  />
                </div>
                <button
                  disabled={loading}
                  type="submit"
                  className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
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
