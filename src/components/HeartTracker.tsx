// Жүрек трекері: апталық мақсаттар жүрек бөліктерінде, күнделікті зікір тамырларда
import { useState, type KeyboardEvent } from 'react'
import { HeartDefs, HeartLabels } from './HeartSvg'
import { Check } from './Icon'
import { sfx } from '../lib/sound'
import { WD_SHORT, addD, dayLabel, fmt, parse, today, type FamilyData, type Member, type Row } from '../lib/family'

type Part = 'lv' | 'rv' | 'la' | 'ra' | 'ao' | 'pa'
type Goal = { t: string; goal: number; u: string }
type Items = Partial<Record<Part, Goal>>

const PRESETS: Record<'a' | 'b', Items> = {
  a: {
    lv: { t: 'Құран', goal: 10, u: 'пара' }, rv: { t: 'Аударма', goal: 300, u: 'бет' }, la: { t: 'Ораза', goal: 6, u: 'күн' },
    ra: { t: 'Рисале', goal: 90, u: 'бет' }, ao: { t: 'Тахаджуд', goal: 15, u: 'рет' },
  },
  b: {
    lv: { t: 'Құран', goal: 20, u: 'пара' }, rv: { t: 'Аударма', goal: 15, u: 'пара' }, la: { t: 'Ораза', goal: 8, u: 'күн' },
    ra: { t: 'Рисале', goal: 100, u: 'бет' }, ao: { t: 'Кітап', goal: 100, u: 'бет' }, pa: { t: 'Видео', goal: 6, u: 'дана' },
  },
}
const SLOTS: Record<Part, { x: number; y: number; r: number }> = {
  lv: { x: 322, y: 360, r: 44 }, rv: { x: 228, y: 330, r: 35 }, la: { x: 362, y: 232, r: 32 },
  ra: { x: 140, y: 268, r: 35 }, ao: { x: 290, y: 66, r: 35 }, pa: { x: 378, y: 142, r: 31 },
}
const ZIKR = [
  { k: 'latif', t: 'Я Латиф', n: 129, x: 260, y: 272 },
  { k: 'salawat', t: 'Салауат', n: 100, x: 292, y: 426 },
  { k: 'istighfar', t: 'Истиғфар', n: 100, x: 307, y: 220 },
  { k: 'yunus', t: 'Юнус дұғасы', n: 100, x: 194, y: 274 },
]
const DEF_CFG = { start: '2026-12-14', weeks: 4 }
const onKey = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  fn()
}

