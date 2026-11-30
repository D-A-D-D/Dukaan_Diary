import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, seedIfEmpty, resetDemo, findOrCreateCustomer, localDate, addDays, TYPES } from './db.js';
import { parseTranscript } from './parser.js';
import { aiEnabled, aiParse } from './ai.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const db = openDb();
if (seedIfEmpty(db)) console.log('Seeded sample data');

const app = express();
app.use(express.json({ limit: '100kb' }));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TX_SELECT = `SELECT t.*, c.name AS customer_name, c.phone AS customer_phone
  FROM transactions t LEFT JOIN customers c ON c.id = t.customer_id`;

class HttpError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; }
}
const wrap = (fn) => (req, res, next) => { try { const r = fn(req, res); if (r?.catch) r.catch(next); } catch (e) { next(e); } };

function validateTx(body) {
  const errors = {};
  const type = body.type;
  if (!TYPES.includes(type)) errors.type = 'invalid_type';
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) errors.amount = 'amount_positive';
  else if (amount > 10_000_000) errors.amount = 'amount_too_large';
  const needsCustomer = type === 'credit' || type === 'payment';
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const customerId = body.customerId ? Number(body.customerId) : null;
  if (needsCustomer && !customerName && !customerId) errors.customer = 'customer_required';
  if (customerName.length > 60) errors.customer = 'name_too_long';
  const date = body.date || localDate();
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) errors.date = 'invalid_date';
  else if (date > localDate()) errors.date = 'future_date';
  const description = String(body.description ?? '').trim().slice(0, 200);
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed', errors);

  let cid = null;
  if (needsCustomer || customerName || customerId) {
    if (customerId) {
      const c = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
      if (!c) throw new HttpError(400, 'Validation failed', { customer: 'customer_not_found' });
      cid = c.id;
    } else if (customerName) {
      cid = findOrCreateCustomer(db, customerName, body.customerPhone).id;
    }
  }
  return {
    type, amount: Math.round(amount * 100) / 100, customer_id: cid, description, date,
    source: body.source === 'voice' ? 'voice' : 'manual', transcript: body.transcript ? String(body.transcript).slice(0, 500) : null,
  };
}

function totals(from, to) {
  const rows = db.prepare(
    'SELECT type, SUM(amount) AS total, COUNT(*) AS n FROM transactions WHERE date BETWEEN ? AND ? GROUP BY type'
  ).all(from, to);
  const out = { sale: 0, expense: 0, credit: 0, payment: 0, count: 0 };
  for (const r of rows) { out[r.type] = r.total; out.count += r.n; }
  // Net earnings = cash sales + udhaar sales (goods given) - expenses
  out.net = out.sale + out.credit - out.expense;
  out.cashIn = out.sale + out.payment - out.expense;
  return out;
}

function outstanding() {
  return db.prepare(`SELECT COALESCE(SUM(CASE type WHEN 'credit' THEN amount WHEN 'payment' THEN -amount END),0) AS v
    FROM transactions WHERE customer_id IS NOT NULL`).get().v;
}

const CUSTOMER_SELECT = `SELECT c.*,
  COALESCE(SUM(CASE WHEN t.type='credit' THEN t.amount END),0) AS total_credit,
  COALESCE(SUM(CASE WHEN t.type='payment' THEN t.amount END),0) AS total_paid,
  COALESCE(SUM(CASE t.type WHEN 'credit' THEN t.amount WHEN 'payment' THEN -t.amount END),0) AS balance,
  MAX(t.date) AS last_date, COUNT(t.id) AS tx_count
  FROM customers c LEFT JOIN transactions t ON t.customer_id = c.id`;

// ---------- Routes ----------
app.get('/api/status', (req, res) => res.json({ ai: aiEnabled(), today: localDate() }));

app.get('/api/dashboard', wrap((req, res) => {
  const date = DATE_RE.test(req.query.date || '') ? req.query.date : localDate();
  const today = totals(date, date);
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(date, -i);
    week.push({ date: d, ...totals(d, d) });
  }
  const recent = db.prepare(`${TX_SELECT} ORDER BY t.date DESC, t.id DESC LIMIT 6`).all();
  const topDues = db.prepare(`${CUSTOMER_SELECT} GROUP BY c.id HAVING balance > 0 ORDER BY balance DESC LIMIT 5`).all();
  res.json({ date, today, outstanding: outstanding(), week, recent, topDues });
}));

