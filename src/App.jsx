import React, { useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api.js'

const TABS = [
  ['home', 'الرئيسية', 'M3 11l9-8 9 8M5 10v10h14V10'],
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
    </svg>
  )
}
function Icon({ d }) { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg> }
function statusClass(s) { if (s === 'سليم') return 'chip ok'; if (s === 'تحت العلاج') return 'chip warn'; return 'chip' }

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('home')
  const [adminView, setAdminView] = useState(false)
  const [vets, setVets] = useState([])
  const [herd, setHerd] = useState([])
  const [bookings, setBookings] = useState([])
  const [selectedVet, setSelectedVet] = useState(null)
  const [toast, setToast] = useState('')
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('mawachi.theme.v1') || 'system' } catch { return 'system' } })
  const say = (t) => { setToast(t); window.clearTimeout(say._t); say._t = window.setTimeout(() => setToast(''), 2600) }

  useEffect(() => {
    try { localStorage.setItem('mawachi.theme.v1', theme) } catch {}
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    (async () => {
      try { const r = await api.me(); setUser(r.user) } catch {}
      try { const r = await api.vets(); setVets(r.vets); setSelectedVet(r.vets[1] || r.vets[0] || null) } catch {}
      setLoading(false)
    })()
  }, [])

  const refreshData = async () => {
    if (!user) return
    const [a, b] = await Promise.all([api.animals(), api.bookings()])
    setHerd(a.animals); setBookings(b.bookings)
  }
  useEffect(() => { if (user) refreshData().catch(e => say(e.message)) }, [user])

  const logout = async () => { await api.logout().catch(() => {}); setUser(null); setHerd([]); setBookings([]); setTab('home'); setAdminView(false); say('تم تسجيل الخروج') }
  const go = (t, v) => { if (v) setSelectedVet(v); setAdminView(false); setTab(t) }
  const cycleTheme = () => setTheme(t => t === 'system' ? 'dark' : t === 'dark' ? 'light' : 'system')

  if (loading) return <div className="app"><div className="screen" style={{display:'grid',placeItems:'center'}}><div className="muted">جارٍ التحميل...</div></div></div>
  if (!user) return <AuthScreen onAuth={(u) => { setUser(u); say('مرحبًا بك') }} theme={theme} cycleTheme={cycleTheme} />

  return (
    <div className="app">
      <header className="top">
        <Logo />
        <div><b>mawachi.vet</b><div><small>{user.name}{user.role==='admin'?' · مسؤول':''}</small></div></div>
        <div className="spacer" />
        {user.role==='admin' && <button className="icon-btn" onClick={()=>setAdminView(v=>!v)} aria-label="لوحة التحكم" title="لوحة التحكم">⚙</button>}
        <button className="icon-btn" onClick={cycleTheme} aria-label="المظهر">{theme === 'dark' ? '☾' : theme === 'light' ? '☀' : '◐'}</button>
        <button className="icon-btn" onClick={logout} aria-label="خروج">⎋</button>
      </header>
      <main className="screen">
        {adminView ? <AdminPanel say={say} /> : (
          <>
            {tab === 'home' && <Home herd={herd} bookings={bookings} go={go} />}
            {tab === 'vets' && <Vets vets={vets} bookings={bookings} setBookings={setBookings} go={go} say={say} />}
            {tab === 'chat' && <Chat vet={selectedVet || vets[0]} say={say} />}
            {tab === 'herd' && <Herd herd={herd} setHerd={setHerd} say={say} />}
          </>
        )}
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
      {!adminView && <nav aria-label="التنقل الرئيسي">
        {TABS.map(([k, l, d]) => (
          <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}><Icon d={d} />{l}</button>
        ))}
      </nav>}
    </div>
  )
}

