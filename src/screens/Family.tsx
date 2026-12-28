// Отбасы планнері: күнтізбе (басты бет), жүрек трекері, дұға, «Тағы» бөлімі
import { useState, type FormEvent } from 'react'
import { HeartTracker } from '../components/HeartTracker'
import { Cat } from '../components/Cat'
import { Check, X } from '../components/Icon'
import { AFTER_SALAH, NAME_GROUPS, PRAYERS, TASBIH } from '../data/dua'
import { t } from '../i18n/kk'
import { sfx } from '../lib/sound'
import { useStore, type Friend } from '../lib/store'
import { todayPlan } from '../lib/srs'
import { MONTHS, WD_SHORT, addD, dayLabel, fmt, newKey, occurs, parse, today, useFamily, type EventData, type FamilyData, type Member, type Row } from '../lib/family'
import '../family.css'

export type FamilyView = 'calendar' | 'heart' | 'dua' | 'more'
type More = 'menu' | 'shop' | 'bdays' | 'members'

type Item = { row: Row; ds: string; bday: boolean; done: boolean; urgent: boolean; time: string; title: string; sub: string }

function itemsOn(rows: Row[], ds: string): Item[] {
  const list: Item[] = []
  for (const row of rows) {
    if (row.kind === 'event') {
      const e = row.data as EventData
      if (!occurs(e.date, e.repeat, ds)) continue
      list.push({ row, ds, bday: false, done: !!e.done?.[ds], urgent: e.urgent, time: e.time, title: e.title, sub: [e.who, e.urgent ? 'Шұғыл' : '', e.note].filter(Boolean).join(' · ') })
    } else if (row.kind === 'bday' && occurs(row.data.date, 'y', ds)) {
      const age = parse(ds).getFullYear() - parse(row.data.date).getFullYear()
      list.push({ row, ds, bday: true, done: false, urgent: false, time: '', title: `🎂 ${row.data.name}`, sub: age > 0 ? `${age} жасқа толады` : 'Туған күн' })
    }
  }
  return list.sort((a, b) => Number(b.urgent) - Number(a.urgent) || (a.time || '99').localeCompare(b.time || '99'))
}

type Editing = { row?: Row; date: string }

export function Family({ view, go }: { view: FamilyView; go: (tab: FamilyView | 'learn' | 'me') => void }) {
  const me = useStore((s) => s.profile)!
  const friends = useStore((s) => s.friends)
  const fam = useFamily(me.id)
  const [more, setMore] = useState<More>('menu')
  const [editing, setEditing] = useState<Editing | null>(null)

  const accepted = friends.filter((f) => f.status === 'accepted')
  const picked = (a: string, b: string) => fam.picks.some((p) => p.user_id === a && p.member_id === b)
  const linked = accepted.filter((f) => picked(me.id, f.profile.id) && picked(f.profile.id, me.id))
  const members: Member[] = [{ id: me.id, name: me.name }, ...linked.map((f) => ({ id: f.profile.id, name: f.profile.name }))]
  // Отбасыдан шығарылған адамның ескі көшірмесі көрінбесін
  const rows = fam.rows.filter((r) => members.some((m) => m.id === r.owner))

  const toggle = (i: Item) => {
    sfx.click()
    const done = { ...i.row.data.done }
    if (done[i.ds]) delete done[i.ds]
    else done[i.ds] = true
    void fam.save(i.row.owner, 'event', i.row.key, { ...i.row.data, done })
  }
  const card = (i: Item, showDate = false) => (
    <div key={`${i.row.owner}${i.row.key}${i.ds}`} className={`card fam-ev${i.urgent ? ' urgent' : ''}${i.done ? ' done' : ''}`}>
      <time>{i.time || '—'}</time>
      <button className="fam-ev-text" disabled={i.bday} onClick={() => setEditing({ row: i.row, date: i.ds })}>
        <b>{i.title}</b>
        <span className="muted small">{[showDate ? dayLabel(i.ds) : '', i.sub].filter(Boolean).join(' · ')}</span>
      </button>
      {!i.bday && (
        <button className="fam-check" aria-pressed={i.done} aria-label="Орындалды" onClick={() => toggle(i)}>
          <Check size={18} />
        </button>
      )}
    </div>
  )
  const need = rows.filter((r) => r.kind === 'shop' && !r.data.done).length
  const back = (
    <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setMore('menu')}>‹ {t.navMore}</button>
  )

  return (
    <div className="screen">
      {fam.status === 'nodb' && <div className="card offline-note">{t.fam.nodb}</div>}
      {fam.status === 'offline' && <div className="card offline-note">{t.fam.offline}</div>}

      {view === 'calendar' && (
        <CalendarHome rows={rows} card={card} friends={linked} onAdd={(date) => setEditing({ date })} go={go} need={need} openShop={() => { setMore('shop'); go('more') }} openMembers={() => { setMore('members'); go('more') }} />
      )}
      {view === 'heart' && <HeartTracker me={me.id} members={members} rows={rows} fam={fam} />}
      {view === 'dua' && <Dua me={me.id} rows={rows} fam={fam} />}
      {view === 'more' && more === 'menu' && (
        <>
          <h1>{t.navMore}</h1>
          {([['shop', t.fam.shop, need ? String(need) : ''], ['bdays', t.fam.bdays, ''], ['members', t.fam.members, '']] as const).map(([id, label, badge]) => (
            <button key={id} className="card fam-menu" onClick={() => { sfx.click(); setMore(id) }}>
              <span>{label}</span>
              <span className="muted">{badge} ›</span>
            </button>
          ))}
          <button className="card fam-menu" onClick={() => go('me')}>
            <span>{t.tabProfile}</span>
            <span className="muted">›</span>
          </button>
        </>
      )}
      {view === 'more' && more === 'shop' && <>{back}<ShopList me={me.id} rows={rows} fam={fam} /></>}
      {view === 'more' && more === 'bdays' && <>{back}<Birthdays me={me.id} rows={rows} fam={fam} /></>}
      {view === 'more' && more === 'members' && <>{back}<Members me={me.id} accepted={accepted} picked={picked} fam={fam} /></>}

      {editing && <EventSheet editing={editing} me={me.id} members={members} fam={fam} onClose={() => setEditing(null)} />}
    </div>
  )
}

