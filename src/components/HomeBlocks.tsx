// «Үй» бөлімі: үш үлкен блок — ас мәзірі, бюджет, мақсат. Басқанда іші ашылады.
import { Fragment, Suspense, lazy, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CalendarDays, Check, Grip, Refrigerator, Target, Utensils, Wallet, X } from './Icon'
import { sfx } from '../lib/sound'
import { toast } from '../lib/store'
import { MONTHS, addD, dayLabel, fmt, newKey, occurs, parse, today, toggleDone, type EventData, type FamilyData, type Row } from '../lib/family'
import { daysLeft, stocked } from '../lib/food'

// three.js тек тоңазытқыш ашылғанда жүктеледі
const Fridge = lazy(() => import('./Fridge'))

type Props = { me: string; rows: Row[]; fam: FamilyData }
type Block = 'menu' | 'budget' | 'bills' | 'goal' | 'fridge'
const NAMES: Record<Block, string> = { menu: 'Ас мәзірі', budget: 'Бюджет', bills: 'Төлемдер', goal: 'Мақсат', fridge: 'Тоңазытқыш' }
type Layout = { order: Block[]; hidden: Block[] }
const LAYOUT_KEY = 'duo-home-layout'

/** Блоктардың реті мен жасырылғандары — әр телефонда өзінікі */
function readLayout(): Layout {
  const all = Object.keys(NAMES) as Block[]
  try {
    const v = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '') as Layout
    const order = v.order.filter((b) => all.includes(b))
    return { order: [...order, ...all.filter((b) => !order.includes(b))], hidden: v.hidden.filter((b) => all.includes(b)) }
  } catch {
    return { order: all, hidden: [] }
  }
}

/** Төлемдер және олардың осы айдағы (болмаса келесі) күні */
function billsOf(rows: Row[]) {
  const first = `${today().slice(0, 7)}-01`
  return rows
    .filter((r) => r.kind === 'event' && r.data.sum)
    .map((row) => {
      const e = row.data as EventData
      let ds = e.date > first ? e.date : first
      for (let n = 0; n < 62 && !occurs(e.date, e.repeat, ds); n++) ds = fmt(addD(parse(ds), 1))
      return { row, e, ds, paid: !!e.done?.[ds], late: !e.done?.[ds] && ds < today() }
    })
    .sort((a, b) => Number(a.paid) - Number(b.paid) || a.ds.localeCompare(b.ds))
}

const money = (n: number) => `${Math.round(n).toLocaleString('ru-RU')} ₸`
const latest = (rows: Row[], kind: Row['kind'], key: string) =>
  rows.filter((r) => r.kind === kind && r.key === key).sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
const num = (form: HTMLFormElement, name: string) => Number((form.elements.namedItem(name) as HTMLInputElement).value.replace(/\s/g, '').replace(',', '.'))
const str = (form: HTMLFormElement, name: string) => (form.elements.namedItem(name) as HTMLInputElement).value.trim()
const Bar = ({ part, warm }: { part: number; warm?: boolean }) => (
  <div className={`home-bar${warm ? ' warm' : ''}`}>
    <i style={{ width: `${Math.max(0, Math.min(1, part)) * 100}%` }} />
  </div>
)
const onSubmit = (fn: (form: HTMLFormElement) => boolean) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  if (!fn(e.currentTarget)) return
  sfx.coin()
  e.currentTarget.reset()
}

function useData(rows: Row[]) {
  const month = today().slice(0, 7)
  const dish = (ds: string): string => latest(rows, 'menu', ds)?.data.dish ?? ''
  const limit: number = latest(rows, 'budget', month)?.data.limit ?? 0
  const expenses = rows.filter((r) => r.kind === 'expense' && r.data.date.startsWith(month)).sort((a, b) => b.key.localeCompare(a.key))
  const spent = expenses.reduce((a, r) => a + r.data.sum, 0)
  const goals = rows.filter((r) => r.kind === 'goal').sort((a, b) => a.key.localeCompare(b.key))
  return { month, dish, limit, expenses, spent, goals }
}

