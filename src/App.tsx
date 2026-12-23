import { useEffect, useMemo, useState } from 'react'
import { Wine, LockKeyhole, Plus, LogOut, Save, X, ChevronRight } from 'lucide-react'
import { isConfigured, supabase } from './lib/supabase'

type Cognac = { id: string; name: string; drink_type: 'cognac' | 'whisky' | 'brandy'; producer: string | null; category: string | null; origin: string | null; notes: string | null; image_url: string | null; created_at: string }
type Rating = { cognac_id: string; taster_id: number; taster_name: string; score: number; comment: string | null; updated_at: string }
type Row = Cognac & { ratings: Rating[]; average: number | null; count: number | null; myRating: Rating | null }
type Payload = { taster: { id: number; name: string }; cognacs: Row[] }

const token = new URLSearchParams(window.location.search).get('t')

export default function App() {
  const [adminRoute, setAdminRoute] = useState(window.location.hash.startsWith('#/admin'))
  const [payload, setPayload] = useState<Payload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<Row | null>(null)
  const [score, setScore] = useState(8)
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [activeType, setActiveType] = useState<'cognac' | 'whisky' | 'brandy'>('cognac')
  const refresh = async () => {
    if (!supabase || !token) { setLoading(false); return }
    const { data, error: err } = await supabase.rpc('taster_dashboard', { p_token: token })
    if (err) setError(err.message)
    else setPayload(data as Payload)
    setLoading(false)
  }
  useEffect(() => {
    const onHashChange = () => setAdminRoute(window.location.hash.startsWith('#/admin'))
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  useEffect(() => { void refresh() }, [])

  const sorted = useMemo(() => {
  if (!payload) return []
  return [...payload.cognacs]
    .filter(row => row.drink_type === activeType)
    .sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name))
}, [payload, activeType])

  const openRating = (row: Row) => {
    setSelected(row)
    setScore(row.myRating?.score ?? 8)
    setComment(row.myRating?.comment ?? '')
    setNotice('')
  }

  const saveRating = async () => {
    if (!supabase || !token || !selected) return
    setSaving(true); setNotice('')
    const { error: err } = await supabase.rpc('save_taster_rating', {
      p_token: token, p_cognac_id: selected.id, p_score: score, p_comment: comment.trim() || null,
    })
    setSaving(false)
    if (err) setNotice('Не удалось сохранить оценку: ' + err.message)
    else { setSelected(null); await refresh() }
  }

  if (adminRoute) return <Admin />
  if (!isConfigured) return <SetupScreen />
  if (!token) return <main className="shell"><Header /><section className="empty"><LockKeyhole size={34}/><h1>Персональная ссылка</h1><p>Откройте ссылку, которую выдал организатор дегустации.</p></section></main>
  if (loading) return <main className="shell"><Header/><p className="muted">Загружаем дегустационный каталог…</p></main>
  if (error || !payload) return <main className="shell"><Header/><section className="empty"><LockKeyhole size={34}/><h1>Ссылка недействительна</h1><p>{error || 'Не удалось определить участника.'}</p><p className="muted">Попросите организатора проверить вашу персональную ссылку.</p></section></main>

  return <main className="shell">
    <Header />
     
<section className="welcome">
  <div>
    <span className="eyebrow">ЗАКРЫТЫЙ ДЕГУСТАЦИОННЫЙ КЛУБ</span>
    <h1>Добро пожаловать, {payload.taster.name}</h1>
    <p style={{marginBottom: 10}}>Выберите напиток и поставьте свою оценку.</p>
  </div>
  <div className="collection-tabs">
    <button className={activeType === 'cognac' ? 'active' : ''} onClick={() => setActiveType('cognac')}>Коньяк</button>
    <button className={activeType === 'whisky' ? 'active' : ''} onClick={() => setActiveType('whisky')}>Виски</button>
    <button className={activeType === 'brandy' ? 'active' : ''} onClick={() => setActiveType('brandy')}>Бренди</button>
  </div>
</section>
<section className="stats">
  <div className="stat"><span>В каталоге</span><strong>{sorted.length}</strong><small>напитков</small></div>
  <div className="stat"><span>Ваши оценки</span><strong>{sorted.filter(x => x.myRating).length}</strong><small>из {sorted.length}</small></div>
  <div className="stat"><span>Завершено</span><strong>{sorted.filter(x => x.count === 3).length}</strong><small>общих рейтингов</small></div>
</section>
<div className="section-heading">
  <div>
    <span className="eyebrow">КОЛЛЕКЦИЯ</span>
    <h2>{activeType === 'cognac' ? 'Рейтинг коньяков' : activeType === 'whisky' ? 'Рейтинг виски' : 'Рейтинг бренди'}</h2>
  </div>
  <span className="muted small">Сортировка по средней оценке</span>
</div>
{sorted.length === 0 ? (
  <section className="empty">
    <Wine size={36}/>
    <h3>Пока нет напитков</h3>
    <p>Организатор добавит напитки, и они появятся здесь.</p>
  </section>
) :

      <div className="cards">{sorted.map((row, i) => <article className="cognac-card" key={row.id}>
        <div className="rank">{row.count === 3 ? `#${i + 1}` : '—'}</div>
        {row.image_url ? (
  <button className="photo-thumb" onClick={() => setPhoto(row.image_url)} aria-label="Увеличить фото">
    <img src={row.image_url} alt={row.name}/>
  </button>
) : (
  <div className="bottle-icon"><Wine size={25}/></div>
)}
        <div className="cognac-info"><h3>{row.name}</h3><p>{[row.producer, row.category, row.origin].filter(Boolean).join(' · ') || 'Данные о напитке'}</p><div className="progress"><span style={{ width: `${(row.count ?? 0) / 3 * 100}%` }}/></div><small>{row.myRating ? `${row.count ?? 0}/3 оценок · Ваша оценка сохранена` : 'Сначала поставьте свою оценку'}</small></div>
        <div className="score-box">{row.average === null ? <><strong>—</strong><small>ожидает</small></> : <><strong>{row.average.toFixed(2)}</strong><small>из 10</small></>}</div>
        <button className="outline-button" onClick={() => openRating(row)}>{row.myRating ? 'Изменить' : 'Оценить'} <ChevronRight size={16}/></button>
      </article>)}</div>}
    <footer>Ваши оценки сохраняются отдельно. Общие результаты видны после того, как вы выставили свою оценку.</footer>
    {photo && (
  <div className="photo-backdrop" onClick={() => setPhoto(null)}>
    <button className="photo-close" onClick={() => setPhoto(null)}>
      <X/>
    </button>
    <img src={photo} alt="Фотография коньяка" onClick={e => e.stopPropagation()}/>
  </div>
)}
    {selected && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null) }}><section className="modal">
      <div className="modal-head"><div><span className="eyebrow">ВАША ДЕГУСТАЦИЯ</span><h2>{selected.name}</h2></div><button className="icon-button" onClick={() => setSelected(null)}><X/></button></div>
      <p className="muted">{[selected.producer, selected.category, selected.origin].filter(Boolean).join(' · ')}</p>
      <label className="field-label">Ваша оценка <strong className="score-current">{score}/10</strong></label>
      <input className="range" type="range" min="1" max="10" step="1" value={score} onChange={e => setScore(Number(e.target.value))}/>
      <div className="range-labels"><span>1 — совсем не понравился</span><span>10 — великолепный</span></div>
      <label className="field-label" htmlFor="comment">Комментарий</label>
      <textarea id="comment" rows={4} maxLength={1200} placeholder="Аромат, вкус, впечатления…" value={comment} onChange={e => setComment(e.target.value)}/>
      {notice && <p className="error">{notice}</p>}
      <button className="primary-button full" disabled={saving} onClick={() => void saveRating()}><Save size={17}/>{saving ? 'Сохраняем…' : selected.myRating ? 'Обновить оценку' : 'Сохранить оценку'}</button>
      <p className="hint">После сохранения вы увидите оценки остальных участников.</p>
    </section></div>}
  </main>
}

