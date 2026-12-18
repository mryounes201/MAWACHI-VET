import jwt from 'jsonwebtoken'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { findUserById } from './db.js'

const COOKIE = 'mawachi_token'
let _secret

function getSecret() {
  if (_secret) return _secret
  const env = process.env.JWT_SECRET
  if (env && env !== 'change-this-in-production') { _secret = env; return _secret }
  if (process.env.NODE_ENV !== 'production') { _secret = 'dev-mawachi-secret-change-me'; return _secret }

  const dir = process.env.DB_PATH ? path.dirname(process.env.DB_PATH) : path.join(process.cwd(), 'data')
  try { fs.mkdirSync(dir, { recursive: true }) } catch {}
  const file = path.join(dir, '.jwt_secret')
  try {
    if (fs.existsSync(file)) {
      const v = fs.readFileSync(file, 'utf8').trim()
      if (v) { _secret = v; return _secret }
    }
  } catch {}
  _secret = crypto.randomBytes(48).toString('hex')
  try {
    fs.writeFileSync(file, _secret, { mode: 0o600 })
    console.warn('JWT_SECRET not set; generated and saved to', file)
  } catch {
    console.warn('JWT_SECRET not set; generated ephemeral secret (set JWT_SECRET env for stable sessions)')
  }
  return _secret
}

export function signToken(user) {
  return jwt.sign({ uid: user.id }, getSecret(), { algorithm: 'HS256', expiresIn: '7d' })
}

export function setAuthCookie(res, token) {
  const secure = process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production'
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  })
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE, { path: '/' })
}

export function authRequired(req, res, next) {
  const token = req.cookies?.[COOKIE]
  if (!token) return res.status(401).json({ error: 'يجب تسجيل الدخول' })
  try {
    const payload = jwt.verify(token, getSecret(), { algorithms: ['HS256'] })
    const user = findUserById(payload.uid)
    if (!user) return res.status(401).json({ error: 'يجب تسجيل الدخول' })
    req.user = user
    next()
  } catch {
    return res.status(401).json({ error: 'جلسة غير صالحة' })
  }
}

export function adminRequired(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'صلاحيات المسؤول مطلوبة' })
  next()
}

export function optionalAuth(req, _res, next) {
  const token = req.cookies?.[COOKIE]
  if (!token) return next()
  try {
    const payload = jwt.verify(token, getSecret(), { algorithms: ['HS256'] })
    const user = findUserById(payload.uid)
    if (user) req.user = user
  } catch {}
  next()
}
