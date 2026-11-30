// SQLite storage using Node's built-in node:sqlite (no native build step needed).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || join(__dirname, 'data', 'dukaan.db');

export const TYPES = ['sale', 'expense', 'credit', 'payment'];

export function openDb(path = DB_PATH) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      phone TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('sale','expense','credit','payment')),
      amount REAL NOT NULL CHECK (amount > 0),
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      description TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      transcript TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
    CREATE INDEX IF NOT EXISTS idx_tx_customer ON transactions(customer_id);
  `);
  return db;
}

export function localDate(d = new Date()) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return localDate(d);
}

export function findOrCreateCustomer(db, name, phone) {
  const clean = String(name).trim().replace(/\s+/g, ' ');
  const existing = db.prepare('SELECT * FROM customers WHERE name = ?').get(clean);
  if (existing) {
    if (phone && !existing.phone) db.prepare('UPDATE customers SET phone = ? WHERE id = ?').run(phone, existing.id);
    return existing;
  }
  const r = db.prepare('INSERT INTO customers (name, phone) VALUES (?, ?)').run(clean, phone || null);
  return db.prepare('SELECT * FROM customers WHERE id = ?').get(r.lastInsertRowid);
}

export function seedIfEmpty(db) {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM transactions').get();
  if (n > 0) return false;
  seed(db);
  return true;
}

export function seed(db) {
  const today = localDate();
  const customers = [
    ['Ramesh Kumar', '9876543210'],
    ['Sunita Devi', '9812345678'],
    ['Mohan Lal', '9898989898'],
    ['Priya Sharma', null],
    ['Arjun Singh', '9123456780'],
  ];
  const ids = {};
  for (const [name, phone] of customers) ids[name] = findOrCreateCustomer(db, name, phone).id;

  // [daysAgo, type, amount, customer, description]
  const rows = [
    [6, 'sale', 2450, null, 'Kirana saaman ki bikri'],
    [6, 'expense', 800, null, 'Doodh supplier ko payment'],
    [6, 'credit', 650, 'Ramesh Kumar', 'Chawal aur daal udhaar'],
    [5, 'sale', 3100, null, 'Din bhar ki bikri'],
    [5, 'expense', 1200, null, 'Bijli ka bill'],
    [5, 'credit', 420, 'Sunita Devi', 'Tel aur sabun'],
    [4, 'sale', 2780, null, 'Din bhar ki bikri'],
    [4, 'payment', 300, 'Ramesh Kumar', 'Udhaar wapas'],
    [4, 'credit', 900, 'Mohan Lal', 'Atta 10 kg'],
    [3, 'sale', 3560, null, 'Din bhar ki bikri'],
    [3, 'expense', 2500, null, 'Wholesale se maal kharida'],
    [3, 'credit', 280, 'Priya Sharma', 'Biscuit aur chai patti'],
    [2, 'sale', 2990, null, 'Din bhar ki bikri'],
    [2, 'payment', 420, 'Sunita Devi', 'Poora hisaab chukaya'],
    [2, 'credit', 1500, 'Arjun Singh', 'Mahine ka raashan'],
    [1, 'sale', 3320, null, 'Din bhar ki bikri'],
    [1, 'expense', 450, null, 'Chai-paani aur safai'],
    [1, 'credit', 350, 'Ramesh Kumar', 'Cheeni 5 kg'],
    [0, 'sale', 1250, null, 'Subah ki bikri'],
    [0, 'sale', 640, null, 'Cold drink aur namkeen'],
    [0, 'expense', 300, null, 'Auto kiraya'],
    [0, 'credit', 500, 'Mohan Lal', 'Ghee 1 litre'],
    [0, 'payment', 400, 'Mohan Lal', 'Kuch paise jama kiye'],
  ];
  const ins = db.prepare(
    "INSERT INTO transactions (type, amount, customer_id, description, date, source) VALUES (?, ?, ?, ?, ?, 'sample')"
  );
  for (const [ago, type, amount, cust, desc] of rows) {
    ins.run(type, amount, cust ? ids[cust] : null, desc, addDays(today, -ago));
  }
}

export function resetDemo(db) {
  db.exec('DELETE FROM transactions; DELETE FROM customers; DELETE FROM sqlite_sequence;');
  seed(db);
}