function AuthScreen({ onAuth, theme, cycleTheme }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      const fn = mode === 'login' ? api.login : api.register
      const payload = mode === 'login' ? { email, password } : { name, email, password }
      const r = await fn(payload); onAuth(r.user)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="app">
      <header className="top"><Logo /><div><b>mawachi.vet</b><div><small>تطبيق إدارة القطيع</small></div></div><div className="spacer" /><button className="icon-btn" onClick={cycleTheme}>{theme === 'dark' ? '☾' : theme === 'light' ? '☀' : '◐'}</button></header>
      <main className="screen">
        <div className="card" style={{maxWidth:520, margin:'24px auto'}}>
          <h2 style={{marginTop:0}}>{mode === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب'}</h2>
          <p className="muted">نسخة جاهزة للإطلاق مع قاعدة بيانات ولوحة تحكم.</p>
          <form className="stack" onSubmit={submit}>
            {mode === 'register' && <input placeholder="الاسم" value={name} onChange={e => setName(e.target.value)} required />}
            <input type="email" placeholder="البريد الإلكتروني" value={email} onChange={e => setEmail(e.target.value)} required />
            <input type="password" placeholder="كلمة المرور (6 أحرف على الأقل)" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} />
            {err && <div style={{color:'var(--danger)', fontWeight:700}}>{err}</div>}
            <button className="btn" disabled={busy}>{busy ? '...' : mode === 'login' ? 'دخول' : 'إنشاء حساب'}</button>
          </form>
          <div style={{marginTop:12}}><button className="btn alt" style={{width:'100%'}} onClick={() => { setMode(m => m === 'login' ? 'register' : 'login'); setErr('') }}>{mode === 'login' ? 'ليس لديك حساب؟ إنشاء حساب' : 'لديك حساب؟ تسجيل الدخول'}</button></div>
        </div>
      </main>
    </div>
  )
}

function Home({ herd, bookings, go }) {
  const due = herd.filter(a => a.status === 'تلقيح قريب').length
  const sick = herd.filter(a => a.status === 'تحت العلاج').length
  const next = [...bookings].filter(b => b.status !== 'ملغى').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0]
  return (
    <div>
      <h2>قطيعك اليوم</h2>
      <div className="stats">
        <div className="stat"><strong>{herd.length}</strong><span>رأسًا</span></div>
        <div className="stat"><strong>{due}</strong><span>تلقيح قريب</span></div>
        <div className="stat"><strong>{sick}</strong><span>تحت العلاج</span></div>
      </div>
      <div className="card">
        <h3>الموعد القادم</h3>
        {next ? (<div><div><b>{next.vetName}</b> – {next.wil}</div><div className="muted">{fmtDate(next.date)} الساعة {next.time}</div><div style={{marginTop:8}}><span className={next.status==='مؤكد'?'chip ok':'chip'}>{next.status}</span></div></div>)
        : (<><p className="muted" style={{margin:'6px 0 10px'}}>لا يوجد موعد محجوز.</p><button className="btn" onClick={() => go('vets')}>ابحث عن بيطري</button></>)}
      </div>
      <div className="row resp"><button className="btn grow" onClick={() => go('vets')}>احجز موعدًا</button><button className="btn alt grow" onClick={() => go('chat')}>استشارة عن بعد</button></div>
    </div>
  )
}

function Vets({ vets, bookings, setBookings, go, say }) {
  const [q, setQ] = useState('')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [time, setTime] = useState('10:00')
  const list = useMemo(() => { const t = q.trim(); return vets.filter(v => !t || (v.name + v.wil + v.spec).includes(t)) }, [q, vets])
  const book = async (v) => { try { const r = await api.addBooking({ vetId: v.id, date, time }); setBookings(prev => [r.booking, ...prev]); say('تم حجز الموعد') } catch (e) { say(e.message) } }
  const cancel = async (id) => { try { const r = await api.cancelBooking(id); setBookings(prev => prev.map(b => b.id === id ? r.booking : b)); say('تم إلغاء الموعد') } catch (e) { say(e.message) } }
  return (
    <div>
      <h2>البياطرة</h2>
      <div className="card stack">
        <input type="search" placeholder="ابحث بالاسم أو الولاية أو التخصص" value={q} onChange={e => setQ(e.target.value)} />
        <div className="row resp">
          <div className="grow"><div className="muted" style={{marginBottom:4}}>تاريخ الموعد</div><input type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
          <div className="grow"><div className="muted" style={{marginBottom:4}}>الوقت</div><input type="time" value={time} onChange={e => setTime(e.target.value)} /></div>
        </div>
      </div>
      <div className="list">
        {list.map(v => (
          <div className="card" key={v.id}>
            <div className="row wrap"><b className="grow">{v.name}</b>{v.today && <span className="chip ok">متاح اليوم</span>}</div>
            <div className="muted">{v.spec} · {v.wil}</div><div className="muted">هاتف: {v.phone}</div>
            <div className="row resp" style={{marginTop:10}}><button className="btn grow" onClick={() => book(v)}>احجز موعدًا</button><button className="btn alt grow" onClick={() => go('chat', v)}>استشارة</button></div>
          </div>
        ))}
      </div>
      <div className="card" style={{marginTop:12}}>
        <h3>مواعيدي</h3>
        {bookings.length ? bookings.map(b => (
          <div key={b.id} className="row wrap" style={{borderTop:'1px solid var(--line)', paddingTop:10, marginTop:10}}>
            <div className="grow"><div><b>{b.vetName}</b> <span className="muted">– {b.wil}</span></div><div className="muted">{fmtDate(b.date)} الساعة {b.time}</div></div>
            <span className={b.status === 'مؤكد' ? 'chip ok' : 'chip'}>{b.status}</span>
            {b.status !== 'ملغى' && <button className="btn danger sm" onClick={() => cancel(b.id)}>إلغاء</button>}
          </div>
        )) : <p className="muted" style={{margin:0}}>لا توجد مواعيد بعد.</p>}
      </div>
    </div>
  )
}

