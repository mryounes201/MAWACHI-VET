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
  status TEXT NOT NULL DEFAULT 'قيد التأكيد',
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
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'video' CHECK(type IN ('video','ad')),
  video_url TEXT NOT NULL DEFAULT '',
  thumb_url TEXT NOT NULL DEFAULT '',
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`)

function ensureColumn(table, column, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name)
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`)
}
ensureColumn('animals', 'category', "TEXT NOT NULL DEFAULT 'بقر'")
ensureColumn('animals', 'breed', "TEXT NOT NULL DEFAULT ''")
ensureColumn('animals', 'sex', "TEXT NOT NULL DEFAULT ''")
ensureColumn('animals', 'weight', "TEXT NOT NULL DEFAULT ''")
ensureColumn('users', 'account_type', "TEXT NOT NULL DEFAULT 'breeder'")
ensureColumn('users', 'phone', "TEXT NOT NULL DEFAULT ''")
ensureColumn('users', 'wilaya', "TEXT NOT NULL DEFAULT ''")

const vetCount = db.prepare('SELECT COUNT(*) as c FROM vets').get().c
if (vetCount === 0) {
  const insert = db.prepare('INSERT INTO vets (name,spec,wilaya,available_today,phone) VALUES (?,?,?,?,?)')
  const vets = [
    ['د. أحمد بن سالم', 'طب الأبقار والأغنام', 'الجلفة', 1, '0550 00 00 01'],
    ['د. ليلى بوعلام', 'التكاثر والولادة', 'البليدة', 1, '0550 00 00 02'],
    ['د. كريم منصور', 'الجراحة', 'السطيف', 0, '0550 00 00 03'],
    ['د. ياسين فوضيل', 'الطب الوقائي والتلقيح', 'تيارت', 0, '0550 00 00 04'],
  ]
  for (const v of vets) insert.run(...v)
}

const postCount = db.prepare('SELECT COUNT(*) as c FROM posts').get().c
if (postCount === 0) {
  db.prepare('INSERT INTO posts (title,body,type,video_url,is_published) VALUES (?,?,?,?,?)').run(
    'أساسيات تربية المواشي: نصائح يومية',
    'فيديو توعوي قصير حول التغذية، النظافة، المتابعة البيطرية، وتسجيل بيانات القطيع لتحسين الإنتاج.',
    'video',
    '/videos/livestock-education-vo.mp4',
    1
  )
  db.prepare('INSERT INTO posts (title,body,type,video_url,is_published) VALUES (?,?,?,?,?)').run(
    'إعلان: استشارة بيطرية سريعة عبر mawachi.vet',
    'احجز موعدك مع طبيب بيطري أو تواصل مباشرة عبر المحادثة. خدمة قريبة من المربي وبواجهة عربية بسيطة.',
    'ad',
    '',
    1
  )
}

export function seedUserAnimals(userId) {
  const user = db.prepare('SELECT account_type FROM users WHERE id=?').get(userId)
  if (user && user.account_type === 'vet') return
  const count = db.prepare('SELECT COUNT(*) as c FROM animals WHERE user_id=?').get(userId).c
  if (count > 0) return
  const insert = db.prepare('INSERT INTO animals (user_id,tag,kind,age,status,notes,category,breed,sex,weight) VALUES (?,?,?,?,?,?,?,?,?,?)')
  const rows = [
    [userId, '1042', 'بقرة', '3 سنوات', 'سليم', '', 'بقر', 'محلية', 'أنثى', '420'],
    [userId, '1043', 'بقرة', 'سنتان', 'تحتاج فحص', '', 'بقر', 'هولشتاين', 'أنثى', '380'],
    [userId, '2007', 'نعجة', '4 سنوات', 'موعد لقاح', 'متابعة بعد اللقاح', 'غنم', 'أولاد جلال', 'أنثى', '55'],
    [userId, '1051', 'عجل', '18 شهرا', 'سليم', '', 'بقر', 'محلي', 'ذكر', '260'],
  ]
  for (const r of rows) insert.run(...r)
}

export function createUser({ name, email, password, role = 'user', account_type = 'breeder', phone = '', wilaya = '' }) {
  const password_hash = bcrypt.hashSync(password, 10)
  const type = account_type === 'vet' ? 'vet' : 'breeder'
  const info = db.prepare('INSERT INTO users (name,email,password_hash,role,account_type,phone,wilaya) VALUES (?,?,?,?,?,?,?)')
    .run(name, email.toLowerCase(), password_hash, role, type, String(phone || '').trim(), String(wilaya || '').trim())
  seedUserAnimals(info.lastInsertRowid)
  return db.prepare('SELECT id,name,email,role,account_type,phone,wilaya,created_at FROM users WHERE id=?').get(info.lastInsertRowid)
}

export function findUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email=?').get(email.toLowerCase())
}

export function findUserById(id) {
  return db.prepare('SELECT id,name,email,role,account_type,phone,wilaya,created_at FROM users WHERE id=?').get(id)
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
  createUser({ name, email, password, role: 'admin', account_type: 'breeder' })
  console.log('Admin user created:', email)
}
