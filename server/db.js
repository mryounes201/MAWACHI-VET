import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'

const dataDir = path.join(process.cwd(), 'data')
fs.mkdirSync(dataDir, { recursive: true })
const dbPath = process.env.DB_PATH || path.join(dataDir, 'mawachi.db')
export const db = new DatabaseSync(dbPath)

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS vets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  spec TEXT NOT NULL,
  wilaya TEXT NOT NULL,
  available_today INTEGER NOT NULL DEFAULT 0,
  phone TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS animals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  kind TEXT NOT NULL,
  age TEXT NOT NULL,
  status TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, tag)
);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vet_id INTEGER NOT NULL REFERENCES vets(id),
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'مؤكد',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vet_id INTEGER NOT NULL REFERENCES vets(id),
  sender TEXT NOT NULL CHECK(sender IN ('user','vet')),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`)

const vetCount = db.prepare('SELECT COUNT(*) as c FROM vets').get().c
if (vetCount === 0) {
  const insert = db.prepare('INSERT INTO vets (name,spec,wilaya,available_today,phone) VALUES (?,?,?,?,?)')
  const vets = [
    ['د. أمينة بن عيسى', 'أبقار الحليب', 'سطيف', 1, '0550 00 00 01'],
    ['د. كريم مزياني', 'الأغنام والماعز', 'الجلفة', 1, '0550 00 00 02'],
    ['د. سمية حداد', 'الدواجن', 'البليدة', 0, '0550 00 00 03'],
    ['د. ياسين بوقرة', 'العلاج الميداني للمواشي', 'تيارت', 0, '0550 00 00 04'],
  ]
  for (const v of vets) insert.run(...v)
}

export function seedUserAnimals(userId) {
  const count = db.prepare('SELECT COUNT(*) as c FROM animals WHERE user_id=?').get(userId).c
  if (count > 0) return
  const insert = db.prepare('INSERT INTO animals (user_id,tag,kind,age,status,notes) VALUES (?,?,?,?,?,?)')
  const rows = [
    [userId, '1042', 'نعجة', '3 سنوات', 'سليم', ''],
    [userId, '1043', 'نعجة', 'سنتان', 'تلقيح قريب', ''],
    [userId, '2007', 'بقرة', '4 سنوات', 'تحت العلاج', 'متابعة حرارة'],
    [userId, '1051', 'كبش', '18 شهرًا', 'سليم', ''],
  ]
  for (const r of rows) insert.run(...r)
}

export function createUser({ name, email, password, role = 'user' }) {
  const password_hash = bcrypt.hashSync(password, 10)
  const info = db.prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)').run(name, email.toLowerCase(), password_hash, role)
  seedUserAnimals(info.lastInsertRowid)
  return db.prepare('SELECT id,name,email,role,created_at FROM users WHERE id=?').get(info.lastInsertRowid)
}

export function findUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email=?').get(email.toLowerCase())
}

export function findUserById(id) {
  return db.prepare('SELECT id,name,email,role,created_at FROM users WHERE id=?').get(id)
}

export function ensureAdmin() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase().trim()
  const password = process.env.ADMIN_PASSWORD
  const name = process.env.ADMIN_NAME?.trim() || 'Admin'
  if (!email || !password) return
  const existing = findUserByEmail(email)
  if (existing) {
    db.prepare('UPDATE users SET role=? WHERE id=?').run('admin', existing.id)
    return
  }
  createUser({ name, email, password, role: 'admin' })
  console.log('Admin user created:', email)
}