type CardFn = (i: Item, showDate?: boolean) => React.ReactNode

type HomeProps = {
  rows: Row[]
  card: CardFn
  friends: Friend[]
  onAdd: (date: string) => void
  go: (tab: FamilyView | 'learn' | 'me') => void
  need: number
  openShop: () => void
  openMembers: () => void
}

function CalendarHome({ rows, card, friends, onAdd, go, need, openShop, openMembers }: HomeProps) {
  const me = useStore((s) => s.profile)!
  const words = useStore((s) => s.words)
  const [sel, setSel] = useState(today())
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const start = addD(month, -((month.getDay() + 6) % 7))
  const move = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const list = itemsOn(rows, sel)

  // Шұғыл және мерзімі өткен істер
  const base = parse(today())
  const late: Item[] = []
  for (const row of rows) {
    if (row.kind !== 'event') continue
    const e = row.data as EventData
    if (!e.repeat && e.date < today() && !e.done?.[e.date]) late.push(...itemsOn([row], e.date))
    // Қайталанатын шұғыл істер: соңғы 14 күн
    if (e.repeat && e.urgent) for (let n = 14; n > 0; n--) late.push(...itemsOn([row], fmt(addD(base, -n))).filter((i) => !i.done))
  }
  const urgent: Item[] = []
  const bdays: Item[] = []
  const seen = new Set<string>()
  for (let n = 1; n <= 30; n++)
    for (const i of itemsOn(rows, fmt(addD(base, n)))) {
      if (i.bday) bdays.push(i)
      else if (!i.done && i.urgent && !seen.has(i.row.key)) {
        seen.add(i.row.key)
        urgent.push(i)
      }
    }
  const block = (title: string, items: Item[]) =>
    items.length > 0 && (
      <section className="col" style={{ gap: 8 }}>
        <h3>{title}</h3>
        {items.map((i) => card(i, true))}
      </section>
    )

  const marks: Record<string, boolean> = rows.find((r) => r.owner === me.id && r.kind === 'pray' && r.key === today())?.data ?? {}
  const plan = todayPlan(words)
  const wordsLeft = plan.review.length + plan.fresh.length + plan.check.length

  return (
    <>
      <div className="fam-top">
        <h1>{MONTHS[month.getMonth()]}{month.getFullYear() !== new Date().getFullYear() ? ` ${month.getFullYear()}` : ''}</h1>
        <button className="fam-month" onClick={() => move(-1)} aria-label="Алдыңғы ай">‹</button>
        <button className="fam-month" onClick={() => move(1)} aria-label="Келесі ай">›</button>
        <button className="fam-av" onClick={() => go('me')} aria-label={me.name}><Cat look={me.cat} size={36} /></button>
        {friends.map((f) => (
          <button key={f.profile.id} className="fam-av" onClick={openMembers} aria-label={f.profile.name}><Cat look={f.profile.cat} size={36} /></button>
        ))}
      </div>

      <div className="card fam-cal">
        {WD_SHORT.map((d) => <span key={d} className="muted tiny center">{d}</span>)}
        {Array.from({ length: 42 }, (_, n) => {
          const d = addD(start, n)
          const ds = fmt(d)
          const items = itemsOn(rows, ds)
          return (
            <button
              key={ds}
              className={`fam-day${d.getMonth() !== month.getMonth() ? ' other' : ''}${ds === today() ? ' now' : ''}${ds === sel ? ' sel' : ''}`}
              aria-label={`${dayLabel(ds)}, ${items.length} іс`}
              onClick={() => setSel(ds)}
            >
              {d.getDate()}
              <span className="dots">{items.slice(0, 3).map((i) => <i key={i.row.owner + i.row.key} className={i.urgent ? 'u' : ''} />)}</span>
            </button>
          )
        })}
      </div>

      <section className="col" style={{ gap: 8 }}>
        <h3>{sel === today() ? `Бүгін, ${dayLabel(sel).split(',')[0]}` : dayLabel(sel)}</h3>
        {list.length ? list.map((i) => card(i)) : <p className="muted" style={{ margin: 0 }}>Жоспар жоқ.</p>}
      </section>
      {block('Мерзімі өтіп кетті', late)}
      {block('Алдағы шұғыл істер', urgent)}
      {block('Жақын туған күндер', bdays)}

      <div className="fam-stats">
        <button className="card" onClick={() => go('dua')}><span className="muted small">Намаз дұғасы</span><b>{PRAYERS.filter(([k]) => marks[k]).length} / 5</b></button>
        <button className="card" onClick={openShop}><span className="muted small">{t.fam.shop}</span><b>{need} зат</b></button>
        <button className="card" onClick={() => go('learn')}><span className="muted small">Түрік тілі</span><b>{wordsLeft} сөз</b></button>
      </div>
      {friends.length === 0 && <button className="link-btn" onClick={openMembers}>Отбасы мүшесін қосу ›</button>}
      <div className="fam-pad" />
      <button className="fam-fab" onClick={() => onAdd(sel)} aria-label="Жаңа іс-шара">+</button>
    </>
  )
}

