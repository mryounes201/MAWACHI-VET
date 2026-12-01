import jwt from 'jsonwebtoken'
import { findUserById } from './db.js'

const COOKIE = 'mawachi_token'

function getSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret || secret === 'change-this-in-production') {
    if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET must be set in production')
    return 'dev-mawachi-secret-change-me'
  }
  return secret
}

export function signToken(user) {
  return jwt.sign({ uid: user.id }, getSecret(), { expiresIn: '7d' })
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
  if (!token) return res.status(401).json({ error: 'ØºÙŠØ± Ù…ØµØ±Ø­' })
  try {
    const payload = jwt.verify(token, getSecret())
    const user = findUserById(payload.uid)
    if (!user) return res.status(401).json({ error: 'ØºÙŠØ± Ù…ØµØ±Ø­' })
    req.user = user
    next()
  } catch {
    return res.status(401).json({ error: 'ØºÙŠØ± Ù…ØµØ±Ø­' })
  }
}

export function adminRequired(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'ØµÙ„Ø§Ø­ÙŠØ§Øª Ø§Ù„Ù…Ø³Ø¤ÙˆÙ„ Ù…Ø·Ù„ÙˆØ¨Ø©' })
  next()
}

export function optionalAuth(req, _res, next) {
  const token = req.cookies?.[COOKIE]
  if (!token) return next()
  try {
    const payload = jwt.verify(token, getSecret())
    const user = findUserById(payload.uid)
    if (user) req.user = user
  } catch {}
  next()
}