app.get('/api/transactions', wrap((req, res) => {
  const where = [], args = [];
  const { type, q, from, to, customerId } = req.query;
  if (type && TYPES.includes(type)) { where.push('t.type = ?'); args.push(type); }
  if (from && DATE_RE.test(from)) { where.push('t.date >= ?'); args.push(from); }
  if (to && DATE_RE.test(to)) { where.push('t.date <= ?'); args.push(to); }
  if (customerId) { where.push('t.customer_id = ?'); args.push(Number(customerId)); }
  if (q) {
    where.push('(t.description LIKE ? OR c.name LIKE ? OR CAST(t.amount AS TEXT) LIKE ?)');
    args.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const limit = Math.min(Number(req.query.limit) || 500, 2000);
  const sql = `${TX_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY t.date DESC, t.id DESC LIMIT ${limit}`;
  res.json(db.prepare(sql).all(...args));
}));

app.post('/api/transactions', wrap((req, res) => {
  const list = Array.isArray(req.body) ? req.body : [req.body];
  if (!list.length || list.length > 20) throw new HttpError(400, 'Send 1-20 transactions');
  const ins = db.prepare(`INSERT INTO transactions (type, amount, customer_id, description, date, source, transcript)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  db.exec('BEGIN');
  try {
    const ids = list.map((b, i) => {
      let v;
      try { v = validateTx(b); } catch (e) { if (e instanceof HttpError) e.index = i; throw e; }
      return ins.run(v.type, v.amount, v.customer_id, v.description, v.date, v.source, v.transcript).lastInsertRowid;
    });
    db.exec('COMMIT');
    const rows = ids.map((id) => db.prepare(`${TX_SELECT} WHERE t.id = ?`).get(id));
    res.status(201).json(Array.isArray(req.body) ? rows : rows[0]);
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}));

app.put('/api/transactions/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'Not found');
  const v = validateTx({ ...req.body, source: existing.source });
  db.prepare('UPDATE transactions SET type=?, amount=?, customer_id=?, description=?, date=? WHERE id=?')
    .run(v.type, v.amount, v.customer_id, v.description, v.date, id);
  res.json(db.prepare(`${TX_SELECT} WHERE t.id = ?`).get(id));
}));

app.delete('/api/transactions/:id', wrap((req, res) => {
  const r = db.prepare('DELETE FROM transactions WHERE id = ?').run(Number(req.params.id));
  if (!r.changes) throw new HttpError(404, 'Not found');
  res.json({ ok: true });
}));

app.get('/api/customers', wrap((req, res) => {
  const q = req.query.q ? `%${req.query.q}%` : null;
  const rows = db.prepare(`${CUSTOMER_SELECT} ${q ? 'WHERE c.name LIKE ? OR c.phone LIKE ?' : ''}
    GROUP BY c.id ORDER BY balance DESC, c.name`).all(...(q ? [q, q] : []));
  res.json(rows);
}));

app.post('/api/customers', wrap((req, res) => {
  const name = String(req.body.name || '').trim();
  const phone = String(req.body.phone || '').replace(/[^\d+]/g, '');
  const errors = {};
  if (name.length < 2) errors.name = 'name_required';
  if (name.length > 60) errors.name = 'name_too_long';
  if (phone && !/^(\+91)?[6-9]\d{9}$/.test(phone)) errors.phone = 'invalid_phone';
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed', errors);
  if (db.prepare('SELECT 1 FROM customers WHERE name = ?').get(name)) throw new HttpError(409, 'Exists', { name: 'name_exists' });
  const c = findOrCreateCustomer(db, name, phone || null);
  res.status(201).json(c);
}));

app.put('/api/customers/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  const c = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!c) throw new HttpError(404, 'Not found');
  const name = String(req.body.name ?? c.name).trim();
  const phone = String(req.body.phone ?? c.phone ?? '').replace(/[^\d+]/g, '');
  if (name.length < 2) throw new HttpError(400, 'Validation failed', { name: 'name_required' });
  if (phone && !/^(\+91)?[6-9]\d{9}$/.test(phone)) throw new HttpError(400, 'Validation failed', { phone: 'invalid_phone' });
  try {
    db.prepare('UPDATE customers SET name = ?, phone = ? WHERE id = ?').run(name, phone || null, id);
  } catch { throw new HttpError(409, 'Exists', { name: 'name_exists' }); }
  res.json(db.prepare('SELECT * FROM customers WHERE id = ?').get(id));
}));

app.get('/api/customers/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  const c = db.prepare(`${CUSTOMER_SELECT} WHERE c.id = ? GROUP BY c.id`).get(id);
  if (!c) throw new HttpError(404, 'Not found');
  const txs = db.prepare(`${TX_SELECT} WHERE t.customer_id = ? ORDER BY t.date ASC, t.id ASC`).all(id);
  let running = 0;
  for (const t of txs) {
    if (t.type === 'credit') running += t.amount;
    else if (t.type === 'payment') running -= t.amount;
    t.running_balance = running;
  }
  res.json({ ...c, transactions: txs.reverse() });
}));

app.delete('/api/customers/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  db.exec('BEGIN');
  db.prepare('DELETE FROM transactions WHERE customer_id = ?').run(id);
  const r = db.prepare('DELETE FROM customers WHERE id = ?').run(id);
  db.exec('COMMIT');
  if (!r.changes) throw new HttpError(404, 'Not found');
  res.json({ ok: true });
}));

app.post('/api/parse', wrap(async (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text) throw new HttpError(400, 'Empty text', { text: 'empty' });
  if (text.length > 1000) throw new HttpError(400, 'Too long', { text: 'too_long' });
  const customers = db.prepare('SELECT id, name FROM customers').all();
  let result;
  if (aiEnabled() && req.body.engine !== 'rules') {
    try { result = await aiParse(text, customers); }
    catch (e) {
      console.warn('AI parse failed, using rules:', e.message);
      result = { ...parseTranscript(text, customers), aiError: true };
    }
  } else {
    result = parseTranscript(text, customers);
  }
  // Mark which customers would be newly created
  const names = new Set(customers.map((c) => c.name.toLowerCase()));
  for (const t of result.transactions) t.isNewCustomer = !!t.customerName && !names.has(t.customerName.toLowerCase());
  res.json({ text, ...result });
}));

app.get('/api/reports', wrap((req, res) => {
  const range = req.query.range === 'weekly' ? 'weekly' : 'daily';
  const end = DATE_RE.test(req.query.date || '') ? req.query.date : localDate();
  const start = range === 'weekly' ? addDays(end, -6) : end;
  const prevEnd = addDays(start, -1);
  const prevStart = range === 'weekly' ? addDays(prevEnd, -6) : prevEnd;
  const days = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push({ date: d, ...totals(d, d) });
  const expenses = db.prepare(`SELECT description, amount, date FROM transactions WHERE type='expense' AND date BETWEEN ? AND ? ORDER BY amount DESC LIMIT 8`).all(start, end);
  const creditGiven = db.prepare(`SELECT c.name, SUM(t.amount) AS amount FROM transactions t JOIN customers c ON c.id=t.customer_id
    WHERE t.type='credit' AND t.date BETWEEN ? AND ? GROUP BY c.id ORDER BY amount DESC`).all(start, end);
  const collected = db.prepare(`SELECT c.name, SUM(t.amount) AS amount FROM transactions t JOIN customers c ON c.id=t.customer_id
    WHERE t.type='payment' AND t.date BETWEEN ? AND ? GROUP BY c.id ORDER BY amount DESC`).all(start, end);
  const pending = db.prepare(`${CUSTOMER_SELECT} GROUP BY c.id HAVING balance > 0 ORDER BY balance DESC`).all();
  res.json({
    range, start, end,
    totals: totals(start, end), previous: totals(prevStart, prevEnd),
    days, expenses, creditGiven, collected, pending, outstanding: outstanding(),
  });
}));

app.post('/api/demo/reset', wrap((req, res) => { resetDemo(db); res.json({ ok: true }); }));

// Serve built frontend in production
const dist = join(__dirname, '..', 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, fields: err.fields, index: err.index });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

const argPort = process.argv.indexOf("--port");
const PORT = Number(argPort > -1 ? process.argv[argPort + 1] : process.env.PORT) || 3001;
app.listen(PORT, () => console.log(`Dukaan Diary API on http://localhost:${PORT}  (AI: ${aiEnabled() ? 'Claude' : 'demo rules'})`));