export function HeartTracker({ me, members, rows, fam }: { me: string; members: Member[]; rows: Row[]; fam: FamilyData }) {
  const [who, setWho] = useState(me)
  const [sel, setSel] = useState('lv')
  const [weekSel, setWeek] = useState<number | null>(null)
  const person = members.find((m) => m.id === who) ?? members[0]
  const get = (owner: string, kind: Row['kind'], key: string) => rows.find((r) => r.owner === owner && r.kind === kind && r.key === key)?.data

  // Мерзім отбасына ортақ: соңғы өзгертілгені алынады
  const cfg = rows.filter((r) => r.kind === 'cfg' && r.key === 'main').sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]?.data ?? DEF_CFG
  const start = parse(cfg.start)
  const weeks: number = cfg.weeks
  const nowWeek = Math.max(0, Math.min(weeks - 1, Math.floor(Math.round((parse(today()).getTime() - start.getTime()) / 864e5) / 7)))
  const week = Math.min(weekSel ?? nowWeek, weeks - 1)
  const days = Array.from({ length: 7 }, (_, i) => addD(start, week * 7 + i))

  const saved = get(person.id, 'goals', 'main') as { preset: 'a' | 'b'; items: Items } | undefined
  const preset = saved?.preset ?? (/шырайлым|shyra/i.test(person.name) ? 'b' : 'a')
  const items: Items = saved?.items ?? PRESETS[preset]
  const parts = Object.keys(items) as Part[]
  const logv = (p: Part, w: number): number => get(person.id, 'log', `${p}|${w}`)?.v ?? 0
  const total = (p: Part) => Array.from({ length: weeks }, (_, w) => logv(p, w)).reduce((a, b) => a + b, 0)
  const ratio = (p: Part) => Math.min(1, total(p) / items[p]!.goal)
  const level = parts.reduce((a, p) => a + ratio(p), 0) / parts.length
  const dayMarks = (ds: string): Record<string, boolean> => get(person.id, 'daily', ds) ?? {}
  const marks = dayMarks(today())

  const setLog = (p: Part, v: number) => void fam.save(person.id, 'log', `${p}|${week}`, { v: Math.max(0, Math.min(100000, Math.round((v || 0) * 10) / 10)) })
  const toggleDay = (ds: string, k: string) => {
    sfx.click()
    const o = dayMarks(ds)
    void fam.save(person.id, 'daily', ds, { ...o, [k]: !o[k] })
  }
  const setGoal = (p: Part, patch: Partial<Goal>) => void fam.save(person.id, 'goals', 'main', { preset, items: { ...items, [p]: { ...items[p]!, ...patch } } })

  const part = (sel in items ? sel : parts[0]) as Part
  const zikr = ZIKR.find((z) => z.k === sel)

  return (
    <>
      {members.length > 1 && (
        <div className="seg">
          {members.slice(0, 2).map((m) => (
            <button key={m.id} className={m.id === person.id ? 'on' : ''} onClick={() => setWho(m.id)}>{m.name}</button>
          ))}
        </div>
      )}
      <p className="muted small center" style={{ margin: 0 }}>
        {person.name}: жүрек {Math.round(level * 100)}% толды · {week + 1}-апта / {weeks}
      </p>

      <svg className="hz" viewBox="94 2 346 482" role="img" aria-label="Жүрек трекері">
        <HeartDefs level={level} done={marks} />
        {ZIKR.map((z) => (
          <g key={z.k} className={`bead${marks[z.k] ? ' done' : ''}${sel === z.k ? ' on' : ''}`} role="button" tabIndex={0} aria-label={`${z.t} ${z.n}`} onClick={() => setSel(z.k)} onKeyDown={onKey(() => setSel(z.k))}>
            <circle className="hit" cx={z.x} cy={z.y} r={22} />
            <circle className="bd" cx={z.x} cy={z.y} r={13} />
            <path className="ck" d={`M${z.x - 6},${z.y} l4,5 l8,-9`} />
          </g>
        ))}
        {parts.map((p) => {
          const s = SLOTS[p]
          const rr = s.r - 5
          const c = 2 * Math.PI * rr
          const f = ratio(p)
          return (
            <g key={p} className={`node${f >= 1 ? ' full' : ''}${sel === p ? ' on' : ''}`} role="button" tabIndex={0} aria-label={`${items[p]!.t}: ${total(p)} / ${items[p]!.goal}`} onClick={() => setSel(p)} onKeyDown={onKey(() => setSel(p))}>
              <circle className="hit" cx={s.x} cy={s.y} r={s.r + 4} />
              <circle className="bg" cx={s.x} cy={s.y} r={s.r} />
              <circle className="trk" cx={s.x} cy={s.y} r={rr} />
              {f > 0 && <circle className="rg" cx={s.x} cy={s.y} r={rr} strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${s.x} ${s.y})`} />}
              <text className="nm" x={s.x} y={s.y - 2}>{items[p]!.t}</text>
              <text className="ct" x={s.x} y={s.y + 14}>{total(p)} / {items[p]!.goal}</text>
            </g>
          )
        })}
        <HeartLabels />
      </svg>

      <div className="row">
        <button className="btn small ghost" disabled={week <= 0} onClick={() => setWeek(week - 1)} aria-label="Алдыңғы апта">‹</button>
        <span className="center small" style={{ flex: 1 }}>{week + 1}-апта · {dayLabel(fmt(days[0])).split(',')[0]} – {dayLabel(fmt(days[6])).split(',')[0]}</span>
        <button className="btn small ghost" disabled={week >= weeks - 1} onClick={() => setWeek(week + 1)} aria-label="Келесі апта">›</button>
      </div>

      {zikr ? (
        <div className="card col">
          <h3>{zikr.t} <span className="muted small">· {zikr.n} рет</span></h3>
          <div className="hz-dots">
            {days.map((d) => {
              const ds = fmt(d)
              return (
                <button key={ds} className={dayMarks(ds)[zikr.k] ? 'y' : ''} disabled={ds > today()} aria-pressed={!!dayMarks(ds)[zikr.k]} aria-label={dayLabel(ds)} onClick={() => toggleDay(ds, zikr.k)}>
                  {WD_SHORT[(d.getDay() + 6) % 7]}<br />{d.getDate()}
                </button>
              )
            })}
          </div>
          <button className={`btn wide${marks[zikr.k] ? ' yellow' : ''}`} onClick={() => toggleDay(today(), zikr.k)}>
            {marks[zikr.k] ? <><Check size={20} /> Бүгін орындалды</> : 'Бүгін орындадым'}
          </button>
        </div>
      ) : (
        <div className="card col">
          <h3>{items[part]!.t} <span className="muted small">· {total(part)} / {items[part]!.goal} {items[part]!.u}</span></h3>
          <span className="muted small">{week + 1}-аптада орындалғаны ({items[part]!.u})</span>
          <div className="row">
            <button className="btn small ghost" onClick={() => setLog(part, logv(part, week) - 1)} aria-label="Бірге азайту">−</button>
            <input key={`${person.id}${part}${week}${logv(part, week)}`} className="input center" type="number" inputMode="decimal" min={0} step="any" defaultValue={logv(part, week) || ''} placeholder="0" aria-label="Орындалғаны" onBlur={(e) => Number(e.target.value) !== logv(part, week) && setLog(part, Number(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
            <button className="btn small" onClick={() => setLog(part, logv(part, week) + 1)}>+1</button>
            {items[part]!.u === 'бет' && <button className="btn small" onClick={() => setLog(part, logv(part, week) + 10)}>+10</button>}
          </div>
        </div>
      )}

      <details className="card">
        <summary><b>Мақсаттар мен мерзім</b></summary>
        <div className="col" style={{ marginTop: 12 }}>
          <label className="field">Басталу күні
            <input className="input" type="date" value={cfg.start} onChange={(e) => e.target.value && void fam.save(me, 'cfg', 'main', { start: e.target.value, weeks })} />
          </label>
          <label className="field">Апта саны
            <input key={weeks} className="input" type="number" min={1} max={52} defaultValue={weeks} onBlur={(e) => { const n = Math.max(1, Math.min(52, Math.round(Number(e.target.value)) || weeks)); if (n !== weeks) void fam.save(me, 'cfg', 'main', { start: cfg.start, weeks: n }) }} />
          </label>
          {parts.map((p) => (
            <div key={`${person.id}${p}`} className="row">
              <input className="input" aria-label="Атауы" maxLength={14} defaultValue={items[p]!.t} onBlur={(e) => e.target.value.trim() && e.target.value !== items[p]!.t && setGoal(p, { t: e.target.value.trim() })} />
              <input className="input" style={{ width: 90 }} type="number" min={1} aria-label={`Мақсат (${items[p]!.u})`} defaultValue={items[p]!.goal} onBlur={(e) => { const n = Number(e.target.value); if (n > 0 && n !== items[p]!.goal) setGoal(p, { goal: n }) }} />
            </div>
          ))}
        </div>
      </details>
    </>
  )
}