function Members({ me, accepted, picked, fam }: { me: string; accepted: Friend[]; picked: (a: string, b: string) => boolean; fam: FamilyData }) {
  return (
    <section className="col" style={{ gap: 8 }}>
      <h3>{t.fam.members}</h3>
      <p className="muted small" style={{ margin: 0 }}>Планнерді тек екеуің де бір-біріңді таңдағанда ғана бірге көресіңдер.</p>
      {accepted.length === 0 && <p className="muted">Алдымен «{t.appName} → {t.tabTogether}» бөлімінде достық код арқылы дос қос.</p>}
      {accepted.map((f) => {
        const mine = picked(me, f.profile.id)
        const theirs = picked(f.profile.id, me)
        return (
          <div key={f.profile.id} className="card row">
            <Cat look={f.profile.cat} size={44} />
            <span className="col" style={{ gap: 2, flex: 1, minWidth: 0 }}>
              <b className="ellipsis">{f.profile.name}</b>
              <span className="muted small">{mine ? (theirs ? 'Отбасыда ✓' : 'Оның растауын күтіп тұр') : theirs ? 'Сені отбасына қосты' : ''}</span>
            </span>
            <button className={`btn small${mine ? ' ghost' : ''}`} onClick={() => void fam.pick(f.profile.id, !mine)}>
              {mine ? 'Шығару' : 'Отбасыма қосу'}
            </button>
          </div>
        )
      })}
    </section>
  )
}

