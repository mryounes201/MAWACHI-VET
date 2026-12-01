import 'dotenv/config'
import express from 'express'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { db, createUser, findUserByEmail, ensureAdmin } from './db.js'
import { adminRequired, authRequired, clearAuthCookie, optionalAuth, setAuthCookie, signToken } from './auth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 3001

if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'change-this-in-production')) {
  console.error('JWT_SECRET must be set in production')
  process.exit(1)
}
ensureAdmin()

app.use(express.json())
app.use(cookieParser())

function safeUser(u) { return { id: u.id, name: u.name, email: u.email, role: u.role } }
function bad(res, msg, code = 400) { return res.status(code).json({ error: msg }) }

app.get('/api/health', (_req, res) => res.json({ ok: true }))

app.post('/api/auth/register', (req, res) => {
  const { name, email, password } = req.body || {}
  if (!name || String(name).trim().length < 2) return bad(res, 'الاسم مطلوب')
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return bad(res, 'بريد إلكتروني غير صالح')
  if (!password || String(password).length < 6) return bad(res, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل')
  if (findUserByEmail(email)) return bad(res, 'البريد الإلكتروني مستخدم بالفعل', 409)
  const user = createUser({ name: String(name).trim(), email: String(email).trim(), password: String(password) })
  const token = signToken(user)
  setAuthCookie(res, token)
  res.status(201).json({ user: safeUser(user) })
})

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {}
  if (!email || !password) return bad(res, 'البريد الإلكتروني وكلمة المرور مطلوبان')
  const user = findUserByEmail(email)
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) return bad(res, 'بيانات الدخول غير صحيحة', 401)
  const token = signToken(user)
  setAuthCookie(res, token)
  res.json({ user: safeUser(user) })
})

app.post('/api/auth/logout', (_req, res) => { clearAuthCookie(res); res.json({ ok: true }) })
app.get('/api/auth/me', optionalAuth, (req, res) => res.json({ user: req.user ? safeUser(req.user) : null }))

app.get('/api/vets', (_req, res) => {
  const vets = db.prepare('SELECT id,name,spec,wilaya as wil,available_today as today,phone FROM vets ORDER BY id').all()
    .map(v => ({ ...v, today: !!v.today }))
  res.json({ vets })
})

app.get('/api/animals', authRequired, (req, res) => {
  const animals = db.prepare('SELECT id,tag,kind,age,status,notes,created_at FROM animals WHERE user_id=? ORDER BY created_at DESC, id DESC').all(req.user.id)
  res.json({ animals })
})

app.post('/api/animals', authRequired, (req, res) => {
  const { tag, kind, age, status, notes } = req.body || {}
  const t = String(tag || '').trim()
  if (!t) return bad(res, 'رقم الحلقة مطلوب')
  const exists = db.prepare('SELECT id FROM animals WHERE user_id=? AND tag=?').get(req.user.id, t)
  if (exists) return bad(res, 'رقم الحلقة مسجّل بالفعل', 409)
  const info = db.prepare('INSERT INTO animals (user_id,tag,kind,age,status,notes) VALUES (?,?,?,?,?,?)')
    .run(req.user.id, t, String(kind || 'نعجة'), String(age || 'غير محدد'), String(status || 'سليم'), String(notes || '').trim())
  const animal = db.prepare('SELECT id,tag,kind,age,status,notes,created_at FROM animals WHERE id=?').get(info.lastInsertRowid)
  res.status(201).json({ animal })
})

