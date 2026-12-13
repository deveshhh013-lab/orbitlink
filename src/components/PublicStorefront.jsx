import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, Award, BookOpen, Calendar, CheckCircle2, Download,
  ExternalLink, GraduationCap, Instagram, Lock, Mail, PlayCircle,
  ShieldCheck, Sparkles, Tag, Users, Video, Youtube, Globe, Zap,
} from 'lucide-react';
import { api, loadRazorpayScript } from '../api';

const TYPE_META = {
  ebook: { label: 'E-Book', icon: BookOpen, color: 'bg-indigo-100 text-indigo-700' },
  digital: { label: 'Digital Product', icon: Zap, color: 'bg-violet-100 text-violet-700' },
  course: { label: 'Online Course', icon: GraduationCap, color: 'bg-emerald-100 text-emerald-700' },
  webinar: { label: 'Live Webinar', icon: Video, color: 'bg-pink-100 text-pink-700' },
  booking: { label: '1:1 Session', icon: Calendar, color: 'bg-amber-100 text-amber-700' },
  community: { label: 'Paid Community', icon: Users, color: 'bg-sky-100 text-sky-700' },
  lead_magnet: { label: 'Free Resource', icon: Mail, color: 'bg-teal-100 text-teal-700' },
  locked_content: { label: 'Locked Post', icon: Lock, color: 'bg-rose-100 text-rose-700' },
};

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'ebook', label: 'E-Books' },
  { id: 'course', label: 'Courses' },
  { id: 'booking', label: '1:1 Calls' },
  { id: 'webinar', label: 'Webinars' },
  { id: 'community', label: 'Communities' },
  { id: 'lead_magnet', label: 'Freebies' },
  { id: 'locked_content', label: 'Locked' },
];

const THEME_CLASSES = {
  light: 'bg-slate-50 text-slate-900',
  dark: 'bg-slate-950 text-slate-100',
  gradient: 'bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white',
  sunset: 'bg-gradient-to-br from-slate-900 via-fuchsia-950 to-orange-950 text-white',
};