function Header() { return <header className="topbar"><a className="brand" href="#"><span className="brand-mark"><Wine size={20}/></span><span>THE TASTING ROOM<small>COGNAC CLUB</small></span></a><a className="admin-link" href="#/admin">Организатор <LockKeyhole size={14}/></a></header> }

function SetupScreen() { return <main className="shell"><Header/><section className="empty"><Wine size={38}/><h1>Нужно подключить базу данных</h1><p>Скопируйте <code>.env.example</code> в <code>.env.local</code> и добавьте URL и anon key вашего проекта Supabase. Инструкция — в README.</p></section></main> }

function Admin() {
  const [session, setSession] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rows, setRows] = useState<Cognac[]>([])
  const [form, setForm] = useState({
  name: '',
  drink_type: 'cognac' as 'cognac' | 'whisky' | 'brandy',
  producer: '',
  category: '',
  origin: '',
  notes: ''
})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const load = async () => {
    if (!supabase) return
    const { data: s } = await supabase.auth.getSession()
    setSession(Boolean(s.session))
    if (s.session) {
      const { data, error } = await supabase.from('cognacs').select('*').order('created_at', { ascending: false })
      if (error) setMessage(error.message); else setRows((data ?? []) as Cognac[])
    }
  }
  useEffect(() => { void load() }, [])

  const login = async (e: React.FormEvent) => {
    e.preventDefault(); if (!supabase) return
    setBusy(true); const { error } = await supabase.auth.signInWithPassword({ email, password }); setBusy(false)
    if (error) setMessage(error.message); else { setMessage(''); await load() }
  }
  const add = async (e: React.FormEvent) => {
  e.preventDefault()
  if (!supabase) return
  setBusy(true)

  let imageUrl: string | null = null
  let uploadedPath: string | null = null

  if (imageFile) {
    const safeName = imageFile.name.replace(/[^a-zA-Z0-9._-]/g, '-')
    uploadedPath = `${crypto.randomUUID()}-${safeName}`

    const { error: uploadError } = await supabase.storage
      .from('cognac-photos')
      .upload(uploadedPath, imageFile, {
        contentType: imageFile.type,
        upsert: false,
      })

    if (uploadError) {
      setBusy(false)
      setMessage('Не удалось загрузить фото: ' + uploadError.message)
      return
    }

    imageUrl = supabase.storage
      .from('cognac-photos')
      .getPublicUrl(uploadedPath).data.publicUrl
  }

  let error: { message: string } | null = null

if (editingId) {
  const values: {
    name: string
   drink_type: 'cognac' | 'whisky' | 'brandy'
    producer: string | null
    category: string | null
    origin: string | null
    notes: string | null
    image_url?: string
  } = {
    name: form.name.trim(),
    drink_type: form.drink_type,
    producer: form.producer.trim() || null,
    category: form.category.trim() || null,
    origin: form.origin.trim() || null,
    notes: form.notes.trim() || null,
  }

  if (imageUrl) values.image_url = imageUrl

  const result = await supabase
    .from('cognacs')
    .update(values)
    .eq('id', editingId)

  error = result.error
} else {
  const result = await supabase.from('cognacs').insert({
    name: form.name.trim(),
    drink_type: form.drink_type,
    producer: form.producer.trim() || null,
    category: form.category.trim() || null,
    origin: form.origin.trim() || null,
    notes: form.notes.trim() || null,
    image_url: imageUrl,
  })

  error = result.error
}

  if (error && uploadedPath) {
    await supabase.storage.from('cognac-photos').remove([uploadedPath])
  }

  setBusy(false)

  if (error) {
    setMessage(error.message)
} else {
  setForm({ name: '', drink_type: 'cognac', producer: '', category: '', origin: '', notes: '' })
  setImageFile(null)
  setEditingId(null)
  setMessage(editingId ? 'Изменения сохранены.' : 'Коньяк добавлен.')
  await load()
}
}
    const edit = (row: Cognac) => {
  setEditingId(row.id)
  setForm({
    name: row.name,
    drink_type: row.drink_type,
    producer: row.producer ?? '',
    category: row.category ?? '',
    origin: row.origin ?? '',
    notes: row.notes ?? '',
  })
  setImageFile(null)
  setMessage('Редактирование: ' + row.name)
}
  
  const remove = async (id: string) => {
    if (!supabase || !confirm('Удалить коньяк вместе со всеми оценками?')) return
    const { error } = await supabase.from('cognacs').delete().eq('id', id)
    if (error) setMessage(error.message); else { setMessage('Коньяк удалён.'); await load() }
  }
  const logout = async () => { await supabase?.auth.signOut(); setSession(false); setRows([]) }

  return <main className="shell"><Header/><section className="admin-wrap"><div className="section-heading"><div><span className="eyebrow">УПРАВЛЕНИЕ КОЛЛЕКЦИЕЙ</span><h1>Панель организатора</h1></div><a className="back-link" href="#">← К рейтингу</a></div>
    {!isConfigured ? <p className="error">Сначала настройте Supabase в .env.local.</p> : !session ? <form className="login-card" onSubmit={login}><LockKeyhole/><h2>Вход организатора</h2><p className="muted">Используйте учётную запись Supabase Auth, добавленную в таблицу admins.</p><label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)}/></label><label>Пароль<input type="password" required value={password} onChange={e => setPassword(e.target.value)}/></label>{message && <p className="error">{message}</p>}<button className="primary-button full" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button></form> :
    <div className="admin-grid"><form className="admin-form" onSubmit={add}><h2><Plus size={19}/>{editingId ? 'Редактировать напиток' : 'Добавить напиток'}</h2><label>Тип напитка
  <select
    style={{marginLeft: 10}}
    value={form.drink_type}
    onChange={e => setForm({
      ...form,
      drink_type: e.target.value as 'cognac' | 'whisky' | 'brandy'
    })}
  >
    <option value="cognac">Коньяк</option>
    <option value="whisky">Виски</option>
    <option value="brandy">Бренди</option>
  </select>