function EventSheet({ editing, me, members, fam, onClose }: { editing: Editing; me: string; members: Member[]; fam: FamilyData; onClose: () => void }) {
  const old = editing.row?.data as EventData | undefined
  const [e, setE] = useState<EventData>(old ?? { title: '', date: editing.date, time: '', who: 'Бәріміз', repeat: '', note: '', urgent: false, done: {} })
  const [sure, setSure] = useState(false)
  const set = (p: Partial<EventData>) => setE((v) => ({ ...v, ...p }))
  const who = ['Бәріміз', ...members.map((m) => m.name)]
  if (!who.includes(e.who)) who.push(e.who)

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    if (!e.title.trim() || !e.date) return
    sfx.coin()
    void fam.save(editing.row?.owner ?? me, 'event', editing.row?.key ?? newKey(), { ...e, title: e.title.trim() })
    onClose()
  }

  return (
    <div className="sheet-back" onClick={onClose}>
      <form className="sheet slide-up" onClick={(ev) => ev.stopPropagation()} onSubmit={submit}>
        <h3>{old ? 'Іс-шараны өзгерту' : 'Жаңа іс-шара'}</h3>
        <label className="field">Не істеу керек?<input className="input" required maxLength={120} value={e.title} onChange={(x) => set({ title: x.target.value })} /></label>
        <div className="grid2">
          <label className="field">Күні<input className="input" type="date" required value={e.date} onChange={(x) => set({ date: x.target.value })} /></label>
          <label className="field">Уақыты<input className="input" type="time" value={e.time} onChange={(x) => set({ time: x.target.value })} /></label>
          <label className="field">Кімге<select className="input" value={e.who} onChange={(x) => set({ who: x.target.value })}>{who.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label className="field">Қайталану
            <select className="input" value={e.repeat} onChange={(x) => set({ repeat: x.target.value as EventData['repeat'] })}>
              <option value="">Бір рет</option><option value="d">Күн сайын</option><option value="w">Апта сайын</option><option value="m">Ай сайын</option><option value="y">Жыл сайын</option>
            </select>
          </label>
        </div>
        <label className="field">Ескертпе<input className="input" maxLength={300} value={e.note} onChange={(x) => set({ note: x.target.value })} /></label>
        <label className="row"><input type="checkbox" checked={e.urgent} onChange={(x) => set({ urgent: x.target.checked })} style={{ width: 22, height: 22 }} /> Шұғыл және маңызды</label>
        <button className="btn wide">Сақтау</button>
        {editing.row && (
          <button type="button" className="btn red wide" onClick={() => { if (!sure) return setSure(true); void fam.remove(editing.row!); onClose() }}>
            {sure ? 'Иә, өшіремін' : 'Өшіру'}
          </button>
        )}
        <button type="button" className="link-btn" onClick={onClose}>Жабу</button>
      </form>
    </div>
  )
}

