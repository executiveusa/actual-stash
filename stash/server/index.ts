import express from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db, hashPin } from './db.js';
import { routeWithJev } from './jev.js';
import { streamAdvisorReply } from './mercury.js';
import { getLiveUdiSnapshot } from './udi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

interface AuthedRequest extends express.Request {
  userId?: string;
  userName?: string;
}

function getOrCreateDefaultPreviewUser(): { id: string; name: string } {
  let user = db
    .prepare("SELECT id, name FROM users WHERE LOWER(name) = 'bambú' OR LOWER(name) = 'bambu' LIMIT 1")
    .get() as { id: string; name: string } | undefined;
  if (!user) {
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO users (id, name) VALUES (?, ?)').run(id, 'Bambú');
    user = { id, name: 'Bambú' };
  }
  return user;
}

// ── Auth middleware ──────────────────────────────────────────────────
function authenticate(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  const token = req.cookies?.stash_token;
  if (!token) {
    if (process.env.STASH_NO_AUTH === 'true') {
      const u = getOrCreateDefaultPreviewUser();
      req.userId = u.id;
      req.userName = u.name;
      next();
      return;
    }
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }

  const session = db
    .prepare(
      "SELECT s.user_id, u.name FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.token = ? AND s.expires_at > datetime('now')"
    )
    .get(token) as { user_id: string; name: string } | undefined;

  if (!session) {
    res.clearCookie('stash_token');
    res.status(401).json({ error: 'Session expired' });
    return;
  }

  req.userId = session.user_id;
  req.userName = session.name;
  next();
}

function issueSessionCookie(res: express.Response, userId: string) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    userId,
    expiresAt
  );
  db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();
  res.cookie('stash_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

// ── Auth & Invite routes ────────────────────────────────────────────
app.get('/api/auth/config', (_req, res) => {
  res.json({
    noAuthPreview: process.env.STASH_NO_AUTH === 'true',
    supabaseOAuthReady: Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY),
    mercuryReady: Boolean(process.env.INCEPTION_API_KEY),
    jevReady: Boolean(process.env.OPENROUTER_API_KEY),
    composioReady: Boolean(process.env.COMPOSIO_API_KEY),
  });
});

app.post('/api/auth/guest', (_req, res) => {
  if (process.env.STASH_NO_AUTH !== 'true') {
    res.status(403).json({ error: 'Guest preview disabled' });
    return;
  }
  const user = getOrCreateDefaultPreviewUser();
  issueSessionCookie(res, user.id);
  res.json({ user });
});

