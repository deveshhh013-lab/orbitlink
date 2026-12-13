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
  const [authModal, setAuthModal] = useState(null); // 'login' | 'register' | 'forgot' | null
  const [authForm, setAuthForm] = useState(() => {
    const ref = new URLSearchParams(window.location.search).get('ref') || '';
    return { full_name: '', email: '', password: '', referral_code: ref, phone: '', code: '', new_password: '' };
  });
  const [resetStage, setResetStage] = useState(''); // '' | 'email_otp' | 'kyc_phone'
  const [resetMsg, setResetMsg] = useState('');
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
    setResetMsg('');
    try {
      if (authModal === 'forgot') {
        if (!resetStage) {
          const res = await api('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: authForm.email }) });
          setResetStage(res.method);
          setResetMsg(res.message);
        } else {
          const res = await api('/api/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({ email: authForm.email, phone: authForm.phone, code: authForm.code, new_password: authForm.new_password }),
          });
          setResetStage('');
          setAuthModal('login');
          setResetMsg(res.message);
        }
        return;
      }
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
            OrbitLink collects mandatory creator KYC details (name, contact, PAN, bank/UPI) before publishing products or AutoDM workflows. Customer and creator subscription payments process through Platform Owner's Razorpay gateway with a transparent 4% platform commission. Instagram AutoDM integrates via official Meta Graph API webhooks authorized by each creator.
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
    { icon: Sparkles, title: 'SuperLink Bio Storefront', desc: 'Custom orbitlink/username page with live preview, themes, testimonials & FAQs.' },
    { icon: Instagram, title: 'Instagram & Story AutoDM', desc: 'Comment-to-DM, Story Reply, Live triggers, Follow-Check & Email Capture.' },
    { icon: BookOpen, title: 'E-Books & Payment Pages', desc: 'Upload your own PDFs/files and sell via standalone /p/ checkout links.' },
    { icon: GraduationCap, title: 'Courses, Quizzes & Certificates', desc: 'Structured modules, interactive lesson player, quiz & verified certificates.' },
    { icon: Video, title: 'Webinars & Live Events', desc: 'Free or paid masterclasses with automatic Zoom/Meet link unlock.' },
    { icon: Calendar, title: '1:1 Coaching Bookings', desc: 'Pickable calendar slots with automatic Google Meet/Zoom confirmation.' },
    { icon: Users, title: 'Paid Telegram / Discord', desc: 'Auto-invite members on payment and manage/revoke access from your dashboard.' },
    { icon: Lock, title: 'Lead Magnets & Paywalls', desc: 'Capture emails with freebies or lock secret content behind Razorpay paywalls.' },
    { icon: Plug, title: 'Connected Apps Hub', desc: 'Connect Instagram, Telegram, Discord, Calendar, Zoom & Zapier/n8n webhooks.' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 via-pink-500 to-orange-500 flex items-center justify-center text-white font-black shadow">
              O
            </div>
            <span className="font-extrabold text-lg tracking-tight">OrbitLink</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {deferredPrompt && (
              <button
                onClick={() => deferredPrompt.prompt()}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-indigo-600" /> Install App
              </button>
            )}
            <button onClick={() => navigate('/u/aarav')} className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
              Live Demo Store
            </button>
            <button onClick={() => setAuthModal('login')} className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
              Sign In
            </button>
            <button onClick={() => setAuthModal('register')} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm cursor-pointer">
              Sign Up Free
            </button>
          </div>
        </div>
      </header>

      {/* SuperProfile-Style Split Hero with Interactive Phone Preview */}
      <section className="bg-slate-950 text-white py-14 px-4">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-indigo-300">
              <Sparkles className="w-3.5 h-3.5 text-orange-400" /> Everything You Need to Monetize Like SuperProfile
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
              Your Link-in-Bio, E-Books, Courses &{' '}
              <span className="bg-gradient-to-r from-indigo-400 via-pink-400 to-orange-400 bg-clip-text text-transparent">
                Instagram AutoDM
              </span>{' '}
              in One Place
            </h1>
            <p className="text-slate-300 text-sm sm:text-base max-w-xl mx-auto lg:mx-0">
              Sign up with your name & email, pick a plan via Razorpay (starting ₹0), sell digital products, courses, webinars, 1:1 bookings & Telegram clubs, and earn 5% referring other creators.
            </p>
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <button
                onClick={() => setAuthModal('register')}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-pink-600 to-orange-500 text-white font-bold text-sm shadow-lg inline-flex items-center gap-2 cursor-pointer"
              >
                Create Creator Account <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => demoLogin('creator')}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm cursor-pointer"
              >
                Try Creator Studio
              </button>
              <button
                onClick={() => demoLogin('admin')}
                className="px-5 py-3 rounded-xl bg-white text-slate-900 font-semibold text-sm cursor-pointer"
              >
                Owner Razorpay Treasury
              </button>
            </div>
          </div>

          {/* Interactive Phone Mockup */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-[310px] rounded-[2.4rem] border-[6px] border-slate-800 bg-gradient-to-b from-indigo-950 via-slate-900 to-slate-950 p-4 space-y-3 shadow-2xl">
              <div className="w-16 h-1.5 bg-white/20 rounded-full mx-auto" />
              <div className="flex items-center gap-3 pt-1">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 via-pink-500 to-orange-500 flex items-center justify-center font-black text-lg">A</div>
                <div>
                  <div className="font-bold text-sm flex items-center gap-1">Aarav Mehta <ShieldCheck className="w-4 h-4 text-indigo-400" /></div>
                  <div className="text-[11px] text-indigo-300">@aaravcreates • /u/aarav</div>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-pink-500/15 border border-pink-400/30 text-[11px] space-y-1">
                <div className="font-bold text-pink-300">⚡ AutoDM Triggered on Reel</div>
                <div className="text-slate-200">Comment "LINK" → Instant DM with E-Book checkout!</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-white text-slate-900 space-y-2 shadow">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-700">E-BOOK PDF</span>
                  <span className="font-black text-sm">₹299</span>
                </div>
                <div className="font-bold text-xs">Instagram Reels Growth Playbook</div>
                <button onClick={() => navigate('/u/aarav')} className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer">
                  Open Live @aarav Store →
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">🎓 Course + Cert</div>
                <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">📅 1:1 Booking</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* All SuperProfile Features */}
      <section className="max-w-6xl mx-auto py-14 px-4 space-y-8">
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Complete SuperProfile Feature Suite</h2>
          <p className="text-sm text-slate-500">Every creator monetization tool built in — without ad-management clutter.</p>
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

      {/* Pricing & 5% Referral */}
      <section className="bg-white border-t border-slate-200 py-14 px-4">
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-indigo-600">
              <Gift className="w-4 h-4" /> 5% Partner Referral Commission on Every Plan
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold">Transparent Creator Plans</h2>
            <p className="text-xs text-slate-500">4% platform commission on transactions • Sign up → Choose Plan & Pay via Razorpay → Launch</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                name: 'Free Starter',
                price: '₹0',
                sub: 'Forever free',
                items: ['Link-in-Bio storefront', '1 Reel AutoDM rule only', '1 Connected app', '4% platform fee'],
              },
              {
                name: 'Monthly Creator',
                price: '₹99',
                sub: '1st month, then ₹249/mo',
                highlight: true,
                items: ['Unlimited Reels AutoDM', 'E-Books, Courses & Webinars', '1:1 Bookings & Paid Communities', 'Standalone Payment Pages + 5% Referrals'],
              },
              {
                name: 'Premium Pro',
                price: '₹249',
                sub: '1st month, then ₹499/mo',
                items: ['Everything in Monthly Creator', 'Unlimited Connected Apps & Webhooks', 'GA4 & Meta Pixel Tracking', 'Priority Delivery & Email Broadcasts'],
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
                {authModal === 'register' ? 'Step 1: Create OrbitLink Account' : authModal === 'forgot' ? 'Reset OrbitLink Password' : 'Sign In to OrbitLink'}
              </h3>
              <button onClick={() => { setAuthModal(null); setResetStage(''); setAuthErr(''); }} className="text-xs text-slate-500 cursor-pointer">Close</button>
            </div>
            {resetMsg && <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{resetMsg}</div>}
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
              {authModal !== 'forgot' && (
                <input
                  required
                  type="password"
                  placeholder="Password (min 6 chars)"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              )}
              {authModal === 'forgot' && resetStage === 'email_otp' && (
                <input
                  required
                  placeholder="6-digit Email OTP Code"
                  value={authForm.code}
                  onChange={(e) => setAuthForm({ ...authForm, code: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              )}
              {authModal === 'forgot' && resetStage === 'kyc_phone' && (
                <input
                  required
                  placeholder="KYC Registered Phone Number"
                  value={authForm.phone}
                  onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              )}
              {authModal === 'forgot' && resetStage && (
                <input
                  required
                  type="password"
                  placeholder="New Password (min 6 chars)"
                  value={authForm.new_password}
                  onChange={(e) => setAuthForm({ ...authForm, new_password: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              )}
              {authModal === 'register' && (
                <input
                  placeholder="Referral Code (optional — 5% partner reward)"
                  value={authForm.referral_code}
                  onChange={(e) => setAuthForm({ ...authForm, referral_code: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                />
              )}
              {authErr && <div className="text-xs text-rose-600 font-medium">{authErr}</div>}
              <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer">
                {authModal === 'register'
                  ? 'Continue to Plan & Razorpay Payment →'
                  : authModal === 'forgot'
                    ? (resetStage ? 'Update Password' : 'Verify Account')
                    : 'Sign In'}
              </button>
            </form>
            <div className="pt-2 border-t flex items-center justify-between text-xs text-slate-600 gap-2 flex-wrap">
              <button onClick={() => { setAuthModal(authModal === 'register' ? 'login' : 'register'); setResetStage(''); setAuthErr(''); }} className="text-indigo-600 font-semibold cursor-pointer">
                {authModal === 'register' ? 'Already have an account? Sign In' : 'Need an account? Sign Up'}
              </button>
              <div className="flex items-center gap-3">
                {authModal === 'login' && (
                  <button onClick={() => { setAuthModal('forgot'); setResetStage(''); setAuthErr(''); }} className="text-slate-600 hover:underline cursor-pointer">
                    Forgot Password?
                  </button>
                )}
                <button onClick={() => demoLogin('creator')} className="font-semibold underline cursor-pointer">
                  1-Click Demo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