export default function PublicStorefront({ mode, identifier, navigate }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [category, setCategory] = useState('all');
  const [activeProduct, setActiveProduct] = useState(null);

  // Checkout state
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerAnswer, setBuyerAnswer] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [addBump, setAddBump] = useState(false);
  const [bookingSlot, setBookingSlot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [delivery, setDelivery] = useState(null);
  const [checkoutErr, setCheckoutErr] = useState('');

  // Course player state
  const [completedLessons, setCompletedLessons] = useState({});
  const [quizChoice, setQuizChoice] = useState(null);
  const [certificateEarned, setCertificateEarned] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setDelivery(null);
    const endpoint = mode === 'payment' ? `/api/public/p/${identifier}` : `/api/public/u/${identifier}`;
    api(endpoint)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (mode === 'payment' && res.product) {
          setActiveProduct(res.product);
          if (res.product.meta?.slots?.[0]) setBookingSlot(res.product.meta.slots[0]);
        }
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [mode, identifier]);

  function openCheckout(product) {
    setActiveProduct(product);
    setDelivery(null);
    setCheckoutErr('');
    setAddBump(false);
    setCouponInput('');
    setCompletedLessons({});
    setQuizChoice(null);
    setCertificateEarned(false);
    setBookingSlot(product.meta?.slots?.[0] || '');
  }

  function computeTotal(product) {
    if (!product) return 0;
    let total = Number(product.price || 0);
    if (couponInput && product.coupon_code && couponInput.trim().toUpperCase() === product.coupon_code.toUpperCase()) {
      total = Math.max(0, Math.round(total * (1 - Number(product.coupon_discount_pct || 0) / 100)));
    }
    if (addBump && product.bump_price > 0) total += Number(product.bump_price);
    return total;
  }

  async function handleCheckout(e) {
    e.preventDefault();
    if (!activeProduct) return;
    setCheckoutErr('');
    setSubmitting(true);
    try {
      if (activeProduct.type === 'lead_magnet') {
        const res = await api('/api/public/lead-capture', {
          method: 'POST',
          body: JSON.stringify({
            product_id: activeProduct.id,
            name: buyerName,
            email: buyerEmail,
          }),
        });
        setDelivery({
          type: 'lead_magnet',
          title: activeProduct.title,
          file_url: res.unlocked_file_url,
          file_name: res.unlocked_file_name,
        });
        setSubmitting(false);
        return;
      }

      const order = await api('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
          product_id: activeProduct.id,
          coupon_code: couponInput,
          add_bump: addBump,
        }),
      });

      if (order.mode === 'live' && order.amount_inr > 0) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) throw new Error('Could not load Razorpay SDK');
        const rzp = new window.Razorpay({
          key: order.key_id,
          amount: order.amount_inr * 100,
          currency: 'INR',
          name: 'OrbitLink Checkout',
          description: activeProduct.title,
          order_id: order.order_id,
          prefill: { name: buyerName, email: buyerEmail, contact: buyerPhone },
          theme: { color: '#6366F1' },
          modal: { ondismiss: () => setSubmitting(false) },
          handler: async (resp) => {
            try {
              const verified = await api('/api/payments/verify', {
                method: 'POST',
                body: JSON.stringify({
                  product_id: activeProduct.id,
                  buyer_name: buyerName,
                  buyer_email: buyerEmail,
                  buyer_phone: buyerPhone,
                  buyer_answer: buyerAnswer,
                  coupon_applied: order.coupon_applied,
                  add_bump: addBump,
                  booking_slot: bookingSlot,
                  razorpay_order_id: resp.razorpay_order_id,
                  razorpay_payment_id: resp.razorpay_payment_id,
                  razorpay_signature: resp.razorpay_signature,
                  mode: 'live',
                }),
              });
              setDelivery(verified.delivery);
            } catch (err) {
              setCheckoutErr(err.message);
            } finally {
              setSubmitting(false);
            }
          },
        });
        rzp.open();
        return;
      }

      const verified = await api('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          product_id: activeProduct.id,
          buyer_name: buyerName,
          buyer_email: buyerEmail,
          buyer_phone: buyerPhone,
          buyer_answer: buyerAnswer,
          coupon_applied: order.coupon_applied,
          add_bump: addBump,
          booking_slot: bookingSlot,
          razorpay_order_id: order.order_id,
          razorpay_payment_id: `pay_orb_sandbox_${Date.now()}`,
          mode: 'sandbox',
        }),
      });
      setDelivery(verified.delivery);
    } catch (err) {
      setCheckoutErr(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="animate-pulse text-sm text-indigo-300">Loading OrbitLink storefront...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-xl font-bold text-slate-900 mb-2">Page Not Found</h2>
        <p className="text-slate-600 text-sm mb-4">{error || 'This OrbitLink page does not exist.'}</p>
        <button onClick={() => navigate('/')} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium cursor-pointer">
          Back to OrbitLink Home
        </button>
      </div>
    );
  }

  const creator = data.creator || {};
  const isDark = creator.theme && creator.theme !== 'light';
  const themeBg = THEME_CLASSES[creator.theme || 'light'] || THEME_CLASSES.light;
  const filteredProducts = (data.products || []).filter((p) => category === 'all' || p.type === category);

  const renderCheckoutBox = (product) => {
    const total = computeTotal(product);
    const couponValid = couponInput && product.coupon_code && couponInput.trim().toUpperCase() === product.coupon_code.toUpperCase();
    return (
      <div className="bg-white text-slate-900 rounded-3xl border border-slate-200 shadow-xl p-5 sm:p-6">
        {delivery ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-emerald-600 font-semibold">
              <CheckCircle2 className="w-6 h-6" />
              <span>{product.type === 'lead_magnet' ? 'Unlocked Instantly!' : 'Payment Verified via Platform Razorpay'}</span>
            </div>
            <h3 className="text-lg font-extrabold">{delivery.title}</h3>
            {delivery.file_url && (
              <a
                href={delivery.file_url}
                download={delivery.file_name || true}
                className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm"
              >
                <Download className="w-4 h-4" />
                Download {delivery.file_name || 'Your File'}
              </a>
            )}
            {delivery.meeting_url && (
              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-sm space-y-1.5">
                <div className="font-bold text-indigo-950">Session / Live Access Link</div>
                {delivery.booking_slot && <div className="text-xs font-semibold text-indigo-700">Confirmed Slot: {delivery.booking_slot}</div>}
                <a href={delivery.meeting_url} target="_blank" rel="noreferrer" className="text-indigo-600 underline inline-flex items-center gap-1 font-semibold text-xs">
                  Join Meeting Room <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
            {delivery.community_url && (
              <a
                href={delivery.community_url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-sky-600 text-white font-semibold text-sm"
              >
                <Users className="w-4 h-4" /> Join VIP Community Now
              </a>
            )}
            {delivery.locked_body && (
              <pre className="whitespace-pre-wrap text-xs bg-slate-900 text-emerald-300 p-4 rounded-xl border border-slate-700">
                {delivery.locked_body}
              </pre>
            )}

            {/* Interactive Course Player + Quiz + Verified Certificate */}
            {product.type === 'course' && product.meta?.modules && (
              <div className="space-y-3 border-t pt-3">
                <div className="text-xs font-bold uppercase text-indigo-600 flex items-center justify-between">
                  <span>Course Player ({product.meta.drip || 'Self-Paced'})</span>
                  <span>{Object.values(completedLessons).filter(Boolean).length} lessons done</span>
                </div>
                {product.meta.modules.map((m, mi) => (
                  <div key={mi} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-2">
                    <div className="font-bold text-slate-900">{m.title}</div>
                    <div className="space-y-1.5">
                      {(m.lessons || []).map((lesson, li) => {
                        const key = `${mi}-${li}`;
                        const done = Boolean(completedLessons[key]);
                        return (
                          <label key={key} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200 text-xs cursor-pointer">
                            <span className="flex items-center gap-2">
                              <PlayCircle className="w-4 h-4 text-indigo-600 shrink-0" />
                              <span className={done ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}>{lesson}</span>
                            </span>
                            <input
                              type="checkbox"
                              checked={done}
                              onChange={(e) => setCompletedLessons((prev) => ({ ...prev, [key]: e.target.checked }))}
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {product.meta?.quiz && (
                  <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2 text-xs">
                    <div className="font-bold text-indigo-950">Completion Quiz: {product.meta.quiz.question}</div>
                    <div className="space-y-1.5">
                      {(product.meta.quiz.options || []).map((opt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setQuizChoice(idx);
                            if (idx === product.meta.quiz.answerIndex) setCertificateEarned(true);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg border cursor-pointer ${
                            quizChoice === idx
                              ? idx === product.meta.quiz.answerIndex
                                ? 'bg-emerald-100 border-emerald-400 text-emerald-900 font-semibold'
                                : 'bg-rose-100 border-rose-400 text-rose-900'
                              : 'bg-white border-indigo-200 hover:bg-indigo-100/50'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {certificateEarned && (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-600 via-fuchsia-600 to-orange-500 text-white text-center space-y-1 shadow-md">
                    <Award className="w-7 h-7 mx-auto text-amber-300" />
                    <div className="text-xs uppercase tracking-wider font-bold">Verified OrbitLink Certificate</div>
                    <div className="font-extrabold text-base">{buyerName || 'Student'}</div>
                    <div className="text-xs opacity-90">Successfully completed {product.title}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                  {TYPE_META[product.type]?.label || product.type}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">{product.title}</h3>
                {product.subtitle && <p className="text-xs text-slate-500 mt-0.5">{product.subtitle}</p>}
              </div>
              <div className="text-right shrink-0">
                <div className="text-xl font-black text-slate-900">{total === 0 ? 'FREE' : `₹${total}`}</div>
                {product.compare_price > total && (
                  <div className="flex items-center justify-end gap-1.5 mt-0.5">
                    <span className="text-xs line-through text-slate-400">₹{product.compare_price}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">
                      {Math.round(((product.compare_price - total) / product.compare_price) * 100)}% OFF
                    </span>
                  </div>
                )}
              </div>
            </div>

            {product.description && <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>}

            {product.type === 'booking' && product.meta?.slots?.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pick Available 1:1 Slot</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {product.meta.slots.map((s) => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => setBookingSlot(s)}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                        bookingSlot === s ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Your Full Name"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="email"
                placeholder="Email for instant delivery"
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {product.type !== 'lead_magnet' && (
              <input
                placeholder="WhatsApp / Phone (optional)"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            )}

            {product.checkout_question && (
              <input
                placeholder={product.checkout_question}
                value={buyerAnswer}
                onChange={(e) => setBuyerAnswer(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            )}

            {product.coupon_code && product.price > 0 && (
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-indigo-600 shrink-0" />
                <input
                  placeholder={`Coupon code (Try ${product.coupon_code})`}
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs uppercase"
                />
                {couponValid && (
                  <span className="text-xs font-semibold text-emerald-600">-{product.coupon_discount_pct}% applied</span>
                )}
              </div>
            )}

            {product.bump_title && product.bump_price > 0 && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer text-xs">
                <input type="checkbox" checked={addBump} onChange={(e) => setAddBump(e.target.checked)} className="mt-0.5" />
                <span>
                  <strong className="text-amber-900">One-Time Add-On: {product.bump_title}</strong>
                  <span className="block text-amber-700">Add for just +₹{product.bump_price}</span>
                </span>
              </label>
            )}

            {checkoutErr && <div className="text-xs text-rose-600 font-medium">{checkoutErr}</div>}

            <button
              disabled={submitting}
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-fuchsia-600 to-orange-500 text-white font-semibold text-sm shadow-md hover:opacity-95 cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Processing...' : total === 0 ? 'Unlock Free Resource' : `Pay ₹${total} securely via Razorpay`}
            </button>
            <div className="text-[11px] text-center text-slate-400">
              Collected via OrbitLink Platform Razorpay • Instant Delivery
            </div>
          </form>
        )}
      </div>
    );
  };

  if (mode === 'payment' && activeProduct) {
    return (
      <div className="min-h-screen bg-slate-50 py-8 px-4">
        <div className="max-w-xl mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigate(creator.username ? `/u/${creator.username}` : '/')}
              className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> {creator.display_name || 'Back'}
            </button>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700">
              OrbitLink Payment Page
            </span>
          </div>
          {renderCheckoutBox(activeProduct)}
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen py-8 px-4 ${themeBg}`}>
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center justify-between text-xs opacity-80">
          <button onClick={() => navigate('/')} className="hover:underline cursor-pointer font-semibold">
            ⚡ OrbitLink Bio
          </button>
          <span>@{creator.username}</span>
        </div>

        {/* SuperProfile-style Creator Hero */}
        <div className={`rounded-3xl p-6 text-center border ${isDark ? 'bg-white/10 border-white/15 backdrop-blur' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-indigo-500 via-pink-500 to-orange-500 flex items-center justify-center text-white text-2xl font-extrabold shadow-lg mb-3">
            {(creator.display_name || creator.username || 'O').slice(0, 1).toUpperCase()}
          </div>
          <div className="flex items-center justify-center gap-1.5">
            <h1 className="text-xl font-extrabold">{creator.display_name}</h1>
            {creator.kyc_completed && <ShieldCheck className="w-5 h-5 text-indigo-400" title="KYC Verified Creator" />}
          </div>
          {creator.category && <div className="text-xs font-medium opacity-70 mt-0.5">{creator.category}</div>}
          {creator.bio && <p className="text-sm mt-3 opacity-85 leading-relaxed">{creator.bio}</p>}

          <div className="flex items-center justify-center gap-2 mt-4">
            {creator.instagram_handle && (
              <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${isDark ? 'bg-white/10' : 'bg-slate-100'}`}>
                <Instagram className="w-3.5 h-3.5 text-pink-400" /> {creator.instagram_handle}
              </span>
            )}
            {creator.social_links?.youtube && (
              <a href={creator.social_links.youtube} target="_blank" rel="noreferrer" className={`p-2 rounded-full ${isDark ? 'bg-white/10 hover:bg-white/20' : 'bg-slate-100 hover:bg-slate-200'}`}>
                <Youtube className="w-3.5 h-3.5 text-rose-500" />
              </a>
            )}
            {creator.social_links?.twitter && (
              <a href={creator.social_links.twitter} target="_blank" rel="noreferrer" className={`p-2 rounded-full ${isDark ? 'bg-white/10 hover:bg-white/20' : 'bg-slate-100 hover:bg-slate-200'}`}>
                <Globe className="w-3.5 h-3.5 text-sky-400" />
              </a>
            )}
          </div>
        </div>

        {/* Bio Links */}
        {data.links?.length > 0 && (
          <div className="space-y-2.5">
            {data.links.map((link) => (
              <a
                key={link.id}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                onClick={() => api('/api/public/track-click', { method: 'POST', body: JSON.stringify({ link_id: link.id }) }).catch(() => {})}
                className={`flex items-center justify-between p-4 rounded-2xl border transition hover:scale-[1.01] ${
                  isDark ? 'bg-white/10 border-white/15 hover:bg-white/15' : 'bg-white border-slate-200 shadow-sm hover:border-indigo-300'
                }`}
              >
                <div>
                  <div className="font-semibold text-sm">{link.title}</div>
                  {link.subtitle && <div className="text-xs opacity-75">{link.subtitle}</div>}
                </div>
                <ExternalLink className="w-4 h-4 opacity-70" />
              </a>
            ))}
          </div>
        )}

        {/* Active Checkout Box */}
        {activeProduct && (
          <div className="space-y-2">
            <button onClick={() => setActiveProduct(null)} className="text-xs underline opacity-80 cursor-pointer">
              ← Back to Storefront
            </button>
            {renderCheckoutBox(activeProduct)}
          </div>
        )}

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition ${
                category === c.id
                  ? 'bg-indigo-600 text-white shadow'
                  : isDark ? 'bg-white/10 text-slate-200 hover:bg-white/20' : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Storefront Products */}
        <div className="space-y-3">
          {filteredProducts.map((p) => {
            const meta = TYPE_META[p.type] || TYPE_META.digital;
            const Icon = meta.icon;
            return (
              <div
                key={p.id}
                className={`rounded-3xl p-5 border ${
                  isDark ? 'bg-white/10 border-white/15' : 'bg-white border-slate-200 shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${meta.color}`}>
                      <Icon className="w-3 h-3" /> {meta.label}
                    </span>
                    <h3 className="font-bold text-base">{p.title}</h3>
                    {p.subtitle && <p className="text-xs opacity-80">{p.subtitle}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-extrabold text-base">{p.price === 0 ? 'FREE' : `₹${p.price}`}</div>
                    {p.compare_price > p.price && (
                      <div className="flex items-center justify-end gap-1 mt-0.5">
                        <span className="text-xs line-through opacity-50">₹{p.compare_price}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">
                          {Math.round(((p.compare_price - p.price) / p.compare_price) * 100)}% OFF
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    onClick={() => openCheckout(p)}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white text-xs font-semibold cursor-pointer hover:opacity-95"
                  >
                    {p.price === 0 ? 'Get Free Access' : 'Buy / Book Now'}
                  </button>
                  <button
                    onClick={() => navigate(`/p/${p.slug}`)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-medium border cursor-pointer ${
                      isDark ? 'border-white/20 hover:bg-white/10' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Payment Page
                  </button>
                </div>
              </div>
            );
          })}
          {filteredProducts.length === 0 && (
            <div className="text-center text-xs opacity-70 py-6">No offerings in this category yet.</div>
          )}
        </div>

        {/* Testimonials */}
        {creator.testimonials?.length > 0 && (
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider opacity-75 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-orange-400" /> Reviews
            </div>
            {creator.testimonials.map((t, idx) => (
              <div key={idx} className={`p-4 rounded-2xl border text-sm ${isDark ? 'bg-white/10 border-white/15' : 'bg-white border-slate-200'}`}>
                <p className="italic opacity-90">"{t.quote}"</p>
                <div className="text-xs font-semibold mt-2 opacity-75">— {t.name} ({t.role})</div>
              </div>
            ))}
          </div>
        )}

        {/* FAQs */}
        {creator.faqs?.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider opacity-75">FAQs</div>
            {creator.faqs.map((f, idx) => (
              <div key={idx} className={`p-3.5 rounded-2xl border text-xs ${isDark ? 'bg-white/10 border-white/15' : 'bg-white border-slate-200'}`}>
                <div className="font-bold">{f.q}</div>
                <div className="opacity-80 mt-1">{f.a}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
