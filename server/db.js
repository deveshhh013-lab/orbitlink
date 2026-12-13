const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });
const uploadsDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const dbPath = path.join(dataDir, 'orbitlink.sqlite');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'creator',
    full_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    username TEXT UNIQUE,
    display_name TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    instagram_handle TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Creator & Educator',
    city_state TEXT NOT NULL DEFAULT '',
    pan_number TEXT NOT NULL DEFAULT '',
    bank_account TEXT NOT NULL DEFAULT '',
    bank_ifsc TEXT NOT NULL DEFAULT '',
    upi_id TEXT NOT NULL DEFAULT '',
    kyc_completed INTEGER NOT NULL DEFAULT 0,
    terms_accepted INTEGER NOT NULL DEFAULT 0,
    plan_selected INTEGER NOT NULL DEFAULT 0,
    plan TEXT NOT NULL DEFAULT 'starter',
    plan_price INTEGER NOT NULL DEFAULT 0,
    theme TEXT NOT NULL DEFAULT 'light',
    referral_code TEXT UNIQUE NOT NULL,
    referred_by INTEGER,
    ga_pixel_id TEXT NOT NULL DEFAULT '',
    meta_pixel_id TEXT NOT NULL DEFAULT '',
    testimonials_json TEXT NOT NULL DEFAULT '[]',
    faqs_json TEXT NOT NULL DEFAULT '[]',
    social_links_json TEXT NOT NULL DEFAULT '{}',
    profile_views INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bio_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'link',
    clicks INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    price INTEGER NOT NULL DEFAULT 0,
    compare_price INTEGER NOT NULL DEFAULT 0,
    coupon_code TEXT NOT NULL DEFAULT '',
    coupon_discount_pct INTEGER NOT NULL DEFAULT 0,
    bump_title TEXT NOT NULL DEFAULT '',
    bump_price INTEGER NOT NULL DEFAULT 0,
    checkout_question TEXT NOT NULL DEFAULT '',
    file_url TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL DEFAULT '',
    meeting_url TEXT NOT NULL DEFAULT '',
    community_url TEXT NOT NULL DEFAULT '',
    locked_body TEXT NOT NULL DEFAULT '',
    meta_json TEXT NOT NULL DEFAULT '{}',
    active INTEGER NOT NULL DEFAULT 1,
    sales_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    creator_id INTEGER NOT NULL,
    buyer_name TEXT NOT NULL,
    buyer_email TEXT NOT NULL,
    buyer_phone TEXT NOT NULL DEFAULT '',
    buyer_answer TEXT NOT NULL DEFAULT '',
    coupon_applied TEXT NOT NULL DEFAULT '',
    bump_added INTEGER NOT NULL DEFAULT 0,
    gross_amount INTEGER NOT NULL,
    platform_fee INTEGER NOT NULL DEFAULT 0,
    creator_net INTEGER NOT NULL DEFAULT 0,
    razorpay_order_id TEXT NOT NULL DEFAULT '',
    razorpay_payment_id TEXT NOT NULL DEFAULT '',
    payment_mode TEXT NOT NULL DEFAULT 'sandbox',
    status TEXT NOT NULL DEFAULT 'paid',
    payout_status TEXT NOT NULL DEFAULT 'pending',
    booking_slot TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS referral_commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    referrer_id INTEGER NOT NULL,
    referred_user_id INTEGER NOT NULL,
    plan_selected TEXT NOT NULL,
    plan_amount INTEGER NOT NULL,
    commission_pct INTEGER NOT NULL DEFAULT 5,
    commission_amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'credited',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (referrer_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (referred_user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS automations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    ig_account TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    trigger_type TEXT NOT NULL DEFAULT 'comment',
    post_label TEXT NOT NULL DEFAULT 'All Posts & Reels',
    keywords TEXT NOT NULL DEFAULT '',
    match_any INTEGER NOT NULL DEFAULT 0,
    public_reply TEXT NOT NULL DEFAULT 'Check your DM! 🚀',
    dm_message TEXT NOT NULL,
    cta_label TEXT NOT NULL DEFAULT '',
    cta_url TEXT NOT NULL DEFAULT '',
    follow_check INTEGER NOT NULL DEFAULT 0,
    collect_email INTEGER NOT NULL DEFAULT 0,
    followup_message TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    triggered_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS dm_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    automation_id INTEGER,
    trigger_type TEXT NOT NULL,
    ig_handle TEXT NOT NULL,
    comment_text TEXT NOT NULL,
    public_reply_sent TEXT NOT NULL DEFAULT '',
    dm_sent TEXT NOT NULL,
    cta_url TEXT NOT NULL DEFAULT '',
    delivery_mode TEXT NOT NULL DEFAULT 'simulated',
    status TEXT NOT NULL DEFAULT 'sent',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS integrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    provider TEXT NOT NULL,
    label TEXT NOT NULL,
    connected INTEGER NOT NULL DEFAULT 0,
    config_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, provider),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'lead_magnet',
    ig_handle TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS broadcasts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    recipients_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS community_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    creator_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    member_name TEXT NOT NULL,
    member_email TEXT NOT NULL,
    handle TEXT NOT NULL DEFAULT '',
    platform TEXT NOT NULL DEFAULT 'Telegram',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ig_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    handle TEXT NOT NULL,
    ig_user_id TEXT NOT NULL DEFAULT '',
    access_token TEXT NOT NULL DEFAULT '',
    mode TEXT NOT NULL DEFAULT 'handle',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, handle),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