app.post('/api/auth/verify-pin', (req, res) => {
  const { pin } = req.body;
  if (!pin || typeof pin !== 'string') {
    res.status(400).json({ error: 'PIN required' });
    return;
  }
  const stored = db
    .prepare("SELECT value FROM app_config WHERE key = 'pin_hash'")
    .get() as { value: string } | undefined;
  if (!stored || hashPin(pin) !== stored.value) {
    res.status(401).json({ error: 'Incorrect PIN' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/auth/login', (req, res) => {
  const { pin, name, inviteCode } = req.body;
  if (!name || typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'Name required' });
    return;
  }

  let authorized = false;
  if (inviteCode && typeof inviteCode === 'string') {
    const inv = db
      .prepare("SELECT code FROM invites WHERE code = ? AND used_by IS NULL AND expires_at > datetime('now')")
      .get(inviteCode.trim()) as { code: string } | undefined;
    if (inv) authorized = true;
  }

  if (!authorized) {
    if (!pin || typeof pin !== 'string') {
      res.status(400).json({ error: 'PIN or valid invite code required' });
      return;
    }
    const stored = db
      .prepare("SELECT value FROM app_config WHERE key = 'pin_hash'")
      .get() as { value: string } | undefined;
    if (!stored || hashPin(pin) !== stored.value) {
      res.status(401).json({ error: 'Incorrect PIN' });
      return;
    }
  }

  const trimmedName = name.trim();
  let user = db
    .prepare('SELECT id, name FROM users WHERE LOWER(name) = LOWER(?)')
    .get(trimmedName) as { id: string; name: string } | undefined;
  if (!user) {
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO users (id, name) VALUES (?, ?)').run(id, trimmedName);
    user = { id, name: trimmedName };
  }

  if (inviteCode && typeof inviteCode === 'string') {
    db.prepare('UPDATE invites SET used_by = ? WHERE code = ?').run(user.id, inviteCode.trim());
  }

  issueSessionCookie(res, user.id);
  res.json({ user: { id: user.id, name: user.name } });
});

// Supabase Google OAuth session bridge (verifies Supabase JWT when SUPABASE_URL is set)
app.post('/api/auth/oauth', async (req, res) => {
  const { accessToken, fallbackName, email } = req.body as {
    accessToken?: string;
    fallbackName?: string;
    email?: string;
  };
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseAnon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnon || !accessToken) {
    res.status(400).json({ error: 'Supabase Google OAuth is not configured on this server yet' });
    return;
  }

  try {
    const r = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${accessToken}`, apikey: supabaseAnon },
    });
    if (!r.ok) {
      res.status(401).json({ error: 'Invalid OAuth token' });
      return;
    }
    const u = (await r.json()) as {
      id: string;
      email?: string;
      user_metadata?: { full_name?: string; name?: string };
    };
    const displayName =
      u.user_metadata?.full_name ||
      u.user_metadata?.name ||
      fallbackName ||
      (u.email ? u.email.split('@')[0] : 'Partner');

    let user = db
      .prepare('SELECT id, name FROM users WHERE id = ?')
      .get(u.id) as { id: string; name: string } | undefined;
    if (!user) {
      db.prepare('INSERT INTO users (id, name, email) VALUES (?, ?, ?)').run(
        u.id,
        displayName,
        u.email || email || ''
      );
      user = { id: u.id, name: displayName };
    }
    issueSessionCookie(res, user.id);
    res.json({ user });
  } catch {
    res.status(502).json({ error: 'Failed to verify OAuth session' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.cookies?.stash_token;
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.clearCookie('stash_token');
  res.json({ ok: true });
});

app.get('/api/auth/me', authenticate, (req: AuthedRequest, res) => {
  res.json({ user: { id: req.userId, name: req.userName } });
});

app.post('/api/auth/change-pin', authenticate, (req, res) => {
  const { currentPin, newPin } = req.body;
  if (!currentPin || !newPin || typeof newPin !== 'string' || newPin.length < 4) {
    res.status(400).json({ error: 'New PIN must be at least 4 characters' });
    return;
  }
  const stored = db
    .prepare("SELECT value FROM app_config WHERE key = 'pin_hash'")
    .get() as { value: string } | undefined;
  if (!stored || hashPin(currentPin) !== stored.value) {
    res.status(401).json({ error: 'Current PIN incorrect' });
    return;
  }
  db.prepare("UPDATE app_config SET value = ? WHERE key = 'pin_hash'").run(hashPin(newPin));
  res.json({ ok: true });
});

// Partner invite generator (creates a private link for Bambú to share personally — never auto-sent!)
app.post('/api/invites', authenticate, (req: AuthedRequest, res) => {
  const inviteeName = typeof req.body?.inviteeName === 'string' ? req.body.inviteeName.trim() : '';
  const code = crypto.randomBytes(6).toString('hex');
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    'INSERT INTO invites (code, created_by, invitee_name, expires_at) VALUES (?, ?, ?, ?)'
  ).run(code, req.userId, inviteeName, expiresAt);
  res.json({ code, inviteeName, expiresAt });
});

app.get('/api/invites/:code', (req, res) => {
  const inv = db
    .prepare(
      "SELECT code, invitee_name AS \"inviteeName\", expires_at AS \"expiresAt\" FROM invites WHERE code = ? AND used_by IS NULL AND expires_at > datetime('now')"
    )
    .get(req.params.code);
  if (!inv) {
    res.status(404).json({ error: 'Invite expired or invalid' });
    return;
  }
  res.json(inv);
});

// ── Envelopes & Transactions ────────────────────────────────────────
app.get('/api/categories', authenticate, (_req, res) => {
  const categories = db
    .prepare(
      'SELECT id, name, name_es AS "nameEs", amount, target_amount AS "targetAmount", icon, color FROM categories ORDER BY sort_order'
    )
    .all();
  res.json(categories);
});

app.put('/api/categories/:id', authenticate, (req, res) => {
  const amount = Number(req.body?.amount);
  const targetAmount = req.body?.targetAmount !== undefined ? Number(req.body.targetAmount) : undefined;
  if (isNaN(amount) || amount < 0) {
    res.status(400).json({ error: 'Valid non-negative amount required' });
    return;
  }
  if (targetAmount !== undefined && !isNaN(targetAmount) && targetAmount >= 0) {
    db.prepare('UPDATE categories SET amount = ?, target_amount = ? WHERE id = ?').run(
      amount,
      targetAmount,
      req.params.id
    );
  } else {
    db.prepare('UPDATE categories SET amount = ? WHERE id = ?').run(amount, req.params.id);
  }
  res.json({ ok: true, id: req.params.id, amount });
});

app.get('/api/transactions', authenticate, (_req, res) => {
  const transactions = db
    .prepare(
      `SELECT t.id, t.category_id AS "categoryId", t.user_id AS "userId", u.name AS "userName",
              t.amount, t.type, t.note, t.created_at AS "date"
       FROM transactions t JOIN users u ON t.user_id = u.id
       ORDER BY t.created_at DESC LIMIT 50`
    )
    .all();
  res.json(transactions);
});

app.post('/api/transactions', authenticate, (req: AuthedRequest, res) => {
  const { categoryId, amount, type, note } = req.body;
  const userId = req.userId!;

  if (!categoryId || typeof amount !== 'number' || amount <= 0) {
    res.status(400).json({ error: 'Invalid transaction' });
    return;
  }
  if (type !== 'deposit' && type !== 'withdrawal') {
    res.status(400).json({ error: 'Type must be deposit or withdrawal' });
    return;
  }

  const category = db
    .prepare('SELECT id, amount FROM categories WHERE id = ?')
    .get(categoryId) as { id: string; amount: number } | undefined;
  if (!category) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }

  const actual = type === 'deposit' ? amount : Math.min(amount, category.amount);
  if (actual <= 0) {
    res.status(400).json({ error: 'Insufficient balance in this category' });
    return;
  }
  const newAmount = type === 'deposit' ? category.amount + actual : category.amount - actual;
  const txId = crypto.randomUUID();

  const execute = db.transaction(() => {
    db.prepare(
      'INSERT INTO transactions (id, category_id, user_id, amount, type, note) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(txId, categoryId, userId, actual, type, note || '');
    db.prepare('UPDATE categories SET amount = ? WHERE id = ?').run(newAmount, categoryId);
  });
  execute();

  const tx = db
    .prepare(
      `SELECT t.id, t.category_id AS "categoryId", t.user_id AS "userId", u.name AS "userName",
              t.amount, t.type, t.note, t.created_at AS "date"
       FROM transactions t JOIN users u ON t.user_id = u.id WHERE t.id = ?`
    )
    .get(txId);

  res.json({ transaction: tx, newAmount });
});

// ── Birthdays, Anniversaries & Programmed Reminders ─────────────────
app.get('/api/occasions', authenticate, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, title, event_date AS "eventDate", target_amount AS "targetAmount",
              saved_amount AS "savedAmount", envelope_id AS "envelopeId", kind
       FROM occasions ORDER BY event_date ASC`
    )
    .all();
  res.json(rows);
});

