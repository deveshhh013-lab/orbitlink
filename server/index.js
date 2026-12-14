const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

// Load local .env without overriding host/Render environment variables
const localEnvPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(localEnvPath)) {
  for (const rawLine of fs.readFileSync(localEnvPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

const { db, uploadsDir, hashPassword, verifyPassword, makeReferralCode } = require('./db');

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3000);
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === (process.env.META_VERIFY_TOKEN || process.env.VERIFY_TOKEN)) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

const PLANS = {
  starter: {
    id: 'starter',
    name: 'Free Starter',
    introPrice: 0,
    price: 0,
    platformFeePct: 4,
    maxAutomations: 1,
    maxConnectedApps: 1,
    description: 'Link-in-Bio, 1 Reel AutoDM only, 1 connected app, 4% platform fee',
  },
  creator: {
    id: 'creator',
    name: 'Monthly Creator',
    introPrice: 99,
    price: 249,
    platformFeePct: 4,
    maxAutomations: 999,
    maxConnectedApps: 99,
    description: '₹99 first month, then ₹249/mo • Unlimited Reels AutoDM, E-Books, Courses, Webinars, 1:1 & Communities',
  },
  pro: {
    id: 'pro',
    name: 'Premium Pro',
    introPrice: 249,
    price: 499,
    platformFeePct: 4,
    maxAutomations: 999,
    maxConnectedApps: 99,
    description: '₹249 first month, then ₹499/mo • Everything in Monthly + Custom Webhooks, Analytics Pixels & Priority Delivery',
  },
};

app.use(express.json({
  limit: '15mb',
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  },
}));
app.use('/uploads', express.static(uploadsDir));

function sanitizeUser(row) {
  if (!row) return null;
  const { password_hash, ...safe } = row;
  safe.testimonials = safeJsonParse(safe.testimonials_json, []);
  safe.faqs = safeJsonParse(safe.faqs_json, []);
  safe.social_links = safeJsonParse(safe.social_links_json, {});
  return safe;
}

function safeJsonParse(str, fallback) {
  try {
    return JSON.parse(str || '');
  } catch {
    return fallback;
  }
}

const OWNER_EMAILS = new Set(
  ['deveshhh013@gmail.com', ...(process.env.OWNER_EMAIL || '').split(',')]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

function ensureOwnerPrivileges(user) {
  if (!user) return user;
  const email = String(user.email || '').trim().toLowerCase();
  if (!OWNER_EMAILS.has(email)) return user;
  if (user.role === 'admin' && user.plan === 'pro' && user.plan_selected === 1) return user;
  db.prepare("UPDATE users SET role = 'admin', plan = 'pro', plan_price = 0, plan_selected = 1 WHERE id = ?").run(user.id);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
}

function getAuthUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  const session = db.prepare('SELECT user_id FROM sessions WHERE token = ?').get(token);
  if (!session) return null;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id);
  return ensureOwnerPrivileges(user);
}

function requireAuth(req, res, next) {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  req.user = user;
  next();
}

function requireKyc(req, res, next) {
  if (!req.user.kyc_completed) {
    return res.status(403).json({ error: 'Complete mandatory Creator KYC & payout details first.' });
  }
  next();
}

function slugify(text) {
  return String(text || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'item';
}

async function fireConnectedWebhook(userId, eventName, payload) {
  try {
    const row = db.prepare('SELECT connected, config_json FROM integrations WHERE user_id = ? AND provider = ?').get(userId, 'webhook');
    if (!row || !row.connected) return;
    const cfg = safeJsonParse(row.config_json, {});
    if (!cfg.webhook_url) return;
    await fetch(cfg.webhook_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: eventName, timestamp: new Date().toISOString(), data: payload }),
    }).catch(() => {});
  } catch {
    // Non-blocking outbound webhook
  }
}

function creditReferralIfApplicable(referredUser, planId, planAmount) {
  if (!referredUser.referred_by || planAmount <= 0) return null;
  const referrer = db.prepare('SELECT id, full_name FROM users WHERE id = ?').get(referredUser.referred_by);
  if (!referrer) return null;
  const commissionPct = 5;
  const commissionAmount = Math.round((planAmount * commissionPct) / 100);
  db.prepare(`
    INSERT INTO referral_commissions (referrer_id, referred_user_id, plan_selected, plan_amount, commission_pct, commission_amount, status)
    VALUES (?, ?, ?, ?, ?, ?, 'credited')
  `).run(referrer.id, referredUser.id, planId, planAmount, commissionPct, commissionAmount);
  return { referrer_id: referrer.id, commission_amount: commissionAmount };
}

