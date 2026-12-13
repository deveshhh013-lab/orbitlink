import React, { useEffect, useState } from 'react';
import {
  BarChart3, BookOpen, CheckCircle2, Copy, CreditCard, ExternalLink,
  Gift, Instagram, Layers, Link2, LogOut, Mail, MessageSquare,
  Plug, Plus, Send, ShieldAlert, ShieldCheck, Sparkles, Trash2, Upload, Users,
} from 'lucide-react';
import { api } from '../api';

const PRODUCT_TYPES = [
  { id: 'ebook', label: 'E-Book (PDF Upload)' },
  { id: 'digital', label: 'Digital Product / Template' },
  { id: 'course', label: 'Online Course' },
  { id: 'webinar', label: 'Webinar / Live Event' },
  { id: 'booking', label: '1:1 Booking Session' },
  { id: 'community', label: 'Paid Telegram / Discord' },
  { id: 'lead_magnet', label: 'Free Lead Magnet' },
  { id: 'locked_content', label: 'Locked Content (Paywall)' },
];

export default function Dashboard({ user, setUser, onLogout, navigate }) {
  const [tab, setTab] = useState(user.kyc_completed ? 'overview' : 'kyc');
  const [banner, setBanner] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const [dash, setDash] = useState({ stats: {}, orders: [] });
  const [links, setLinks] = useState([]);
  const [products, setProducts] = useState([]);
  const [automations, setAutomations] = useState([]);
  const [dmLogs, setDmLogs] = useState([]);
  const [integrations, setIntegrations] = useState([]);
  const [leadsData, setLeadsData] = useState({ leads: [], broadcasts: [] });
  const [referrals, setReferrals] = useState({ referral_code: user.referral_code, commission_pct: 20, referred_users: [], commissions: [], total_earned: 0 });
  const [plans, setPlans] = useState([]);
  const [adminData, setAdminData] = useState(null);

  // Forms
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
  });
  const [uploadingFile, setUploadingFile] = useState(false);

  const [newAuto, setNewAuto] = useState({
    name: '', trigger_type: 'comment', post_label: 'Reel #1', keywords: 'GUIDE, LINK',
    match_any: false, public_reply: 'Sent to your DM! 🚀',
    dm_message: 'Hey {{username}}! Here is the resource you requested:',
    cta_label: 'Open Link', cta_url: '', follow_check: true, collect_email: true, followup_message: '',
  });
  const [simForm, setSimForm] = useState({ trigger_type: 'comment', ig_handle: '@rahul_demo', comment_text: 'Send LINK please!' });
  const [simOutput, setSimOutput] = useState(null);
  const [broadcastForm, setBroadcastForm] = useState({ subject: '', body: '' });

  async function refreshAll() {
    try {
      const [d, l, p, a, i, ld, ref, pl] = await Promise.all([
        api('/api/dashboard'),
        api('/api/links'),
        api('/api/products'),
        api('/api/automations'),
        api('/api/integrations'),
        api('/api/leads'),
        api('/api/referrals'),
        api('/api/plans'),
      ]);
      setDash(d);
      setLinks(l.links || []);
      setProducts(p.products || []);
      setAutomations(a.automations || []);
      setDmLogs(a.logs || []);
      setIntegrations(i.integrations || []);
      setLeadsData(ld);
      setReferrals(ref);
      setPlans(pl.plans || []);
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
  }, [user.id]);

  function notify(msg) {
    setErrMsg('');
    setBanner(msg);
    setTimeout(() => setBanner(''), 4000);
  }

  async function submitKyc(e) {
    e.preventDefault();
    setErrMsg('');
    try {
      const res = await api('/api/kyc', { method: 'POST', body: JSON.stringify(kyc) });
      setUser(res.user);
      notify('Creator KYC & profile saved! Your OrbitLink storefront is now live.');
      setTab('overview');
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function saveAppearance(e) {
    e.preventDefault();
    try {
      const res = await api('/api/profile', { method: 'POST', body: JSON.stringify(profileCfg) });
      setUser(res.user);
      notify('Theme & analytics pixels updated.');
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
      notify('Bio link added.');
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function createProduct(e) {
    e.preventDefault();
    try {
      await api('/api/products', { method: 'POST', body: JSON.stringify(newProd) });
      setNewProd({
        type: 'ebook', title: '', subtitle: '', description: '', price: 299, compare_price: 599,
        coupon_code: '', coupon_discount_pct: 0, bump_title: '', bump_price: 0,
        checkout_question: '', file_url: '', file_name: '', meeting_url: '', community_url: '', locked_body: '',
      });
      notify('Product & standalone Payment Page created!');
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function createAutomation(e) {
    e.preventDefault();
    try {
      await api('/api/automations', { method: 'POST', body: JSON.stringify(newAuto) });
      notify('AutoDM rule created!');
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
      notify('Email broadcast logged for all captured leads!');
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  async function subscribePlan(planId) {
    try {
      const res = await api('/api/plans/subscribe', {
        method: 'POST',
        body: JSON.stringify({ plan_id: planId, billing_cycle: 'intro' }),
      });
      setUser(res.user);
      notify(`Plan switched to ${planId.toUpperCase()} (Collected via Platform Razorpay).`);
      refreshAll();
    } catch (err) {
      setErrMsg(err.message);
    }
  }

  const navItems = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'kyc', label: user.kyc_completed ? 'KYC & Appearance' : 'Complete KYC *', icon: ShieldCheck },
    { id: 'store', label: 'Bio, E-Books & Store', icon: BookOpen },
    { id: 'autodm', label: 'Instagram AutoDM', icon: Instagram },
    { id: 'apps', label: 'Connected Apps', icon: Plug },
    { id: 'leads', label: 'Leads & Emails', icon: Mail },
    { id: 'referrals', label: 'Refer 20% & Plans', icon: Gift },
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
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 via-pink-500 to-orange-500 flex items-center justify-center font-black text-white">
                O
              </div>
              <div>
                <div className="font-extrabold text-white leading-none">OrbitLink</div>
                <div className="text-[10px] text-indigo-300 mt-0.5 uppercase">{user.plan} Plan</div>
              </div>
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
              <span>View /u/{user.username}</span>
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
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-3 text-sm text-amber-900">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Mandatory Creator Details Required:</strong> Complete your full profile, PAN, and Bank/UPI details in <em>Complete KYC</em> to publish links, E-Books, and AutoDM funnels.
            </div>
          </div>
        )}
        {banner && <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">{banner}</div>}
        {errMsg && <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">{errMsg}</div>}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Welcome, {user.display_name || user.full_name || user.email}</h1>
                <p className="text-sm text-slate-500">All customer sales collect in Platform Owner's Razorpay (4% platform commission).</p>
              </div>
              {user.username && (
                <button
                  onClick={() => navigate(`/u/${user.username}`)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Open My OrbitLink <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Gross Sales', `₹${dash.stats.gross_revenue || 0}`, 'Collected via Razorpay'],
                ['Net Creator Balance', `₹${dash.stats.net_earnings || 0}`, `After 4% fee (₹${dash.stats.platform_fees || 0})`],
                ['AutoDMs Triggered', dash.stats.dms_sent || 0, 'Instagram Comment & Story'],
                ['20% Referral Earned', `₹${dash.stats.referral_earned || 0}`, `${dash.stats.leads_captured || 0} leads captured`],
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
                      <th className="py-2">Product</th>
                      <th className="py-2">Gross</th>
                      <th className="py-2">4% Fee</th>
                      <th className="py-2">Your Net</th>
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
                      <tr><td colSpan={6} className="py-4 text-center text-slate-400">No orders yet. Share your OrbitLink!</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* MANDATORY KYC & APPEARANCE */}
        {tab === 'kyc' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={submitKyc} className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <h2 className="text-lg font-extrabold text-slate-900">Mandatory Creator KYC & Payout Details</h2>
              <p className="text-xs text-slate-500">Every creator must submit complete details before publishing links or selling on OrbitLink.</p>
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
                Save Mandatory KYC & Activate Storefront
              </button>
            </form>

            <form onSubmit={saveAppearance} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm h-fit">
              <h2 className="text-lg font-extrabold text-slate-900">Theme & Tracking Pixels</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Public Bio Theme</label>
                <select value={profileCfg.theme} onChange={(e) => setProfileCfg({ ...profileCfg, theme: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="light">Crisp Light</option>
                  <option value="dark">Deep Charcoal Dark</option>
                  <option value="gradient">Electric Indigo Gradient</option>
                  <option value="sunset">Instagram Pink-Orange Sunset</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Google Analytics ID (Tracking Only)</label>
                <input placeholder="G-XXXXXXXXXX" value={profileCfg.ga_pixel_id} onChange={(e) => setProfileCfg({ ...profileCfg, ga_pixel_id: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Meta Pixel ID (Tracking Only — No Ad Runner)</label>
                <input placeholder="123456789012" value={profileCfg.meta_pixel_id} onChange={(e) => setProfileCfg({ ...profileCfg, meta_pixel_id: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer">
                Save Appearance
              </button>
            </form>
          </div>
        )}

        {/* BIO LINKS, E-BOOKS & ALL SUPERPROFILE PRODUCTS */}
        {tab === 'store' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Add Bio Link */}
              <form onSubmit={createLink} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm h-fit">
                <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><Link2 className="w-4 h-4 text-indigo-600" /> Add Link-in-Bio Block</h2>
                <input required placeholder="Link Title" value={newLink.title} onChange={(e) => setNewLink({ ...newLink, title: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Subtitle (optional)" value={newLink.subtitle} onChange={(e) => setNewLink({ ...newLink, subtitle: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input required placeholder="https://..." value={newLink.url} onChange={(e) => setNewLink({ ...newLink, url: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer">Add Link</button>
                <div className="pt-3 border-t space-y-2">
                  {links.map((l) => (
                    <div key={l.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 border">
                      <div>
                        <div className="font-bold">{l.title}</div>
                        <div className="text-slate-500">{l.clicks} clicks</div>
                      </div>
                      <button type="button" onClick={() => api(`/api/links/${l.id}`, { method: 'DELETE' }).then(refreshAll)} className="text-rose-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              </form>

              {/* Create Product / E-Book / Payment Page */}
              <form onSubmit={createProduct} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
                <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><Plus className="w-4 h-4 text-fuchsia-600" /> Create E-Book / Course / Webinar / Payment Page</h2>
                <select value={newProd.type} onChange={(e) => setNewProd({ ...newProd, type: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium">
                  {PRODUCT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
                <input required placeholder="Title (e.g. Viral Reels E-Book)" value={newProd.title} onChange={(e) => setNewProd({ ...newProd, title: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Subtitle" value={newProd.subtitle} onChange={(e) => setNewProd({ ...newProd, subtitle: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <textarea rows={2} placeholder="Description" value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-2.5">
                  <input type="number" min="0" placeholder="Price (₹)" value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <input type="number" min="0" placeholder="Compare Price (₹)" value={newProd.compare_price} onChange={(e) => setNewProd({ ...newProd, compare_price: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>

                {/* File upload for E-books / Digital / Lead Magnet */}
                <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-4 h-4 text-indigo-600" />
                    <span>{uploadingFile ? 'Uploading...' : 'Upload E-Book / PDF / Zip (up to 10MB)'}</span>
                    <input type="file" onChange={handleFileSelect} className="hidden" />
                  </label>
                  <input placeholder="Or paste File / Download URL" value={newProd.file_url} onChange={(e) => setNewProd({ ...newProd, file_url: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                </div>

                {(newProd.type === 'webinar' || newProd.type === 'booking') && (
                  <input placeholder="Zoom / Google Meet Link" value={newProd.meeting_url} onChange={(e) => setNewProd({ ...newProd, meeting_url: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                )}
                {newProd.type === 'community' && (
                  <input placeholder="Telegram / Discord Invite Link" value={newProd.community_url} onChange={(e) => setNewProd({ ...newProd, community_url: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                )}
                {newProd.type === 'locked_content' && (
                  <textarea rows={2} placeholder="Secret paywalled text revealed after Razorpay payment..." value={newProd.locked_body} onChange={(e) => setNewProd({ ...newProd, locked_body: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <input placeholder="Coupon Code (e.g. SAVE20)" value={newProd.coupon_code} onChange={(e) => setNewProd({ ...newProd, coupon_code: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase" />
                  <input type="number" placeholder="Discount %" value={newProd.coupon_discount_pct} onChange={(e) => setNewProd({ ...newProd, coupon_discount_pct: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white text-sm font-semibold cursor-pointer">
                  Publish Product & Generate Payment Page
                </button>
              </form>
            </div>

            {/* Existing Products */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="font-extrabold text-slate-900 mb-3">Your Storefront Offerings & Payment Pages</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {products.map((p) => (
                  <div key={p.id} className="p-4 rounded-xl border border-slate-200 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">{p.type}</span>
                      <div className="font-bold text-sm">{p.title}</div>
                      <div className="text-xs text-slate-500">₹{p.price} • {p.sales_count} sales</div>
                      <button onClick={() => navigate(`/p/${p.slug}`)} className="text-xs text-indigo-600 underline inline-flex items-center gap-1 cursor-pointer">
                        Open Payment Page (/p/{p.slug}) <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                    <button onClick={() => api(`/api/products/${p.id}`, { method: 'DELETE' }).then(refreshAll)} className="text-rose-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* INSTAGRAM AUTODM & LIVE SIMULATOR */}
        {tab === 'autodm' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={createAutomation} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><Instagram className="w-4 h-4 text-pink-600" /> Create AutoDM Rule</h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {user.plan === 'starter' ? `${automations.length}/1 Free Reel Limit` : 'Unlimited Reels'}
                </span>
              </div>
              <input required placeholder="Rule Name (e.g. Reel #1 E-Book DM)" value={newAuto.name} onChange={(e) => setNewAuto({ ...newAuto, name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2.5">
                <select value={newAuto.trigger_type} onChange={(e) => setNewAuto({ ...newAuto, trigger_type: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="comment">Post / Reel Comment</option>
                  <option value="story_reply">Story Reply</option>
                  <option value="live">IG Live Comment</option>
                  <option value="dm">Incoming DM Keyword</option>
                </select>
                <input placeholder="Target Reel / Post" value={newAuto.post_label} onChange={(e) => setNewAuto({ ...newAuto, post_label: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <input placeholder="Trigger Keywords (comma separated: GUIDE, LINK)" value={newAuto.keywords} onChange={(e) => setNewAuto({ ...newAuto, keywords: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input placeholder="Public Comment Reply" value={newAuto.public_reply} onChange={(e) => setNewAuto({ ...newAuto, public_reply: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <textarea required rows={2} placeholder="DM Message (use {{username}})" value={newAuto.dm_message} onChange={(e) => setNewAuto({ ...newAuto, dm_message: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2.5">
                <input placeholder="DM Button Label" value={newAuto.cta_label} onChange={(e) => setNewAuto({ ...newAuto, cta_label: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Button Link (/p/...)" value={newAuto.cta_url} onChange={(e) => setNewAuto({ ...newAuto, cta_url: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={newAuto.follow_check} onChange={(e) => setNewAuto({ ...newAuto, follow_check: e.target.checked })} /> Follow-Check Gate</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={newAuto.collect_email} onChange={(e) => setNewAuto({ ...newAuto, collect_email: e.target.checked })} /> Capture Email in DM</label>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-pink-600 to-orange-500 text-white text-sm font-semibold cursor-pointer">
                Save AutoDM Rule
              </button>

              <div className="pt-3 border-t space-y-2">
                {automations.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-slate-50 border text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">{a.name} <span className="text-indigo-600">({a.trigger_type})</span></div>
                      <div className="text-slate-500">Keywords: {a.keywords || 'ANY'} • {a.triggered_count} sent</div>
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

            {/* Simulator + Meta Webhook Info */}
            <div className="space-y-5">
              <form onSubmit={runSimulation} className="bg-slate-950 text-white rounded-2xl p-5 space-y-3 shadow-sm">
                <h2 className="font-extrabold flex items-center gap-2"><Sparkles className="w-4 h-4 text-orange-400" /> Live Instagram Comment-to-DM Simulator</h2>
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

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2 text-xs shadow-sm">
                <div className="font-extrabold text-slate-900">Free Meta Graph API Webhook Endpoint</div>
                <div className="p-2.5 rounded-lg bg-slate-100 font-mono break-all">
                  Callback: {window.location.origin}/api/webhooks/instagram
                </div>
                <div className="text-slate-500">Recent DM Logs: {dmLogs.length} events recorded.</div>
              </div>
            </div>
          </div>
        )}

        {/* CONNECTED APPS HUB */}
        {tab === 'apps' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Connected External Apps Hub</h2>
              <p className="text-xs text-slate-500">
                Creators connect their own Instagram, Telegram, Discord, Calendar, Zoom, or Zapier/n8n Webhooks.
                {user.plan === 'starter' && ' (Free Starter allows 1 connected app; upgrade to connect unlimited apps.)'}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {integrations.map((appItem) => (
                <div key={appItem.provider} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-slate-900">{appItem.label}</div>
                    <button
                      onClick={() => saveIntegration(appItem, { connected: !appItem.connected })}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        appItem.connected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {appItem.connected ? 'Connected' : 'Connect'}
                    </button>
                  </div>
                  <input
                    placeholder={appItem.provider === 'webhook' ? 'https://hooks.zapier.com/...' : 'Account Handle / ID / URL'}
                    defaultValue={appItem.config?.handle || appItem.config?.channel || appItem.config?.webhook_url || appItem.config?.calendar_email || ''}
                    onBlur={(e) => {
                      const val = e.target.value;
                      const key = appItem.provider === 'webhook' ? 'webhook_url' : appItem.provider === 'telegram' ? 'channel' : 'handle';
                      saveIntegration(appItem, { config: { ...appItem.config, [key]: val } });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* LEADS & EMAIL MARKETING */}
        {tab === 'leads' && (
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
              <h2 className="font-extrabold text-slate-900">Captured Leads & Buyers ({leadsData.leads.length})</h2>
              <div className="space-y-2 max-h-80 overflow-y-auto">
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
        )}

        {/* REFER 20% & PLANS */}
        {tab === 'referrals' && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-fuchsia-950 text-white rounded-2xl p-6 space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-orange-300">
                <Gift className="w-4 h-4" /> Partner & Referral Program — Earn 20%
              </div>
              <h2 className="text-xl font-extrabold">Invite Creators & Earn 20% of Every Plan They Select</h2>
              <p className="text-xs text-slate-300">Share your referral link below. Whenever a creator joins and chooses a paid plan (₹99 / ₹249 / ₹499), 20% is automatically credited to you.</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="px-3 py-2 rounded-xl bg-white/10 text-xs flex-1 break-all">{refUrl}</code>
                <button
                  onClick={() => { navigator.clipboard?.writeText(refUrl); notify('Referral link copied!'); }}
                  className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Link
                </button>
              </div>
              <div className="text-sm font-bold text-emerald-300 pt-1">Total 20% Referral Earnings: ₹{referrals.total_earned || 0}</div>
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
                      disabled={current}
                      onClick={() => subscribePlan(pl.id)}
                      className={`mt-4 w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        current ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-900 text-white hover:bg-indigo-600'
                      }`}
                    >
                      {current ? 'Current Active Plan' : `Select ${pl.name}`}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-bold text-slate-900 mb-3">20% Referral Commission Ledger</h3>
              <div className="space-y-2 text-xs">
                {referrals.commissions.map((c) => (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border">
                    <div>
                      <div className="font-bold">{c.referred_name || c.referred_email}</div>
                      <div className="text-slate-500">Selected {c.plan_selected} plan (₹{c.plan_amount})</div>
                    </div>
                    <div className="text-emerald-600 font-extrabold">+₹{c.commission_amount} (20%)</div>
                  </div>
                ))}
                {referrals.commissions.length === 0 && <div className="text-slate-400">No referral commissions yet.</div>}
              </div>
            </div>
          </div>
        )}

        {/* ADMIN RAZORPAY TREASURY */}
        {tab === 'admin' && adminData && (
          <div className="space-y-6">
            <h2 className="text-xl font-extrabold text-slate-900">Platform Owner Razorpay Treasury & KYC Audit</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Total Razorpay Collected', `₹${adminData.treasury.total_razorpay_collected}`],
                ['4% Platform Commission', `₹${adminData.treasury.platform_fees_earned}`],
                ['Subscription Revenue', `₹${adminData.treasury.subscription_revenue}`],
                ['20% Referral Commissions', `₹${adminData.treasury.referral_commissions_20pct}`],
              ].map(([k, v]) => (
                <div key={k} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                  <div className="text-xs text-slate-500">{k}</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">{v}</div>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
              <h3 className="font-bold mb-3 text-sm">Registered Creators & Mandatory KYC Details</h3>
              <table className="w-full text-xs text-left">
                <thead className="border-b text-slate-500">
                  <tr>
                    <th className="py-2">Creator</th>
                    <th className="py-2">Instagram</th>
                    <th className="py-2">Plan</th>
                    <th className="py-2">PAN / UPI</th>
                    <th className="py-2">KYC</th>
                  </tr>
                </thead>
                <tbody>
                  {adminData.creators.map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2 font-semibold">{c.full_name || c.email}</td>
                      <td className="py-2">{c.instagram_handle}</td>
                      <td className="py-2 uppercase">{c.plan} (₹{c.plan_price})</td>
                      <td className="py-2">{c.pan_number} / {c.upi_id}</td>
                      <td className="py-2">{c.kyc_completed ? 'Verified' : 'Pending'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