export function HomeBlocks({ me, rows, fam }: Props) {
  const [open, setOpen] = useState<Block | null>(null)
  const [edit, setEdit] = useState(false)
  const [layout, setLayout] = useState(readLayout)
  const changeLayout = (l: Layout) => {
    setLayout(l)
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(l))
    } catch {
      /* бос */
    }
  }
  const { month, dish, limit, spent, goals } = useData(rows)
  const tomorrow = fmt(addD(parse(today()), 1))
  const goal = goals[0]
  const monthName = MONTHS[Number(month.slice(5)) - 1]
  const go = (b: Block | null) => {
    sfx.click()
    setOpen(b)
  }

  if (open)
    return (
      <>
        <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => go(null)}>‹ Үй</button>
        {open === 'menu' && <Menu me={me} rows={rows} fam={fam} />}
        {open === 'budget' && <Budget me={me} rows={rows} fam={fam} />}
        {open === 'bills' && <Bills me={me} rows={rows} fam={fam} />}
        {open === 'goal' && <Goals me={me} rows={rows} fam={fam} />}
        {open === 'fridge' && (
          <Suspense fallback={<p className="muted">Тоңазытқыш ашылып жатыр…</p>}>
            <Fridge me={me} rows={rows} fam={fam} />
          </Suspense>
        )}
      </>
    )

  const due = billsOf(rows).filter((x) => !x.paid)
  const food = stocked(rows)
  const soon = food.filter((r) => daysLeft(r.data.fridge.date) <= 3)
  const blocks: Record<Block, ReactNode> = {
    fridge: (
      <button className="card home-block" onClick={() => go('fridge')}>
        <span className="home-head"><Refrigerator size={24} /> <b>Тоңазытқыш</b> <span className="muted small">{food.length ? `${food.length} өнім` : ''}</span></span>
        {soon.length ? (
          <span className="home-line"><span className="error">Тезірек жеу керек</span><b>{soon.slice(0, 2).map((r) => r.data.name).join(', ')}{soon.length > 2 ? ' …' : ''}</b></span>
        ) : (
          <span className="muted">{food.length ? 'Мерзімі жақын өнім жоқ' : 'Өнімдерді сал'}</span>
        )}
      </button>
    ),
    menu: (
      <button className="card home-block" onClick={() => go('menu')}>
        <span className="home-head"><Utensils size={24} /> <b>Ас мәзірі</b> <span className="muted small">Апта</span></span>
        <span className="home-line"><span className="muted">Бүгін</span><b>{dish(today()) || '—'}</b></span>
        <span className="home-line"><span className="muted">Ертең</span><b>{dish(tomorrow) || '—'}</b></span>
      </button>
    ),
    budget: (
      <button className="card home-block" onClick={() => go('budget')}>
        <span className="home-head warm"><Wallet size={24} /> <b>Бюджет</b> <span className="muted small">{monthName}</span></span>
        {limit ? (
          <>
            <b className="home-big">{limit >= spent ? `${money(limit - spent)} қалды` : `${money(spent - limit)} асып кетті`}</b>
            <Bar part={spent / limit} warm />
            <span className="muted small">{money(limit)} ішінен {money(spent)} жұмсалды</span>
          </>
        ) : (
          <span className="muted">Айлық соманы қой</span>
        )}
      </button>
    ),
    bills: (
      <button className="card home-block" onClick={() => go('bills')}>
        <span className="home-head"><CalendarDays size={24} /> <b>Төлемдер</b> <span className="muted small">{due.length ? `${due.length} төленбеген` : ''}</span></span>
        {due.slice(0, 2).map((x) => (
          <span key={x.row.owner + x.row.key} className="home-line">
            <span className={x.late ? 'error' : 'muted'}>{x.e.title} · {dayLabel(x.ds).split(',')[0]}</span>
            <b>{money(x.e.sum!)}</b>
          </span>
        ))}
        {!due.length && <span className="muted">Төленбеген төлем жоқ</span>}
      </button>
    ),
    goal: (
      <button className="card home-block" onClick={() => go('goal')}>
        <span className="home-head">
          <Target size={24} /> <b>{goal?.data.title ?? 'Мақсат'}</b>
          {goal && <b>{Math.round((goal.data.saved / goal.data.target) * 100)}%</b>}
        </span>
        {goal ? (
          <>
            <Bar part={goal.data.saved / goal.data.target} />
            <span className="muted small">{money(goal.data.saved)} / {money(goal.data.target)}{goals.length > 1 ? ` · тағы ${goals.length - 1} мақсат` : ''}</span>
          </>
        ) : (
          <span className="muted">Ортақ мақсат қос</span>
        )}
      </button>
    ),
  }
  const visible = layout.order.filter((b) => !layout.hidden.includes(b))

  return (
    <>
      <div className="row">
        <h1 style={{ flex: 1 }}>Үй</h1>
        <button className="link-btn" onClick={() => { sfx.click(); setEdit(!edit) }}>{edit ? 'Дайын' : 'Реттеу'}</button>
      </div>
      {edit ? (
        <Arrange layout={layout} onChange={changeLayout} />
      ) : (
        visible.map((b) => <Fragment key={b}>{blocks[b]}</Fragment>)
      )}
    </>
  )
}