app.post('/api/occasions', authenticate, (req, res) => {
  const { title, eventDate, targetAmount, envelopeId, kind } = req.body;
  if (!title || !eventDate || typeof targetAmount !== 'number' || targetAmount < 0) {
    res.status(400).json({ error: 'Title, date, and target amount required' });
    return;
  }
  const id = crypto.randomUUID();
  const safeKind = ['birthday', 'anniversary', 'bill', 'goal'].includes(kind) ? kind : 'birthday';
  db.prepare(
    'INSERT INTO occasions (id, title, event_date, target_amount, saved_amount, envelope_id, kind) VALUES (?, ?, ?, ?, 0, ?, ?)'
  ).run(id, String(title).trim(), String(eventDate), targetAmount, envelopeId || 'pleasure', safeKind);
  res.json({
    id,
    title: String(title).trim(),
    eventDate: String(eventDate),
    targetAmount,
    savedAmount: 0,
    envelopeId: envelopeId || 'pleasure',
    kind: safeKind,
  });
});

app.post('/api/occasions/:id/fund', authenticate, (req, res) => {
  const amount = Number(req.body?.amount);
  if (!amount || amount <= 0) {
    res.status(400).json({ error: 'Positive amount required' });
    return;
  }
  const occ = db
    .prepare('SELECT id, saved_amount FROM occasions WHERE id = ?')
    .get(req.params.id) as { id: string; saved_amount: number } | undefined;
  if (!occ) {
    res.status(404).json({ error: 'Occasion not found' });
    return;
  }
  const nextSaved = occ.saved_amount + amount;
  db.prepare('UPDATE occasions SET saved_amount = ? WHERE id = ?').run(nextSaved, occ.id);
  res.json({ id: occ.id, savedAmount: nextSaved });
});