function Dua({ me, rows, fam }: { me: string; rows: Row[]; fam: FamilyData }) {
  const [name, setName] = useState('')
  const [group, setGroup] = useState(NAME_GROUPS[0].id)
  const [count, setCount] = useState(0)
  const marks: Record<string, boolean> = rows.find((r) => r.owner === me && r.kind === 'pray' && r.key === today())?.data ?? {}
  const names = rows.filter((r) => r.kind === 'name')
  const step = Math.floor(count / 33)

  return (
    <>
      <h3>Бүгінгі намаздан кейін</h3>
      <div className="fam-tabs five">
        {PRAYERS.map(([k, label]) => (
          <button key={k} className={marks[k] ? 'done' : ''} aria-pressed={!!marks[k]} onClick={() => { sfx.click(); void fam.save(me, 'pray', today(), { ...marks, [k]: !marks[k] }) }}>
            {label}{marks[k] ? ' ✓' : ''}
          </button>
        ))}
      </div>

      <h3>Сәлемнен кейінгі зікір</h3>
      {AFTER_SALAH.map((d) => (
        <div key={d.tr} className="card col" style={{ gap: 6 }}>
          {d.ar && <p className="fam-ar" lang="ar" dir="rtl">{d.ar}</p>}
          <b>{d.tr}</b>
          {d.kz && <span className="muted small">{d.kz}</span>}
        </div>
      ))}
      <div className="card col center">
        <b>{step >= 3 ? 'Тәспі аяқталды. Қабыл болсын!' : TASBIH[step]}</b>
        <span className="fam-num">{step >= 3 ? '99 / 99' : `${count % 33} / 33`}</span>
        <button className="btn wide" disabled={step >= 3} onClick={() => { sfx.click(); setCount(count + 1) }}>Санау</button>
        <button className="link-btn" onClick={() => setCount(0)}>Басынан бастау</button>
      </div>

      <h3>Есім атап дұға</h3>
      <form
        className="card col"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          sfx.coin()
          void fam.save(me, 'name', newKey(), { name: name.trim(), group })
          setName('')
        }}
      >
        <input className="input" placeholder="Есімі" aria-label="Есімі" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <select className="input" aria-label="Тобы" value={group} onChange={(e) => setGroup(e.target.value)}>
          {NAME_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
        </select>
        <button className="btn wide" disabled={!name.trim()}>Есім қосу</button>
      </form>
      {NAME_GROUPS.map((g) => (
        <div key={g.id} className="card col" style={{ gap: 6 }}>
          <h3>{g.title}</h3>
          <p className="fam-ar" lang="ar" dir="rtl">{g.ar}</p>
          <b>{g.tr}</b>
          <span className="muted small">{g.kz}</span>
          <div className="fam-chips">
            {names.filter((r) => r.data.group === g.id).map((r) => (
              <span key={r.owner + r.key} className="fam-chip">
                {r.data.name}
                <button aria-label={`${r.data.name} есімін өшіру`} onClick={() => void fam.remove(r)}><X size={16} /></button>
              </span>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}

function ShopList({ me, rows, fam }: { me: string; rows: Row[]; fam: FamilyData }) {
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const list = rows.filter((r) => r.kind === 'shop').sort((a, b) => Number(a.data.done) - Number(b.data.done) || a.key.localeCompare(b.key))
  const bought = list.filter((r) => r.data.done)

  return (
    <>
      <form
        className="card col"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          sfx.coin()
          void fam.save(me, 'shop', newKey(), { name: name.trim(), qty: qty.trim(), done: false })
          setName('')
          setQty('')
        }}
      >
        <input className="input" placeholder="Не алу керек?" aria-label="Не алу керек?" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input" placeholder="Саны, мысалы 2 кг" aria-label="Саны" maxLength={20} value={qty} onChange={(e) => setQty(e.target.value)} />
        <button className="btn wide" disabled={!name.trim()}>Тізімге қосу</button>
      </form>
      {list.length === 0 && <p className="muted">Тізім бос.</p>}
      {list.map((r) => (
        <div key={r.owner + r.key} className={`card fam-ev${r.data.done ? ' done' : ''}`}>
          <button className="fam-check" aria-pressed={r.data.done} aria-label={`${r.data.name} алынды`} onClick={() => { sfx.click(); void fam.save(r.owner, 'shop', r.key, { ...r.data, done: !r.data.done }) }}>
            <Check size={20} />
          </button>
          <span className="fam-ev-text"><b>{r.data.name}</b><span className="muted small">{r.data.qty}</span></span>
          <button className="icon-btn" aria-label={`${r.data.name} өшіру`} onClick={() => void fam.remove(r)}><X size={18} /></button>
        </div>
      ))}
      {bought.length > 0 && <button className="btn ghost wide" onClick={() => bought.forEach((r) => void fam.remove(r))}>Алынғандарды өшіру</button>}
    </>
  )
}

function Birthdays({ me, rows, fam }: { me: string; rows: Row[]; fam: FamilyData }) {
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [sure, setSure] = useState('')
  const base = parse(today())
  const list = rows
    .filter((r) => r.kind === 'bday')
    .map((r) => {
      let left = 0
      while (left < 366 && !occurs(r.data.date, 'y', fmt(addD(base, left)))) left++
      return { r, left, next: fmt(addD(base, left)) }
    })
    .sort((a, b) => a.left - b.left)

  return (
    <>
      <form
        className="card col"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim() || !date) return
          sfx.coin()
          void fam.save(me, 'bday', newKey(), { name: name.trim(), date })
          setName('')
          setDate('')
        }}
      >
        <input className="input" placeholder="Кімнің?" aria-label="Кімнің?" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <label className="field">Туған күні<input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <button className="btn wide" disabled={!name.trim() || !date}>Қосу</button>
      </form>
      {list.length === 0 && <p className="muted">Туған күн әлі қосылмаған.</p>}
      {list.map(({ r, left, next }) => {
        const age = parse(next).getFullYear() - parse(r.data.date).getFullYear()
        const id = r.owner + r.key
        return (
          <div key={id} className="card fam-ev">
            <span className="fam-ev-text">
              <b>🎂 {r.data.name}</b>
              <span className="muted small">{[dayLabel(next), age > 0 ? `${age} жасқа толады` : '', left === 0 ? 'Бүгін!' : `${left} күн қалды`].filter(Boolean).join(' · ')}</span>
            </span>
            <button className="btn small ghost" onClick={() => (sure === id ? void fam.remove(r) : setSure(id))}>{sure === id ? 'Иә, өшіру' : 'Өшіру'}</button>
          </div>
        )
      })}
    </>
  )
}
