import 'dotenv/config'
import express from 'express'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import path from 'node:path'
import fs from 'node:fs'
import multer from 'multer'
import helmet from 'helmet'
import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { fileURLToPath } from 'node:url'
import { db, createUser, findUserByEmail, ensureAdmin } from './db.js'
import { adminRequired, authRequired, clearAuthCookie, optionalAuth, setAuthCookie, signToken } from './auth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 3001

app.disable('x-powered-by')
app.set('trust proxy', 1)

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "blob:", "https://i.ytimg.com", "https://img.youtube.com"],
      mediaSrc: ["'self'", "blob:"],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", "https://www.youtube.com", "https://www.youtube-nocookie.com"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
  hsts: { maxAge: 15552000, includeSubDomains: true },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}))

app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  next()
})

const uploadsDir = process.env.UPLOADS_DIR || path.join(path.dirname(process.env.DB_PATH || path.join(process.cwd(), 'data', 'mawachi.db')), 'uploads')
fs.mkdirSync(uploadsDir, { recursive: true })
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const safe = (file.originalname || 'video').replace(/[^a-zA-Z0-9._-]/g, '_')
    cb(null, Date.now() + '-' + safe)
  }
})
const upload = multer({ storage, limits: { fileSize: 200 * 1024 * 1024 } })

ensureAdmin()

const limiterKey = (req) => {
  // Prefer Cloudflare's real client IP. Do NOT trust X-Forwarded-For (client can spoof it
  // on direct-to-origin requests). Fall back to req.ip (Render/Express remote address).
  const cf = req.headers['cf-connecting-ip']
  let raw = ''
  if (typeof cf === 'string' && cf.trim()) raw = cf.split(',')[0].trim()
  else raw = req.ip || ''
  // ipKeyGenerator normalizes IPv6 addresses (required by express-rate-limit v8).
  return ipKeyGenerator(raw || '127.0.0.1')
}
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, keyGenerator: limiterKey, message: { error: 'محاولات كثيرة، حاول لاحقًا' } })
const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false, keyGenerator: limiterKey, message: { error: 'طلبات كثيرة، حاول لاحقًا' } })

app.use(express.json({ limit: '200kb' }))
app.use(cookieParser())
app.use('/api', apiLimiter)
app.use('/api/auth/login', authLimiter)
app.use('/api/auth/register', authLimiter)

// Basic CSRF guard for cookie-authenticated mutating requests.
app.use('/api', (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()
  const origin = req.get('origin')
  if (!origin) return next() // allow non-browser/curl/health clients with no Origin
  try {
    const u = new URL(origin)
    const host = req.get('host')
    const xfHost = req.get('x-forwarded-host')
    const allowed = new Set([host, xfHost, req.hostname].filter(Boolean).flatMap(h => String(h).split(',').map(x => x.trim())))
    if (allowed.has(u.host) || allowed.has(u.hostname)) return next()
  } catch {}
  return res.status(403).json({ error: 'طلب غير مسموح' })
})

app.use('/uploads', express.static(uploadsDir))

function safeUser(u) { return { id: u.id, name: u.name, email: u.email, role: u.role, account_type: u.account_type || 'breeder', phone: u.phone || '', wilaya: u.wilaya || '' } }
function bad(res, msg, code = 400) { return res.status(code).json({ error: msg }) }

app.get('/api/health', (req, res) => {
  // Temporary verification: /api/health?debug=1 logs client IP headers once per request.
  if (req.query.debug === '1') {
    console.log('[ip-debug]', {
      ip: req.ip,
      cf_connecting_ip: req.headers['cf-connecting-ip'] || null,
      x_forwarded_for: req.headers['x-forwarded-for'] || null,
    })
  }
  res.json({ ok: true })
})

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, accountType, account_type, phone, wilaya, role } = req.body || {}
  if (role && role !== 'user') return bad(res, 'غير مسموح', 403)
  if (!name || String(name).trim().length < 2) return bad(res, 'الاسم مطلوب')
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return bad(res, 'البريد الإلكتروني غير صالح')
  if (!password || String(password).length < 6) return bad(res, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل')
  const type = (accountType || account_type) === 'vet' ? 'vet' : 'breeder'
  if (findUserByEmail(email)) return bad(res, 'هذا البريد مسجل بالفعل', 409)
  const user = createUser({
    name: String(name).trim(),
    email: String(email).trim(),
    password: String(password),
    account_type: type,
    phone: String(phone || '').trim(),
    wilaya: String(wilaya || '').trim(),
  })
  const token = signToken(user)
  setAuthCookie(res, token)
  res.status(201).json({ user: safeUser(user) })
})

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {}
  const user = findUserByEmail(String(email || ''))
  if (!user || !bcrypt.compareSync(String(password || ''), user.password_hash)) return bad(res, 'البريد أو كلمة المرور غير صحيحة', 401)
  const token = signToken(user)
  setAuthCookie(res, token)
  res.json({ user: safeUser(user) })
})