app.delete('/api/occasions/:id', authenticate, (req, res) => {
  db.prepare('DELETE FROM occasions WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ── Nelson Nash Family Bank (Self-Loans) ────────────────────────────
app.get('/api/loans', authenticate, (_req, res) => {
  const loans = db
    .prepare(
      `SELECT id, title, principal, repaid, self_interest_pct AS "selfInterestPct",
              monthly_cashflow_est AS "monthlyCashflowEst", status, created_at AS "createdAt"
       FROM family_loans ORDER BY created_at DESC`
    )
    .all();
  res.json(loans);
});

app.post('/api/loans', authenticate, (req: AuthedRequest, res) => {
  const { title, principal, selfInterestPct, monthlyCashflowEst } = req.body;
  if (!title || typeof principal !== 'number' || principal <= 0) {
    res.status(400).json({ error: 'Title and positive principal required' });
    return;
  }
  const saving = db
    .prepare("SELECT amount FROM categories WHERE id = 'saving'")
    .get() as { amount: number } | undefined;
  if (!saving || saving.amount < principal) {
    res.status(400).json({ error: 'Principal exceeds Saving envelope balance' });
    return;
  }

  const id = crypto.randomUUID();
  const rate = typeof selfInterestPct === 'number' && selfInterestPct >= 0 ? selfInterestPct : 5;
  const cf = typeof monthlyCashflowEst === 'number' && monthlyCashflowEst >= 0 ? monthlyCashflowEst : 0;

  const tx = db.transaction(() => {
    db.prepare(
      'INSERT INTO family_loans (id, title, principal, repaid, self_interest_pct, monthly_cashflow_est) VALUES (?, ?, ?, 0, ?, ?)'
    ).run(id, String(title).trim(), principal, rate, cf);
    db.prepare("UPDATE categories SET amount = amount - ? WHERE id = 'saving'").run(principal);
    db.prepare(
      "INSERT INTO transactions (id, category_id, user_id, amount, type, note) VALUES (?, 'saving', ?, ?, 'withdrawal', ?)"
    ).run(crypto.randomUUID(), req.userId, principal, `Family Bank self-loan: ${String(title).trim()}`);
  });
  tx();

  res.json({
    id,
    title: String(title).trim(),
    principal,
    repaid: 0,
    selfInterestPct: rate,
    monthlyCashflowEst: cf,
    status: 'active',
  });
});

app.post('/api/loans/:id/repay', authenticate, (req: AuthedRequest, res) => {
  const amount = Number(req.body?.amount);
  if (!amount || amount <= 0) {
    res.status(400).json({ error: 'Positive repayment amount required' });
    return;
  }
  const loan = db
    .prepare('SELECT id, title, principal, repaid, self_interest_pct FROM family_loans WHERE id = ?')
    .get(req.params.id) as
    | { id: string; title: string; principal: number; repaid: number; self_interest_pct: number }
    | undefined;
  if (!loan) {
    res.status(404).json({ error: 'Loan not found' });
    return;
  }
  const totalDue = loan.principal * (1 + loan.self_interest_pct / 100);
  const nextRepaid = loan.repaid + amount;
  const nextStatus = nextRepaid >= totalDue ? 'repaid' : 'active';

  const tx = db.transaction(() => {
    db.prepare('UPDATE family_loans SET repaid = ?, status = ? WHERE id = ?').run(
      nextRepaid,
      nextStatus,
      loan.id
    );
    db.prepare("UPDATE categories SET amount = amount + ? WHERE id = 'saving'").run(amount);
    db.prepare(
      "INSERT INTO transactions (id, category_id, user_id, amount, type, note) VALUES (?, 'saving', ?, ?, 'deposit', ?)"
    ).run(crypto.randomUUID(), req.userId, amount, `Family Bank repay: ${loan.title}`);
  });
  tx();

  res.json({ id: loan.id, repaid: nextRepaid, status: nextStatus });
});

// ── Land & Ejido Due-Diligence Tracker ──────────────────────────────
const VALID_TITLE_TYPES = [
  'propiedad_privada',
  'ejido_dominio_pleno',
  'ejido_certificado',
  'ejido_uso_comun',
  'posesion_irregular',
] as const;

app.get('/api/land', authenticate, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, name, location, area_sqm AS "areaSqm", price_usd AS "priceUsd",
              title_type AS "titleType", dist_coast_km AS "distCoastKm",
              water_source AS "waterSource", use_case AS "useCase",
              listing_url AS "listingUrl", notes, checklist_json AS "checklistJson",
              created_at AS "createdAt"
       FROM land_parcels ORDER BY created_at DESC`
    )
    .all() as any[];
  res.json(
    rows.map((r) => ({
      ...r,
      checklist: (() => {
        try {
          return JSON.parse(r.checklistJson || '{}');
        } catch {
          return {};
        }
      })(),
    }))
  );
});

app.post('/api/land', authenticate, (req, res) => {
  const { name, location, areaSqm, priceUsd, titleType, distCoastKm, waterSource, useCase, listingUrl, notes } =
    req.body || {};
  if (!name || !location) {
    res.status(400).json({ error: 'Name and location required' });
    return;
  }
  const id = crypto.randomUUID();
  const safeTitle = (VALID_TITLE_TYPES as readonly string[]).includes(titleType) ? titleType : 'ejido_certificado';
  const safeArea = Math.max(1, Number(areaSqm) || 1000);
  const safePrice = Math.max(0, Number(priceUsd) || 0);
  const safeCoast = Math.max(0, Number(distCoastKm) || 0);
  const safeWater = String(waterSource || 'cistern').slice(0, 60);
  const safeUse = String(useCase || 'farm_dome').slice(0, 60);
  const safeUrl = String(listingUrl || '').trim().slice(0, 500);
  const safeNotes = String(notes || '').trim().slice(0, 800);

  db.prepare(
    `INSERT INTO land_parcels
      (id, name, location, area_sqm, price_usd, title_type, dist_coast_km, water_source, use_case, listing_url, notes, checklist_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}')`
  ).run(
    id,
    String(name).trim().slice(0, 140),
    String(location).trim().slice(0, 160),
    safeArea,
    safePrice,
    safeTitle,
    safeCoast,
    safeWater,
    safeUse,
    safeUrl,
    safeNotes
  );

  res.json({
    id,
    name: String(name).trim().slice(0, 140),
    location: String(location).trim().slice(0, 160),
    areaSqm: safeArea,
    priceUsd: safePrice,
    titleType: safeTitle,
    distCoastKm: safeCoast,
    waterSource: safeWater,
    useCase: safeUse,
    listingUrl: safeUrl,
    notes: safeNotes,
    checklist: {},
  });
});

app.patch('/api/land/:id', authenticate, (req, res) => {
  const existing = db
    .prepare('SELECT id, title_type, notes, checklist_json FROM land_parcels WHERE id = ?')
    .get(req.params.id) as { id: string; title_type: string; notes: string; checklist_json: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Parcel not found' });
    return;
  }
  const nextTitle =
    req.body?.titleType && (VALID_TITLE_TYPES as readonly string[]).includes(req.body.titleType)
      ? req.body.titleType
      : existing.title_type;
  const nextNotes = typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 800) : existing.notes;
  const nextChecklist =
    req.body?.checklist && typeof req.body.checklist === 'object'
      ? JSON.stringify(req.body.checklist)
      : existing.checklist_json;

  db.prepare('UPDATE land_parcels SET title_type = ?, notes = ?, checklist_json = ? WHERE id = ?').run(
    nextTitle,
    nextNotes,
    nextChecklist,
    existing.id
  );
  res.json({
    id: existing.id,
    titleType: nextTitle,
    notes: nextNotes,
    checklist: JSON.parse(nextChecklist || '{}'),
  });
});