function Arrange({ layout, onChange }: { layout: Layout; onChange: (l: Layout) => void }) {
  const [drag, setDrag] = useState<Block | null>(null)
  const latestLayout = useRef(layout)
  latestLayout.current = layout

  const moveTo = (b: Block, index: number) => {
    const { order, hidden } = latestLayout.current
    if (index < 0 || index >= order.length || order[index] === b) return
    const next = order.filter((x) => x !== b)
    next.splice(index, 0, b)
    latestLayout.current = { order: next, hidden }
    onChange(latestLayout.current)
  }
  const start = (b: Block) => {
    setDrag(b)
    const move = (e: PointerEvent) => {
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-block]')?.dataset.block as Block | undefined
      if (over) moveTo(b, latestLayout.current.order.indexOf(over))
    }
    const stop = () => {
      setDrag(null)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  return (
    <>
      <p className="muted small" style={{ margin: 0 }}>Сол жақтағы белгіден ұстап сүйре.</p>
      {layout.order.map((b, i) => {
        const hidden = layout.hidden.includes(b)
        return (
          <div key={b} data-block={b} className={`card row home-arrange${drag === b ? ' drag' : ''}${hidden ? ' off' : ''}`}>
            <button
              className="home-grip"
              aria-label={`${NAMES[b]}: орнын ауыстыру`}
              onPointerDown={() => start(b)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                e.preventDefault()
                moveTo(b, i + (e.key === 'ArrowUp' ? -1 : 1))
              }}
            >
              <Grip size={22} />
            </button>
            <b style={{ flex: 1 }}>{NAMES[b]}</b>
            <button className="btn small ghost" onClick={() => onChange({ ...layout, hidden: hidden ? layout.hidden.filter((x) => x !== b) : [...layout.hidden, b] })}>
              {hidden ? 'Көрсету' : 'Жасыру'}
            </button>
          </div>
        )
      })}
    </>
  )
}

function Bills({ me, rows, fam }: Props) {
  const bills = billsOf(rows)
  const [sure, setSure] = useState('')
  return (
    <>
      <h3>Қайталанатын төлемдер</h3>
      <p className="muted small" style={{ margin: 0 }}>Төленді деп белгілесең, бюджетке шығын болып қосылады.</p>
      {bills.map(({ row, e, ds, paid, late }) => {
        const id = row.owner + row.key
        return (
          <div key={id} className={`card fam-ev${paid ? ' done' : ''}`}>
            <button className="fam-check" aria-pressed={paid} aria-label={`${e.title} төленді`} onClick={() => { sfx.click(); toggleDone(fam, me, row, ds) }}>
              <Check size={18} />
            </button>
            <span className="fam-ev-text">
              <b>{e.title}</b>
              <span className={`small ${late ? 'error' : 'muted'}`}>{dayLabel(ds).split(',')[0]}{late ? ' · мерзімі өтті' : ''} · {money(e.sum!)}</span>
            </span>
            <button className="btn small ghost" onClick={() => (sure === id ? void fam.remove(row) : setSure(id))}>{sure === id ? 'Иә, өшіру' : 'Өшіру'}</button>
          </div>
        )
      })}
      <details className="card" open={bills.length === 0}>
        <summary><b>Жаңа төлем</b></summary>
        <form
          className="col"
          style={{ marginTop: 12 }}
          onSubmit={onSubmit((f) => {
            const title = str(f, 'title')
            const sum = num(f, 'sum')
            const date = str(f, 'date')
            const repeat = str(f, 'repeat') as EventData['repeat']
            if (!title || !(sum > 0) || !date) return false
            void fam.save(me, 'event', newKey(), { title, sum, date, repeat, time: '', who: 'Бәріміз', note: '', urgent: false, done: {} })
            return true
          })}
        >
          <input className="input" name="title" maxLength={40} placeholder="Мысалы: пәтерақы" aria-label="Төлем атауы" />
          <input className="input" name="sum" inputMode="numeric" placeholder="Сома, ₸" aria-label="Төлем сомасы" />
          <label className="field">Бірінші төлем күні<input className="input" type="date" name="date" defaultValue={today()} /></label>
          <select className="input" name="repeat" aria-label="Қайталану" defaultValue="m">
            <option value="m">Ай сайын</option>
            <option value="w">Апта сайын</option>
            <option value="y">Жыл сайын</option>
          </select>
          <button className="btn wide">Қосу</button>
        </form>
      </details>
    </>
  )
}