</label><label>Название *<input required value={form.name} onChange={e => setForm({...form, name:e.target.value})} placeholder="Например, Hennessy VSOP"/></label><label>Производитель<input value={form.producer} onChange={e => setForm({...form, producer:e.target.value})} placeholder="Hennessy"/></label><label>Категория<input value={form.category} onChange={e => setForm({...form, category:e.target.value})} placeholder="VSOP, XO…"/></label><label>Страна / регион<input value={form.origin} onChange={e => setForm({...form, origin:e.target.value})} placeholder="Франция, Коньяк"/></label><label>Описание<textarea rows={3} value={form.notes} onChange={e => setForm({...form, notes:e.target.value})}/></label><label>Фотография
  <input
    type="file"
    accept="image/jpeg,image/png,image/webp"
    onChange={e => {
      const file = e.target.files?.[0] ?? null
      if (file && file.size > 5 * 1024 * 1024) {
        setMessage('Фото должно быть не больше 5 МБ.')
        e.target.value = ''
        setImageFile(null)
        return
      }
      setImageFile(file)
      setMessage('')
    }}
  />
</label>
<small className="muted">JPG, PNG или WebP, до 5 МБ.</small>
{imageFile && <p className="photo-filename">Выбрано: {imageFile.name}</p>}<button className="primary-button full" disabled={busy}>
  <Plus size={17}/>
  {busy ? 'Сохраняем…' : editingId ? 'Сохранить изменения' : 'Добавить в каталог'}
</button>
{editingId && (
  <button
    type="button"
    className="outline-button full"
    onClick={() => {
      setEditingId(null)
      setForm({ name: '', drink_type: 'cognac', producer: '', category: '', origin: '', notes: '' })
      setImageFile(null)
      setMessage('')
    }}
  >
    Отмена
  </button>
)}
</form>
      <section className="admin-list"><div className="list-title"><h2>Каталог ({rows.length})</h2><button className="icon-button" title="Выйти" onClick={() => void logout()}><LogOut/></button></div>{rows.map(r => <div className="admin-row" key={r.id}><div><strong>{r.name}</strong><small>{[r.producer,r.category].filter(Boolean).join(' · ')}</small></div><div style={{display:'flex', gap:'8px', alignItems:'center'}}>
  <button
  type="button"
  onClick={() => edit(r)}
  style={{fontSize:'12px', padding:'5px 8px', borderRadius:'6px'}}
>
  Редактировать
</button>
  <button className="delete-button" onClick={() => void remove(r.id)} aria-label="Удалить"><X size={17}/></button>
</div></div>)}{rows.length === 0 && <p className="muted">Каталог пока пуст.</p>}</section></div>}
    {message && session && <p className="notice">{message}</p>}
  </section></main>
}