app.delete('/api/land/:id', authenticate, (req, res) => {
  db.prepare('DELETE FROM land_parcels WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ── Strictly Isolated Per-Person Onboarding Context ─────────────────
app.get('/api/onboarding', authenticate, (req: AuthedRequest, res) => {
  const row = db
    .prepare('SELECT onboarded, profile_json FROM partner_contexts WHERE user_id = ?')
    .get(req.userId) as { onboarded: number; profile_json: string } | undefined;
  if (!row) {
    res.json({ onboarded: false, profile: {} });
    return;
  }
  res.json({
    onboarded: Boolean(row.onboarded),
    profile: JSON.parse(row.profile_json || '{}'),
  });
});

app.post('/api/onboarding', authenticate, (req: AuthedRequest, res) => {
  const profile = req.body?.profile && typeof req.body.profile === 'object' ? req.body.profile : {};
  db.prepare(
    `INSERT INTO partner_contexts (user_id, onboarded, profile_json, updated_at)
     VALUES (?, 1, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET onboarded = 1, profile_json = excluded.profile_json, updated_at = datetime('now')`
  ).run(req.userId, JSON.stringify(profile));
  res.json({ ok: true, onboarded: true, profile });
});

// ── Mercury Diffusion + JEV Router SSE Advisor ──────────────────────
app.post('/api/advisor/chat', authenticate, async (req: AuthedRequest, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const lang: 'en' | 'es' = req.body?.lang === 'es' ? 'es' : 'en';
  if (!message) {
    res.status(400).json({ error: 'Message required' });
    return;
  }

  // Load ONLY requesting user's private context (never the other partner's!)
  const ctxRow = db
    .prepare('SELECT onboarded, profile_json FROM partner_contexts WHERE user_id = ?')
    .get(req.userId) as { onboarded: number; profile_json: string } | undefined;
  const onboarded = Boolean(ctxRow?.onboarded);
  const privateProfile = ctxRow ? JSON.parse(ctxRow.profile_json || '{}') : {};

  const envelopes = db
    .prepare(
      'SELECT id, name, name_es AS "nameEs", amount, target_amount AS "targetAmount" FROM categories ORDER BY sort_order'
    )
    .all() as { id: string; name: string; nameEs: string; amount: number; targetAmount: number }[];
  const occasions = db
    .prepare(
      'SELECT title, event_date AS "eventDate", target_amount AS "targetAmount", saved_amount AS "savedAmount", kind FROM occasions ORDER BY event_date ASC LIMIT 8'
    )
    .all() as { title: string; eventDate: string; targetAmount: number; savedAmount: number; kind: string }[];
  const loans = db
    .prepare(
      'SELECT title, principal, repaid, self_interest_pct AS "selfInterestPct", monthly_cashflow_est AS "monthlyCashflowEst" FROM family_loans WHERE status = \'active\''
    )
    .all() as { title: string; principal: number; repaid: number; selfInterestPct: number; monthlyCashflowEst: number }[];

  const decision = await routeWithJev(message, onboarded);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ type: 'meta', jev: decision })}\n\n`);

  const meta = await streamAdvisorReply(
    message,
    {
      userName: req.userName || 'Partner',
      lang,
      privateProfile,
      envelopes,
      occasions,
      loans,
    },
    decision,
    (delta) => {
      res.write(`data: ${JSON.stringify({ type: 'delta', content: delta })}\n\n`);
    }
  );

  res.write(`data: ${JSON.stringify({ type: 'done', provider: meta.provider, model: meta.model })}\n\n`);
  res.end();
});

// ── Composio OAuth & Statement Leak Analyzer ────────────────────────
app.get('/api/composio/status', authenticate, (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT app_slug AS "appSlug", status, connected_at AS "connectedAt" FROM composio_connections WHERE user_id = ?')
    .all(req.userId);
  res.json({
    configured: Boolean(process.env.COMPOSIO_API_KEY),
    connections: rows,
    availableApps: [
      { slug: 'gmail', label: 'Gmail Statements', desc: 'Read bank statement emails (read-only)' },
      { slug: 'google_drive', label: 'Google Drive', desc: 'Scan PDF/CSV statement folder' },
      { slug: 'google_sheets', label: 'Google Sheets', desc: 'Sync shared household sheet' },
    ],
  });
});

app.post('/api/composio/connect', authenticate, (req: AuthedRequest, res) => {
  const appSlug = typeof req.body?.appSlug === 'string' ? req.body.appSlug.trim() : '';
  if (!appSlug) {
    res.status(400).json({ error: 'appSlug required' });
    return;
  }
  const hasKey = Boolean(process.env.COMPOSIO_API_KEY);
  db.prepare(
    'INSERT INTO composio_connections (id, user_id, app_slug, status) VALUES (?, ?, ?, ?)'
  ).run(crypto.randomUUID(), req.userId, appSlug, hasKey ? 'oauth_initiated' : 'ready_for_key');

  res.json({
    appSlug,
    configured: hasKey,
    message: hasKey
      ? `Composio OAuth ready for ${appSlug}. Complete authorization in your Composio dashboard.`
      : `Saved ${appSlug} preference. Add COMPOSIO_API_KEY to your server env to activate live OAuth.`,
  });
});

app.post('/api/composio/analyze', authenticate, (req, res) => {
  const raw = typeof req.body?.statementText === 'string' ? req.body.statementText : '';
  const bankHint = typeof req.body?.bankHint === 'string' ? req.body.bankHint : 'auto';
  if (!raw.trim()) {
    res.status(400).json({ error: 'Upload a CSV or paste statement lines to analyze' });
    return;
  }

  const lowerAll = raw.toLowerCase();
  const detectedBank =
    bankHint !== 'auto'
      ? bankHint
      : /cash app|cashtag|bitcoin/.test(lowerAll)
      ? 'Cash App (USD)'
      : /chime|spotme/.test(lowerAll)
      ? 'Chime (USD)'
      : /kapital/.test(lowerAll)
      ? 'Kapital Bank (MXN)'
      : /bbva|bancomer/.test(lowerAll)
      ? 'BBVA México (MXN)'
      : /santander/.test(lowerAll)
      ? 'Santander México (MXN)'
      : /mxn|pesos|oxxo|soriana|chedraui|pemex|rappi|cfe|telmex/.test(lowerAll)
      ? 'Mexico Bank (MXN)'
      : 'US Bank (USD)';

  const isMxn = /\(MXN\)/.test(detectedBank);
  const lines = raw.split(/\r?\n/).filter((l: string) => l.trim().length > 2);
  let food = 0;
  let subscriptions = 0;
  let transport = 0;
  let bills = 0;
  let other = 0;
  let parsedCount = 0;

  for (const line of lines) {
    // Skip CSV header rows
    if (/^(date|fecha|transaction|status|notes|description)/i.test(line.trim())) continue;
    const numMatch = line.match(/-?\$?\s?(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)/);
    if (!numMatch) continue;
    const val = parseFloat(numMatch[1].replace(/,/g, ''));
    if (isNaN(val) || val <= 0) continue;
    parsedCount++;
    const lower = line.toLowerCase();
    if (
      /uber eats|doordash|rappi|didi food|starbucks|cafe|coffee|restaurant|taco|grocery|walmart|costco|oxxo|heb|soriana|chedraui|la comer|super|food|comida|cafeteria/.test(
        lower
      )
    ) {
      food += val;
    } else if (
      /netflix|spotify|apple|prime|chatgpt|claude|openai|subscription|icloud|youtube|gym|smart fit|disney|hbo|adobe/.test(
        lower
      )
    ) {
      subscriptions += val;
    } else if (
      /uber|didi|gas|pemex|shell|mobil|parking|estacionamiento|flight|aeromexico|volaris|vivaaerobus|toll|caseta/.test(
        lower
      )
    ) {
      transport += val;
    } else if (/cfe|telmex|izzi|totalplay|telcel|at&t|rent|renta|agua|insurance|seguro|electric/.test(lower)) {
      bills += val;
    } else {
      other += val;
    }
  }
  const total = food + subscriptions + transport + bills + other;
  const currency = isMxn ? 'MXN' : 'USD';
  const sym = isMxn ? 'MX$' : '$';
  const potentialSave = Math.round((food * 0.15 + subscriptions * 0.35) * 100) / 100;

  res.json({
    detectedBank,
    currency,
    parsedCount,
    total: Math.round(total * 100) / 100,
    potentialMonthlySave: potentialSave,
    breakdown: {
      food: Math.round(food * 100) / 100,
      subscriptions: Math.round(subscriptions * 100) / 100,
      transport: Math.round(transport * 100) / 100,
      bills: Math.round(bills * 100) / 100,
      other: Math.round(other * 100) / 100,
    },
    quickWin:
      food > total * 0.32
        ? `Food & delivery is ${Math.round((food / Math.max(1, total)) * 100)}% of this ${detectedBank} statement — trimming 15% frees ~${sym}${Math.round(food * 0.15)} straight into Saving or Car.`
        : subscriptions > (isMxn ? 900 : 50)
        ? `Recurring subscriptions (${sym}${Math.round(subscriptions)}) are your fastest leak — cut unused plans and sweep ~${sym}${Math.round(subscriptions * 0.35)} into Saving.`
        : `Clean ${detectedBank} mix (${parsedCount} rows parsed). Estimated quick savings sweep: ~${sym}${potentialSave}.`,
  });
});

// ── ChatGPT App Store / Actions & Claude Code MCP Plugin Endpoints ──
app.get('/.well-known/ai-plugin.json', (req, res) => {
  const origin = `${req.protocol}://${req.get('host')}`;
  res.json({
    schema_version: 'v1',
    name_for_human: 'Stash Couples OS',
    name_for_model: 'stash_couples_os',
    description_for_human: 'Visual envelope savings, birthday reminders, and Nelson Nash Family Bank for couples.',
    description_for_model:
      'Inspect shared couple envelope balances, program birthday/event savings targets, track Nelson Nash self-loans, and analyze spending leaks while keeping each partner private context strictly isolated.',
    auth: { type: 'none' },
    api: { type: 'openapi', url: `${origin}/api/openapi.json` },
    logo_url: `${origin}/icon.svg`,
    contact_email: 'support@stash.local',
    legal_info_url: `${origin}/`,
  });
});

