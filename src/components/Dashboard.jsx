import React, { useEffect, useState } from 'react';
import {
  BarChart3, BookOpen, Check, CheckCircle2, Copy, CreditCard, ExternalLink,
  Gift, Instagram, Link2, LogOut, Mail, Plug, Plus, Send,
  ShieldAlert, ShieldCheck, Smartphone, Sparkles, Trash2, Upload, Users,
} from 'lucide-react';
import { api, subscribeWithRazorpay } from '../api';

const PRODUCT_TYPES = [
  { id: 'ebook', label: 'E-Book (PDF Upload)' },
  { id: 'digital', label: 'Digital Product / Template' },
  { id: 'course', label: 'Online Course (Modules + Quiz + Cert)' },
  { id: 'webinar', label: 'Webinar / Live Event' },
  { id: 'booking', label: '1:1 Booking Session' },
  { id: 'community', label: 'Paid Telegram / Discord Community' },
  { id: 'lead_magnet', label: 'Free Lead Magnet' },
  { id: 'locked_content', label: 'Locked Content (Paywall)' },
];

export default function Dashboard({ user, setUser, onLogout, navigate }) {
  const [tab, setTab] = useState('overview');
  const [banner, setBanner] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [igError, setIgError] = useState('');
  const [payingPlan, setPayingPlan] = useState('');

  const [dash, setDash] = useState({ stats: {}, orders: [] });
  const [links, setLinks] = useState([]);
  const [products, setProducts] = useState([]);
  const [automations, setAutomations] = useState([]);
  const [dmLogs, setDmLogs] = useState([]);
  const [integrations, setIntegrations] = useState([]);
  const [appDrafts, setAppDrafts] = useState({});
  const [igAccounts, setIgAccounts] = useState([]);
  const [igMedia, setIgMedia] = useState([]);
  const [igModalOpen, setIgModalOpen] = useState(false);
  const [igNewHandle, setIgNewHandle] = useState('');
  const [igModalNotice, setIgModalNotice] = useState('');
  const [leadsData, setLeadsData] = useState({ leads: [], broadcasts: [] });
  const [communityMembers, setCommunityMembers] = useState([]);
  const [referrals, setReferrals] = useState({ referral_code: user.referral_code, commission_pct: 20, referred_users: [], commissions: [], total_earned: 0 });
  const [plans, setPlans] = useState([]);
  const [adminData, setAdminData] = useState(null);

  const [kyc, setKyc] = useState({
    full_name: user.full_name || '',
    phone: user.phone || '',
    username: user.username || '',
    display_name: user.display_name || user.full_name || '',
    bio: user.bio || '',
    instagram_handle: user.instagram_handle || '',
    category: user.category || 'Creator & Educator',
    city_state: user.city_state || '',
    pan_number: user.pan_number || '',
    bank_account: user.bank_account || '',
    bank_ifsc: user.bank_ifsc || '',
    upi_id: user.upi_id || '',
    terms_accepted: Boolean(user.terms_accepted),
  });

  const [profileCfg, setProfileCfg] = useState({
    theme: user.theme || 'light',
    ga_pixel_id: user.ga_pixel_id || '',
    meta_pixel_id: user.meta_pixel_id || '',
  });

  const [newLink, setNewLink] = useState({ title: '', subtitle: '', url: '' });
  const [newProd, setNewProd] = useState({
    type: 'ebook', title: '', subtitle: '', description: '', price: 299, compare_price: 599,
    coupon_code: '', coupon_discount_pct: 0, bump_title: '', bump_price: 0,
    checkout_question: '', file_url: '', file_name: '', meeting_url: '', community_url: '', locked_body: '',
    course_modules_text: 'Module 1: Getting Started | Lesson 1, Lesson 2',
    course_quiz_q: 'Ready to apply this framework?',
    course_quiz_opts: 'Yes, let us launch!, Need review',
    booking_slots_text: 'Mon 6:00 PM IST, Wed 7:30 PM IST, Sat 11:00 AM IST',
    webinar_date: 'Sunday, 7:00 PM IST',
    community_platform: 'Telegram',
  });
  const [uploadingFile, setUploadingFile] = useState(false);

  const [newAuto, setNewAuto] = useState({
    ig_account: '', name: '', trigger_type: 'comment', post_label: 'All Posts & Reels', keywords: 'GUIDE, LINK',
    match_any: false, public_reply: 'Sent to your DM! 🚀',
    dm_message: 'Hey {{username}}! Here is the resource you requested:',
    cta_label: 'Open Link', cta_url: '', follow_check: true, collect_email: true,
    followup_message: 'Hey {{username}}, did you check out the link I sent?',
  });
  const [simForm, setSimForm] = useState({ trigger_type: 'comment', ig_handle: '@rahul_demo', comment_text: 'Send LINK please!' });
  const [simOutput, setSimOutput] = useState(null);
  const [broadcastForm, setBroadcastForm] = useState({ subject: '', body: '' });

  async function refreshAll() {
    try {
      const [d, l, p, a, i, ld, ref, pl, cm, iga] = await Promise.all([
        api('/api/dashboard'),
        api('/api/links'),
        api('/api/products'),
        api('/api/automations'),
        api('/api/integrations'),
        api('/api/leads'),
        api('/api/referrals'),
        api('/api/plans'),
        api('/api/community-members'),
        api('/api/instagram-accounts'),
      ]);
      setDash(d);
      setLinks(l.links || []);
      setProducts(p.products || []);
      setAutomations(a.automations || []);
      setDmLogs(a.logs || []);
      setIntegrations(i.integrations || []);
      const drafts = {};
      for (const item of i.integrations || []) {
        drafts[item.provider] = item.config?.handle || item.config?.channel || item.config?.webhook_url || item.config?.calendar_email || '';
      }
      setAppDrafts(drafts);
      setLeadsData(ld);
      setReferrals(ref);
      setPlans(pl.plans || []);
      setCommunityMembers(cm.members || []);
      const accs = iga.accounts || [];
      setIgAccounts(accs);
      if (accs.length > 0) {
        setNewAuto((prev) => (prev.ig_account ? prev : { ...prev, ig_account: accs[0].handle }));
        loadMediaForAccount(accs[0].id);
      }
      if (user.role === 'admin') {
        const adm = await api('/api/admin/overview');
        setAdminData(adm);
      }
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  useEffect(() => {
    refreshAll();
    const params = new URLSearchParams(window.location.search);
    if (params.get('ig_connected') === '1') {
      setTab('apps');
      const handle = params.get('ig_handle') || '';
      notify(`Instagram account ${handle} connected successfully!`.replace('  ', ' '));
      window.history.replaceState({}, '', window.location.pathname);
    } else if (params.get('ig_error')) {
      setTab('apps');
      setIgError(params.get('ig_error'));
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [user.id]);

  async function loadMediaForAccount(accId) {
    if (!accId) return;
    try {
      const res = await api(`/api/instagram-accounts/${accId}/media`);
      setIgMedia(res.items || []);
      if (res.items?.[0]) {
        setNewAuto((prev) => ({ ...prev, post_label: res.items[0].label }));
      }
    } catch {
      setIgMedia([]);
    }
  }

  async function addInstagramHandle(e) {
    e.preventDefault();
    setErrMsg('');
    try {
      const res = await api('/api/instagram-accounts', { method: 'POST', body: JSON.stringify({ handle: igNewHandle }) });
      setIgAccounts(res.accounts || []);
      setIgNewHandle('');
      setIgModalOpen(false);
      notify('Instagram account linked for AutoDM!');
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function startInstagramOAuth() {
    setErrMsg('');
    setIgError('');
    setIgModalNotice('');
    try {
      const res = await api('/api/integrations/instagram/auth-url');
      if (res.configured && res.url) {
        window.location.href = res.url;
        return;
      }
      const msg = `Callback Ready: ${res.redirect_uri} — Add META_APP_ID & META_APP_SECRET (or INSTAGRAM_APP_ID & INSTAGRAM_APP_SECRET) in Environment.`;
      setIgModalNotice(msg);
      notify(msg);
    } catch (err) {
      setIgModalNotice(err.message);
      setErrMsg(err.message);
    }
  }

  function notify(msg) {
    setErrMsg('');
    setBanner(msg);
    setTimeout(() => setBanner(''), 4500);
  }

  async function subscribePlan(planId) {
    setErrMsg('');
    setPayingPlan(planId);
    try {
      const res = await subscribeWithRazorpay(planId, user, 'intro');
      setUser(res.user);
      notify(`Activated ${planId.toUpperCase()} plan (Collected via Platform Owner Razorpay).`);
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setPayingPlan('');
    }
  }

  async function submitKyc(e) {
    e.preventDefault();
    setErrMsg('');
    try {
      const res = await api('/api/kyc', { method: 'POST', body: JSON.stringify(kyc) });
      setUser(res.user);
      notify('Creator KYC & profile verified! You can now publish links, E-Books, and AutoDMs.');
      setTab('store');
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function saveAppearance(e) {
    e.preventDefault();
    try {
      const res = await api('/api/profile', { method: 'POST', body: JSON.stringify(profileCfg) });
      setUser(res.user);
      notify('Theme & tracking pixels updated.');
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    setErrMsg('');
    try {
      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await api('/api/upload', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, dataBase64 }),
      });
      setNewProd((prev) => ({ ...prev, file_url: res.file_url, file_name: res.file_name }));
      notify(`Uploaded ${res.file_name} successfully!`);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setUploadingFile(false);
    }
  }

  async function createLink(e) {
    e.preventDefault();
    try {
      await api('/api/links', { method: 'POST', body: JSON.stringify(newLink) });
      setNewLink({ title: '', subtitle: '', url: '' });
      notify('Bio link published.');
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function createProduct(e) {
    e.preventDefault();
    const meta = {};
    if (newProd.type === 'course') {
      meta.certificate = true;
      meta.drip = 'Self-Paced / Drip Ready';
      meta.modules = newProd.course_modules_text.split('\n').filter(Boolean).map((line) => {
        const [titlePart, lessonsPart] = line.split('|');
        return {
          title: (titlePart || 'Module').trim(),
          lessons: (lessonsPart || 'Lesson 1').split(',').map((s) => s.trim()).filter(Boolean),
        };
      });
      meta.quiz = {
        question: newProd.course_quiz_q,
        options: newProd.course_quiz_opts.split(',').map((s) => s.trim()).filter(Boolean),
        answerIndex: 0,
      };
    } else if (newProd.type === 'booking') {
      meta.slots = newProd.booking_slots_text.split(',').map((s) => s.trim()).filter(Boolean);
    } else if (newProd.type === 'webinar') {
      meta.date = newProd.webinar_date;
    } else if (newProd.type === 'community') {
      meta.platform = newProd.community_platform;
    }

    try {
      await api('/api/products', { method: 'POST', body: JSON.stringify({ ...newProd, meta }) });
      setNewProd((prev) => ({
        ...prev,
        title: '', subtitle: '', description: '', file_url: '', file_name: '',
        meeting_url: '', community_url: '', locked_body: '',
      }));
      notify('Product & standalone Payment Page published!');
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function createAutomation(e) {
    e.preventDefault();
    try {
      await api('/api/automations', { method: 'POST', body: JSON.stringify(newAuto) });
      notify('AutoDM flow published!');
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function runSimulation(e) {
    e.preventDefault();
    try {
      const res = await api('/api/automations/simulate', { method: 'POST', body: JSON.stringify(simForm) });
      setSimOutput(res);
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function saveIntegration(intObj, overrides) {
    try {
      const res = await api('/api/integrations', {
        method: 'POST',
        body: JSON.stringify({
          provider: intObj.provider,
          label: intObj.label,
          connected: overrides.connected ?? intObj.connected,
          config: overrides.config ?? intObj.config,
        }),
      });
      setIntegrations(res.integrations);
      notify(`${intObj.label} updated.`);
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function sendBroadcast(e) {
    e.preventDefault();
    try {
      await api('/api/broadcasts', { method: 'POST', body: JSON.stringify(broadcastForm) });
      setBroadcastForm({ subject: '', body: '' });
      notify('Email broadcast queued for all captured leads!');
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  // Mandatory Step 2 Onboarding: Creator signs up (Name+Email) -> Selects Plan & Pays via Razorpay -> Enters Dashboard
  if (!user.plan_selected && user.role !== 'admin') {
    return (
      <div className="min-h-screen bg-slate-950 text-white py-12 px-4 flex flex-col items-center justify-center">
        <div className="max-w-5xl w-full space-y-8">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-indigo-300">
              Step 2 of 2 • Choose Your OrbitLink Plan
            </div>
            <h1 className="text-3xl sm:text-4xl font-black">Welcome, {user.full_name || user.email}!</h1>
            <p className="text-sm text-slate-300">Select your plan and complete Razorpay checkout to unlock your SuperProfile-style Creator Dashboard.</p>
          </div>

          {errMsg && <div className="p-3.5 rounded-xl bg-rose-500/20 border border-rose-400 text-rose-200 text-sm text-center">{errMsg}</div>}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {plans.map((pl) => {
              const highlight = pl.id === 'creator';
              return (
                <div key={pl.id} className={`rounded-3xl p-6 border-2 flex flex-col justify-between ${highlight ? 'border-indigo-500 bg-gradient-to-b from-indigo-950/90 to-slate-900 shadow-2xl' : 'border-white/15 bg-white/5'}`}>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="font-extrabold text-lg">{pl.name}</div>
                      {highlight && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500 text-white">POPULAR</span>}
                    </div>
                    <div>
                      {pl.introPrice > 0 ? (
                        <div>
                          <span className="text-3xl font-black text-white">₹{pl.introPrice}</span>
                          <span className="text-xs text-indigo-300"> 1st month, then ₹{pl.price}/mo</span>
                        </div>
                      ) : (
                        <span className="text-3xl font-black text-white">₹0</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{pl.description}</p>
                    <div className="text-[11px] text-emerald-300 flex items-center gap-1.5 pt-1">
                      <Check className="w-3.5 h-3.5" /> 4% platform fee • 5% partner referral rewards
                    </div>
                  </div>
                  <button
                    disabled={payingPlan === pl.id}
                    onClick={() => subscribePlan(pl.id)}
                    className={`mt-6 w-full py-3 rounded-xl text-xs font-bold cursor-pointer ${
                      highlight ? 'bg-gradient-to-r from-indigo-500 via-pink-500 to-orange-500 text-white' : 'bg-white text-slate-900 hover:bg-slate-200'
                    }`}
                  >
                    {payingPlan === pl.id
                      ? 'Opening Razorpay...'
                      : pl.introPrice > 0
                        ? `Pay ₹${pl.introPrice} via Razorpay & Enter`
                        : 'Start Free Starter (1 Reel) →'}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="text-center">
            <button onClick={onLogout} className="text-xs text-slate-400 hover:text-white underline cursor-pointer">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    { id: 'overview', label: 'Analytics & Sales', icon: BarChart3 },
    { id: 'store', label: 'SuperLink & Store', icon: BookOpen },
    { id: 'autodm', label: 'Instagram AutoDM', icon: Instagram },
    { id: 'apps', label: 'Connected Apps', icon: Plug },
    { id: 'leads', label: 'Leads, Emails & VIP', icon: Mail },
    { id: 'referrals', label: 'Refer 5% & Plans', icon: Gift },
    { id: 'kyc', label: user.kyc_completed ? 'KYC & Appearance' : 'Complete KYC *', icon: ShieldCheck },
  ];
  if (user.role === 'admin') {
    navItems.push({ id: 'admin', label: 'Razorpay Treasury', icon: CreditCard });
  }

  const refUrl = `${window.location.origin}/?ref=${referrals.referral_code || user.referral_code}`;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-slate-950 text-slate-200 flex flex-col justify-between p-4 shrink-0">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-pink-500 to-orange-500 flex items-center justify-center font-black text-white shadow">
              O
            </div>
            <div>
              <div className="font-extrabold text-white leading-none">OrbitLink</div>
              <div className="text-[10px] text-indigo-300 mt-1 uppercase tracking-wider">{user.plan} Plan</div>
            </div>
          </div>

          <nav className="grid grid-cols-2 md:grid-cols-1 gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left transition cursor-pointer ${
                    active ? 'bg-indigo-600 text-white shadow' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-2 mt-6">
          {user.username && (
            <button
              onClick={() => navigate(`/u/${user.username}`)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
            >
              <span>Open /u/{user.username}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-rose-300 hover:bg-rose-500/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
        {!user.kyc_completed && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Complete KYC Before Publishing:</strong> Explore everything freely! Submit your full profile, PAN & Bank/UPI when ready to publish links, E-Books, or AutoDM funnels.
              </div>
            </div>
            <button onClick={() => setTab('kyc')} className="px-3.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer">
              Complete KYC Now
            </button>
          </div>
        )}
        {banner && <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">{banner}</div>}
        {errMsg && <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">{errMsg}</div>}
        {igError && (
          <div data-testid="ig-connect-error" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="flex-1">Instagram connect nahi hua: {igError}</span>
            <div className="flex gap-2">
              <button data-testid="ig-connect-retry" type="button" onClick={startInstagramOAuth} className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer">
                Dobara koshish karein
              </button>
              <button type="button" onClick={() => setIgError('')} className="px-3 py-2 rounded-xl bg-white border border-rose-200 text-xs font-semibold cursor-pointer">
                Band karein
              </button>
            </div>
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Creator Studio — {user.display_name || user.full_name || user.email}</h1>
                <p className="text-sm text-slate-500">All customer sales collect into Platform Owner's Razorpay (4% platform commission).</p>
              </div>
              {user.username && (
                <button
                  onClick={() => navigate(`/u/${user.username}`)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Open Live SuperLink <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Gross Sales', `₹${dash.stats.gross_revenue || 0}`, 'Collected via Razorpay'],
                ['Net Creator Balance', `₹${dash.stats.net_earnings || 0}`, `After 4% fee (₹${dash.stats.platform_fees || 0})`],
                ['AutoDMs Triggered', dash.stats.dms_sent || 0, 'Comment, Story & Live'],
                ['5% Referral Earned', `₹${dash.stats.referral_earned || 0}`, `${dash.stats.leads_captured || 0} leads • ${dash.stats.profile_views || 0} views`],
              ].map(([title, val, sub]) => (
                <div key={title} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                  <div className="text-xs font-medium text-slate-500">{title}</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">{val}</div>
                  <div className="text-[11px] text-indigo-600 mt-1">{sub}</div>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
              <h2 className="font-bold text-slate-900 mb-3">Recent Razorpay Orders</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b">
                    <tr>
                      <th className="py-2">Buyer</th>
                      <th className="py-2">Offering</th>
                      <th className="py-2">Gross</th>
                      <th className="py-2">4% Fee</th>
                      <th className="py-2">Creator Net</th>
                      <th className="py-2">Mode</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dash.orders.map((o) => (
                      <tr key={o.id} className="border-b last:border-0">
                        <td className="py-2.5 font-medium">{o.buyer_name} <span className="text-slate-400">({o.buyer_email})</span></td>
                        <td className="py-2.5">{o.product_title}</td>
                        <td className="py-2.5 font-semibold">₹{o.gross_amount}</td>
                        <td className="py-2.5 text-slate-500">₹{o.platform_fee}</td>
                        <td className="py-2.5 text-emerald-600 font-semibold">₹{o.creator_net}</td>
                        <td className="py-2.5 uppercase text-[10px] font-bold text-indigo-600">{o.payment_mode}</td>
                      </tr>
                    ))}
                    {dash.orders.length === 0 && (
                      <tr><td colSpan={6} className="py-4 text-center text-slate-400">No orders yet. Create an E-Book or Course in SuperLink & Store!</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SUPERLINK & STORE WITH LIVE MOBILE PHONE PREVIEW */}
        {tab === 'store' && (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 space-y-6">
              {/* Create Product / Course / Webinar / 1:1 / Community / E-Book */}
              <form onSubmit={createProduct} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
                <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><Plus className="w-4 h-4 text-fuchsia-600" /> Add Offering & Payment Page</h2>
                <select value={newProd.type} onChange={(e) => setNewProd({ ...newProd, type: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">
                  {PRODUCT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input required placeholder="Title (e.g. Viral Reels E-Book)" value={newProd.title} onChange={(e) => setNewProd({ ...newProd, title: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <input placeholder="Subtitle" value={newProd.subtitle} onChange={(e) => setNewProd({ ...newProd, subtitle: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <textarea rows={2} placeholder="Description" value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Selling / Discounted Price (₹)</label>
                    <input type="number" min="0" placeholder="e.g. 299" value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Original Price (₹ — Optional)</label>
                    <input type="number" min="0" placeholder="0 if no discount" value={newProd.compare_price} onChange={(e) => setNewProd({ ...newProd, compare_price: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                </div>
                {Number(newProd.compare_price) > Number(newProd.price) && Number(newProd.compare_price) > 0 && (
                  <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                    Public Page Discount Badge Preview: <span className="font-extrabold">{Math.round(((Number(newProd.compare_price) - Number(newProd.price)) / Number(newProd.compare_price)) * 100)}% OFF</span> (₹{newProd.compare_price} → ₹{newProd.price})
                  </div>
                )}

                {(newProd.type === 'ebook' || newProd.type === 'digital' || newProd.type === 'lead_magnet') && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <Upload className="w-4 h-4 text-indigo-600" />
                      <span>{uploadingFile ? 'Uploading...' : 'Upload E-Book / PDF / File (up to 10MB)'}</span>
                      <input type="file" onChange={handleFileSelect} className="hidden" />
                    </label>
                    <input placeholder="Or paste File URL" value={newProd.file_url} onChange={(e) => setNewProd({ ...newProd, file_url: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                  </div>
                )}

                {newProd.type === 'course' && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                    <div className="font-bold text-emerald-900">Course Modules, Quiz & Certificate</div>
                    <textarea rows={2} placeholder="Module 1: Title | Lesson 1, Lesson 2" value={newProd.course_modules_text} onChange={(e) => setNewProd({ ...newProd, course_modules_text: e.target.value })} className="w-full rounded-lg border border-emerald-200 bg-white p-2" />
                    <input placeholder="Completion Quiz Question" value={newProd.course_quiz_q} onChange={(e) => setNewProd({ ...newProd, course_quiz_q: e.target.value })} className="w-full rounded-lg border border-emerald-200 bg-white p-2" />
                    <input placeholder="Options (comma separated, 1st is correct)" value={newProd.course_quiz_opts} onChange={(e) => setNewProd({ ...newProd, course_quiz_opts: e.target.value })} className="w-full rounded-lg border border-emerald-200 bg-white p-2" />
                  </div>
                )}

                {newProd.type === 'booking' && (
                  <div className="space-y-2">
                    <input placeholder="Available 1:1 Slots (comma separated)" value={newProd.booking_slots_text} onChange={(e) => setNewProd({ ...newProd, booking_slots_text: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                    <input placeholder="Google Meet / Zoom Link" value={newProd.meeting_url} onChange={(e) => setNewProd({ ...newProd, meeting_url: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                )}

                {newProd.type === 'webinar' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input placeholder="Webinar Date & Time" value={newProd.webinar_date} onChange={(e) => setNewProd({ ...newProd, webinar_date: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input placeholder="Zoom / Live Stream Link" value={newProd.meeting_url} onChange={(e) => setNewProd({ ...newProd, meeting_url: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                )}

                {newProd.type === 'community' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select value={newProd.community_platform} onChange={(e) => setNewProd({ ...newProd, community_platform: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                      <option value="Telegram">Telegram Group / Channel</option>
                      <option value="Discord">Discord Server</option>
                    </select>
                    <input placeholder="Invite URL (unlocked on payment)" value={newProd.community_url} onChange={(e) => setNewProd({ ...newProd, community_url: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                )}

                {newProd.type === 'locked_content' && (
                  <textarea rows={2} placeholder="Secret paywalled text revealed after Razorpay payment..." value={newProd.locked_body} onChange={(e) => setNewProd({ ...newProd, locked_body: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                )}

                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="Coupon Code (e.g. SAVE20)" value={newProd.coupon_code} onChange={(e) => setNewProd({ ...newProd, coupon_code: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase" />
                  <input type="number" placeholder="Discount %" value={newProd.coupon_discount_pct} onChange={(e) => setNewProd({ ...newProd, coupon_discount_pct: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                </div>

                <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white text-sm font-semibold cursor-pointer">
                  Publish Offering & Payment Page
                </button>
              </form>

              {/* Bio Links */}
              <form onSubmit={createLink} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
                <h3 className="font-extrabold text-slate-900 flex items-center gap-2"><Link2 className="w-4 h-4 text-indigo-600" /> Bio Links</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input required placeholder="Title" value={newLink.title} onChange={(e) => setNewLink({ ...newLink, title: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                  <input placeholder="Subtitle" value={newLink.subtitle} onChange={(e) => setNewLink({ ...newLink, subtitle: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                  <input required placeholder="https://..." value={newLink.url} onChange={(e) => setNewLink({ ...newLink, url: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer">Add Link</button>
                <div className="space-y-1.5 pt-2">
                  {links.map((l) => (
                    <div key={l.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 border">
                      <span><strong>{l.title}</strong> • {l.clicks} clicks</span>
                      <button type="button" onClick={() => api(`/api/links/${l.id}`, { method: 'DELETE' }).then(refreshAll)} className="text-rose-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              </form>

              {/* Existing Products List */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <h3 className="font-extrabold text-slate-900">Your Published Storefront Items ({products.length})</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {products.map((p) => (
                    <div key={p.id} className="p-3.5 rounded-xl border border-slate-200 flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">{p.type}</span>
                        <div className="font-bold text-sm">{p.title}</div>
                        <div className="text-xs text-slate-500">
                          ₹{p.price}
                          {p.compare_price > p.price && (
                            <> <span className="line-through">₹{p.compare_price}</span> <span className="text-emerald-600 font-bold">({Math.round(((p.compare_price - p.price) / p.compare_price) * 100)}% OFF)</span></>
                          )}
                          {' '}• {p.sales_count} sales
                        </div>
                        <button onClick={() => navigate(`/p/${p.slug}`)} className="text-xs text-indigo-600 underline inline-flex items-center gap-1 cursor-pointer">
                          /p/{p.slug} <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                      <button onClick={() => api(`/api/products/${p.id}`, { method: 'DELETE' }).then(refreshAll)} className="text-rose-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* LIVE MOBILE PHONE PREVIEW (SuperProfile-style) */}
            <div className="xl:col-span-1">
              <div className="sticky top-6 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5"><Smartphone className="w-4 h-4 text-indigo-600" /> Live Mobile Storefront Preview</span>
                  {user.username && (
                    <button onClick={() => navigate(`/u/${user.username}`)} className="text-indigo-600 underline cursor-pointer">Full Page</button>
                  )}
                </div>
                <div className="mx-auto w-full max-w-[300px] rounded-[2.2rem] border-[6px] border-slate-900 bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 text-white p-4 space-y-3 shadow-2xl min-h-[520px] max-h-[600px] overflow-y-auto">
                  <div className="w-16 h-1.5 bg-white/20 rounded-full mx-auto" />
                  <div className="text-center space-y-1 pt-1">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-indigo-500 via-pink-500 to-orange-500 flex items-center justify-center font-black text-lg">
                      {(user.display_name || user.full_name || 'O').slice(0, 1).toUpperCase()}
                    </div>
                    <div className="font-bold text-sm">{user.display_name || user.full_name || 'Your Name'}</div>
                    <div className="text-[11px] text-indigo-300">{user.instagram_handle || '@yourhandle'}</div>
                    <div className="text-[11px] text-slate-300 line-clamp-2">{user.bio || 'Creator bio appears here'}</div>
                  </div>
                  {links.map((l) => (
                    <div key={l.id} className="p-2.5 rounded-xl bg-white/10 border border-white/15 text-[11px] font-semibold flex justify-between items-center">
                      <span className="truncate">{l.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                    </div>
                  ))}
                  <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 pt-1">Products & Offerings</div>
                  {products.slice(0, 5).map((p) => (
                    <div key={p.id} className="p-3 rounded-2xl bg-white text-slate-900 space-y-1">
                      <div className="flex justify-between items-start gap-2">
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">{p.type}</span>
                        <span className="text-xs font-extrabold">
                          {p.price === 0 ? 'FREE' : `₹${p.price}`}
                          {p.compare_price > p.price && (
                            <span className="ml-1 text-[9px] text-emerald-600 font-bold">{Math.round(((p.compare_price - p.price) / p.compare_price) * 100)}% OFF</span>
                          )}
                        </span>
                      </div>
                      <div className="font-bold text-xs leading-snug">{p.title}</div>
                      <div className="w-full py-1.5 rounded-lg bg-indigo-600 text-white text-[10px] font-bold text-center">
                        {p.price === 0 ? 'Get Free' : 'Buy via Razorpay'}
                      </div>
                    </div>
                  ))}
                  {products.length === 0 && (
                    <div className="text-[11px] text-center text-slate-400 py-8">Add your first E-Book or Course to see it live here!</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* INSTAGRAM AUTODM + VISUAL FLOW + SIMULATOR */}
        {tab === 'autodm' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={createAutomation} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><Instagram className="w-4 h-4 text-pink-600" /> AutoDM Funnel Builder</h2>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={startInstagramOAuth} className="px-2.5 py-1 rounded-full bg-gradient-to-r from-pink-600 to-orange-500 text-white text-[11px] font-bold cursor-pointer">
                    Connect Instagram
                  </button>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {user.plan === 'starter' ? `${automations.length}/1 Free Reel Limit` : 'Unlimited Reels'}
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600">1. Select Instagram Account</label>
                <div className="flex gap-2">
                  <select
                    value={newAuto.ig_account}
                    onChange={(e) => {
                      const handle = e.target.value;
                      setNewAuto({ ...newAuto, ig_account: handle });
                      const found = igAccounts.find((a) => a.handle === handle);
                      if (found) loadMediaForAccount(found.id);
                    }}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium"
                  >
                    <option value="">All Connected IG Accounts</option>
                    {igAccounts.map((acc) => (
                      <option key={acc.id} value={acc.handle}>{acc.handle} ({acc.mode})</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => setIgModalOpen(true)} className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer">
                    + Add IG
                  </button>
                </div>
              </div>
              <input required placeholder="Rule Name (e.g. Reel #1 E-Book DM)" value={newAuto.name} onChange={(e) => setNewAuto({ ...newAuto, name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2.5">
                <select value={newAuto.trigger_type} onChange={(e) => setNewAuto({ ...newAuto, trigger_type: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="comment">Post / Reel Comment</option>
                  <option value="story_reply">Story Reply</option>
                  <option value="live">IG Live Comment</option>
                  <option value="dm">Incoming DM Keyword</option>
                </select>
                {igMedia.length > 0 ? (
                  <select value={newAuto.post_label} onChange={(e) => setNewAuto({ ...newAuto, post_label: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    {igMedia.map((m) => (
                      <option key={m.id} value={m.label}>{m.label}</option>
                    ))}
                  </select>
                ) : (
                  <input placeholder="Target Reel / Post / Story" value={newAuto.post_label} onChange={(e) => setNewAuto({ ...newAuto, post_label: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewAuto({ ...newAuto, match_any: false })}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${!newAuto.match_any ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-600'}`}
                >
                  Specific Keywords
                </button>
                <button
                  type="button"
                  onClick={() => setNewAuto({ ...newAuto, match_any: true })}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${newAuto.match_any ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-600'}`}
                >
                  Any Comment / Any Word
                </button>
              </div>
              {!newAuto.match_any && (
                <input required placeholder="Trigger Keywords (e.g. GUIDE, LINK, PRICE)" value={newAuto.keywords} onChange={(e) => setNewAuto({ ...newAuto, keywords: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              )}
              <input placeholder="Public Comment Reply" value={newAuto.public_reply} onChange={(e) => setNewAuto({ ...newAuto, public_reply: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <textarea required rows={2} placeholder="DM Message (use {{username}})" value={newAuto.dm_message} onChange={(e) => setNewAuto({ ...newAuto, dm_message: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600">Attach Your E-Book / Digital Product (Optional)</label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const prod = products.find((p) => String(p.id) === e.target.value);
                    if (!prod) return;
                    setNewAuto((prev) => ({
                      ...prev,
                      cta_label: prod.price === 0 ? `Get Free: ${prod.title}` : `Get ${prod.title} (₹${prod.price})`,
                      cta_url: `/p/${prod.slug}`,
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Choose E-Book / Course / Link to Auto-Fill DM --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.title} ({p.type} • {p.price === 0 ? 'FREE' : `₹${p.price}`})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input placeholder="DM Button Label" value={newAuto.cta_label} onChange={(e) => setNewAuto({ ...newAuto, cta_label: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Button Link (/p/...)" value={newAuto.cta_url} onChange={(e) => setNewAuto({ ...newAuto, cta_url: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <input placeholder="Auto Follow-up DM (optional)" value={newAuto.followup_message} onChange={(e) => setNewAuto({ ...newAuto, followup_message: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={newAuto.follow_check} onChange={(e) => setNewAuto({ ...newAuto, follow_check: e.target.checked })} /> Follow-Check Gate</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={newAuto.collect_email} onChange={(e) => setNewAuto({ ...newAuto, collect_email: e.target.checked })} /> Capture Email in DM</label>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-pink-600 to-orange-500 text-white text-sm font-semibold cursor-pointer">
                Publish AutoDM Flow
              </button>

              <div className="pt-3 border-t space-y-2">
                {automations.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-slate-50 border text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">{a.name} <span className="text-indigo-600">({a.trigger_type})</span></div>
                      <div className="text-slate-500">Trigger: {a.match_any ? 'ANY COMMENT / RANDOM WORD' : (a.keywords || 'ANY')} • {a.triggered_count} sent</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => api(`/api/automations/${a.id}/toggle`, { method: 'PATCH' }).then(refreshAll)} className={`px-2 py-1 rounded-lg font-semibold cursor-pointer ${a.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                        {a.active ? 'Active' : 'Paused'}
                      </button>
                      <button type="button" onClick={() => api(`/api/automations/${a.id}`, { method: 'DELETE' }).then(refreshAll)} className="text-rose-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </form>

            <div className="space-y-5">
              {/* Visual AutoDM Flow Preview */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5 shadow-sm">
                <div className="text-xs font-extrabold uppercase text-slate-500">Live Instagram Flow Sequence</div>
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-pink-50 border border-pink-200">1. Trigger ({newAuto.trigger_type}): <strong>{newAuto.match_any ? 'Any comment / random word' : (newAuto.keywords || 'Specific keyword')}</strong></div>
                  {newAuto.public_reply && <div className="p-2.5 rounded-xl bg-slate-50 border">2. Public Comment Reply: "{newAuto.public_reply}"</div>}
                  {newAuto.follow_check && <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">3. Follow-Check Gate: Prompts user to follow first</div>}
                  {newAuto.collect_email && <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200">4. Lead Capture: Collects email in DM</div>}
                  <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">5. Instant DM + CTA Button: <strong>{newAuto.cta_label || 'Open Link'}</strong></div>
                </div>
              </div>

              <form onSubmit={runSimulation} className="bg-slate-950 text-white rounded-2xl p-5 space-y-3 shadow-sm">
                <h2 className="font-extrabold flex items-center gap-2"><Sparkles className="w-4 h-4 text-orange-400" /> Live Comment-to-DM Simulator</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <select value={simForm.trigger_type} onChange={(e) => setSimForm({ ...simForm, trigger_type: e.target.value })} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm">
                    <option value="comment">Comment on Reel</option>
                    <option value="story_reply">Story Reply</option>
                    <option value="live">IG Live</option>
                  </select>
                  <input value={simForm.ig_handle} onChange={(e) => setSimForm({ ...simForm, ig_handle: e.target.value })} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm" placeholder="@username" />
                </div>
                <input value={simForm.comment_text} onChange={(e) => setSimForm({ ...simForm, comment_text: e.target.value })} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm" placeholder="Type follower comment..." />
                <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5" /> Test AutoDM Trigger
                </button>
                {simOutput && (
                  <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 text-xs space-y-1.5">
                    {simOutput.matched ? (
                      <>
                        <div className="text-emerald-300 font-bold">Matched Rule: {simOutput.rule}</div>
                        {simOutput.public_reply && <div><strong>Public Reply:</strong> {simOutput.public_reply}</div>}
                        <div><strong>DM Sent:</strong> {simOutput.dm_sent}</div>
                        {simOutput.cta_url && <div><strong>DM Button:</strong> {simOutput.cta_label || 'Open'} ({simOutput.cta_url})</div>}
                      </>
                    ) : (
                      <div className="text-amber-300">{simOutput.message}</div>
                    )}
                  </div>
                )}
              </form>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5 text-xs shadow-sm">
                <div className="font-extrabold text-slate-900">Free Meta Graph API Webhook</div>
                <div className="p-2 rounded-lg bg-slate-100 font-mono break-all">{window.location.origin}/api/webhooks/instagram</div>
                <div className="text-slate-500">DM Logs Recorded: {dmLogs.length}</div>
              </div>
            </div>
          </div>
        )}

        {/* CONNECTED APPS */}
        {tab === 'apps' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Connected External Apps Hub</h2>
              <p className="text-xs text-slate-500">
                Connect Instagram, Telegram, Discord, Google Calendar, Zoom, or Zapier/Make/n8n Webhooks.
                {user.plan === 'starter' && ' (Free Starter allows 1 connected app.)'}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {integrations.map((appItem) => {
                const draftVal = appDrafts[appItem.provider] ?? '';
                const cfgKey = appItem.provider === 'webhook' ? 'webhook_url' : appItem.provider === 'telegram' ? 'channel' : appItem.provider === 'google_calendar' || appItem.provider === 'zoom' ? 'calendar_email' : 'handle';
                return (
                <div key={appItem.provider} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-slate-900">{appItem.provider === 'instagram' ? 'Instagram' : appItem.label}</div>
                    <div className="flex items-center gap-2">
                      {appItem.provider === 'instagram' && (
                        <button
                          type="button"
                          onClick={() => setIgModalOpen(true)}
                          className="px-3 py-1 rounded-full bg-gradient-to-r from-pink-600 to-orange-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Connect Instagram
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => saveIntegration(appItem, {
                          connected: !appItem.connected,
                          config: { ...appItem.config, [cfgKey]: draftVal.trim() },
                        })}
                        className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                          appItem.connected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-900 text-white hover:bg-indigo-600'
                        }`}
                      >
                        {appItem.connected ? 'Connected (Disconnect)' : 'Verify & Connect'}
                      </button>
                    </div>
                  </div>
                  {appItem.provider === 'instagram' && (
                    <div className="space-y-2">
                      <div className="text-[11px] text-slate-500">
                        Click <strong>Connect Instagram</strong> to open the Instagram connection popup (supports multiple accounts, no Facebook Page needed).
                      </div>
                      {igAccounts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {igAccounts.map((acc) => (
                            <span key={acc.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-pink-50 border border-pink-200 text-[11px] font-semibold text-pink-800">
                              {acc.handle}
                              <button
                                type="button"
                                onClick={() => api(`/api/instagram-accounts/${acc.id}`, { method: 'DELETE' }).then(refreshAll)}
                                className="text-rose-500 hover:text-rose-700 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <input
                    placeholder={
                      appItem.provider === 'webhook'
                        ? 'Required: https://hooks.zapier.com/...'
                        : appItem.provider === 'telegram'
                          ? 'Required: @channel_username or t.me/...'
                          : appItem.provider === 'discord'
                            ? 'Required: Discord Server ID or invite URL'
                            : appItem.provider === 'google_calendar' || appItem.provider === 'zoom'
                              ? 'Required: account@gmail.com'
                              : 'Required: @instagram_username'
                    }
                    value={draftVal}
                    onChange={(e) => setAppDrafts({ ...appDrafts, [appItem.provider]: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              ); })}
            </div>
          </div>
        )}

        {/* LEADS, EMAIL BROADCASTS & PAID COMMUNITY ACCESS */}
        {tab === 'leads' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={sendBroadcast} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm h-fit">
                <h2 className="font-extrabold text-slate-900">Email Marketing Broadcast</h2>
                <input required placeholder="Email Subject" value={broadcastForm.subject} onChange={(e) => setBroadcastForm({ ...broadcastForm, subject: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <textarea required rows={4} placeholder="Write message to all captured leads & buyers..." value={broadcastForm.body} onChange={(e) => setBroadcastForm({ ...broadcastForm, body: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <button type="submit" className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer">
                  Send to {leadsData.leads.length} Leads
                </button>
              </form>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-extrabold text-slate-900">Captured Leads & Buyers ({leadsData.leads.length})</h2>
                  {leadsData.leads.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const csv = ['Name,Email,Handle,Source,CreatedAt', ...leadsData.leads.map((l) => `"${(l.name || '').replace(/"/g, '""')}","${l.email}","${l.ig_handle || ''}","${l.source}","${l.created_at}"`)].join('\n');
                        const blob = new Blob([csv], { type: 'text/csv' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'orbitlink-leads.csv';
                        a.click();
                      }}
                      className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Export CSV
                    </button>
                  )}
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {leadsData.leads.map((ld) => (
                    <div key={ld.id} className="p-3 rounded-xl bg-slate-50 border text-xs flex justify-between">
                      <div>
                        <div className="font-bold">{ld.name || 'Subscriber'}</div>
                        <div className="text-slate-500">{ld.email} {ld.ig_handle}</div>
                      </div>
                      <span className="text-[10px] font-semibold text-indigo-600">{ld.source}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><Users className="w-4 h-4 text-sky-600" /> Paid Telegram / Discord Community Access Manager</h2>
              <div className="space-y-2 text-xs">
                {communityMembers.map((m) => (
                  <div key={m.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border">
                    <div>
                      <div className="font-bold">{m.member_name} ({m.handle || m.member_email})</div>
                      <div className="text-slate-500">{m.community_title} • {m.platform}</div>
                    </div>
                    <button
                      onClick={() => api(`/api/community-members/${m.id}/toggle`, { method: 'PATCH' }).then(refreshAll)}
                      className={`px-3 py-1 rounded-full font-semibold cursor-pointer ${m.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}
                    >
                      {m.status === 'active' ? 'Active (Click to Revoke)' : 'Revoked'}
                    </button>
                  </div>
                ))}
                {communityMembers.length === 0 && <div className="text-slate-400">No paid community members yet.</div>}
              </div>
            </div>
          </div>
        )}

        {/* REFER 5% & PLANS (RAZORPAY CHECKOUT) */}
        {tab === 'referrals' && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-fuchsia-950 text-white rounded-2xl p-6 space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-orange-300">
                <Gift className="w-4 h-4" /> Partner & Referral Program — Earn 5%
              </div>
              <h2 className="text-xl font-extrabold">Invite Creators & Earn 5% of Every Plan They Select</h2>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="px-3 py-2 rounded-xl bg-white/10 text-xs flex-1 break-all">{refUrl}</code>
                <button
                  onClick={() => { navigator.clipboard?.writeText(refUrl); notify('Referral link copied!'); }}
                  className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Link
                </button>
              </div>
              <div className="text-sm font-bold text-emerald-300 pt-1">Total 5% Referral Earnings: ₹{referrals.total_earned || 0}</div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {plans.map((pl) => {
                const current = user.plan === pl.id;
                return (
                  <div key={pl.id} className={`bg-white rounded-2xl p-5 border-2 flex flex-col justify-between ${current ? 'border-indigo-600 shadow-md' : 'border-slate-200'}`}>
                    <div>
                      <div className="font-extrabold text-slate-900 text-lg">{pl.name}</div>
                      <div className="mt-2">
                        {pl.introPrice > 0 ? (
                          <div>
                            <span className="text-2xl font-black text-indigo-600">₹{pl.introPrice}</span>
                            <span className="text-xs text-slate-500"> 1st month, then ₹{pl.price}/mo</span>
                          </div>
                        ) : (
                          <span className="text-2xl font-black text-slate-900">₹0 / mo</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-2 leading-relaxed">{pl.description}</p>
                    </div>
                    <button
                      disabled={current || payingPlan === pl.id}
                      onClick={() => subscribePlan(pl.id)}
                      className={`mt-4 w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        current ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-900 text-white hover:bg-indigo-600'
                      }`}
                    >
                      {current ? 'Current Active Plan' : payingPlan === pl.id ? 'Opening Razorpay...' : pl.introPrice > 0 ? `Pay ₹${pl.introPrice} via Razorpay` : `Switch to ${pl.name}`}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-bold text-slate-900 mb-3">5% Referral Commission Ledger</h3>
              <div className="space-y-2 text-xs">
                {referrals.commissions.map((c) => (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border">
                    <div>
                      <div className="font-bold">{c.referred_name || c.referred_email}</div>
                      <div className="text-slate-500">Selected {c.plan_selected} plan (₹{c.plan_amount})</div>
                    </div>
                    <div className="text-emerald-600 font-extrabold">+₹{c.commission_amount} (5%)</div>
                  </div>
                ))}
                {referrals.commissions.length === 0 && <div className="text-slate-400">No referral commissions yet.</div>}
              </div>
            </div>
          </div>
        )}

        {/* MANDATORY KYC & APPEARANCE */}
        {tab === 'kyc' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={submitKyc} className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <h2 className="text-lg font-extrabold text-slate-900">Mandatory Creator KYC & Payout Details</h2>
              <p className="text-xs text-slate-500">Required before publishing your public SuperLink, E-Books, or AutoDM rules.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder="Full Legal Name *" value={kyc.full_name} onChange={(e) => setKyc({ ...kyc, full_name: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input required placeholder="Mobile Number *" value={kyc.phone} onChange={(e) => setKyc({ ...kyc, phone: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input required placeholder="Unique Username (e.g. rahul) *" value={kyc.username} onChange={(e) => setKyc({ ...kyc, username: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input required placeholder="Instagram Handle (@...) *" value={kyc.instagram_handle} onChange={(e) => setKyc({ ...kyc, instagram_handle: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input required placeholder="Display Name *" value={kyc.display_name} onChange={(e) => setKyc({ ...kyc, display_name: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input required placeholder="City & State *" value={kyc.city_state} onChange={(e) => setKyc({ ...kyc, city_state: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input required placeholder="PAN Number *" value={kyc.pan_number} onChange={(e) => setKyc({ ...kyc, pan_number: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase" />
                <input placeholder="UPI ID (e.g. name@okicici)" value={kyc.upi_id} onChange={(e) => setKyc({ ...kyc, upi_id: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Bank Account Number" value={kyc.bank_account} onChange={(e) => setKyc({ ...kyc, bank_account: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Bank IFSC Code" value={kyc.bank_ifsc} onChange={(e) => setKyc({ ...kyc, bank_ifsc: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase" />
              </div>
              <textarea rows={2} placeholder="Creator Bio..." value={kyc.bio} onChange={(e) => setKyc({ ...kyc, bio: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input type="checkbox" checked={kyc.terms_accepted} onChange={(e) => setKyc({ ...kyc, terms_accepted: e.target.checked })} />
                <span>I accept OrbitLink Terms, Privacy Policy & 4% platform fee collected via Platform Razorpay.</span>
              </label>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer hover:bg-indigo-700">
                Save Mandatory KYC & Publish Storefront
              </button>
            </form>

            <form onSubmit={saveAppearance} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm h-fit">
              <h2 className="text-lg font-extrabold text-slate-900">Theme & Tracking Pixels</h2>
              <select value={profileCfg.theme} onChange={(e) => setProfileCfg({ ...profileCfg, theme: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="light">Crisp Light</option>
                <option value="dark">Deep Charcoal Dark</option>
                <option value="gradient">Electric Indigo Gradient</option>
                <option value="sunset">Instagram Pink-Orange Sunset</option>
              </select>
              <input placeholder="Google Analytics ID (G-...)" value={profileCfg.ga_pixel_id} onChange={(e) => setProfileCfg({ ...profileCfg, ga_pixel_id: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input placeholder="Meta Pixel ID (Tracking Only)" value={profileCfg.meta_pixel_id} onChange={(e) => setProfileCfg({ ...profileCfg, meta_pixel_id: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer">
                Save Appearance
              </button>
            </form>
          </div>
        )}

        {/* ADMIN RAZORPAY TREASURY */}
        {tab === 'admin' && adminData && (
          <div className="space-y-6">
            <h2 className="text-xl font-extrabold text-slate-900">Platform Owner Razorpay Treasury & KYC Audit</h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                ['Total Razorpay Collected', `₹${adminData.treasury.total_razorpay_collected}`],
                ['4% Platform Commission', `₹${adminData.treasury.platform_fees_earned}`],
                ['Subscription Revenue', `₹${adminData.treasury.subscription_revenue}`],
                ['5% Referral Commissions', `₹${adminData.treasury.referral_commissions_5pct}`],
                ['Total Creators', adminData.treasury.total_creators || 0],
                ['Total Leads / Emails', adminData.treasury.total_leads || 0],
              ].map(([k, v]) => (
                <div key={k} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                  <div className="text-xs text-slate-500">{k}</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">{v}</div>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
              <h3 className="font-bold mb-3 text-sm">Creators Payout Ledger & Mandatory KYC Details</h3>
              <table className="w-full text-xs text-left">
                <thead className="border-b text-slate-500">
                  <tr>
                    <th className="py-2">Creator</th>
                    <th className="py-2">Plan</th>
                    <th className="py-2">UPI / Bank / PAN</th>
                    <th className="py-2">Pending Payout</th>
                    <th className="py-2">Settled</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {adminData.creators.map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2.5 font-semibold">{c.full_name || c.email} <span className="text-slate-400">({c.instagram_handle || 'No IG'})</span></td>
                      <td className="py-2.5 uppercase">{c.plan} (₹{c.plan_price})</td>
                      <td className="py-2.5">{c.upi_id || `${c.bank_account} ${c.bank_ifsc}`} • {c.pan_number}</td>
                      <td className="py-2.5 font-bold text-amber-600">₹{c.pending_payout || 0}</td>
                      <td className="py-2.5 font-bold text-emerald-600">₹{c.paid_payout || 0}</td>
                      <td className="py-2.5">
                        {c.pending_payout > 0 ? (
                          <button
                            onClick={() => api(`/api/admin/mark-payout/${c.id}`, { method: 'POST' }).then(() => { notify('Marked creator payout as settled!'); refreshAll(); })}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        ) : (
                          <span className="text-emerald-600 font-semibold">Done</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {adminData.recent_orders?.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
                <h3 className="font-bold mb-3 text-sm">Per-Customer Razorpay Collections</h3>
                <table className="w-full text-xs text-left">
                  <thead className="border-b text-slate-500">
                    <tr>
                      <th className="py-2">Customer</th>
                      <th className="py-2">For Creator</th>
                      <th className="py-2">Product</th>
                      <th className="py-2">Paid (₹)</th>
                      <th className="py-2">Creator Net</th>
                      <th className="py-2">Payout</th>
                    </tr>
                  </thead>
                  <tbody>
                    {adminData.recent_orders.map((o) => (
                      <tr key={o.id} className="border-b last:border-0">
                        <td className="py-2">{o.buyer_name} ({o.buyer_email})</td>
                        <td className="py-2 font-semibold">{o.creator_name || o.creator_username}</td>
                        <td className="py-2">{o.product_title}</td>
                        <td className="py-2 font-bold">₹{o.gross_amount}</td>
                        <td className="py-2 text-emerald-600 font-semibold">₹{o.creator_net}</td>
                        <td className="py-2 uppercase text-[10px] font-bold">{o.payout_status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* CONNECT INSTAGRAM POPUP MODAL */}
        {igModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Instagram className="w-5 h-5 text-pink-600" /> Connect Instagram Account
                </h3>
                <button onClick={() => setIgModalOpen(false)} className="text-xs text-slate-500 cursor-pointer">Close</button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                For your account safety, Instagram passwords are never stored on OrbitLink. Use official Instagram Login (supports email, phone, or username on Instagram.com — no Facebook Page required) or link an @username below for AutoDM setup &amp; simulator testing.
              </p>
              <button
                type="button"
                onClick={startInstagramOAuth}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-pink-600 via-fuchsia-600 to-orange-500 text-white text-sm font-bold cursor-pointer"
              >
                Continue to Official Instagram.com Login →
              </button>
              {igModalNotice && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs break-all">
                  {igModalNotice}
                </div>
              )}
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="px-2 text-[11px] text-slate-400">OR ADD HANDLE FOR AUTODM</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>
              <form onSubmit={addInstagramHandle} className="flex gap-2">
                <input
                  required
                  placeholder="@instagram_username"
                  value={igNewHandle}
                  onChange={(e) => setIgNewHandle(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer">
                  Link
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