app.put('/api/animals/:id', authRequired, (req, res) => {
  const id = Number(req.params.id)
  const cur = db.prepare('SELECT * FROM animals WHERE id=? AND user_id=?').get(id, req.user.id)
  if (!cur) return bad(res, 'غير موجود', 404)
  const { tag, kind, age, status, notes } = req.body || {}
  const t = String(tag || cur.tag).trim()
  if (!t) return bad(res, 'رقم الحلقة مطلوب')
  const dup = db.prepare('SELECT id FROM animals WHERE user_id=? AND tag=? AND id<>?').get(req.user.id, t, id)
  if (dup) return bad(res, 'رقم الحلقة مسجّل بالفعل', 409)
  db.prepare('UPDATE animals SET tag=?,kind=?,age=?,status=?,notes=? WHERE id=? AND user_id=?')
    .run(t, String(kind || cur.kind), String(age || cur.age), String(status || cur.status), String(notes ?? cur.notes).trim(), id, req.user.id)
  const animal = db.prepare('SELECT id,tag,kind,age,status,notes,created_at FROM animals WHERE id=?').get(id)
  res.json({ animal })
})

app.delete('/api/animals/:id', authRequired, (req, res) => {
  const id = Number(req.params.id)
  const info = db.prepare('DELETE FROM animals WHERE id=? AND user_id=?').run(id, req.user.id)
  if (!info.changes) return bad(res, 'غير موجود', 404)
  res.json({ ok: true })
})

app.get('/api/bookings', authRequired, (req, res) => {
  const bookings = db.prepare(`
    SELECT b.id,b.date,b.time,b.status,b.created_at,b.vet_id, v.name as vetName, v.wilaya as wil, v.spec, v.phone
    FROM bookings b JOIN vets v ON v.id=b.vet_id
    WHERE b.user_id=? ORDER BY b.date DESC, b.time DESC, b.id DESC
  `).all(req.user.id)
  res.json({ bookings })
})

app.post('/api/bookings', authRequired, (req, res) => {
  const { vetId, date, time } = req.body || {}
  const vet = db.prepare('SELECT id FROM vets WHERE id=?').get(Number(vetId))
  if (!vet) return bad(res, 'البيطري غير موجود', 404)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return bad(res, 'تاريخ غير صالح')
  if (!/^\d{2}:\d{2}$/.test(String(time || ''))) return bad(res, 'وقت غير صالح')
  const info = db.prepare('INSERT INTO bookings (user_id,vet_id,date,time,status) VALUES (?,?,?,?,?)')
    .run(req.user.id, vet.id, date, time, 'مؤكد')
  const booking = db.prepare(`
    SELECT b.id,b.date,b.time,b.status,b.created_at,b.vet_id, v.name as vetName, v.wilaya as wil, v.spec, v.phone
    FROM bookings b JOIN vets v ON v.id=b.vet_id WHERE b.id=?
  `).get(info.lastInsertRowid)
  res.status(201).json({ booking })
})

app.patch('/api/bookings/:id/cancel', authRequired, (req, res) => {
  const id = Number(req.params.id)
  const info = db.prepare("UPDATE bookings SET status='ملغى' WHERE id=? AND user_id=?").run(id, req.user.id)
  if (!info.changes) return bad(res, 'غير موجود', 404)
  const booking = db.prepare(`
    SELECT b.id,b.date,b.time,b.status,b.created_at,b.vet_id, v.name as vetName, v.wilaya as wil, v.spec, v.phone
    FROM bookings b JOIN vets v ON v.id=b.vet_id WHERE b.id=?
  `).get(id)
  res.json({ booking })
})

app.get('/api/messages/:vetId', authRequired, (req, res) => {
  const vetId = Number(req.params.vetId)
  const vet = db.prepare('SELECT id,name FROM vets WHERE id=?').get(vetId)
  if (!vet) return bad(res, 'البيطري غير موجود', 404)
  let msgs = db.prepare('SELECT id,sender,text,created_at FROM messages WHERE user_id=? AND vet_id=? ORDER BY id ASC').all(req.user.id, vetId)
  if (msgs.length === 0) {
    db.prepare('INSERT INTO messages (user_id,vet_id,sender,text) VALUES (?,?,?,?)')
      .run(req.user.id, vetId, 'vet', `السلام عليكم، أنا ${vet.name}. كيف أساعدك في حالة القطيع؟`)
    msgs = db.prepare('SELECT id,sender,text,created_at FROM messages WHERE user_id=? AND vet_id=? ORDER BY id ASC').all(req.user.id, vetId)
  }
  res.json({ messages: msgs.map(m => ({ ...m, me: m.sender === 'user' })) })
})