app.get('/api/openapi.json', (req, res) => {
  const origin = `${req.protocol}://${req.get('host')}`;
  res.json({
    openapi: '3.1.0',
    info: { title: 'Stash Couples OS Plugin API', version: '1.0.0' },
    servers: [{ url: origin }],
    paths: {
      '/api/categories': { get: { operationId: 'listEnvelopes', summary: 'List shared couple envelopes' } },
      '/api/transactions': { post: { operationId: 'logEnvelopeMove', summary: 'Add or remove money from an envelope' } },
      '/api/occasions': {
        get: { operationId: 'listOccasions', summary: 'List programmed birthdays and reminders' },
        post: { operationId: 'createOccasion', summary: 'Program a new birthday or savings reminder' },
      },
      '/api/loans': {
        get: { operationId: 'listFamilyLoans', summary: 'List active Nelson Nash Family Bank self-loans' },
        post: { operationId: 'createFamilyLoan', summary: 'Issue a self-loan from Saving envelope' },
      },
    },
  });
});

app.post('/api/mcp', (_req, res) => {
  res.json({
    jsonrpc: '2.0',
    result: {
      serverInfo: { name: 'stash-couples-os', version: '1.0.0' },
      tools: [
        { name: 'stash_envelopes', description: 'Read or update shared couple envelopes (EN/ES)' },
        { name: 'stash_occasions', description: 'Program birthdays, anniversaries, and automatic envelope targets' },
        { name: 'stash_family_bank', description: 'Issue or repay a Nelson Nash Family Bank self-loan' },
        { name: 'stash_statement_audit', description: 'Analyze pasted or Composio-synced bank statements for spend leaks' },
      ],
    },
  });
});

// ── Live Official UDI & USD/MXN FIX (DOF / Banxico) ─────────────────
app.get('/api/udi', authenticate, async (req, res) => {
  try {
    const refresh = req.query.refresh === '1';
    const snapshot = await getLiveUdiSnapshot(refresh);
    res.json(snapshot);
  } catch (err: any) {
    res.status(503).json({ error: err?.message || 'Live UDI feed unavailable' });
  }
});

// ── Serve frontend in production ────────────────────────────────────
const distPath = [
  path.join(__dirname, '..', 'dist'),
  path.join(__dirname, '..', '..', 'dist'),
].find((p) => fs.existsSync(path.join(p, 'index.html'))) ?? path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));
app.get('*', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Stash server running on http://0.0.0.0:${PORT}`);
});
