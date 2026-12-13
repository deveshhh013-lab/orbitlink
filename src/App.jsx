import React, { useEffect, useState } from 'react';
import {
  ArrowRight, BookOpen, Calendar, Check, Gift, GraduationCap,
  Instagram, Lock, Mail, Plug, ShieldCheck, Smartphone, Sparkles, Users, Video,
} from 'lucide-react';
import { api, getToken, setToken } from './api';
import Dashboard from './components/Dashboard';
import PublicStorefront from './components/PublicStorefront';

export default function App() {
  const [path, setPath] = useState(() => window.location.pathname);
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(Boolean(getToken()));
  const [authModal, setAuthModal] = useState(null); // 'login' | 'register' | null
  const [authForm, setAuthForm] = useState(() => {
    const ref = new URLSearchParams(window.location.search).get('ref') || '';
    return { full_name: '', email: '', password: '', referral_code: ref };
  });
  const [authErr, setAuthErr] = useState('');
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    const onInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setToken(''))
      .finally(() => setBooting(false));
  }, []);

  function navigate(nextPath) {
    window.history.pushState({}, '', nextPath);
    setPath(nextPath);
    window.scrollTo(0, 0);
  }

  async function submitAuth(e) {
    e.preventDefault();
    setAuthErr('');
    try {
      const endpoint = authModal === 'register' ? '/api/auth/register' : '/api/auth/login';
      const res = await api(endpoint, { method: 'POST', body: JSON.stringify(authForm) });
      setToken(res.token);
      setUser(res.user);
      setAuthModal(null);
    } catch (err) {
      setAuthErr(err.message);
    }
  }

  async function demoLogin(role = 'creator') {
    setAuthErr('');
    try {
      const res = await api('/api/auth/demo-login', { method: 'POST', body: JSON.stringify({ role }) });
      setToken(res.token);
      setUser(res.user);
      setAuthModal(null);
    } catch (err) {
      setAuthErr(err.message);
    }
  }

  async function handleLogout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setToken('');
    setUser(null);
    navigate('/');
  }

  if (path.startsWith('/u/')) {
    return <PublicStorefront mode="bio" identifier={path.slice(3)} navigate={navigate} />;
  }
  if (path.startsWith('/p/')) {
    return <PublicStorefront mode="payment" identifier={path.slice(3)} navigate={navigate} />;
  }
  if (path === '/privacy' || path === '/terms') {
    return (
      <div className="min-h-screen bg-slate-50 py-12 px-4">
        <div className="max-w-2xl mx-auto bg-white p-8 rounded-2xl border border-slate-200 space-y-4">
          <button onClick={() => navigate('/')} className="text-xs text-indigo-600 font-semibold cursor-pointer">← Back to OrbitLink</button>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {path === '/privacy' ? 'OrbitLink Privacy Policy' : 'OrbitLink Terms of Service'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            OrbitLink collects mandatory creator KYC details (name, contact, PAN, bank/UPI) solely for creator identity verification and payout settlement. Customer payments are processed via the Platform Owner's Razorpay gateway with a transparent 4% platform commission. Instagram AutoDM integrations operate strictly via official Meta Graph API webhooks authorized by each creator.
          </p>
        </div>
      </div>
    );
  }

  if (booting) {
    return <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center text-sm">Loading OrbitLink...</div>;
  }

  if (user) {
    return <Dashboard user={user} setUser={setUser} onLogout={handleLogout} navigate={navigate} />;
  }

  const features = [
    { icon: Sparkles, title: 'Link-in-Bio Storefront', desc: 'Custom orbitlink/username page with themes, testimonials, FAQs & links.' },
    { icon: Instagram, title: 'Instagram & Story AutoDM', desc: 'Comment-to-DM, Story Reply, Live triggers, Follow-Check & Email Capture.' },
    { icon: BookOpen, title: 'E-Books & Digital Files', desc: 'Upload your own PDFs/files and deliver automatically after Razorpay payment.' },
    { icon: GraduationCap, title: 'Online Courses', desc: 'Modules, lessons, drip schedules, quizzes & completion certificates.' },
    { icon: Video, title: 'Webinars & Live Events', desc: 'Free or paid masterclasses with automatic Zoom/Meet link unlock.' },
    { icon: Calendar, title: '1:1 Coaching Bookings', desc: 'Calendar slot booking with automatic meeting links & reminders.' },
    { icon: Users, title: 'Paid Telegram / Discord', desc: 'Monetize VIP groups with instant invite delivery upon checkout.' },
    { icon: Lock, title: 'Lead Magnets & Paywalls', desc: 'Capture emails with freebies or lock secret content behind paywalls.' },
    { icon: Plug, title: 'Connected Apps Hub', desc: 'Connect Instagram, Telegram, Discord, Calendar, Zoom & Zapier/n8n webhooks.' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 via-pink-500 to-orange-500 flex items-center justify-center text-white font-black shadow">
              O
            </div>
            <span className="font-extrabold text-lg tracking-tight">OrbitLink</span>
          </div>

          <div className="flex items-center gap-2.5">
            {deferredPrompt && (
              <button
                onClick={() => deferredPrompt.prompt()}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-indigo-600" /> Install App
              </button>
            )}
            <button onClick={() => navigate('/u/aarav')} className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
              Live Demo Bio
            </button>
            <button onClick={() => setAuthModal('login')} className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
              Sign In
            </button>
            <button onClick={() => setAuthModal('register')} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm cursor-pointer">
              Start Free
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-slate-950 text-white py-16 px-4">
        <div className="max-w-5xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-indigo-300">
            <Sparkles className="w-3.5 h-3.5 text-orange-400" /> SuperProfile-Class Creator Store + AutoDM • ₹0 Infrastructure Ready
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            Turn Every Instagram Comment Into{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-pink-400 to-orange-400 bg-clip-text text-transparent">
              Instant E-Book & Course Sales
            </span>
          </h1>
          <p className="text-slate-300 max-w-2xl mx-auto text-sm sm:text-base">
            OrbitLink gives creators a Link-in-Bio storefront, E-Book & Course selling, Standalone Payment Pages, Instagram AutoDM, Connected Apps Hub, and a 20% Partner Referral program—all settling into centralized Razorpay.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => demoLogin('creator')}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-pink-600 to-orange-500 text-white font-bold text-sm shadow-lg inline-flex items-center gap-2 cursor-pointer"
            >
              Try Demo Creator Dashboard <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => demoLogin('admin')}
              className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm cursor-pointer"
            >
              Platform Owner Treasury Demo
            </button>
            <button
              onClick={() => navigate('/u/aarav')}
              className="px-5 py-3 rounded-xl bg-white text-slate-900 font-semibold text-sm cursor-pointer"
            >
              Preview @aarav Storefront
            </button>
          </div>
        </div>
      </section>

      {/* All SuperProfile Features */}
      <section className="max-w-6xl mx-auto py-14 px-4 space-y-8">
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Everything Creators Need in OrbitLink</h2>
          <p className="text-sm text-slate-500">Built for creators, coaches & digital sellers (No Ad Runner clutter — pure organic growth & monetization).</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900">{f.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pricing & 20% Referral */}
      <section className="bg-white border-t border-slate-200 py-14 px-4">
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-indigo-600">
              <Gift className="w-4 h-4" /> 20% Lifetime Referral Commission on Every Plan
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold">Simple, Creator-Friendly Pricing</h2>
            <p className="text-xs text-slate-500">4% platform fee on transactions • Mandatory KYC onboarding • Centralized Razorpay</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                name: 'Free Starter',
                price: '₹0',
                sub: 'Forever free',
                items: ['Link-in-Bio storefront', '1 AutoDM Reel rule only', '1 Connected app', '4% platform fee'],
              },
              {
                name: 'Monthly Creator',
                price: '₹99',
                sub: '1st month, then ₹249/mo',
                highlight: true,
                items: ['Unlimited Reels AutoDM', 'E-Books, Courses & Webinars', '1:1 Bookings & Paid Communities', 'Standalone Payment Pages + 20% Referrals'],
              },
              {
                name: 'Premium Pro',
                price: '₹249',
                sub: '1st month, then ₹499/mo',
                items: ['Everything in Monthly Creator', 'Unlimited Connected Apps & Webhooks', 'GA4 & Meta Pixel Tracking', 'Priority Delivery & Broadcasts'],
              },
            ].map((p) => (
              <div key={p.name} className={`rounded-2xl p-6 border-2 flex flex-col justify-between ${p.highlight ? 'border-indigo-600 bg-slate-950 text-white shadow-xl' : 'border-slate-200 bg-slate-50'}`}>
                <div>
                  <div className="font-bold text-lg">{p.name}</div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-3xl font-black">{p.price}</span>
                    <span className={`text-xs ${p.highlight ? 'text-indigo-300' : 'text-slate-500'}`}>{p.sub}</span>
                  </div>
                  <ul className="mt-4 space-y-2 text-xs">
                    {p.items.map((it) => (
                      <li key={it} className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  onClick={() => setAuthModal('register')}
                  className={`mt-6 w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                    p.highlight ? 'bg-indigo-600 hover:bg-indigo-500 text-white' : 'bg-slate-900 text-white hover:bg-indigo-600'
                  }`}
                >
                  Get Started
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="py-8 px-4 text-center text-xs text-slate-500 border-t border-slate-200 space-x-4">
        <span>© 2026 OrbitLink</span>
        <button onClick={() => navigate('/privacy')} className="hover:underline cursor-pointer">Privacy Policy</button>
        <button onClick={() => navigate('/terms')} className="hover:underline cursor-pointer">Terms</button>
      </footer>

      {/* Auth Modal */}
      {authModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {authModal === 'register' ? 'Create OrbitLink Account' : 'Sign In to OrbitLink'}
              </h3>
              <button onClick={() => setAuthModal(null)} className="text-xs text-slate-500 cursor-pointer">Close</button>
            </div>
            <form onSubmit={submitAuth} className="space-y-3">
              {authModal === 'register' && (
                <input
                  required
                  placeholder="Full Name"
                  value={authForm.full_name}
                  onChange={(e) => setAuthForm({ ...authForm, full_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              )}
              <input
                required
                type="email"
                placeholder="Email address"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="password"
                placeholder="Password (min 6 chars)"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              {authModal === 'register' && (
                <input
                  placeholder="Referral Code (optional — 20% partner reward)"
                  value={authForm.referral_code}
                  onChange={(e) => setAuthForm({ ...authForm, referral_code: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                />
              )}
              {authErr && <div className="text-xs text-rose-600 font-medium">{authErr}</div>}
              <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer">
                {authModal === 'register' ? 'Create Account & Continue to KYC' : 'Sign In'}
              </button>
            </form>
            <div className="pt-2 border-t flex items-center justify-between text-xs text-slate-600">
              <button onClick={() => setAuthModal(authModal === 'register' ? 'login' : 'register')} className="text-indigo-600 font-semibold cursor-pointer">
                {authModal === 'register' ? 'Already have an account? Sign In' : 'Need an account? Sign Up'}
              </button>
              <button onClick={() => demoLogin('creator')} className="font-semibold underline cursor-pointer">
                1-Click Demo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
