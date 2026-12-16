import React, { useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api.js'
import { Legal } from './Legal.jsx'

const TABS = [
  ['home', 'الرئيسية', 'M3 11l9-8 9 8M5 10v10h14V10'],
  ['media', 'الفيديوهات', 'M8 5v14l11-7z'],
  ['vets', 'البياطرة', 'M12 5v14M5 12h14M4 4h16v16H4z'],
  ['chat', 'المحادثة', 'M4 5h16v11H9l-5 4z'],
  ['herd', 'قطيعي', 'M6 15a3 3 0 100-6 3 3 0 000 6zm12 0a3 3 0 100-6 3 3 0 000 6zM12 20a3 3 0 100-6 3 3 0 000 6z'],
]

function fmtDate(iso) {
  try { return new Date(iso + 'T00:00:00').toLocaleDateString('ar-DZ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) }
  catch { return iso }
}
function Logo() {
  return (
    <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="20" fill="var(--green)" />
      <path d="M7 11c-2 0-3 3 0 5l4 1M33 11c2 0 3 3 0 5l-4 1" fill="none" stroke="var(--on-green)" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="20" cy="22" rx="8.5" ry="9" fill="var(--on-green)" />
      <ellipse cx="20" cy="27" rx="5" ry="3.6" fill="var(--wheat)" />
      <circle cx="16.5" cy="19" r="1.3" fill="var(--green)" />
      <circle cx="23.5" cy="19" r="1.3" fill="var(--green)" />
      <path d="M20 6v4M18 8h4" stroke="var(--on-green)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
function Icon({ d }) { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg> }

function AuthView({ onAuthed, notify, onShowLegal }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accountType, setAccountType] = useState('breeder')
  const [phone, setPhone] = useState('')
  const [wilaya, setWilaya] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const data = mode === 'login'
        ? await api.login({ email, password })
        : await api.register({ name, email, password, accountType, phone, wilaya })
      onAuthed(data.user)
    } catch (err) { notify(err.message) } finally { setBusy(false) }
  }
  return (
    <div className="screen" style={{ paddingTop: 28 }}>
      <div style={{ textAlign: 'center', marginBottom: 18 }}>
        <div style={{ display: 'inline-block', marginBottom: 8 }}><Logo /></div>
        <h2 style={{ margin: 0 }}>mawachi.vet</h2>
        <p className="muted">رفيق المربي لإدارة القطيع والتواصل مع الطبيب البيطري</p>
      </div>
      <div className="card">
        <div className="row" style={{ marginBottom: 12 }}>
          <button className={'btn grow ' + (mode === 'login' ? '' : 'alt')} onClick={() => setMode('login')}>تسجيل الدخول</button>
          <button className={'btn grow ' + (mode === 'register' ? '' : 'alt')} onClick={() => setMode('register')}>حساب جديد</button>
        </div>
        <form className="stack" onSubmit={submit}>
          {mode === 'register' && (
            <>
              <div>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>نوع الحساب</div>
                <div className="row">
                  <button type="button" className={'btn grow ' + (accountType === 'breeder' ? '' : 'alt')} onClick={() => setAccountType('breeder')}>مربي مواشي</button>
                  <button type="button" className={'btn grow ' + (accountType === 'vet' ? '' : 'alt')} onClick={() => setAccountType('vet')}>طبيب بيطري</button>
                </div>
              </div>
              <input placeholder={accountType === 'vet' ? 'اسم الطبيب (مثال: د. أحمد)' : 'الاسم الكامل'} value={name} onChange={e => setName(e.target.value)} required />
              <div className="row resp">
                <input placeholder="رقم الهاتف (اختياري)" value={phone} onChange={e => setPhone(e.target.value)} dir="ltr" style={{ textAlign: 'left' }} />
                <input placeholder="الولاية (اختياري)" value={wilaya} onChange={e => setWilaya(e.target.value)} />
              </div>
            </>
          )}
          <input type="email" placeholder="البريد الإلكتروني" value={email} onChange={e => setEmail(e.target.value)} required dir="ltr" style={{ textAlign: 'left' }} />
          <input type="password" placeholder="كلمة المرور (6 أحرف على الأقل)" value={password} onChange={e => setPassword(e.target.value)} required dir="ltr" style={{ textAlign: 'left' }} />
          {mode === 'register' && <p className="muted" style={{ margin: 0, fontSize: 13 }}>بإنشاء الحساب فإنك توافق على <button type="button" className="link-btn" onClick={() => onShowLegal('terms')}>شروط الاستعمال</button> و<button type="button" className="link-btn" onClick={() => onShowLegal('privacy')}>سياسة الخصوصية</button>.</p>}
          <button className="btn" disabled={busy}>{busy ? '...' : (mode === 'login' ? 'دخول' : (accountType === 'vet' ? 'إنشاء حساب طبيب' : 'إنشاء حساب مربي'))}</button>
        </form>
        <p className="muted" style={{ marginTop: 10, marginBottom: 0 }}>حساب المسؤول يظهر له زر لوحة التحكم بعد تسجيل الدخول.</p>
      </div>
    </div>
  )
}

function PostCard({ post }) {
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{post.title}</h3>
        <span className={'chip ' + (post.type === 'ad' ? 'warn' : 'ok')}>{post.type === 'ad' ? 'إعلان' : 'فيديو'}</span>
      </div>
      {post.body ? <p className="muted" style={{ marginTop: 0 }}>{post.body}</p> : null}
      {post.video_url ? (
        <video controls preload="metadata" style={{ width: '100%', borderRadius: 12, background: '#000', maxHeight: 420 }} src={post.video_url} />
      ) : (
        <div className="empty">منشور إعلاني نصي</div>
      )}
    </div>
  )
}

function AdminView({ notify }) {
  const [stats, setStats] = useState(null)
  const [users, setUsers] = useState([])
  const [bookings, setBookings] = useState([])
  const [vets, setVets] = useState([])
  const [posts, setPosts] = useState([])
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ name: '', spec: '', wilaya: '', phone: '', available_today: true })
  const [postForm, setPostForm] = useState({ title: '', body: '', type: 'video', videoUrl: '', isPublished: '1', file: null })
  async function load() {
    setBusy(true)
    try {
      const [s, u, b, v, p] = await Promise.all([api.admin.stats(), api.admin.users(), api.admin.bookings(), api.admin.vets(), api.admin.posts()])
      setStats(s.stats); setUsers(u.users); setBookings(b.bookings); setVets(v.vets); setPosts(p.posts)
    } catch (e) { notify(e.message) } finally { setBusy(false) }
  }
  useEffect(() => { load() }, [])
  async function addVet(e) {
    e.preventDefault()
    try {
      await api.admin.addVet(form)
      setForm({ name: '', spec: '', wilaya: '', phone: '', available_today: true })
      notify('تمت إضافة الطبيب')
      load()
    } catch (e) { notify(e.message) }
  }
  async function addPost(e) {
    e.preventDefault()
    try {
      const fd = new FormData()
      fd.append('title', postForm.title)
      fd.append('body', postForm.body)
      fd.append('type', postForm.type)
      fd.append('videoUrl', postForm.videoUrl)
      fd.append('isPublished', postForm.isPublished)
      if (postForm.file) fd.append('video', postForm.file)
      await api.admin.createPost(fd)
      setPostForm({ title: '', body: '', type: 'video', videoUrl: '', isPublished: '1', file: null })
      const inp = document.getElementById('post-video-file'); if (inp) inp.value = ''
      notify('تم نشر المحتوى')
      load()
    } catch (e) { notify(e.message) }
  }
  async function togglePost(post) {
    try {
      const fd = new FormData()
      fd.append('isPublished', post.is_published ? '0' : '1')
      await api.admin.updatePost(post.id, fd)
      load()
    } catch (e) { notify(e.message) }
  }
  async function deletePost(id) {
    if (!confirm('حذف هذا المنشور؟')) return
    try { await api.admin.deletePost(id); notify('تم الحذف'); load() } catch (e) { notify(e.message) }
  }
  return (
    <div className="stack">
      <h2>لوحة التحكم</h2>
      {stats && (
        <div className="stats" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
          <div className="stat"><strong>{stats.users}</strong><span>مستخدم</span></div>
          <div className="stat"><strong>{stats.vets}</strong><span>طبيب</span></div>
          <div className="stat"><strong>{stats.animals}</strong><span>حيوان</span></div>
          <div className="stat"><strong>{stats.activeBookings}</strong><span>مواعيد نشطة</span></div>
          <div className="stat"><strong>{stats.messages}</strong><span>رسائل</span></div>
          <div className="stat"><strong>{stats.posts}</strong><span>منشورات</span></div>
        </div>
      )}

      <div className="card">
        <h3>نشر فيديو / إعلان</h3>
        <form className="stack" onSubmit={addPost}>
          <input placeholder="العنوان" value={postForm.title} onChange={e => setPostForm({ ...postForm, title: e.target.value })} required />
          <input placeholder="وصف قصير (اختياري)" value={postForm.body} onChange={e => setPostForm({ ...postForm, body: e.target.value })} />
          <div className="row resp">
            <select value={postForm.type} onChange={e => setPostForm({ ...postForm, type: e.target.value })}>
              <option value="video">فيديو</option>
              <option value="ad">إعلان</option>
            </select>
            <select value={postForm.isPublished} onChange={e => setPostForm({ ...postForm, isPublished: e.target.value })}>
              <option value="1">منشور</option>
              <option value="0">مسودة</option>
            </select>
          </div>
          <input placeholder="رابط فيديو (YouTube/mp4) - اختياري إذا رفعت ملف" value={postForm.videoUrl} onChange={e => setPostForm({ ...postForm, videoUrl: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} />
          <input id="post-video-file" type="file" accept="video/*" onChange={e => setPostForm({ ...postForm, file: e.target.files?.[0] || null })} />
          <div className="muted">يمكنك رفع ملف فيديو من جهازك، أو وضع رابط. الفيديو المرفوع يُحفظ على الخادم.</div>
          <button className="btn">نشر</button>
        </form>
      </div>

      <div className="card">
        <h3>المنشورات والفيديوهات</h3>
        <div className="list">
          {posts.map(p => (
            <div key={p.id} className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
              <div>
                <div style={{ fontWeight: 700 }}>{p.title} <span className="chip" style={{ marginInlineStart: 6 }}>{p.type === 'ad' ? 'إعلان' : 'فيديو'}</span> {p.is_published ? <span className="chip ok">منشور</span> : <span className="chip">مسودة</span>}</div>
                <div className="muted">{p.video_url || 'بدون فيديو'} </div>
              </div>
              <div className="row">
                <button className="btn sm alt" onClick={() => togglePost(p)}>{p.is_published ? 'إخفاء' : 'نشر'}</button>
                <button className="btn sm danger" onClick={() => deletePost(p.id)}>حذف</button>
              </div>
            </div>
          ))}
          {posts.length === 0 && <div className="muted">لا توجد منشورات.</div>}
        </div>
      </div>

      <div className="card">
        <h3>إضافة طبيب بيطري</h3>
        <form className="stack" onSubmit={addVet}>
          <input placeholder="الاسم" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
          <input placeholder="التخصص" value={form.spec} onChange={e => setForm({ ...form, spec: e.target.value })} required />
          <div className="row resp">
            <input placeholder="الولاية" value={form.wilaya} onChange={e => setForm({ ...form, wilaya: e.target.value })} required />
            <input placeholder="الهاتف" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} required dir="ltr" style={{ textAlign: 'left' }} />
          </div>
          <label className="row" style={{ fontWeight: 600 }}><input type="checkbox" checked={form.available_today} onChange={e => setForm({ ...form, available_today: e.target.checked })} style={{ width: 20, minHeight: 20 }} /> متاح اليوم</label>
          <button className="btn">إضافة</button>
        </form>
      </div>

      <div className="card">
        <h3>آخر المستخدمين</h3>
        <div className="list">
          {users.slice(0, 8).map(u => (
            <div key={u.id} className="row" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
              <div>
                <div style={{ fontWeight: 700 }}>
                  {u.name} {u.role === 'admin' && <span className="chip ok">مسؤول</span>}
                  {u.account_type === 'vet' ? <span className="chip" style={{marginInlineStart:6}}>طبيب بيطري</span> : <span className="chip" style={{marginInlineStart:6}}>مربي</span>}
                </div>
                <div className="muted" dir="ltr" style={{ textAlign: 'left' }}>{u.email}</div>
                {(u.phone || u.wilaya) && <div className="muted">{[u.wilaya, u.phone].filter(Boolean).join(' · ')}</div>}
              </div>
              <div className="muted">{new Date(u.created_at).toLocaleDateString('ar-DZ')}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>آخر المواعيد</h3>
        <div className="list">
          {bookings.slice(0, 8).map(b => (
            <div key={b.id} style={{ borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
              <div style={{ fontWeight: 700 }}>{b.userName} ← {b.vetName}</div>
              <div className="muted">{b.date} {b.time} · <span className={b.status === 'ملغي' ? 'chip' : 'chip ok'}>{b.status}</span></div>
            </div>
          ))}
          {bookings.length === 0 && <div className="muted">لا توجد مواعيد بعد.</div>}
        </div>
      </div>
      {busy && <div className="muted">جارٍ التحميل...</div>}
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('home')
  const [vets, setVets] = useState([])
  const [animals, setAnimals] = useState([])
  const [bookings, setBookings] = useState([])
  const [posts, setPosts] = useState([])
  const [activeVet, setActiveVet] = useState(null)
  const [messages, setMessages] = useState([])
  const [msgText, setMsgText] = useState('')
  const [toast, setToast] = useState('')
  const [animalForm, setAnimalForm] = useState({ tag: '', category: 'بقر', kind: 'بقرة', age: '', status: 'سليم', breed: '', sex: 'أنثى', weight: '', notes: '' })
  const [herdFilter, setHerdFilter] = useState('الكل')
  const [bookingVet, setBookingVet] = useState(null)
  const [bookingDate, setBookingDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [bookingTime, setBookingTime] = useState('09:00')
  const [showAdmin, setShowAdmin] = useState(false)
  const [legal, setLegal] = useState(null)
  const chatEnd = useRef(null)

  function notify(m) { setToast(m); setTimeout(() => setToast(''), 2600) }

  async function loadAll(u = user) {
    const [v, p] = await Promise.all([api.vets(), api.posts()])
    setVets(v.vets)
    setPosts(p.posts)
    if (u) {
      const [a, b] = await Promise.all([api.animals(), api.bookings()])
      setAnimals(a.animals); setBookings(b.bookings)
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const r = await api.me(); setUser(r.user); await loadAll(r.user)
      } catch { /* not logged in */ try { const [v,p]=await Promise.all([api.vets(), api.posts()]); setVets(v.vets); setPosts(p.posts)} catch {} }
      finally { setLoading(false) }
    })()
  }, [])

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  async function logout() { await api.logout().catch(() => {}); setUser(null); setAnimals([]); setBookings([]); setMessages([]); setShowAdmin(false); setTab('home'); notify('تم تسجيل الخروج') }

  async function openChat(vet) {
    if (!user) { notify('سجل الدخول أولاً'); return }
    setActiveVet(vet); setTab('chat')
    try { const r = await api.messages(vet.id); setMessages(r.messages) } catch (e) { notify(e.message) }
  }

  async function sendMsg(e) {
    e.preventDefault()
    const text = msgText.trim()
    if (!text || !activeVet) return
    setMsgText('')
    try {
      const r = await api.sendMessage(activeVet.id, text)
      setMessages(r.messages)
    } catch (e) { notify(e.message); setMsgText(text) }
  }

  async function addAnimal(e) {
    e.preventDefault()
    try {
      await api.addAnimal(animalForm)
      setAnimalForm({ tag: '', category: animalForm.category, kind: '', age: '', status: 'سليم', breed: '', sex: animalForm.sex, weight: '', notes: '' })
      const a = await api.animals(); setAnimals(a.animals)
      notify('تمت إضافة الحيوان')
    } catch (e) { notify(e.message) }
  }
  async function removeAnimal(id) {
    if (!confirm('حذف هذا الحيوان؟')) return
    try { await api.deleteAnimal(id); setAnimals(animals.filter(a => a.id !== id)) } catch (e) { notify(e.message) }
  }

  async function book(e) {
    e.preventDefault()
    try {
      await api.addBooking({ vetId: bookingVet.id, date: bookingDate, time: bookingTime })
      const b = await api.bookings(); setBookings(b.bookings)
      setBookingVet(null); setTab('home'); notify('تم حجز الموعد')
    } catch (e) { notify(e.message) }
  }
  async function cancelBooking(id) {
    try { await api.cancelBooking(id); const b = await api.bookings(); setBookings(b.bookings); notify('تم إلغاء الموعد') } catch (e) { notify(e.message) }
  }

  const stats = useMemo(() => ({
    total: animals.length,
    attention: animals.filter(a => a.status !== 'سليم').length,
    bookings: bookings.filter(b => b.status !== 'ملغي').length,
    cows: animals.filter(a => a.category === 'بقر').length,
    sheep: animals.filter(a => a.category === 'غنم').length,
    goats: animals.filter(a => a.category === 'ماعز').length,
  }), [animals, bookings])
  const attentionAnimals = animals.filter(a => a.status !== 'سليم')
  const filteredAnimals = herdFilter === 'الكل' ? animals : animals.filter(a => a.category === herdFilter)
  const KIND_OPTIONS = {
    'بقر': ['بقرة', 'ثور', 'عجل', 'عجلة'],
    'غنم': ['نعجة', 'كبش', 'خروف', 'حولي'],
    'ماعز': ['ماعنز', 'تيس', 'جدي', 'جديّة'],
  }
  const activeVetObj = activeVet || vets[0]

  if (loading) return <div className="app"><div className="screen"><p className="muted">جارٍ التحميل...</p></div></div>
  if (!user) return (
    <div className="app">
      {legal ? <Legal page={legal} back={() => setLegal(null)} /> : <AuthView onAuthed={async (u) => { setUser(u); await loadAll(u) }} notify={notify} onShowLegal={setLegal} />}
      <footer className="legal-footer">
        <button type="button" className="link-btn" onClick={() => setLegal('privacy')}>سياسة الخصوصية</button>
        <span className="muted">·</span>
        <button type="button" className="link-btn" onClick={() => setLegal('terms')}>شروط الاستعمال</button>
      </footer>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )

  return (
    <div className="app">
      <header className="top">
        <Logo />
        <div>
          <b>mawachi.vet</b>
          <div><small>مرحبًا، {user.name}{user.account_type === 'vet' ? ' (طبيب بيطري)' : user.role === 'admin' ? '' : ' (مربي)'}</small></div>
        </div>
        <div className="spacer" />
        {user.role === 'admin' && <button className="icon-btn" onClick={() => { setShowAdmin(v => !v); }} aria-label="لوحة التحكم" title="لوحة التحكم">⚙</button>}
        <button className="icon-btn" onClick={logout} aria-label="خروج" title="تسجيل الخروج">↥</button>
      </header>

      <main className="screen">
        {legal ? <Legal page={legal} back={() => setLegal(null)} /> : showAdmin && user.role === 'admin' ? <AdminView notify={notify} /> : (
          <>
            {tab === 'home' && (
              <div className="stack">
                <h2>ملخص القطيع</h2>
                <div className="stats">
                  <div className="stat"><strong>{stats.total}</strong><span>إجمالي القطيع</span></div>
                  <div className="stat"><strong style={{ color: 'var(--warn)' }}>{stats.attention}</strong><span>حالات متابعة</span></div>
                  <div className="stat"><strong>{stats.bookings}</strong><span>مواعيد</span></div>
                </div>
                <div className="stats">
                  <div className="stat"><strong>{stats.cows}</strong><span>بقر</span></div>
                  <div className="stat"><strong>{stats.sheep}</strong><span>غنم</span></div>
                  <div className="stat"><strong>{stats.goats}</strong><span>ماعز</span></div>
                </div>

                <div className="card">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <h3>فيديوهات وإعلانات</h3>
                    <button className="btn sm alt" onClick={() => setTab('media')}>عرض الكل</button>
                  </div>
                  {posts[0] ? <PostCard post={posts[0]} /> : <p className="muted" style={{ margin: 0 }}>لا توجد منشورات بعد. سيقوم المسؤول بنشر فيديوهات وإعلانات هنا.</p>}
                </div>

                <div className="card">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <h3>حيوانات تحتاج متابعة</h3>
                    <button className="btn sm alt" onClick={() => setTab('herd')}>عرض الكل</button>
                  </div>
                  <div className="list">
                    {attentionAnimals.length === 0 && <p className="muted" style={{ margin: 0 }}>لا توجد حالات متابعة.</p>}
                    {attentionAnimals.map(a => (
                      <div key={a.id} className="row" style={{ justifyContent: 'space-between' }}>
                        <div className="row"><span className="tag">{a.tag}</span><div><div style={{ fontWeight: 700 }}>{a.kind}</div><div className="muted">{a.age}</div></div></div>
                        <span className="chip warn">{a.status}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <h3>المواعيد القادمة</h3>
                  <div className="list">
                    {bookings.filter(b => b.status !== 'ملغي').length === 0 && <p className="muted" style={{ margin: 0 }}>لا يوجد موعد. احجز من تبويب البياطرة.</p>}
                    {bookings.filter(b => b.status !== 'ملغي').slice(0, 3).map(b => (
                      <div key={b.id} className="row resp" style={{ justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ fontWeight: 700 }}>{b.vetName}</div>
                          <div className="muted">{fmtDate(b.date)} - {b.time}</div>
                        </div>
                        <div className="row">
                          <span className="chip ok">{b.status}</span>
                          <button className="btn sm danger" onClick={() => cancelBooking(b.id)}>إلغاء</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'media' && (
              <div className="stack">
                <h2>الفيديوهات والإعلانات</h2>
                <p className="muted" style={{ marginTop: -6 }}>محتوى توعوي وإعلانات من mawachi.vet لمساعدة المربي.</p>
                {posts.length === 0 && <div className="empty">لا توجد فيديوهات أو إعلانات بعد.</div>}
                {posts.map(p => <PostCard key={p.id} post={p} />)}
              </div>
            )}

            {tab === 'vets' && (
              <div className="stack">
                <h2>الأطباء البيطريون</h2>
                {vets.map(v => (
                  <div key={v.id} className="card">
                    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 18 }}>{v.name}</div>
                        <div className="muted">{v.spec}</div>
                        <div className="muted">{v.wilaya} · <span dir="ltr">{v.phone}</span></div>
                      </div>
                      <span className={'chip ' + (v.available ? 'ok' : '')}>{v.available ? 'متاح اليوم' : 'غير متاح'}</span>
                    </div>
                    <div className="row" style={{ marginTop: 12 }}>
                      <button className="btn" onClick={() => { setBookingVet(v); setTab('book') }}>حجز موعد</button>
                      <button className="btn alt" onClick={() => openChat(v)}>مراسلة</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'book' && bookingVet && (
              <div className="stack">
                <button className="btn alt" style={{ alignSelf: 'flex-start' }} onClick={() => setTab('vets')}>→ رجوع</button>
                <h2>حجز موعد</h2>
                <div className="card">
                  <div style={{ fontWeight: 800 }}>{bookingVet.name}</div>
                  <div className="muted">{bookingVet.spec} - {bookingVet.wilaya}</div>
                </div>
                <form className="card stack" onSubmit={book}>
                  <label>التاريخ<input type="date" value={bookingDate} onChange={e => setBookingDate(e.target.value)} required /></label>
                  <label>الوقت
                    <select value={bookingTime} onChange={e => setBookingTime(e.target.value)}>
                      {['09:00','09:30','10:00','10:30','11:00','14:00','14:30','15:00','16:00'].map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </label>
                  <button className="btn">تأكيد الحجز</button>
                </form>
              </div>
            )}

            {tab === 'chat' && (
              <div className="stack">
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ margin: 0 }}>المحادثة</h2>
                  <select value={activeVetObj?.id || ''} onChange={e => { const v = vets.find(x => x.id === Number(e.target.value)); if (v) openChat(v) }} style={{ maxWidth: 260 }}>
                    {vets.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </select>
                </div>
                <div className="card">
                  <div className="muted" style={{ marginBottom: 10 }}>مع {activeVetObj?.name} - {activeVetObj?.spec}</div>
                  <div className="msgs">
                    {messages.map(m => <div key={m.id} className={'m ' + (m.me ? 'me' : '')}>{m.text}</div>)}
                    <div ref={chatEnd} />
                  </div>
                  <form className="row" onSubmit={sendMsg}>
                    <input placeholder="اكتب رسالتك..." value={msgText} onChange={e => setMsgText(e.target.value)} />
                    <button className="btn" type="submit">إرسال</button>
                  </form>
                  <p className="muted" style={{ marginBottom: 0, marginTop: 8, fontSize: 12 }}>المحادثة محفوظة. يتم رد تلقائي الآن، ويمكن للطبيب الرد لاحقًا من لوحة الإدارة (قابل للتطوير).</p>
                </div>
              </div>
            )}

            {tab === 'herd' && (
              <div className="stack">
                <h2>سجل القطيع</h2>
                <div className="stats">
                  <div className="stat"><strong>{stats.cows}</strong><span>بقر</span></div>
                  <div className="stat"><strong>{stats.sheep}</strong><span>غنم</span></div>
                  <div className="stat"><strong>{stats.goats}</strong><span>ماعز</span></div>
                </div>
                <form className="card stack" onSubmit={addAnimal}>
                  <h3>إضافة حيوان</h3>
                  <div className="row resp">
                    <label className="grow">نوع الماشية
                      <select value={animalForm.category} onChange={e => {
                        const cat = e.target.value;
                        const kinds = KIND_OPTIONS[cat] || [];
                        setAnimalForm({ ...animalForm, category: cat, kind: kinds[0] || '' })
                      }}>
                        {['بقر','غنم','ماعز'].map(k => <option key={k} value={k}>{k}</option>)}
                      </select>
                    </label>
                    <label className="grow">الصنف
                      <select value={animalForm.kind} onChange={e => setAnimalForm({ ...animalForm, kind: e.target.value })}>
                        {(KIND_OPTIONS[animalForm.category] || []).map(k => <option key={k} value={k}>{k}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="row resp">
                    <input placeholder="رقم الأذن (مثال: 1055)" value={animalForm.tag} onChange={e => setAnimalForm({ ...animalForm, tag: e.target.value })} required />
                    <input placeholder="العمر (مثال: سنتان)" value={animalForm.age} onChange={e => setAnimalForm({ ...animalForm, age: e.target.value })} required />
                  </div>
                  <div className="row resp">
                    <input placeholder="السلالة (اختياري)" value={animalForm.breed} onChange={e => setAnimalForm({ ...animalForm, breed: e.target.value })} />
                    <select value={animalForm.sex} onChange={e => setAnimalForm({ ...animalForm, sex: e.target.value })}>
                      <option value="">الجنس (اختياري)</option>
                      <option value="أنثى">أنثى</option>
                      <option value="ذكر">ذكر</option>
                    </select>
                  </div>
                  <div className="row resp">
                    <input placeholder="الوزن كغ (اختياري)" value={animalForm.weight} onChange={e => setAnimalForm({ ...animalForm, weight: e.target.value })} />
                    <select value={animalForm.status} onChange={e => setAnimalForm({ ...animalForm, status: e.target.value })}>
                      {['سليم','تحتاج فحص','موعد لقاح','علاج','حامل','رضاعة'].map(s => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <input placeholder="ملاحظة (اختياري)" value={animalForm.notes} onChange={e => setAnimalForm({ ...animalForm, notes: e.target.value })} />
                  <button className="btn">+ إضافة للقطيع</button>
                </form>

                <div className="card">
                  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <h3 style={{ margin: 0 }}>حيوانات القطيع ({filteredAnimals.length})</h3>
                  </div>
                  <div className="row" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
                    {['الكل','بقر','غنم','ماعز'].map(f => (
                      <button key={f} className={'btn sm ' + (herdFilter === f ? '' : 'alt')} onClick={() => setHerdFilter(f)}>{f}</button>
                    ))}
                  </div>
                  <div className="list">
                    {filteredAnimals.map(a => (
                      <div key={a.id} className="card" style={{ marginBottom: 0 }}>
                        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div className="row"><span className="tag">{a.tag}</span><div><div style={{ fontWeight: 800 }}>{a.kind} {a.category ? <span className="chip" style={{ marginInlineStart: 6 }}>{a.category}</span> : null}</div><div className="muted">{a.age}{a.breed ? ` · ${a.breed}` : ''}{a.sex ? ` · ${a.sex}` : ''}{a.weight ? ` · ${a.weight} كغ` : ''}</div></div></div>
                          <span className={'chip ' + (a.status === 'سليم' ? 'ok' : a.status === 'تحتاج فحص' ? 'warn' : '')}>{a.status}</span>
                        </div>
                        {a.notes && <div className="muted" style={{ marginTop: 8 }}>{a.notes}</div>}
                        <div style={{ marginTop: 10 }}><button className="btn sm danger" onClick={() => removeAnimal(a.id)}>حذف</button></div>
                      </div>
                    ))}
                    {filteredAnimals.length === 0 && <div className="empty">لا يوجد حيوانات في هذا التصنيف.</div>}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {!showAdmin && !legal && (
        <footer className="legal-footer">
          <button type="button" className="link-btn" onClick={() => setLegal('privacy')}>سياسة الخصوصية</button>
          <span className="muted">·</span>
          <button type="button" className="link-btn" onClick={() => setLegal('terms')}>شروط الاستعمال</button>
        </footer>
      )}

      <nav aria-label="التنقل">
        {TABS.map(([id, label, d]) => (
          <button key={id} aria-current={tab === id && !showAdmin && !legal ? 'page' : undefined} onClick={() => { setShowAdmin(false); setLegal(null); setTab(id); if (id === 'chat' && !activeVet && vets[0]) openChat(vets[0]) }}>
            <Icon d={d} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
    </div>
  )
}