app.post('/api/messages/:vetId', authRequired, (req, res) => {
  const vetId = Number(req.params.vetId)
  const vet = db.prepare('SELECT id,name FROM vets WHERE id=?').get(vetId)
  if (!vet) return bad(res, 'البيطري غير موجود', 404)
  const text = String(req.body?.text || '').trim()
  if (!text) return bad(res, 'الرسالة فارغة')
  db.prepare('INSERT INTO messages (user_id,vet_id,sender,text) VALUES (?,?,?,?)').run(req.user.id, vetId, 'user', text)
  const reply = 'شكرًا لرسالتك. صف الأعراض، مدة ظهورها، وعدد الحيوانات المتأثرة. إن كانت الحالة طارئة، تواصل مع أقرب بيطري ميداني فورًا.'
  db.prepare('INSERT INTO messages (user_id,vet_id,sender,text) VALUES (?,?,?,?)').run(req.user.id, vetId, 'vet', reply)
  const msgs = db.prepare('SELECT id,sender,text,created_at FROM messages WHERE user_id=? AND vet_id=? ORDER BY id ASC').all(req.user.id, vetId)
  res.status(201).json({ messages: msgs.map(m => ({ ...m, me: m.sender === 'user' })) })
})

// Admin
app.get('/api/admin/stats', authRequired, adminRequired, (_req, res) => {
  const users = db.prepare('SELECT COUNT(*) as c FROM users').get().c
  const animals = db.prepare('SELECT COUNT(*) as c FROM animals').get().c
  const bookings = db.prepare('SELECT COUNT(*) as c FROM bookings').get().c
  const activeBookings = db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status='مؤكد'").get().c
  const messages = db.prepare('SELECT COUNT(*) as c FROM messages').get().c
  const vets = db.prepare('SELECT COUNT(*) as c FROM vets').get().c
  res.json({ stats: { users, animals, bookings, activeBookings, messages, vets } })
})

app.get('/api/admin/users', authRequired, adminRequired, (_req, res) => {
  const users = db.prepare('SELECT id,name,email,role,created_at FROM users ORDER BY id DESC LIMIT 200').all()
  res.json({ users })
})

app.get('/api/admin/bookings', authRequired, adminRequired, (_req, res) => {
  const bookings = db.prepare(`
    SELECT b.id,b.date,b.time,b.status,b.created_at,u.name as userName,u.email,v.name as vetName
    FROM bookings b JOIN users u ON u.id=b.user_id JOIN vets v ON v.id=b.vet_id
    ORDER BY b.created_at DESC, b.id DESC LIMIT 200
  `).all()
  res.json({ bookings })
})

app.get('/api/admin/vets', authRequired, adminRequired, (_req, res) => {
  const vets = db.prepare('SELECT id,name,spec,wilaya,available_today,phone FROM vets ORDER BY id DESC').all()
  res.json({ vets })
})

app.post('/api/admin/vets', authRequired, adminRequired, (req, res) => {
  const { name, spec, wilaya, available_today, phone } = req.body || {}
  if (!name || !spec || !wilaya || !phone) return bad(res, 'بيانات البيطري ناقصة')
  const info = db.prepare('INSERT INTO vets (name,spec,wilaya,available_today,phone) VALUES (?,?,?,?,?)')
    .run(String(name).trim(), String(spec).trim(), String(wilaya).trim(), available_today ? 1 : 0, String(phone).trim())
  const vet = db.prepare('SELECT id,name,spec,wilaya,available_today,phone FROM vets WHERE id=?').get(info.lastInsertRowid)
  res.status(201).json({ vet })
})

const dist = path.join(__dirname, '..', 'dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}

app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(500).json({ error: 'خطأ داخلي في الخادم' })
})

app.listen(PORT, () => console.log(`mawachi.vet server on http://localhost:${PORT}`))