function Chat({ vet, say }) {
  const [msgs, setMsgs] = useState([])
  const [t, setT] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  useEffect(() => { if (!vet) return; api.messages(vet.id).then(r => setMsgs(r.messages)).catch(e => say(e.message)) }, [vet?.id])
  useEffect(() => { end.current && end.current.scrollIntoView({ block: 'end' }) }, [msgs])
  const send = async () => { const x = t.trim(); if (!x || !vet || busy) return; setBusy(true); setT(''); try { const r = await api.sendMessage(vet.id, x); setMsgs(r.messages) } catch (e) { say(e.message); setT(x) } finally { setBusy(false) } }
  if (!vet) return <div className="empty">اختر بيطريًا من تبويب البياطرة.</div>
  return (
    <div>
      <h2>{vet.name}</h2>
      <p className="muted" style={{marginTop:-8}}>{vet.spec} · {vet.wil} · محفوظ على الخادم</p>
      <div className="card">
        <div className="msgs" aria-live="polite">{msgs.map(m => <div key={m.id} className={'m' + (m.me ? ' me' : '')}>{m.text}</div>)}<div ref={end} /></div>
        <div className="row"><input aria-label="اكتب رسالتك" placeholder="اكتب رسالتك" value={t} onChange={e => setT(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} /><button className="btn" onClick={send} disabled={busy}>أرسل</button></div>
      </div>
    </div>
  )
}

function Herd({ herd, setHerd, say }) {
  const [tag, setTag] = useState(''); const [kind, setKind] = useState('نعجة'); const [age, setAge] = useState(''); const [status, setStatus] = useState('سليم'); const [notes, setNotes] = useState(''); const [q, setQ] = useState(''); const [editId, setEditId] = useState(null)
  const reset = () => { setTag(''); setKind('نعجة'); setAge(''); setStatus('سليم'); setNotes(''); setEditId(null) }
  const submit = async () => {
    const payload = { tag: tag.trim(), kind, age: age.trim() || 'غير محدد', status, notes }
    if (!payload.tag) { say('اكتب رقم الحلقة أولًا'); return }
    try { if (editId) { const r = await api.updateAnimal(editId, payload); setHerd(prev => prev.map(a => a.id === editId ? r.animal : a)); say('تم تحديث بيانات الحيوان') } else { const r = await api.addAnimal(payload); setHerd(prev => [r.animal, ...prev]); say('تمت إضافة الحيوان') } reset() } catch (e) { say(e.message) }
  }
  const edit = (a) => { setEditId(a.id); setTag(a.tag); setKind(a.kind); setAge(a.age === 'غير محدد' ? '' : a.age); setStatus(a.status); setNotes(a.notes || '') }
  const remove = async (id) => { try { await api.deleteAnimal(id); setHerd(prev => prev.filter(a => a.id !== id)); if (editId === id) reset(); say('تم حذف الحيوان') } catch (e) { say(e.message) } }
  const list = herd.filter(a => { const t = q.trim(); return !t || (a.tag + a.kind + a.status + (a.notes || '')).includes(t) })
  return (
    <div>
      <h2>قطيعي</h2>
      <div className="card stack">
        <h3>{editId ? 'تعديل حيوان' : 'إضافة حيوان'}</h3>
        <div className="row resp"><input placeholder="رقم الحلقة" value={tag} onChange={e => setTag(e.target.value)} /><select value={kind} onChange={e => setKind(e.target.value)}><option>نعجة</option><option>كبش</option><option>بقرة</option><option>ماعز</option><option>عجل</option></select></div>
        <div className="row resp"><input placeholder="العمر (مثال: سنتان)" value={age} onChange={e => setAge(e.target.value)} /><select value={status} onChange={e => setStatus(e.target.value)}><option>سليم</option><option>تلقيح قريب</option><option>تحت العلاج</option><option>مراقبة</option></select></div>
        <input placeholder="ملاحظات (اختياري)" value={notes} onChange={e => setNotes(e.target.value)} />
        <div className="row resp"><button className="btn grow" onClick={submit}>{editId ? 'حفظ التعديل' : 'أضف إلى القطيع'}</button>{editId && <button className="btn alt grow" onClick={reset}>إلغاء التعديل</button>}</div>
      </div>
      <div className="card"><input type="search" placeholder="ابحث برقم الحلقة أو النوع أو الحالة" value={q} onChange={e => setQ(e.target.value)} /></div>
      <div className="list">{list.length ? list.map(a => (
        <div className="card" key={a.id}>
          <div className="row wrap"><span className="tag">{a.tag}</span><div className="grow"><b>{a.kind}</b><div className="muted">{a.age}</div></div><span className={statusClass(a.status)}>{a.status}</span></div>
          {a.notes ? <div className="muted" style={{marginTop:8}}>ملاحظة: {a.notes}</div> : null}
          <div className="row resp" style={{marginTop:10}}><button className="btn alt grow" onClick={() => edit(a)}>تعديل</button><button className="btn danger grow" onClick={() => remove(a.id)}>حذف</button></div>
        </div>
      )) : <div className="empty">لا توجد حيوانات مطابقة.</div>}</div>
    </div>
  )
}

function AdminPanel({ say }) {
  const [stats, setStats] = useState(null)
  const [users, setUsers] = useState([])
  const [bookings, setBookings] = useState([])
  const [vets, setVets] = useState([])
  const [form, setForm] = useState({ name:'', spec:'', wilaya:'', phone:'', available_today:true })
  const load = async () => {
    try {
      const [s,u,b,v] = await Promise.all([api.adminStats(), api.adminUsers(), api.adminBookings(), api.adminVets()])
      setStats(s.stats); setUsers(u.users); setBookings(b.bookings); setVets(v.vets)
    } catch (e) { say(e.message) }
  }
  useEffect(()=>{ load() }, [])
  const addVet = async (e) => {
    e.preventDefault()
    try { await api.adminAddVet(form); setForm({ name:'', spec:'', wilaya:'', phone:'', available_today:true }); say('تمت إضافة البيطري'); load() }
    catch(e){ say(e.message) }
  }
  return (
    <div>
      <h2>لوحة التحكم</h2>
      {stats && <div className="stats" style={{gridTemplateColumns:'repeat(3,1fr)'}}>
        <div className="stat"><strong>{stats.users}</strong><span>مستخدم</span></div>
        <div className="stat"><strong>{stats.animals}</strong><span>حيوان</span></div>
        <div className="stat"><strong>{stats.bookings}</strong><span>حجز</span></div>
        <div className="stat"><strong>{stats.activeBookings}</strong><span>حجز مؤكد</span></div>
        <div className="stat"><strong>{stats.messages}</strong><span>رسالة</span></div>
        <div className="stat"><strong>{stats.vets}</strong><span>بيطري</span></div>
      </div>}

      <div className="card">
        <h3>إضافة بيطري</h3>
        <form className="stack" onSubmit={addVet}>
          <div className="row resp"><input placeholder="الاسم" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required /><input placeholder="التخصص" value={form.spec} onChange={e=>setForm({...form,spec:e.target.value})} required /></div>
          <div className="row resp"><input placeholder="الولاية" value={form.wilaya} onChange={e=>setForm({...form,wilaya:e.target.value})} required /><input placeholder="الهاتف" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} required /></div>
          <label className="row"><input type="checkbox" checked={form.available_today} onChange={e=>setForm({...form,available_today:e.target.checked})} style={{width:20,height:20}} /> متاح اليوم</label>
          <button className="btn">إضافة</button>
        </form>
      </div>

      <div className="card"><h3>آخر المستخدمين</h3><div className="list">{users.slice(0,8).map(u=><div key={u.id} className="row wrap" style={{borderTop:'1px solid var(--line)',paddingTop:8}}><div className="grow"><b>{u.name}</b><div className="muted">{u.email}</div></div><span className="chip">{u.role}</span></div>)}</div></div>
      <div className="card"><h3>آخر الحجوزات</h3><div className="list">{bookings.slice(0,8).map(b=><div key={b.id} style={{borderTop:'1px solid var(--line)',paddingTop:8}}><b>{b.userName}</b> → {b.vetName}<div className="muted">{b.date} {b.time} · {b.status}</div></div>)}</div></div>
      <div className="card"><h3>البياطرة</h3><div className="list">{vets.map(v=><div key={v.id} style={{borderTop:'1px solid var(--line)',paddingTop:8}}><b>{v.name}</b> <span className="muted">· {v.wilaya}</span><div className="muted">{v.spec} · {v.phone} {v.available_today?'· متاح':''}</div></div>)}</div></div>
    </div>
  )
}