try {
  db.exec("ALTER TABLE orders ADD COLUMN payout_status TEXT NOT NULL DEFAULT 'pending'");
} catch {
  // Column already exists
}
try {
  db.exec('ALTER TABLE users ADD COLUMN plan_selected INTEGER NOT NULL DEFAULT 1');
} catch {
  // Column already exists
}
try {
  db.exec("ALTER TABLE automations ADD COLUMN ig_account TEXT NOT NULL DEFAULT ''");
} catch {
  // Column already exists
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function makeReferralCode(base = 'ORB') {
  const clean = String(base).replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'ORB';
  return `${clean}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function ensureOwnerAccountSeeded() {
  const existingOwner = db.prepare('SELECT id FROM users WHERE email = ?').get('deveshhh013@gmail.com');
  if (existingOwner) return;
  const ownerPass = hashPassword('Devesh@2026');
  const res = db.prepare(`
    INSERT INTO users (
      email, password_hash, role, full_name, phone, username, display_name, bio,
      instagram_handle, category, city_state, pan_number, bank_account, bank_ifsc, upi_id,
      kyc_completed, terms_accepted, plan_selected, plan, plan_price, theme, referral_code
    ) VALUES (?, ?, 'admin', 'Devesh', '+91 9000000001', 'devesh', 'Devesh (OrbitLink Owner)',
      'Founder of OrbitLink — Unlimited AutoDM, E-Books, Courses, Webinars & 1:1.',
      '@devesh', 'Founder & Creator', 'India', 'OWNER0000F', '', '', 'owner@upi',
      1, 1, 1, 'pro', 0, 'gradient', 'ORBITDEVESH')
  `).run('deveshhh013@gmail.com', ownerPass);
  const ownerId = Number(res.lastInsertRowid);
  const apps = [
    ['instagram', 'Instagram'],
    ['telegram', 'Telegram Community Bot'],
    ['discord', 'Discord Role Sync'],
    ['google_calendar', 'Google Calendar & Meet (1:1)'],
    ['zoom', 'Zoom Meetings (Webinars)'],
    ['webhook', 'Custom Webhook (Zapier / Make / n8n)'],
  ];
  const insInt = db.prepare('INSERT OR IGNORE INTO integrations (user_id, provider, label, connected, config_json) VALUES (?, ?, ?, 0, ?)');
  for (const [provider, label] of apps) insInt.run(ownerId, provider, label, '{}');
  db.prepare("INSERT OR IGNORE INTO ig_accounts (user_id, handle, mode) VALUES (?, '@devesh', 'owner')").run(ownerId);
}

function seedDatabase() {
  ensureOwnerAccountSeeded();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('aarav@orbitlink.app');
  if (existing) return;

  const adminPass = hashPassword('Admin@1234');
  db.prepare(`
    INSERT INTO users (
      email, password_hash, role, full_name, phone, username, display_name, bio,
      instagram_handle, category, city_state, pan_number, bank_account, bank_ifsc, upi_id,
      kyc_completed, terms_accepted, plan_selected, plan, plan_price, theme, referral_code
    ) VALUES (?, ?, 'admin', 'OrbitLink Platform Owner', '+91 9876500001', 'orbitadmin', 'OrbitLink Official',
      'Official platform owner & centralized Razorpay treasury account.', '@orbitlink.app', 'Platform',
      'Mumbai, MH', 'ABCDE1234F', '000011112222', 'HDFC0000001', 'orbitlink@upi', 1, 1, 1, 'pro', 499, 'dark', 'ORBITADMIN')
  `).run('admin@orbitlink.app', adminPass);

  const demoPass = hashPassword('Demo@1234');
  const testimonials = JSON.stringify([
    { name: 'Riya Sharma', role: 'Content Creator', quote: 'Sold 420+ copies of my Reels E-Book via AutoDM in 3 weeks!' },
    { name: 'Kabir Verma', role: 'Fitness Coach', quote: 'My 1:1 bookings & Telegram club run on autopilot now.' }
  ]);
  const faqs = JSON.stringify([
    { q: 'How do I receive my e-book after payment?', a: 'Your download unlocks immediately on screen and via instant receipt right after Razorpay verification.' },
    { q: 'Can I reschedule a 1:1 coaching call?', a: 'Yes, reply to your booking confirmation email at least 12 hours prior.' }
  ]);
  const socials = JSON.stringify({
    instagram: 'https://instagram.com/aaravcreates',
    youtube: 'https://youtube.com/@aaravcreates',
    twitter: 'https://x.com/aaravcreates'
  });

  const info = db.prepare(`
    INSERT INTO users (
      email, password_hash, role, full_name, phone, username, display_name, bio,
      instagram_handle, category, city_state, pan_number, bank_account, bank_ifsc, upi_id,
      kyc_completed, terms_accepted, plan_selected, plan, plan_price, theme, referral_code,
      ga_pixel_id, meta_pixel_id, testimonials_json, faqs_json, social_links_json, profile_views
    ) VALUES (?, ?, 'creator', 'Aarav Mehta', '+91 9820012345', 'aarav', 'Aarav Mehta',
      'Helping creators grow from 0 to 100K with Reels, AI workflows & digital products.',
      '@aaravcreates', 'Creator & Educator', 'Bengaluru, KA', 'BNZPM2501F', '918273645501', 'ICIC0000412', 'aarav@okicici',
      1, 1, 1, 'creator', 249, 'gradient', 'ORBITAARAV',
      'G-ORBIT8821', '104928374651', ?, ?, ?, 1840)
  `).run('aarav@orbitlink.app', demoPass, testimonials, faqs, socials);

  const aaravId = Number(info.lastInsertRowid);

  // Referred creator for 20% referral demo
  const refPass = hashPassword('Demo@1234');
  const refUser = db.prepare(`
    INSERT INTO users (
      email, password_hash, role, full_name, phone, username, display_name, bio,
      instagram_handle, kyc_completed, terms_accepted, plan_selected, plan, plan_price, referral_code, referred_by
    ) VALUES (?, ?, 'creator', 'Neha Kapoor', '+91 9811122233', 'neha', 'Neha Kapoor',
      'Canva template designer & social strategist.', '@nehadesigns', 1, 1, 1, 'creator', 249, 'ORBITNEHA1', ?)
  `).run('neha@orbitlink.app', refPass, aaravId);

  db.prepare(`
    INSERT INTO referral_commissions (referrer_id, referred_user_id, plan_selected, plan_amount, commission_pct, commission_amount, status)
    VALUES (?, ?, 'creator', 249, 5, 12, 'credited')
  `).run(aaravId, Number(refUser.lastInsertRowid));
  db.prepare("INSERT OR IGNORE INTO ig_accounts (user_id, handle, ig_user_id, mode) VALUES (?, '@aaravcreates', '1784140000001', 'demo')").run(aaravId);

  // Bio links
  const insertLink = db.prepare('INSERT INTO bio_links (user_id, title, subtitle, url, icon, clicks, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)');
  insertLink.run(aaravId, 'Watch My Viral Reels Breakdown', 'Free YouTube masterclass (18 mins)', 'https://youtube.com', 'video', 412, 1);
  insertLink.run(aaravId, 'Join My Free WhatsApp Updates', 'Weekly AI tools & hook ideas', 'https://whatsapp.com', 'message', 289, 2);

  // All SuperProfile product types
  const insertProd = db.prepare(`
    INSERT INTO products (
      user_id, slug, type, title, subtitle, description, price, compare_price,
      coupon_code, coupon_discount_pct, bump_title, bump_price, checkout_question,
      file_url, file_name, meeting_url, community_url, locked_body, meta_json, sales_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const ebookRes = insertProd.run(
    aaravId, 'reels-growth-playbook', 'ebook',
    'Instagram Reels Growth Playbook (2026)',
    '75 Viral Hooks + AutoDM Funnel Scripts (PDF E-Book)',
    'Complete step-by-step e-book covering hook psychology, retention editing, and comment-to-DM monetization funnels.',
    299, 799, 'ORBIT20', 20, 'Add 30 Notion Content Templates', 99,
    'What is your Instagram handle?',
    '/api/public/sample-ebook/reels-growth-playbook.pdf', 'Reels-Growth-Playbook-2026.pdf',
    '', '', '', JSON.stringify({ pages: 64, format: 'PDF' }), 38
  );

  insertProd.run(
    aaravId, 'creator-automation-course', 'course',
    'Creator Income & AutoDM Bootcamp',
    '4 Modules • 16 Video Lessons • Quiz & Certificate',
    'Build your digital store, connect Instagram AutoDM, and launch your first paid cohort without paid ads.',
    1499, 2999, 'LAUNCH10', 10, '', 0, 'Current follower count?',
    '', '', '', '', '',
    JSON.stringify({
      drip: 'Weekly module unlock',
      certificate: true,
      quiz: {
        question: 'Which trigger starts an Instagram Comment-to-DM funnel?',
        options: ['Keyword comment on Reel/Post', 'Manual cold email', 'Paid banner ad'],
        answerIndex: 0
      },
      modules: [
        { title: 'Module 1: Niche & Offer Architecture', lessons: ['Finding a ₹499 problem', 'Structuring E-book + Upsell'] },
        { title: 'Module 2: Instagram AutoDM Funnels', lessons: ['High-converting Reel CTAs', 'Follow-Check + Email Capture'] },
        { title: 'Module 3: Quizzes & Completion', lessons: ['Retention checklist', 'Final Quiz & Certificate'] }
      ]
    }),
    14
  );

  insertProd.run(
    aaravId, 'ai-reels-masterclass', 'webinar',
    'Live Weekend Masterclass: Zero-Cost Creator Funnel',
    'Sunday • 7:00 PM IST • Live Zoom + Recording',
    'Live 90-minute workshop showing how to turn Instagram comments into automatic Razorpay sales.',
    199, 499, '', 0, '', 0, 'Top goal for attending?',
    '', '', 'https://zoom.us/j/orbitlink-live-demo', '', '',
    JSON.stringify({ date: 'Sunday, 20 Dec 2026', time: '7:00 PM IST', platform: 'Zoom Live' }),
    27
  );

  insertProd.run(
    aaravId, '1on1-audit-aarav', 'booking',
    '1:1 Instagram & Funnel Audit Call',
    '30 Mins • Google Meet • Custom Growth Roadmap',
    'Personal review of your Instagram profile, bio storefront, AutoDM scripts, and e-book pricing.',
    799, 1499, '', 0, '', 0, 'Paste your Instagram profile link',
    '', '', 'https://meet.google.com/orb-demo-call', '', '',
    JSON.stringify({ duration: '30 mins', slots: ['Mon 6:00 PM IST', 'Wed 7:30 PM IST', 'Sat 11:00 AM IST'] }),
    9
  );

  insertProd.run(
    aaravId, 'inner-circle-telegram', 'community',
    'Creators Inner Circle (Telegram VIP)',
    'Monthly Access • Auto-Invite on Payment',
    'Private Telegram group with weekly trend alerts, feedback threads, and member collaborations.',
    399, 699, '', 0, '', 0, 'Your Telegram @username',
    '', '', '', 'https://t.me/+OrbitLinkDemoVIPInvite', '',
    JSON.stringify({ platform: 'Telegram', billing: 'Monthly Auto-Managed' }),
    21
  );

  insertProd.run(
    aaravId, 'free-50-hooks-pack', 'lead_magnet',
    '50 Viral Hook Templates (Free PDF)',
    'Free Download • Enter Email to Unlock',
    'Grab my top 50 proven Instagram Reel opening lines completely free.',
    0, 0, '', 0, '', 0, '',
    '/api/public/sample-ebook/50-viral-hooks.pdf', '50-Viral-Hooks-OrbitLink.pdf',
    '', '', '', JSON.stringify({ badge: 'FREEBIE' }), 146
  );

  insertProd.run(
    aaravId, 'secret-brand-ratecard', 'locked_content',
    'My Exact Brand Deal Rate Card & Pitch Script',
    'Locked Post • Unlock for ₹99',
    'Pay once to reveal my exact email pitch script and brand pricing sheet.',
    99, 299, '', 0, '', 0, '',
    '', '', '', '',
    'UNLOCKED SECRET SCRIPT:\n\nSubject: Collaboration idea for [Brand] Reels campaign\n\nHi [Name], loved your recent launch! My audience (78% India 18-34) engages strongly with creator tools. Here is my rate card: 1 Dedicated Reel + Story + AutoDM Link = ₹18,000.',
    JSON.stringify({ contentType: 'Paywalled Script' }),
    19
  );

  // Sample orders
  const prodId = Number(ebookRes.lastInsertRowid);
  const insertOrder = db.prepare(`
    INSERT INTO orders (product_id, creator_id, buyer_name, buyer_email, buyer_phone, gross_amount, platform_fee, creator_net, razorpay_order_id, razorpay_payment_id, payment_mode, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sandbox', 'paid')
  `);
  insertOrder.run(prodId, aaravId, 'Rohan Das', 'rohan@example.com', '+91 9988776655', 299, 0, 299, 'order_demo_01', 'pay_demo_01');
  insertOrder.run(prodId, aaravId, 'Simran Kaur', 'simran@example.com', '+91 9876543210', 398, 0, 398, 'order_demo_02', 'pay_demo_02');

  // AutoDM Rules
  const insertAuto = db.prepare(`
    INSERT INTO automations (
      user_id, name, trigger_type, post_label, keywords, match_any, public_reply,
      dm_message, cta_label, cta_url, follow_check, collect_email, followup_message, triggered_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAuto.run(
    aaravId, 'Reels E-Book Comment Funnel', 'comment', 'Reel: How I Sold 400 E-Books',
    'GUIDE, EBOOK, LINK, SEND', 0, 'Sent to your DM! Check message requests 🔥',
    'Hey {{username}}! Thanks for commenting! Here is the Reels Growth Playbook you asked for:',
    'Get E-Book (₹299)', '/p/reels-growth-playbook', 1, 1,
    'Hey {{username}}, just checking in—did you grab the Playbook link?', 128
  );
  insertAuto.run(
    aaravId, 'Story Reply Free Hooks', 'story_reply', 'Instagram Stories',
    'HOOKS, FREE', 0, '',
    'Yo {{username}}! Grab all 50 Viral Hooks completely free right here:',
    'Download Free Hooks', '/p/free-50-hooks-pack', 0, 1, '', 64
  );

  // DM logs
  db.prepare(`
    INSERT INTO dm_logs (user_id, automation_id, trigger_type, ig_handle, comment_text, public_reply_sent, dm_sent, cta_url, delivery_mode, status)
    VALUES (?, 1, 'comment', '@riya_builds', 'Send LINK please!', 'Sent to your DM! Check message requests 🔥',
      'Hey @riya_builds! Thanks for commenting! Here is the Reels Growth Playbook you asked for:', '/p/reels-growth-playbook', 'simulated', 'sent')
  `).run(aaravId);

  // Connected Apps Hub
  const insertInt = db.prepare('INSERT INTO integrations (user_id, provider, label, connected, config_json) VALUES (?, ?, ?, ?, ?)');
  insertInt.run(aaravId, 'instagram', 'Instagram Graph API (AutoDM)', 1, JSON.stringify({ handle: '@aaravcreates', mode: 'Webhook Ready', ig_user_id: '1784140000001' }));
  insertInt.run(aaravId, 'telegram', 'Telegram Community Bot', 1, JSON.stringify({ channel: '@OrbitInnerCircle', auto_invite: true }));
  insertInt.run(aaravId, 'google_calendar', 'Google Calendar & Meet (1:1)', 1, JSON.stringify({ calendar_email: 'aarav@orbitlink.app', timezone: 'Asia/Kolkata' }));
  insertInt.run(aaravId, 'discord', 'Discord Role Sync', 0, JSON.stringify({ server_id: '', invite_url: '' }));
  insertInt.run(aaravId, 'zoom', 'Zoom Meetings (Webinars)', 0, JSON.stringify({ account_email: '' }));
  insertInt.run(aaravId, 'webhook', 'Custom Webhook (Zapier / Make / n8n)', 0, JSON.stringify({ webhook_url: '', events: ['order.paid', 'lead.captured', 'autodm.sent'] }));

  // Leads & Broadcasts
  const insertLead = db.prepare('INSERT INTO leads (user_id, name, email, source, ig_handle) VALUES (?, ?, ?, ?, ?)');
  insertLead.run(aaravId, 'Riya Builds', 'riya@example.com', 'autodm_email_capture', '@riya_builds');
  insertLead.run(aaravId, 'Aman Gupta', 'aman@example.com', 'lead_magnet', '@amang');

  db.prepare('INSERT INTO broadcasts (user_id, subject, body, recipients_count) VALUES (?, ?, ?, ?)').run(
    aaravId, 'New 2026 Hooks Pack Dropped!', 'Hey creators, check out the new free 50 Viral Hooks PDF on my OrbitLink!', 2
  );
}

seedDatabase();

module.exports = {
  db,
  uploadsDir,
  hashPassword,
  verifyPassword,
  makeReferralCode,
};