app.post('/api/auth/logout', (_req, res) => { clearAuthCookie(res); res.json({ ok: true }) })

app.get('/api/auth/me', authRequired, (req, res) => {
  res.json({ user: safeUser(req.user) })
})

app.get('/api/vets', (_req, res) => {
  const vets = db.prepare('SELECT id,name,spec,wilaya,available_today as available,phone FROM vets ORDER BY available_today DESC, id ASC').all()
  res.json({ vets: vets.map(v => ({ ...v, available: !!v.available })) })
})

app.get('/api/animals', authRequired, (req, res) => {
  const animals = db.prepare('SELECT id,tag,kind,category,breed,sex,weight,age,status,notes,created_at FROM animals WHERE user_id=? ORDER BY id DESC').all(req.user.id)
  res.json({ animals })
})

app.post('/api/animals', authRequired, (req, res) => {
  const { tag, kind, age, status, notes, category, breed, sex, weight } = req.body || {}
  if (!tag || !kind || !age) return bad(res, 'رقم الأذن والنوع والعمر مطلوبة')
  const cat = ['بقر', 'غنم', 'ماعز'].includes(String(category)) ? String(category) : 'بقر'
  try {
    const info = db.prepare('INSERT INTO animals (user_id,tag,kind,age,status,notes,category,breed,sex,weight) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(req.user.id, String(tag).trim(), String(kind).trim(), String(age).trim(), String(status || 'سليم').trim(), String(notes || '').trim(), cat, String(breed || '').trim(), String(sex || '').trim(), String(weight || '').trim())
    const animal = db.prepare('SELECT id,tag,kind,category,breed,sex,weight,age,status,notes,created_at FROM animals WHERE id=?').get(info.lastInsertRowid)
    res.status(201).json({ animal })
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return bad(res, 'رقم الأذن موجود بالفعل', 409)
    throw e
  }
})

app.put('/api/animals/:id', authRequired, (req, res) => {
  const id = Number(req.params.id)
  const cur = db.prepare('SELECT * FROM animals WHERE id=? AND user_id=?').get(id, req.user.id)
  if (!cur) return bad(res, 'غير موجود', 404)
  const { tag, kind, age, status, notes, category, breed, sex, weight } = req.body || {}
  const t = String(tag || cur.tag).trim()
  if (!t) return bad(res, 'رقم الأذن مطلوب')
  const dup = db.prepare('SELECT id FROM animals WHERE user_id=? AND tag=? AND id<>?').get(req.user.id, t, id)
  if (dup) return bad(res, 'رقم الأذن موجود بالفعل', 409)
  const cat = ['بقر', 'غنم', 'ماعز'].includes(String(category || cur.category)) ? String(category || cur.category) : 'بقر'
  db.prepare('UPDATE animals SET tag=?,kind=?,age=?,status=?,notes=?,category=?,breed=?,sex=?,weight=? WHERE id=? AND user_id=?')
    .run(t, String(kind || cur.kind), String(age || cur.age), String(status || cur.status), String(notes ?? cur.notes).trim(), cat, String(breed ?? cur.breed ?? '').trim(), String(sex ?? cur.sex ?? '').trim(), String(weight ?? cur.weight ?? '').trim(), id, req.user.id)
  const animal = db.prepare('SELECT id,tag,kind,category,breed,sex,weight,age,status,notes,created_at FROM animals WHERE id=?').get(id)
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
  if (!vet) return bad(res, 'الطبيب غير موجود', 404)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return bad(res, 'التاريخ غير صالح')
  if (!/^\d{2}:\d{2}$/.test(String(time || ''))) return bad(res, 'الوقت غير صالح')
  const info = db.prepare('INSERT INTO bookings (user_id,vet_id,date,time,status) VALUES (?,?,?,?,?)')
    .run(req.user.id, vet.id, date, time, 'قيد التأكيد')
  const booking = db.prepare(`
    SELECT b.id,b.date,b.time,b.status,b.created_at,b.vet_id, v.name as vetName, v.wilaya as wil, v.spec, v.phone
    FROM bookings b JOIN vets v ON v.id=b.vet_id WHERE b.id=? AND b.user_id=?
  `).get(info.lastInsertRowid, req.user.id)
  res.status(201).json({ booking })
})

app.patch('/api/bookings/:id/cancel', authRequired, (req, res) => {
  const id = Number(req.params.id)
  const info = db.prepare("UPDATE bookings SET status='ملغي' WHERE id=? AND user_id=?").run(id, req.user.id)
  if (!info.changes) return bad(res, 'غير موجود', 404)
  const booking = db.prepare(`
    SELECT b.id,b.date,b.time,b.status,b.created_at,b.vet_id, v.name as vetName, v.wilaya as wil, v.spec, v.phone
    FROM bookings b JOIN vets v ON v.id=b.vet_id WHERE b.id=? AND b.user_id=?
  `).get(id, req.user.id)
  res.json({ booking })
})

app.get('/api/messages/:vetId', authRequired, (req, res) => {
  const vetId = Number(req.params.vetId)
  const vet = db.prepare('SELECT id,name FROM vets WHERE id=?').get(vetId)
  if (!vet) return bad(res, 'الطبيب غير موجود', 404)
  let msgs = db.prepare('SELECT id,sender,text,created_at FROM messages WHERE user_id=? AND vet_id=? ORDER BY id ASC').all(req.user.id, vetId)
  if (msgs.length === 0) {
    db.prepare('INSERT INTO messages (user_id,vet_id,sender,text) VALUES (?,?,?,?)')
      .run(req.user.id, vetId, 'vet', `مرحبًا، أنا ${vet.name}. كيف يمكنني مساعدة قطيعك؟`)
    msgs = db.prepare('SELECT id,sender,text,created_at FROM messages WHERE user_id=? AND vet_id=? ORDER BY id ASC').all(req.user.id, vetId)
  }
  res.json({ messages: msgs.map(m => ({ ...m, me: m.sender === 'user' })) })
})

app.post('/api/messages/:vetId', authRequired, (req, res) => {
  const vetId = Number(req.params.vetId)
  const vet = db.prepare('SELECT id,name FROM vets WHERE id=?').get(vetId)
  if (!vet) return bad(res, 'الطبيب غير موجود', 404)
  const text = String(req.body?.text || '').trim()
  if (!text) return bad(res, 'الرسالة فارغة')
  if (text.length > 2000) return bad(res, 'الرسالة طويلة جدًا')
  db.prepare('INSERT INTO messages (user_id,vet_id,sender,text) VALUES (?,?,?,?)').run(req.user.id, vetId, 'user', text)
  const reply = 'شكرًا لتواصلك. تم استلام رسالتك وسيرد عليك الطبيب البيطري في أقرب وقت. للحالات الطارئة يرجى الاتصال مباشرة.'
  db.prepare('INSERT INTO messages (user_id,vet_id,sender,text) VALUES (?,?,?,?)').run(req.user.id, vetId, 'vet', reply)
  const msgs = db.prepare('SELECT id,sender,text,created_at FROM messages WHERE user_id=? AND vet_id=? ORDER BY id ASC').all(req.user.id, vetId)
  res.status(201).json({ messages: msgs.map(m => ({ ...m, me: m.sender === 'user' })) })
})

// Public posts (videos/ads)
app.get('/api/posts', (_req, res) => {
  const posts = db.prepare("SELECT * FROM posts WHERE is_published=1 ORDER BY datetime(created_at) DESC, id DESC").all()
  res.json({ posts })
})

// Admin posts
app.get('/api/admin/posts', authRequired, adminRequired, (_req, res) => {
  const posts = db.prepare('SELECT * FROM posts ORDER BY datetime(created_at) DESC, id DESC').all()
  res.json({ posts })
})

app.post('/api/admin/posts', authRequired, adminRequired, upload.single('video'), (req, res) => {
  const { title, body, type, videoUrl, isPublished } = req.body || {}
  if (!title || !String(title).trim()) return bad(res, 'العنوان مطلوب')
  const kind = type === 'ad' ? 'ad' : 'video'
  let finalVideoUrl = String(videoUrl || '').trim()
  if (req.file) finalVideoUrl = '/uploads/' + req.file.filename
  const info = db.prepare('INSERT INTO posts (title,body,type,video_url,is_published) VALUES (?,?,?,?,?)').run(
    String(title).trim(),
    String(body || '').trim(),
    kind,
    finalVideoUrl,
    String(isPublished) === '0' ? 0 : 1
  )
  const post = db.prepare('SELECT * FROM posts WHERE id=?').get(info.lastInsertRowid)
  res.status(201).json({ post })
})

app.put('/api/admin/posts/:id', authRequired, adminRequired, upload.single('video'), (req, res) => {
  const id = Number(req.params.id)
  const existing = db.prepare('SELECT * FROM posts WHERE id=?').get(id)
  if (!existing) return bad(res, 'المنشور غير موجود', 404)
  const { title, body, type, videoUrl, isPublished } = req.body || {}
  const kind = type === 'ad' ? 'ad' : (type === 'video' ? 'video' : existing.type)
  let finalVideoUrl = videoUrl !== undefined ? String(videoUrl || '').trim() : existing.video_url
  if (req.file) finalVideoUrl = '/uploads/' + req.file.filename
  db.prepare('UPDATE posts SET title=?, body=?, type=?, video_url=?, is_published=? WHERE id=?').run(
    title !== undefined ? String(title).trim() : existing.title,
    body !== undefined ? String(body || '').trim() : existing.body,
    kind,
    finalVideoUrl,
    isPublished === undefined ? existing.is_published : (String(isPublished) === '0' ? 0 : 1),
    id
  )
  res.json({ post: db.prepare('SELECT * FROM posts WHERE id=?').get(id) })
})

app.delete('/api/admin/posts/:id', authRequired, adminRequired, (req, res) => {
  const id = Number(req.params.id)
  const existing = db.prepare('SELECT * FROM posts WHERE id=?').get(id)
  if (!existing) return bad(res, 'المنشور غير موجود', 404)
  if (existing.video_url && existing.video_url.startsWith('/uploads/')) {
    const filePath = path.join(uploadsDir, path.basename(existing.video_url))
    if (fs.existsSync(filePath)) try { fs.unlinkSync(filePath) } catch {}
  }
  db.prepare('DELETE FROM posts WHERE id=?').run(id)
  res.json({ ok: true })
})

// Admin
app.get('/api/admin/stats', authRequired, adminRequired, (_req, res) => {
  const users = db.prepare('SELECT COUNT(*) as c FROM users').get().c
  const animals = db.prepare('SELECT COUNT(*) as c FROM animals').get().c
  const bookings = db.prepare('SELECT COUNT(*) as c FROM bookings').get().c
  const activeBookings = db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status='قيد التأكيد'").get().c
  const messages = db.prepare('SELECT COUNT(*) as c FROM messages').get().c
  const vets = db.prepare('SELECT COUNT(*) as c FROM vets').get().c
  const posts = db.prepare('SELECT COUNT(*) as c FROM posts').get().c
  res.json({ stats: { users, animals, bookings, activeBookings, messages, vets, posts } })
})

app.get('/api/admin/users', authRequired, adminRequired, (_req, res) => {
  const users = db.prepare('SELECT id,name,email,role,account_type,phone,wilaya,created_at FROM users ORDER BY id DESC LIMIT 200').all()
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
  if (!name || !spec || !wilaya || !phone) return bad(res, 'البيانات ناقصة')
  const info = db.prepare('INSERT INTO vets (name,spec,wilaya,available_today,phone) VALUES (?,?,?,?,?)')
    .run(String(name).trim(), String(spec).trim(), String(wilaya).trim(), available_today ? 1 : 0, String(phone).trim())
  const vet = db.prepare('SELECT id,name,spec,wilaya,available_today,phone FROM vets WHERE id=?').get(info.lastInsertRowid)
  res.status(201).json({ vet })
})

const dist = path.join(__dirname, '..', 'dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next()
    res.sendFile(path.join(dist, 'index.html'))
  })
}

app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(500).json({ error: 'خطأ داخلي في الخادم' })
})

app.listen(PORT, () => {
  console.log(`mawachi.vet running on http://localhost:${PORT}`)
})
