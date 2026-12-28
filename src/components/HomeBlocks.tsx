// «Үй» бөлімі: үш үлкен блок — ас мәзірі, бюджет, мақсат. Басқанда іші ашылады.
import { useState, type FormEvent } from 'react'
import { Target, Utensils, Wallet, X } from './Icon'
import { sfx } from '../lib/sound'
import { toast } from '../lib/store'
import { MONTHS, addD, dayLabel, fmt, newKey, parse, today, type FamilyData, type Row } from '../lib/family'

type Props = { me: string; rows: Row[]; fam: FamilyData }
type Block = 'menu' | 'budget' | 'goal'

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
        {open === 'goal' && <Goals me={me} rows={rows} fam={fam} />}
      </>
    )

  return (
    <>
      <h1>Үй</h1>
      <button className="card home-block" onClick={() => go('menu')}>
        <span className="home-head"><Utensils size={24} /> <b>Ас мәзірі</b> <span className="muted small">Апта</span></span>
        <span className="home-line"><span className="muted">Бүгін</span><b>{dish(today()) || '—'}</b></span>
        <span className="home-line"><span className="muted">Ертең</span><b>{dish(tomorrow) || '—'}</b></span>
      </button>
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