async function matchAndRunAutoDM(userId, { triggerType, igHandle, commentText, commentId, senderId }) {
  const rules = db.prepare('SELECT * FROM automations WHERE user_id = ? AND active = 1 AND trigger_type = ? ORDER BY id DESC')
    .all(userId, triggerType);

  const normalized = String(commentText || '').toLowerCase();
  let matched = null;
  for (const rule of rules) {
    if (rule.match_any) {
      matched = rule;
      break;
    }
    const keywords = String(rule.keywords || '')
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    if (keywords.some((kw) => normalized.includes(kw))) {
      matched = rule;
      break;
    }
  }

  if (!matched) {
    return { matched: false, message: 'No active automation rule matched this trigger.' };
  }

  const cleanHandle = igHandle.startsWith('@') ? igHandle : `@${igHandle}`;
  const baseDm = String(matched.dm_message || '').replace(/\{\{username\}\}/gi, cleanHandle);
  const fullDmText = matched.cta_url ? `${baseDm}\n${matched.cta_label || 'Open Link'}: ${matched.cta_url}` : baseDm;
  const publicReply = triggerType === 'comment' ? matched.public_reply : '';

  const igIntegration = db.prepare('SELECT connected, config_json FROM integrations WHERE user_id = ? AND provider = ?').get(userId, 'instagram');
  const igCfg = igIntegration ? safeJsonParse(igIntegration.config_json, {}) : {};
  let deliveryMode = igIntegration?.connected && igCfg.access_token ? 'live_api_ready' : 'simulated';

  if (igIntegration?.connected && igCfg.access_token && (commentId || senderId)) {
    try {
      const targetId = igCfg.ig_user_id || 'me';
      const graphHost = igCfg.graph_host === 'facebook' ? 'https://graph.facebook.com' : 'https://graph.instagram.com';
      const recipient = commentId ? { comment_id: commentId } : { id: senderId };
      const apiRes = await fetch(`${graphHost}/v21.0/${targetId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${igCfg.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ recipient, message: { text: fullDmText } }),
      });
      if (apiRes.ok) deliveryMode = 'sent_live_api';
    } catch {
      // Keep logged as live_api_ready if Graph API call fails
    }
  }

  db.prepare('UPDATE automations SET triggered_count = triggered_count + 1 WHERE id = ?').run(matched.id);
  const logRes = db.prepare(`
    INSERT INTO dm_logs (user_id, automation_id, trigger_type, ig_handle, comment_text, public_reply_sent, dm_sent, cta_url, delivery_mode, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent')
  `).run(userId, matched.id, triggerType, cleanHandle, commentText, publicReply, fullDmText, matched.cta_url || '', deliveryMode);

  if (matched.collect_email) {
    // Lead tracking placeholder when DM email capture triggers
  }

  fireConnectedWebhook(userId, 'autodm.sent', {
    rule: matched.name,
    ig_handle: cleanHandle,
    comment_text: commentText,
    dm_sent: fullDmText,
  });

  return {
    matched: true,
    rule: matched.name,
    follow_check: Boolean(matched.follow_check),
    collect_email: Boolean(matched.collect_email),
    public_reply: publicReply,
    dm_sent: fullDmText,
    cta_label: matched.cta_label,
    cta_url: matched.cta_url,
    followup_message: matched.followup_message ? matched.followup_message.replace(/\{\{username\}\}/gi, cleanHandle) : '',
    delivery_mode: deliveryMode,
    log_id: Number(logRes.lastInsertRowid),
  };
}

// ---------- Health & Meta Config ----------
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    brand: 'OrbitLink',
    razorpay_live: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    meta_verify_token: process.env.META_VERIFY_TOKEN || 'orbitlink_verify_2026',
  });
});

app.get('/api/plans', (_req, res) => {
  res.json({ plans: Object.values(PLANS), referral_commission_pct: 5 });
});

// ---------- Auth ----------
app.post('/api/auth/register', (req, res) => {
  const { email, password, full_name, referral_code } = req.body || {};
  if (!email || !password || String(password).length < 6) {
    return res.status(400).json({ error: 'Valid email and password (min 6 chars) are required.' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (exists) return res.status(409).json({ error: 'Account already exists with this email.' });

  let referredBy = null;
  if (referral_code) {
    const refUser = db.prepare('SELECT id FROM users WHERE referral_code = ?').get(String(referral_code).trim().toUpperCase());
    if (refUser) referredBy = refUser.id;
  }

  const passwordHash = hashPassword(password);
  const myCode = makeReferralCode(full_name || cleanEmail.split('@')[0]);
  const isOwner = OWNER_EMAILS.has(cleanEmail);
  const info = db.prepare(`
    INSERT INTO users (email, password_hash, role, full_name, display_name, plan_selected, plan, plan_price, referral_code, referred_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    cleanEmail,
    passwordHash,
    isOwner ? 'admin' : 'creator',
    full_name || '',
    full_name || '',
    isOwner ? 1 : 0,
    isOwner ? 'pro' : 'starter',
    myCode,
    referredBy
  );

  const userId = Number(info.lastInsertRowid);
  // Seed default integrations row for new creator
  const defaultApps = [
    ['instagram', 'Instagram'],
    ['telegram', 'Telegram Community Bot'],
    ['discord', 'Discord Role Sync'],
    ['google_calendar', 'Google Calendar & Meet (1:1)'],
    ['zoom', 'Zoom Meetings (Webinars)'],
    ['webhook', 'Custom Webhook (Zapier / Make / n8n)'],
  ];
  const insInt = db.prepare('INSERT OR IGNORE INTO integrations (user_id, provider, label, connected, config_json) VALUES (?, ?, ?, 0, ?)');
  for (const [provider, label] of defaultApps) {
    insInt.run(userId, provider, label, '{}');
  }

  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  let user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
  if (!user || !verifyPassword(password || '', user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  user = ensureOwnerPrivileges(user);
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, user.id);
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const user = db.prepare('SELECT id, email, phone, kyc_completed FROM users WHERE email = ?').get(cleanEmail);
  if (!user) return res.status(404).json({ error: 'No OrbitLink account found with that email.' });

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const code = String(crypto.randomInt(100000, 999999));
    const expires = Date.now() + 15 * 60 * 1000;
    resetTokens.set(cleanEmail, { code, expires });
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'OrbitLink <onboarding@resend.dev>',
        to: [cleanEmail],
        subject: 'OrbitLink Password Reset Code',
        text: `Your OrbitLink password reset code is: ${code} (valid for 15 minutes).`,
      }),
    }).catch(() => {});
    return res.json({ ok: true, method: 'email_otp', message: 'A 6-digit reset code has been sent to your email.' });
  }

  if (user.kyc_completed && user.phone) {
    return res.json({
      ok: true,
      method: 'kyc_phone',
      message: 'Verify your KYC-registered phone number to set a new password.',
    });
  }

  return res.status(400).json({
    error: 'Email reset requires RESEND_API_KEY in Render Environment (or KYC-verified phone number).',
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { email, phone, code, new_password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !new_password || String(new_password).length < 6) {
    return res.status(400).json({ error: 'Email and new password (min 6 chars) are required.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
  if (!user) return res.status(404).json({ error: 'Account not found.' });

  const saved = resetTokens.get(cleanEmail);
  const otpValid = saved && saved.expires > Date.now() && String(code || '').trim() === saved.code;
  const normPhone = (p) => String(p || '').replace(/\D/g, '').slice(-10);
  const phoneValid = user.kyc_completed && user.phone && normPhone(phone) && normPhone(phone) === normPhone(user.phone);

  if (!otpValid && !phoneValid) {
    return res.status(400).json({ error: 'Invalid reset verification code or KYC phone number.' });
  }
  if (otpValid) resetTokens.delete(cleanEmail);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(new_password), user.id);
  res.json({ ok: true, message: 'Password updated! You can now sign in.' });
});

app.post('/api/auth/demo-login', (req, res) => {
  const role = req.body?.role === 'admin' ? 'admin@orbitlink.app' : 'aarav@orbitlink.app';
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(role);
  if (!user) return res.status(404).json({ error: 'Demo user not found' });
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, user.id);
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

// ---------- Mandatory KYC & Creator Profile ----------
app.post('/api/kyc', requireAuth, (req, res) => {
  const {
    full_name, phone, username, display_name, bio,
    instagram_handle, category, city_state, pan_number,
    bank_account, bank_ifsc, upi_id, terms_accepted,
  } = req.body || {};

  const cleanUsername = slugify(username).replace(/-/g, '');
  if (!full_name || !phone || !cleanUsername || !instagram_handle || !city_state || !pan_number || (!upi_id && (!bank_account || !bank_ifsc)) || !terms_accepted) {
    return res.status(400).json({
      error: 'All mandatory KYC fields (Full Name, Phone, Username, Instagram Handle, City/State, PAN, Bank/UPI, and Terms) are required.',
    });
  }

  const taken = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(cleanUsername, req.user.id);
  if (taken) return res.status(409).json({ error: 'Username is already taken. Choose another handle.' });

  db.prepare(`
    UPDATE users SET
      full_name = ?, phone = ?, username = ?, display_name = ?, bio = ?,
      instagram_handle = ?, category = ?, city_state = ?, pan_number = ?,
      bank_account = ?, bank_ifsc = ?, upi_id = ?, terms_accepted = 1, kyc_completed = 1
    WHERE id = ?
  `).run(
    full_name.trim(), phone.trim(), cleanUsername, (display_name || full_name).trim(),
    (bio || '').trim(), instagram_handle.trim(), (category || 'Creator').trim(),
    city_state.trim(), pan_number.trim().toUpperCase(),
    (bank_account || '').trim(), (bank_ifsc || '').trim().toUpperCase(), (upi_id || '').trim(),
    req.user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: sanitizeUser(updated) });
});

app.post('/api/profile', requireAuth, (req, res) => {
  const { display_name, bio, theme, ga_pixel_id, meta_pixel_id, testimonials, faqs, social_links } = req.body || {};
  db.prepare(`
    UPDATE users SET
      display_name = COALESCE(?, display_name),
      bio = COALESCE(?, bio),
      theme = COALESCE(?, theme),
      ga_pixel_id = COALESCE(?, ga_pixel_id),
      meta_pixel_id = COALESCE(?, meta_pixel_id),
      testimonials_json = COALESCE(?, testimonials_json),
      faqs_json = COALESCE(?, faqs_json),
      social_links_json = COALESCE(?, social_links_json)
    WHERE id = ?
  `).run(
    display_name ?? null,
    bio ?? null,
    theme ?? null,
    ga_pixel_id ?? null,
    meta_pixel_id ?? null,
    testimonials ? JSON.stringify(testimonials) : null,
    faqs ? JSON.stringify(faqs) : null,
    social_links ? JSON.stringify(social_links) : null,
    req.user.id
  );
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: sanitizeUser(updated) });
});

// ---------- Bio Links ----------
app.get('/api/links', requireAuth, (req, res) => {
  const links = db.prepare('SELECT * FROM bio_links WHERE user_id = ? ORDER BY sort_order ASC, id DESC').all(req.user.id);
  res.json({ links });
});

app.post('/api/links', requireAuth, requireKyc, (req, res) => {
  const { title, subtitle, url, icon } = req.body || {};
  if (!title || !url) return res.status(400).json({ error: 'Title and URL are required.' });
  const info = db.prepare('INSERT INTO bio_links (user_id, title, subtitle, url, icon) VALUES (?, ?, ?, ?, ?)').run(
    req.user.id, title.trim(), (subtitle || '').trim(), url.trim(), icon || 'link'
  );
  res.json({ link: db.prepare('SELECT * FROM bio_links WHERE id = ?').get(info.lastInsertRowid) });
});

app.delete('/api/links/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM bio_links WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

// ---------- File Upload (E-Books / Digital Files, Zero-Cost Local Storage) ----------
app.post('/api/upload', requireAuth, requireKyc, (req, res) => {
  const { filename, dataBase64 } = req.body || {};
  if (!filename || !dataBase64) return res.status(400).json({ error: 'Filename and file content are required.' });
  const cleanName = path.basename(String(filename)).replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${cleanName}`;
  const base64Part = String(dataBase64).includes(',') ? String(dataBase64).split(',')[1] : String(dataBase64);
  const buffer = Buffer.from(base64Part, 'base64');
  if (buffer.length > 10 * 1024 * 1024) {
    return res.status(400).json({ error: 'Max file size is 10 MB on free tier.' });
  }
  fs.writeFileSync(path.join(uploadsDir, uniqueName), buffer);
  res.json({ file_url: `/uploads/${uniqueName}`, file_name: cleanName });
});

// ---------- Products (E-Books, Courses, Webinars, 1:1 Bookings, Communities, Lead Magnets, Locked Content) ----------
app.get('/api/products', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM products WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json({
    products: rows.map((p) => ({ ...p, meta: safeJsonParse(p.meta_json, {}) })),
  });
});

app.post('/api/products', requireAuth, requireKyc, (req, res) => {
  const {
    type, title, subtitle, description, price, compare_price,
    coupon_code, coupon_discount_pct, bump_title, bump_price,
    checkout_question, file_url, file_name, meeting_url, community_url, locked_body, meta,
  } = req.body || {};

  if (!type || !title) return res.status(400).json({ error: 'Product type and title are required.' });
  const slug = `${slugify(title)}-${crypto.randomBytes(2).toString('hex')}`;
  const info = db.prepare(`
    INSERT INTO products (
      user_id, slug, type, title, subtitle, description, price, compare_price,
      coupon_code, coupon_discount_pct, bump_title, bump_price, checkout_question,
      file_url, file_name, meeting_url, community_url, locked_body, meta_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id, slug, type, title.trim(), (subtitle || '').trim(), (description || '').trim(),
    Math.max(0, Number(price || 0)), Math.max(0, Number(compare_price || 0)),
    (coupon_code || '').trim().toUpperCase(), Math.min(90, Math.max(0, Number(coupon_discount_pct || 0))),
    (bump_title || '').trim(), Math.max(0, Number(bump_price || 0)), (checkout_question || '').trim(),
    (file_url || '').trim(), (file_name || '').trim(), (meeting_url || '').trim(),
    (community_url || '').trim(), (locked_body || '').trim(), JSON.stringify(meta || {})
  );
  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
  res.json({ product: { ...created, meta: safeJsonParse(created.meta_json, {}) } });
});

app.delete('/api/products/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

// ---------- AutoDM Rules & Live Simulator ----------
app.get('/api/automations', requireAuth, (req, res) => {
  const automations = db.prepare('SELECT * FROM automations WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const logs = db.prepare('SELECT * FROM dm_logs WHERE user_id = ? ORDER BY id DESC LIMIT 40').all(req.user.id);
  res.json({ automations, logs });
});

app.post('/api/automations', requireAuth, requireKyc, (req, res) => {
  const planCfg = PLANS[req.user.plan] || PLANS.starter;
  const existingCount = db.prepare('SELECT COUNT(*) as c FROM automations WHERE user_id = ?').get(req.user.id)?.c || 0;
  if (existingCount >= planCfg.maxAutomations) {
    return res.status(403).json({
      error: `Free Starter plan allows only ${planCfg.maxAutomations} AutoDM rule (1 Reel/Post). Upgrade to Monthly Creator (₹99 first month) for unlimited Reels.`,
    });
  }
  const {
    ig_account, name, trigger_type, post_label, keywords, match_any,
    public_reply, dm_message, cta_label, cta_url, follow_check, collect_email, followup_message,
  } = req.body || {};

  if (!name || !dm_message) return res.status(400).json({ error: 'Rule name and DM message are required.' });
  const info = db.prepare(`
    INSERT INTO automations (
      user_id, ig_account, name, trigger_type, post_label, keywords, match_any,
      public_reply, dm_message, cta_label, cta_url, follow_check, collect_email, followup_message
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id, (ig_account || '').trim(), name.trim(), trigger_type || 'comment', (post_label || 'All Posts & Reels').trim(),
    (keywords || '').trim(), match_any ? 1 : 0, (public_reply || '').trim(), dm_message.trim(),
    (cta_label || '').trim(), (cta_url || '').trim(), follow_check ? 1 : 0, collect_email ? 1 : 0, (followup_message || '').trim()
  );
  res.json({ automation: db.prepare('SELECT * FROM automations WHERE id = ?').get(info.lastInsertRowid) });
});

app.patch('/api/automations/:id/toggle', requireAuth, (req, res) => {
  db.prepare('UPDATE automations SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ? AND user_id = ?')
    .run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

app.delete('/api/automations/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM automations WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

app.post('/api/automations/simulate', requireAuth, async (req, res) => {
  const { trigger_type, ig_handle, comment_text } = req.body || {};
  if (!ig_handle || !comment_text) return res.status(400).json({ error: 'Instagram handle and comment/message text are required.' });
  const result = await matchAndRunAutoDM(req.user.id, {
    triggerType: trigger_type || 'comment',
    igHandle: ig_handle.trim(),
    commentText: comment_text.trim(),
  });
  res.json(result);
});

// ---------- Official Meta Instagram Webhook (Comment + Story Reply + DM Triggers) ----------
app.get('/api/webhooks/instagram', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = process.env.META_VERIFY_TOKEN || 'orbitlink_verify_2026';
  if (mode === 'subscribe' && token === expected) {
    return res.status(200).send(String(challenge || ''));
  }
  return res.sendStatus(403);
});

app.post('/api/webhooks/instagram', async (req, res) => {
  const secret = process.env.META_APP_SECRET;
  if (secret && req.rawBody) {
    const sig = req.headers['x-hub-signature-256'];
    const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex');
    if (sig !== expected) return res.sendStatus(403);
  }

  const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
  const intRows = db.prepare("SELECT user_id, config_json FROM integrations WHERE provider = 'instagram' AND connected = 1").all();
  let processed = 0;

  for (const entry of entries) {
    const igUserId = String(entry.id || '');
    const owner = intRows.find((r) => safeJsonParse(r.config_json, {}).ig_user_id === igUserId) || intRows[0];
    if (!owner) continue;

    for (const change of Array.isArray(entry.changes) ? entry.changes : []) {
      if (change.field === 'comments' && change.value?.text) {
        await matchAndRunAutoDM(owner.user_id, {
          triggerType: 'comment',
          igHandle: change.value?.from?.username || 'instagram_user',
          commentText: change.value.text,
          commentId: change.value?.id,
        });
        processed += 1;
      }
    }

    for (const msgEvent of Array.isArray(entry.messaging) ? entry.messaging : []) {
      if (msgEvent.message?.text && !msgEvent.message?.is_echo) {
        const isStoryReply = Boolean(msgEvent.message?.reply_to?.story);
        await matchAndRunAutoDM(owner.user_id, {
          triggerType: isStoryReply ? 'story_reply' : 'dm',
          igHandle: msgEvent.sender?.id || 'instagram_user',
          commentText: msgEvent.message.text,
          senderId: msgEvent.sender?.id,
        });
        processed += 1;
      }
    }
  }
  res.status(200).json({ received: true, processed });
});

// ---------- Meta Facebook Login & Direct Instagram Login OAuth ----------
// OAuth "state" is HMAC-signed (not kept in memory), so a Render restart / spin-down
// between "Connect Instagram" and the callback no longer breaks the login.
const IG_STATE_TTL_MS = 30 * 60 * 1000;

function getMetaOAuthConfig() {
  const metaAppId = (process.env.META_APP_ID || '').trim();
  const metaAppSecret = (process.env.META_APP_SECRET || '').trim();
  const metaConfigId = (process.env.META_CONFIG_ID || '').trim();
  const igAppId = (process.env.INSTAGRAM_APP_ID || '').trim();
  const igAppSecret = (process.env.INSTAGRAM_APP_SECRET || '').trim();

  if (metaAppId && metaAppSecret && (process.env.INSTAGRAM_LOGIN_MODE === 'facebook' || !igAppId || !igAppSecret)) {
    return { mode: 'facebook', clientId: metaAppId, clientSecret: metaAppSecret, configId: metaConfigId };
  }
  if (igAppId && igAppSecret) {
    return { mode: 'instagram', clientId: igAppId, clientSecret: igAppSecret, configId: '' };
  }
  return null;
}

function getAppBaseUrl(req) {
  let base = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  // Ignore a leftover localhost APP_URL in production; Meta can never redirect there.
  if (!base || (/localhost|127\.0\.0\.1/.test(base) && !/localhost|127\.0\.0\.1/.test(req.get('host') || ''))) {
    base = `${req.protocol}://${req.get('host')}`;
  }
  return base;
}

function igStateSecret() {
  return process.env.OAUTH_STATE_SECRET || process.env.META_APP_SECRET || process.env.INSTAGRAM_APP_SECRET || 'orbitlink-oauth-state';
}

function signIgState(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', igStateSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function readIgState(state) {
  const [body, sig] = String(state || '').replace(/#_$/, '').split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', igStateSecret()).update(body).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const payload = safeJsonParse(Buffer.from(body, 'base64url').toString('utf8'), null);
  if (!payload || !payload.userId || Date.now() - Number(payload.ts || 0) > IG_STATE_TTL_MS) return null;
  return payload;
}

function igFail(res, message) {
  console.error('[instagram-oauth]', message);
  return res.redirect(`/?ig_error=${encodeURIComponent(String(message).slice(0, 300))}`);
}

app.get('/api/integrations/instagram/auth-url', requireAuth, (req, res) => {
  const oauthCfg = getMetaOAuthConfig();
  const redirectUri = `${getAppBaseUrl(req)}/api/integrations/instagram/callback`;
  if (!oauthCfg) {
    return res.json({
      configured: false,
      redirect_uri: redirectUri,
      error: 'META_APP_ID & META_APP_SECRET (or INSTAGRAM_APP_ID & INSTAGRAM_APP_SECRET) are not set in Environment yet.',
    });
  }
  const state = signIgState({ userId: req.user.id, redirectUri, mode: oauthCfg.mode, ts: Date.now(), n: crypto.randomBytes(6).toString('hex') });

  let authUrl = '';
  if (oauthCfg.mode === 'facebook') {
    const u = new URL('https://www.facebook.com/v21.0/dialog/oauth');
    u.searchParams.set('client_id', oauthCfg.clientId);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('state', state);
    if (oauthCfg.configId) {
      u.searchParams.set('config_id', oauthCfg.configId);
      u.searchParams.set('override_default_response_type', 'true');
    } else {
      u.searchParams.set('scope', 'instagram_basic,instagram_manage_comments,instagram_manage_messages,pages_show_list,pages_read_engagement,pages_manage_metadata,business_management');
    }
    authUrl = u.toString();
  } else {
    const u = new URL('https://www.instagram.com/oauth/authorize');
    u.searchParams.set('client_id', oauthCfg.clientId);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('scope', 'instagram_business_basic,instagram_business_manage_comments,instagram_business_manage_messages');
    u.searchParams.set('state', state);
    authUrl = u.toString();
  }

  res.json({ configured: true, mode: oauthCfg.mode, url: authUrl, redirect_uri: redirectUri });
});

app.get('/api/integrations/instagram/callback', async (req, res) => {
  const { state, error: oauthErr, error_description: oauthErrDesc, error_reason: oauthErrReason } = req.query;
  // Meta appends "#_" to the redirect; strip it defensively if it ever reaches the code.
  const code = String(req.query.code || '').replace(/#_$/, '');
  if (oauthErr) {
    const msg = oauthErrReason === 'user_denied' ? 'Aapne Instagram permission allow nahi ki. Dobara koshish karein.' : `Instagram login fail hua: ${oauthErrDesc || oauthErr}`;
    return igFail(res, msg);
  }
  const saved = readIgState(state);
  if (!code || !saved) return igFail(res, 'Instagram login session expire ho gaya ya galat tha. Dobara "Connect Instagram" dabayein.');

  const oauthCfg = getMetaOAuthConfig();
  if (!oauthCfg) return igFail(res, 'Server par Meta / Instagram App ID aur Secret set nahi hain.');
  if (oauthCfg.mode !== saved.mode) return igFail(res, 'Server ki Instagram login setting badal gayi hai. Dobara "Connect Instagram" dabayein.');

  try {
    let finalToken = '';
    let igHandle = '';
    let igUserId = '';
    let graphHost = 'instagram';
    let accountMode = 'oauth';

    if (saved.mode === 'facebook') {
      graphHost = 'facebook';
      accountMode = 'facebook_oauth';
      const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
      tokenUrl.searchParams.set('client_id', oauthCfg.clientId);
      tokenUrl.searchParams.set('redirect_uri', saved.redirectUri);
      tokenUrl.searchParams.set('client_secret', oauthCfg.clientSecret);
      tokenUrl.searchParams.set('code', code);

      const tokenRes = await fetch(tokenUrl);
      const tokenData = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok || !tokenData.access_token) {
        return igFail(res, 'Facebook token exchange failed: ' + (tokenData.error?.message || `HTTP ${tokenRes.status}`));
      }
      finalToken = tokenData.access_token;

      try {
        const longUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
        longUrl.searchParams.set('grant_type', 'fb_exchange_token');
        longUrl.searchParams.set('client_id', oauthCfg.clientId);
        longUrl.searchParams.set('client_secret', oauthCfg.clientSecret);
        longUrl.searchParams.set('fb_exchange_token', finalToken);
        const longData = await (await fetch(longUrl)).json();
        if (longData.access_token) finalToken = longData.access_token;
      } catch {
        // Keep short-lived token if long-lived exchange fails
      }

      const pagesRes = await fetch(`https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&access_token=${encodeURIComponent(finalToken)}`);
      const pagesData = await pagesRes.json().catch(() => ({}));
      if (pagesData.error) return igFail(res, 'Facebook Pages padh nahi paaye: ' + pagesData.error.message);
      const linkedPage = (pagesData.data || []).find((p) => p.instagram_business_account?.id);
      if (!linkedPage) {
        return igFail(res, 'Koi Instagram Business/Creator account kisi Facebook Page se juda nahi mila. Instagram ko Professional account banakar Facebook Page se jodein, phir dobara koshish karein.');
      }
      igUserId = String(linkedPage.instagram_business_account.id);
      igHandle = linkedPage.instagram_business_account.username ? `@${linkedPage.instagram_business_account.username}` : '';
      if (linkedPage.access_token) finalToken = linkedPage.access_token;
    } else {
      const form = new URLSearchParams({
        client_id: oauthCfg.clientId,
        client_secret: oauthCfg.clientSecret,
        grant_type: 'authorization_code',
        redirect_uri: saved.redirectUri,
        code,
      });
      const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', { method: 'POST', body: form });
      const rawToken = await tokenRes.json().catch(() => ({}));
      // Instagram returns either a flat object or { data: [ {...} ] }
      const tokenData = Array.isArray(rawToken.data) ? (rawToken.data[0] || {}) : rawToken;
      if (!tokenRes.ok || !tokenData.access_token) {
        return igFail(res, 'Instagram token exchange failed: ' + (rawToken.error_message || rawToken.error?.message || `HTTP ${tokenRes.status}`));
      }

      finalToken = tokenData.access_token;
      try {
        const longData = await (await fetch(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(oauthCfg.clientSecret)}&access_token=${encodeURIComponent(finalToken)}`)).json();
        if (longData.access_token) finalToken = longData.access_token;
      } catch {
        // Keep short-lived token if exchange fails
      }

      igUserId = String(tokenData.user_id || '');
      try {
        const meData = await (await fetch(`https://graph.instagram.com/v21.0/me?fields=user_id,username&access_token=${encodeURIComponent(finalToken)}`)).json();
        if (meData.username) igHandle = `@${meData.username}`;
        if (meData.user_id) igUserId = String(meData.user_id);
      } catch {
        // Fallback to user_id
      }
    }

    if (!igHandle) igHandle = igUserId ? `@ig_${igUserId}` : '@instagram_connected';

    const cfg = JSON.stringify({
      handle: igHandle,
      ig_user_id: igUserId,
      access_token: finalToken,
      graph_host: graphHost,
      mode: saved.mode === 'facebook' ? 'Facebook Login OAuth' : 'Instagram Login OAuth',
    });
    const existing = db.prepare("SELECT id FROM integrations WHERE user_id = ? AND provider = 'instagram'").get(saved.userId);
    if (existing) {
      db.prepare("UPDATE integrations SET connected = 1, config_json = ?, updated_at = datetime('now') WHERE id = ?").run(cfg, existing.id);
    } else {
      db.prepare("INSERT INTO integrations (user_id, provider, label, connected, config_json) VALUES (?, 'instagram', 'Instagram', 1, ?)").run(saved.userId, cfg);
    }
    db.prepare(`
      INSERT INTO ig_accounts (user_id, handle, ig_user_id, access_token, mode) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, handle) DO UPDATE SET ig_user_id = excluded.ig_user_id, access_token = excluded.access_token, mode = excluded.mode
    `).run(saved.userId, igHandle, igUserId, finalToken, accountMode);
    res.redirect(`/?ig_connected=1&ig_handle=${encodeURIComponent(igHandle)}`);
  } catch (err) {
    return igFail(res, 'Instagram connect karte waqt error aaya: ' + err.message);
  }
});

// ---------- Connected External Apps Hub (No Ad Management) ----------
app.get('/api/integrations', requireAuth, (req, res) => {
  db.prepare("UPDATE integrations SET label = 'Instagram' WHERE user_id = ? AND provider = 'instagram' AND label != 'Instagram'").run(req.user.id);
  const rows = db.prepare('SELECT * FROM integrations WHERE user_id = ? ORDER BY id ASC').all(req.user.id);
  res.json({
    integrations: rows.map((r) => ({ ...r, config: safeJsonParse(r.config_json, {}) })),
  });
});

function validateIntegrationConfig(provider, cfg) {
  const val = String(cfg?.handle || cfg?.channel || cfg?.webhook_url || cfg?.calendar_email || '').trim();
  if (provider === 'instagram') {
    if (!cfg?.access_token && val.length < 2) return 'Enter your Instagram @username or use Connect Instagram first.';
  } else if (provider === 'telegram') {
    if (val.length < 3) return 'Enter a valid Telegram @channel, t.me link, or Bot Token before connecting.';
  } else if (provider === 'discord') {
    if (val.length < 4) return 'Enter a valid Discord Server ID or invite link before connecting.';
  } else if (provider === 'google_calendar' || provider === 'zoom') {
    if (!val.includes('@') || !val.includes('.')) return 'Enter a valid account email address before connecting.';
  } else if (provider === 'webhook') {
    if (!/^https?:\/\/.+/i.test(val)) return 'Enter a valid webhook URL starting with http:// or https://.';
  }
  return '';
}

app.post('/api/integrations', requireAuth, requireKyc, (req, res) => {
  const { provider, label, connected, config } = req.body || {};
  if (!provider) return res.status(400).json({ error: 'Provider is required.' });
  const cfg = config || {};
  if (connected) {
    const validationErr = validateIntegrationConfig(provider, cfg);
    if (validationErr) return res.status(400).json({ error: validationErr });
    const planCfg = PLANS[req.user.plan] || PLANS.starter;
    const connectedCount = db.prepare('SELECT COUNT(*) as c FROM integrations WHERE user_id = ? AND connected = 1 AND provider != ?').get(req.user.id, provider)?.c || 0;
    if (connectedCount >= planCfg.maxConnectedApps) {
      return res.status(403).json({
        error: `Free Starter plan allows only ${planCfg.maxConnectedApps} connected app. Upgrade to Monthly Creator (₹99 first month) to connect more apps.`,
      });
    }
  }
  const existing = db.prepare('SELECT id FROM integrations WHERE user_id = ? AND provider = ?').get(req.user.id, provider);
  if (existing) {
    db.prepare("UPDATE integrations SET connected = ?, config_json = ?, updated_at = datetime('now') WHERE id = ?")
      .run(connected ? 1 : 0, JSON.stringify(cfg), existing.id);
  } else {
    db.prepare('INSERT INTO integrations (user_id, provider, label, connected, config_json) VALUES (?, ?, ?, ?, ?)')
      .run(req.user.id, provider, provider === 'instagram' ? 'Instagram' : (label || provider), connected ? 1 : 0, JSON.stringify(cfg));
  }
  db.prepare("UPDATE integrations SET label = 'Instagram' WHERE user_id = ? AND provider = 'instagram' AND label != 'Instagram'").run(req.user.id);
  const rows = db.prepare('SELECT * FROM integrations WHERE user_id = ? ORDER BY id ASC').all(req.user.id);
  res.json({ integrations: rows.map((r) => ({ ...r, config: safeJsonParse(r.config_json, {}) })) });
});

// ---------- Leads & Email Marketing ----------
app.get('/api/leads', requireAuth, (req, res) => {
  const leads = db.prepare('SELECT * FROM leads WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const broadcasts = db.prepare('SELECT * FROM broadcasts WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json({ leads, broadcasts });
});

app.post('/api/broadcasts', requireAuth, requireKyc, (req, res) => {
  const { subject, body } = req.body || {};
  if (!subject || !body) return res.status(400).json({ error: 'Subject and email body are required.' });
  const countRow = db.prepare('SELECT COUNT(*) as c FROM leads WHERE user_id = ?').get(req.user.id);
  const info = db.prepare('INSERT INTO broadcasts (user_id, subject, body, recipients_count) VALUES (?, ?, ?, ?)')
    .run(req.user.id, subject.trim(), body.trim(), Number(countRow?.c || 0));
  res.json({ broadcast: db.prepare('SELECT * FROM broadcasts WHERE id = ?').get(info.lastInsertRowid) });
});

// ---------- Orders, Dashboard Analytics, 20% Referrals & Subscriptions ----------
app.get('/api/dashboard', requireAuth, (req, res) => {
  const uid = req.user.id;
  const orders = db.prepare(`
    SELECT o.*, p.title as product_title, p.type as product_type
    FROM orders o JOIN products p ON o.product_id = p.id
    WHERE o.creator_id = ? ORDER BY o.id DESC LIMIT 30
  `).all(uid);

  const totals = db.prepare(`
    SELECT COALESCE(SUM(gross_amount), 0) as gross,
           COALESCE(SUM(platform_fee), 0) as platform_fees,
           COALESCE(SUM(creator_net), 0) as net,
           COUNT(*) as total_orders
    FROM orders WHERE creator_id = ? AND status = 'paid'
  `).get(uid);

  const dmCount = db.prepare('SELECT COUNT(*) as c FROM dm_logs WHERE user_id = ?').get(uid)?.c || 0;
  const leadsCount = db.prepare('SELECT COUNT(*) as c FROM leads WHERE user_id = ?').get(uid)?.c || 0;
  const linkClicks = db.prepare('SELECT COALESCE(SUM(clicks), 0) as c FROM bio_links WHERE user_id = ?').get(uid)?.c || 0;
  const referralEarned = db.prepare('SELECT COALESCE(SUM(commission_amount), 0) as c FROM referral_commissions WHERE referrer_id = ?').get(uid)?.c || 0;

  res.json({
    stats: {
      profile_views: req.user.profile_views || 0,
      link_clicks: linkClicks,
      total_orders: totals.total_orders,
      gross_revenue: totals.gross,
      platform_fees: totals.platform_fees,
      net_earnings: totals.net,
      dms_sent: dmCount,
      leads_captured: leadsCount,
      referral_earned: referralEarned,
    },
    orders,
  });
});

app.get('/api/instagram-accounts', requireAuth, (req, res) => {
  const accounts = db.prepare('SELECT id, handle, ig_user_id, mode, created_at FROM ig_accounts WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json({ accounts });
});

app.post('/api/instagram-accounts', requireAuth, requireKyc, (req, res) => {
  let handle = String(req.body?.handle || '').trim();
  if (handle.length < 2) return res.status(400).json({ error: 'Enter a valid Instagram @username, email, or phone identifier.' });
  if (!handle.startsWith('@') && !handle.includes('@')) handle = `@${handle}`;
  db.prepare(`
    INSERT INTO ig_accounts (user_id, handle, mode) VALUES (?, ?, 'handle')
    ON CONFLICT(user_id, handle) DO NOTHING
  `).run(req.user.id, handle);
  const accounts = db.prepare('SELECT id, handle, ig_user_id, mode, created_at FROM ig_accounts WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json({ accounts });
});

app.delete('/api/instagram-accounts/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM ig_accounts WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

app.get('/api/instagram-accounts/:id/media', requireAuth, async (req, res) => {
  const acc = db.prepare('SELECT * FROM ig_accounts WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);
  if (!acc) return res.status(404).json({ error: 'Instagram account not found.' });

  if (acc.access_token) {
    try {
      const mediaEndpoint = acc.mode === 'facebook_oauth' && acc.ig_user_id
        ? `https://graph.facebook.com/v21.0/${encodeURIComponent(acc.ig_user_id)}/media?fields=id,caption,media_type,permalink&limit=15&access_token=${encodeURIComponent(acc.access_token)}`
        : `https://graph.instagram.com/me/media?fields=id,caption,media_type,permalink&limit=15&access_token=${encodeURIComponent(acc.access_token)}`;
      const mRes = await fetch(mediaEndpoint);
      const mData = await mRes.json();
      if (Array.isArray(mData.data)) {
        const items = mData.data.map((m) => ({
          id: m.id,
          kind: m.media_type === 'VIDEO' ? 'reel' : 'post',
          label: `${m.media_type}: ${(m.caption || m.id).slice(0, 50)}`,
        }));
        return res.json({ source: 'live', items });
      }
    } catch {
      // Fallback to demo items if Graph API fetch fails
    }
  }

  return res.json({
    source: 'sample',
    items: [
      { id: 'all', kind: 'all', label: `All Posts & Reels (${acc.handle})` },
      { id: 'reel_1', kind: 'reel', label: `Reel: Top Viral Growth Tip (${acc.handle})` },
      { id: 'reel_2', kind: 'reel', label: `Reel: E-Book Launch Breakdown (${acc.handle})` },
      { id: 'post_1', kind: 'post', label: `Post / Photo: Creator Checklist Carousel (${acc.handle})` },
      { id: 'story_1', kind: 'story_reply', label: `Active Story: Reply "GUIDE" (${acc.handle})` },
      { id: 'live_1', kind: 'live', label: `IG Live Session Comments (${acc.handle})` },
    ],
  });
});

app.get('/api/referrals', requireAuth, (req, res) => {
  const referredUsers = db.prepare(`
    SELECT id, full_name, email, username, plan, plan_price, created_at
    FROM users WHERE referred_by = ? ORDER BY id DESC
  `).all(req.user.id);

  const commissions = db.prepare(`
    SELECT rc.*, u.full_name as referred_name, u.email as referred_email
    FROM referral_commissions rc
    JOIN users u ON rc.referred_user_id = u.id
    WHERE rc.referrer_id = ? ORDER BY rc.id DESC
  `).all(req.user.id);

  const totalEarned = commissions.reduce((sum, c) => sum + Number(c.commission_amount || 0), 0);
  res.json({
    referral_code: req.user.referral_code,
    commission_pct: 5,
    referred_users: referredUsers,
    commissions,
    total_earned: totalEarned,
  });
});

async function createRazorpayOrSandboxOrder(amountInr, receipt, notes = {}) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (amountInr <= 0) {
    return { mode: 'free', order_id: `free_${Date.now()}`, amount_inr: 0 };
  }
  if (keyId && keySecret) {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountInr * 100,
        currency: 'INR',
        receipt,
        notes: { ...notes, collector: 'platform_main_razorpay' },
      }),
    });
    const rzpData = await rzpRes.json();
    if (!rzpRes.ok) {
      throw new Error(rzpData?.error?.description || 'Razorpay order error');
    }
    return { mode: 'live', key_id: keyId, order_id: rzpData.id, amount_inr: amountInr };
  }
  return {
    mode: 'sandbox',
    order_id: `order_orb_${crypto.randomBytes(5).toString('hex')}`,
    amount_inr: amountInr,
  };
}

function verifyRazorpayPaymentSignature(orderId, paymentId, signature, mode, amountInr) {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (amountInr <= 0) return true;
  if (keySecret && (mode === 'live' || process.env.RAZORPAY_KEY_ID)) {
    if (!orderId || !paymentId || !signature) return false;
    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    return expected === signature;
  }
  return mode === 'sandbox';
}

const resetTokens = new Map();

app.post('/api/plans/create-order', requireAuth, async (req, res) => {
  const planId = req.body?.plan_id;
  const billingCycle = req.body?.billing_cycle === 'recurring' ? 'recurring' : 'intro';
  const plan = PLANS[planId];
  if (!plan) return res.status(400).json({ error: 'Invalid plan selected.' });

  const chargedAmount = billingCycle === 'intro' && plan.introPrice !== undefined ? plan.introPrice : plan.price;
  try {
    const order = await createRazorpayOrSandboxOrder(
      chargedAmount,
      `plan_${req.user.id}_${plan.id}_${Date.now()}`,
      { user_id: String(req.user.id), plan_id: plan.id, type: 'subscription' }
    );
    res.json({ ...order, plan_id: plan.id, plan_name: plan.name });
  } catch (err) {
    res.status(502).json({ error: 'Unable to reach Razorpay API: ' + err.message });
  }
});

app.post('/api/plans/subscribe', requireAuth, async (req, res) => {
  const { plan_id: planId, billing_cycle, razorpay_order_id, razorpay_payment_id, razorpay_signature, mode } = req.body || {};
  const billingCycle = billing_cycle === 'recurring' ? 'recurring' : 'intro';
  const plan = PLANS[planId];
  if (!plan) return res.status(400).json({ error: 'Invalid plan selected.' });

  const chargedAmount = billingCycle === 'intro' && plan.introPrice !== undefined ? plan.introPrice : plan.price;
  if (!verifyRazorpayPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature, mode || 'sandbox', chargedAmount)) {
    return res.status(400).json({ error: 'Razorpay payment verification failed for plan subscription.' });
  }

  db.prepare('UPDATE users SET plan = ?, plan_price = ?, plan_selected = 1 WHERE id = ?').run(plan.id, chargedAmount, req.user.id);
  const referralCredit = creditReferralIfApplicable(req.user, plan.id, chargedAmount);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

  res.json({
    user: sanitizeUser(updated),
    charged_amount: chargedAmount,
    payment_collector: 'Platform Owner Razorpay',
    referral_credited: referralCredit,
  });
});

app.get('/api/community-members', requireAuth, (req, res) => {
  const members = db.prepare(`
    SELECT cm.*, p.title as community_title
    FROM community_members cm
    JOIN products p ON cm.product_id = p.id
    WHERE cm.creator_id = ? ORDER BY cm.id DESC
  `).all(req.user.id);
  res.json({ members });
});

app.patch('/api/community-members/:id/toggle', requireAuth, (req, res) => {
  db.prepare("UPDATE community_members SET status = CASE WHEN status = 'active' THEN 'revoked' ELSE 'active' END WHERE id = ? AND creator_id = ?")
    .run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

// ---------- Platform Owner Admin Treasury (Centralized Razorpay View) ----------
app.get('/api/admin/overview', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access only (use Demo Platform Owner login to inspect).' });
  }
  const totalSales = db.prepare("SELECT COALESCE(SUM(gross_amount),0) as gross, COALESCE(SUM(platform_fee),0) as fees, COALESCE(SUM(creator_net),0) as creator_due, COUNT(*) as orders FROM orders WHERE status = 'paid'").get();
  const planRevenue = db.prepare("SELECT COALESCE(SUM(plan_price),0) as total FROM users WHERE role = 'creator'").get();
  const referralPayouts = db.prepare('SELECT COALESCE(SUM(commission_amount),0) as total FROM referral_commissions').get();
  const creators = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.username, u.instagram_handle, u.plan, u.plan_price,
           u.kyc_completed, u.upi_id, u.bank_account, u.bank_ifsc, u.pan_number, u.created_at,
           COALESCE((SELECT SUM(creator_net) FROM orders WHERE creator_id = u.id AND status = 'paid' AND payout_status = 'pending'), 0) as pending_payout,
           COALESCE((SELECT SUM(creator_net) FROM orders WHERE creator_id = u.id AND status = 'paid' AND payout_status = 'paid'), 0) as paid_payout
    FROM users u WHERE u.role = 'creator' ORDER BY u.id DESC
  `).all();

  const totalLeads = db.prepare('SELECT COUNT(*) as c FROM leads').get()?.c || 0;
  const recentOrders = db.prepare(`
    SELECT o.id, o.buyer_name, o.buyer_email, o.gross_amount, o.platform_fee, o.creator_net,
           o.payout_status, o.payment_mode, o.created_at,
           p.title as product_title, u.full_name as creator_name, u.username as creator_username
    FROM orders o
    JOIN products p ON o.product_id = p.id
    JOIN users u ON o.creator_id = u.id
    WHERE o.status = 'paid'
    ORDER BY o.id DESC LIMIT 30
  `).all();
  res.json({
    treasury: {
      total_razorpay_collected: Number(totalSales.gross) + Number(planRevenue.total),
      product_gross_sales: totalSales.gross,
      platform_fees_earned: totalSales.fees,
      subscription_revenue: planRevenue.total,
      creator_payouts_due: totalSales.creator_due,
      referral_commissions_5pct: referralPayouts.total,
      total_orders: totalSales.orders,
      total_leads: totalLeads,
      total_creators: creators.length,
    },
    creators,
    recent_orders: recentOrders,
  });
});

app.post('/api/admin/mark-payout/:creatorId', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access only.' });
  const cid = Number(req.params.creatorId);
  db.prepare("UPDATE orders SET payout_status = 'paid' WHERE creator_id = ? AND status = 'paid' AND payout_status = 'pending'").run(cid);
  res.json({ ok: true });
});

// ---------- Public Storefront, Standalone Payment Pages & Centralized Razorpay Checkout ----------
app.get('/api/public/sample-ebook/:slug', (req, res) => {
  const title = req.params.slug.replace(/[^a-zA-Z0-9-]/g, ' ');
  const content = `OrbitLink Instant Digital Delivery\n==============================\nFile: ${title}\n\nThank you for purchasing via OrbitLink! Replace this sample file in your creator dashboard by uploading your own PDF.\n`;
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.slug}"`);
  res.send(content);
});

app.get('/api/public/u/:username', (req, res) => {
  const clean = String(req.params.username || '').toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(clean);
  if (!user) return res.status(404).json({ error: 'Creator page not found.' });

  db.prepare('UPDATE users SET profile_views = profile_views + 1 WHERE id = ?').run(user.id);
  const links = db.prepare('SELECT * FROM bio_links WHERE user_id = ? AND active = 1 ORDER BY sort_order ASC, id DESC').all(user.id);
  const products = db.prepare('SELECT * FROM products WHERE user_id = ? AND active = 1 ORDER BY id DESC').all(user.id)
    .map((p) => {
      const { locked_body, ...pub } = p;
      return { ...pub, meta: safeJsonParse(p.meta_json, {}) };
    });

  res.json({
    creator: {
      id: user.id,
      username: user.username,
      display_name: user.display_name || user.full_name,
      bio: user.bio,
      instagram_handle: user.instagram_handle,
      category: user.category,
      kyc_completed: Boolean(user.kyc_completed),
      theme: user.theme || 'light',
      ga_pixel_id: user.ga_pixel_id,
      meta_pixel_id: user.meta_pixel_id,
      testimonials: safeJsonParse(user.testimonials_json, []),
      faqs: safeJsonParse(user.faqs_json, []),
      social_links: safeJsonParse(user.social_links_json, {}),
    },
    links,
    products,
  });
});

app.get('/api/public/p/:slug', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE slug = ? AND active = 1').get(req.params.slug);
  if (!product) return res.status(404).json({ error: 'Payment page not found.' });
  const creator = db.prepare('SELECT id, username, display_name, full_name, instagram_handle, kyc_completed, theme FROM users WHERE id = ?').get(product.user_id);
  const { locked_body, ...safeProd } = product;
  res.json({
    product: { ...safeProd, meta: safeJsonParse(product.meta_json, {}) },
    creator,
  });
});

app.post('/api/public/track-click', (req, res) => {
  const linkId = Number(req.body?.link_id || 0);
  if (linkId) db.prepare('UPDATE bio_links SET clicks = clicks + 1 WHERE id = ?').run(linkId);
  res.json({ ok: true });
});

app.post('/api/public/lead-capture', (req, res) => {
  const { product_id, name, email, ig_handle } = req.body || {};
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(product_id));
  if (!product || !email) return res.status(400).json({ error: 'Valid email and product are required.' });
  db.prepare('INSERT INTO leads (user_id, name, email, source, ig_handle) VALUES (?, ?, ?, ?, ?)').run(
    product.user_id, (name || '').trim(), email.trim().toLowerCase(), 'lead_magnet', (ig_handle || '').trim()
  );
  db.prepare('UPDATE products SET sales_count = sales_count + 1 WHERE id = ?').run(product.id);
  fireConnectedWebhook(product.user_id, 'lead.captured', { product: product.title, email, name });
  res.json({
    ok: true,
    unlocked_file_url: product.file_url,
    unlocked_file_name: product.file_name,
  });
});

app.post('/api/payments/create-order', async (req, res) => {
  const { product_id, coupon_code, add_bump } = req.body || {};
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(product_id));
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  let amount = Number(product.price || 0);
  let couponApplied = '';
  if (coupon_code && product.coupon_code && String(coupon_code).trim().toUpperCase() === product.coupon_code.toUpperCase()) {
    amount = Math.max(0, Math.round(amount * (1 - Number(product.coupon_discount_pct || 0) / 100)));
    couponApplied = product.coupon_code;
  }
  if (add_bump && product.bump_price > 0) {
    amount += Number(product.bump_price);
  }

  try {
    const order = await createRazorpayOrSandboxOrder(
      amount,
      `orb_${product.id}_${Date.now()}`,
      { product_id: String(product.id), creator_id: String(product.user_id), type: 'product' }
    );
    return res.json({ ...order, coupon_applied: couponApplied });
  } catch (err) {
    return res.status(502).json({ error: 'Unable to reach Razorpay API: ' + err.message });
  }
});

app.post('/api/payments/verify', (req, res) => {
  const {
    product_id, buyer_name, buyer_email, buyer_phone, buyer_answer,
    coupon_applied, add_bump, booking_slot,
    razorpay_order_id, razorpay_payment_id, razorpay_signature, mode,
  } = req.body || {};

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(product_id));
  if (!product || !buyer_name || !buyer_email) {
    return res.status(400).json({ error: 'Buyer name, email, and valid product are required.' });
  }

  let amount = Number(product.price || 0);
  if (coupon_applied && product.coupon_code && String(coupon_applied).toUpperCase() === product.coupon_code.toUpperCase()) {
    amount = Math.max(0, Math.round(amount * (1 - Number(product.coupon_discount_pct || 0) / 100)));
  }
  if (add_bump && product.bump_price > 0) amount += Number(product.bump_price);

  if (!verifyRazorpayPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature, mode || 'sandbox', amount)) {
    return res.status(400).json({ error: 'Invalid Razorpay signature.' });
  }

  const creator = db.prepare('SELECT plan FROM users WHERE id = ?').get(product.user_id);
  const feePct = PLANS[creator?.plan]?.platformFeePct ?? 4;
  const platformFee = Math.round((amount * feePct) / 100);
  const creatorNet = Math.max(0, amount - platformFee);

  const orderRes = db.prepare(`
    INSERT INTO orders (
      product_id, creator_id, buyer_name, buyer_email, buyer_phone, buyer_answer,
      coupon_applied, bump_added, gross_amount, platform_fee, creator_net,
      razorpay_order_id, razorpay_payment_id, payment_mode, status, booking_slot
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?)
  `).run(
    product.id, product.user_id, buyer_name.trim(), buyer_email.trim().toLowerCase(),
    (buyer_phone || '').trim(), (buyer_answer || '').trim(),
    (coupon_applied || '').trim(), add_bump ? 1 : 0,
    amount, platformFee, creatorNet,
    razorpay_order_id || `order_${Date.now()}`,
    razorpay_payment_id || `pay_${crypto.randomBytes(4).toString('hex')}`,
    mode === 'live' ? 'live' : 'sandbox',
    (booking_slot || '').trim()
  );

  db.prepare('UPDATE products SET sales_count = sales_count + 1 WHERE id = ?').run(product.id);
  db.prepare('INSERT INTO leads (user_id, name, email, source) VALUES (?, ?, ?, ?)').run(
    product.user_id, buyer_name.trim(), buyer_email.trim().toLowerCase(), `purchase:${product.type}`
  );
  if (product.type === 'community') {
    const meta = safeJsonParse(product.meta_json, {});
    db.prepare('INSERT INTO community_members (creator_id, product_id, member_name, member_email, handle, platform) VALUES (?, ?, ?, ?, ?, ?)')
      .run(product.user_id, product.id, buyer_name.trim(), buyer_email.trim().toLowerCase(), (buyer_answer || '').trim(), meta.platform || 'Telegram');
  }

  fireConnectedWebhook(product.user_id, 'order.paid', {
    order_id: Number(orderRes.lastInsertRowid),
    product: product.title,
    buyer_email,
    gross_amount: amount,
    collected_in: 'Platform Main Razorpay',
  });

  res.json({
    ok: true,
    order_id: Number(orderRes.lastInsertRowid),
    gross_amount: amount,
    delivery: {
      type: product.type,
      title: product.title,
      file_url: product.file_url,
      file_name: product.file_name,
      meeting_url: product.meeting_url,
      community_url: product.community_url,
      locked_body: product.locked_body,
      booking_slot: booking_slot || '',
    },
  });
});

function escapeXml(str) {
  return String(str || '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
}

app.get('/robots.txt', (req, res) => {
  const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  const creators = db.prepare("SELECT username FROM users WHERE username IS NOT NULL AND username != '' AND kyc_completed = 1").all();
  const prods = db.prepare('SELECT slug FROM products WHERE active = 1').all();
  const urls = [
    `${base}/`,
    `${base}/privacy`,
    `${base}/terms`,
    ...creators.map((c) => `${base}/u/${encodeURIComponent(c.username)}`),
    ...prods.map((p) => `${base}/p/${encodeURIComponent(p.slug)}`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${escapeXml(u)}</loc></url>`)
    .join('\n')}\n</urlset>\n`;
  res.type('application/xml').send(xml);
});

// Serve built Vite SPA in production
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`OrbitLink running at http://localhost:${PORT}`);
});
