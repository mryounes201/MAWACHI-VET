const API = ''

async function req(path, options = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    credentials: 'include',
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || 'حدث خطأ')
    err.status = res.status
    err.data = data
    throw err
  }
  return data
}

async function reqForm(path, formData, method = 'POST') {
  const res = await fetch(API + path, { method, body: formData, credentials: 'include' })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || 'حدث خطأ')
    err.status = res.status
    err.data = data
    throw err
  }
  return data
}

export const api = {
  me: () => req('/api/auth/me'),
  register: (body) => req('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => req('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => req('/api/auth/logout', { method: 'POST' }),
  vets: () => req('/api/vets'),
  animals: () => req('/api/animals'),
  addAnimal: (body) => req('/api/animals', { method: 'POST', body: JSON.stringify(body) }),
  updateAnimal: (id, body) => req(`/api/animals/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteAnimal: (id) => req(`/api/animals/${id}`, { method: 'DELETE' }),
  bookings: () => req('/api/bookings'),
  addBooking: (body) => req('/api/bookings', { method: 'POST', body: JSON.stringify(body) }),
  cancelBooking: (id) => req(`/api/bookings/${id}/cancel`, { method: 'PATCH' }),
  messages: (vetId) => req(`/api/messages/${vetId}`),
  sendMessage: (vetId, text) => req(`/api/messages/${vetId}`, { method: 'POST', body: JSON.stringify({ text }) }),
  posts: () => req('/api/posts'),
  admin: {
    stats: () => req('/api/admin/stats'),
    users: () => req('/api/admin/users'),
    bookings: () => req('/api/admin/bookings'),
    vets: () => req('/api/admin/vets'),
    addVet: (body) => req('/api/admin/vets', { method: 'POST', body: JSON.stringify(body) }),
    posts: () => req('/api/admin/posts'),
    createPost: (formData) => reqForm('/api/admin/posts', formData, 'POST'),
    updatePost: (id, formData) => reqForm(`/api/admin/posts/${id}`, formData, 'PUT'),
    deletePost: (id) => req(`/api/admin/posts/${id}`, { method: 'DELETE' }),
  }
}