function Menu({ me, rows, fam }: Props) {
  const { dish } = useData(rows)
  return (
    <>
      <h3>Апталық ас мәзірі</h3>
      {Array.from({ length: 7 }, (_, n) => {
        const ds = fmt(addD(parse(today()), n))
        const value = dish(ds)
        return (
          <label key={ds} className="field">
            {dayLabel(ds)}
            <input
              key={value}
              className="input"
              maxLength={60}
              defaultValue={value}
              placeholder="Не пісіреміз?"
              onBlur={(e) => {
                const next = e.target.value.trim()
                if (next !== value) void fam.save(latest(rows, 'menu', ds)?.owner ?? me, 'menu', ds, { dish: next })
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
        )
      })}
      <form
        className="row"
        onSubmit={onSubmit((f) => {
          const name = str(f, 'item')
          if (!name) return false
          void fam.save(me, 'shop', newKey(), { name, qty: '', done: false })
          toast('Сатып алу тізіміне қосылды')
          return true
        })}
      >
        <input className="input" name="item" maxLength={60} placeholder="Керек өнім" aria-label="Керек өнім" />
        <button className="btn small">Тізімге</button>
      </form>
    </>
  )
}

function Budget({ me, rows, fam }: Props) {
  const { month, limit, expenses, spent } = useData(rows)
  return (
    <>
      <h3>{MONTHS[Number(month.slice(5)) - 1]}: {money(spent)} жұмсалды</h3>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const n = num(e.currentTarget, 'limit')
          if (!(n > 0)) return
          sfx.coin()
          void fam.save(latest(rows, 'budget', month)?.owner ?? me, 'budget', month, { limit: n })
        }}
      >
        <input key={limit} className="input" name="limit" inputMode="numeric" defaultValue={limit || ''} placeholder="Айлық сома, ₸" aria-label="Айлық сома" />
        <button className="btn small ghost">Сақтау</button>
      </form>
      <form
        className="card col"
        onSubmit={onSubmit((f) => {
          const title = str(f, 'title')
          const sum = num(f, 'sum')
          if (!title || !(sum > 0)) return false
          void fam.save(me, 'expense', newKey(), { title, sum, date: today() })
          return true
        })}
      >
        <input className="input" name="title" maxLength={40} placeholder="Неге жұмсалды?" aria-label="Шығын атауы" />
        <div className="row">
          <input className="input" name="sum" inputMode="numeric" placeholder="Сома, ₸" aria-label="Шығын сомасы" />
          <button className="btn small">Қосу</button>
        </div>
      </form>
      {expenses.map((r) => (
        <div key={r.owner + r.key} className="card fam-ev">
          <span className="fam-ev-text"><b>{r.data.title}</b><span className="muted small">{dayLabel(r.data.date)}</span></span>
          <b>{money(r.data.sum)}</b>
          <button className="icon-btn" aria-label={`${r.data.title} өшіру`} onClick={() => void fam.remove(r)}><X size={18} /></button>
        </div>
      ))}
    </>
  )
}

function Goals({ me, rows, fam }: Props) {
  const { goals } = useData(rows)
  const [sure, setSure] = useState('')
  return (
    <>
      <h3>Ортақ мақсаттар</h3>
      {goals.map((r) => {
        const id = r.owner + r.key
        return (
          <div key={id} className="card col">
            <span className="home-line"><b>{r.data.title}</b><b>{Math.round((r.data.saved / r.data.target) * 100)}%</b></span>
            <Bar part={r.data.saved / r.data.target} />
            <span className="muted small">{money(r.data.saved)} / {money(r.data.target)}</span>
            <form
              className="row"
              onSubmit={onSubmit((f) => {
                const n = num(f, 'add')
                if (!n) return false
                void fam.save(r.owner, 'goal', r.key, { ...r.data, saved: Math.max(0, r.data.saved + n) })
                return true
              })}
            >
              <input className="input" name="add" inputMode="numeric" placeholder="Жинадық, ₸" aria-label={`${r.data.title}: жиналған сома`} />
              <button className="btn small">Қосу</button>
            </form>
            <button className="link-btn" onClick={() => (sure === id ? void fam.remove(r) : setSure(id))}>{sure === id ? 'Иә, өшіру' : 'Өшіру'}</button>
          </div>
        )
      })}
      <details className="card" open={goals.length === 0}>
        <summary><b>Жаңа мақсат</b></summary>
        <form
          className="col"
          style={{ marginTop: 12 }}
          onSubmit={onSubmit((f) => {
            const title = str(f, 'title')
            const target = num(f, 'target')
            if (!title || !(target > 0)) return false
            void fam.save(me, 'goal', newKey(), { title, target, saved: 0 })
            return true
          })}
        >
          <input className="input" name="title" maxLength={40} placeholder="Мысалы: Умра сапары" aria-label="Мақсат атауы" />
          <input className="input" name="target" inputMode="numeric" placeholder="Қажет сома, ₸" aria-label="Қажет сома" />
          <button className="btn wide">Қосу</button>
        </form>
      </details>
    </>
  )
}
