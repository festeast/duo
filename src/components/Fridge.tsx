// «Үй» → Тоңазытқыш. 3D сахна src/fridge/scene.js ішінде.
import { useEffect, useRef, useState } from 'react'
import { Clock, X } from './Icon'
import { FOODS, createFridge, readPhoto, type FridgeScene } from '../fridge/scene'
import { newKey, type FamilyData, type Row } from '../lib/family'
import { bought, daysLeft, inDays, stocked, toBuy, type FoodData } from '../lib/food'
import { sfx } from '../lib/sound'
import '../fridge/fridge.css'

const idOf = (r: Row) => r.owner + r.key
const leftText = (date: string) => {
  const n = daysLeft(date)
  return n === Infinity ? 'мерзімі көрсетілмеген' : n < 0 ? 'мерзімі өтіп кетті' : n === 0 ? 'бүгін бітеді' : `${n} күн қалды`
}

export default function Fridge({ me, rows, fam }: { me: string; rows: Row[]; fam: FamilyData }) {
  const view = useRef<HTMLDivElement>(null)
  const float = useRef<HTMLDivElement>(null)
  const scene = useRef<FridgeScene | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [door, setDoor] = useState(true)
  const [msg, setMsg] = useState('')
  const [broken, setBroken] = useState(false)
  const added = useRef<string | null>(null) // жаңа салынған өнім бірден белгіленеді
  const inside = stocked(rows)
  const buy = toBuy(rows).filter((r) => !r.data.done)
  const current = inside.find((r) => idOf(r) === picked)
  // Сахнадан келетін оқиғалар ең соңғы деректі көруі керек
  const latest = useRef({ inside, fam })
  latest.current = { inside, fam }

  const say = (text: string) => {
    setMsg(text)
    window.setTimeout(() => setMsg((m) => (m === text ? '' : m)), 3500)
  }

  useEffect(() => {
    try {
      scene.current = createFridge(view.current!, float.current!, {
        select: setPicked,
        say,
        move: (id, slot, x) => {
          const { inside, fam } = latest.current
          const r = inside.find((r) => idOf(r) === id)
          if (r) void fam.save(r.owner, 'shop', r.key, { ...r.data, fridge: { ...r.data.fridge, slot, x } })
        },
      })
    } catch {
      setBroken(true)
    }
    return () => {
      scene.current?.destroy()
      scene.current = null
    }
  }, [])

  useEffect(() => {
    scene.current?.sync(inside.map((r) => ({ id: idOf(r), name: r.data.name, date: r.data.fridge.date, slot: r.data.fridge.slot, x: r.data.fridge.x })))
    scene.current?.setPhotos(Object.fromEntries(rows.filter((r) => r.kind === 'cfg' && r.key.startsWith('photo-')).map((r) => [r.key.slice(6), r.data.src])))
    if (added.current) {
      scene.current?.select(added.current)
      added.current = null
    }
  }, [rows]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Өнімді тоңазытқышқа салу (row берілсе — тізімдегі жазба қайтады) */
  const put = (name: string, row?: Row) => {
    const food = FOODS.find((f) => f.name === name)!
    const spot = scene.current?.spotFor(name)
    if (!spot) return say(`${food.place}: бос орын жоқ`)
    const data: FoodData = { name, qty: '', done: false, was: true, urgent: false, days: food.days, fridge: { slot: spot.slot, x: spot.x, date: inDays(food.days) } }
    sfx.coin()
    scene.current?.openDoor()
    setDoor(true)
    const owner = row?.owner ?? me
    const key = row?.key ?? newKey()
    added.current = owner + key
    void fam.save(owner, 'shop', key, data)
    say(`${name} қосылды: ${spot.place}`)
  }
  const finish = (r: Row) => {
    sfx.click()
    scene.current?.deselect()
    const { fridge: _, ...rest } = r.data as FoodData
    void fam.save(r.owner, 'shop', r.key, { ...rest, done: false, was: true })
  }
  const hurry = (r: Row) => {
    sfx.click()
    void fam.save(r.owner, 'shop', r.key, { ...r.data, urgent: !r.data.urgent })
  }
  const photo = async (name: string, file?: File) => {
    if (!file) return
    try {
      const src = await readPhoto(file)
      await fam.save(me, 'cfg', `photo-${name}`, { src })
      say(`${name}: суреті қойылды`)
    } catch {
      say('Бұл суретті ашу мүмкін болмады. PNG не JPG таңда')
    }
  }
  const photoRows = current ? rows.filter((r) => r.kind === 'cfg' && r.key === `photo-${current.data.name}`) : []

  return (
    <>
      <h3>Тоңазытқыш</h3>
      <p className="muted small fr-tight">{inside.length} өнім</p>
      {broken && <div className="card offline-note">Бұл телефонда 3D көрініс ашылмады.</div>}
      <div className="fr-view">
        <div ref={view} />
        <div ref={float} className="fr-float" hidden>
          <button className="fr-round rush" aria-label="Шұғыл алу керек" aria-pressed={!!current?.data.urgent} onClick={() => current && hurry(current)}><Clock size={20} /></button>
          <button className="fr-round gone" aria-label="Таусылды" onClick={() => current && finish(current)}><X size={20} /></button>
        </div>
      </div>
      <div className="fr-bar">
        <button className="btn small ghost" onClick={() => setDoor(scene.current?.toggleDoor() ?? door)}>{door ? 'Есікті жабу' : 'Есікті ашу'}</button>
        <button className="btn small ghost" aria-label="Алыстату" onClick={() => scene.current?.zoom(1.25)}>−</button>
        <button className="btn small ghost" aria-label="Жақындату" onClick={() => scene.current?.zoom(0.8)}>+</button>
        <button className="btn small ghost" onClick={() => scene.current?.home()}>Бастапқы</button>
      </div>
      <p className="muted small fr-tight" role="status">{msg || 'Бос жерден сүйресең айналады. Өнімді ұстап басқа сөреге апар.'}</p>

      {current && (
        <div className="card col">
          <b>{current.data.name}</b>
          <span className="muted small">{leftText(current.data.fridge.date)}</span>
          <label className="field">
            Мерзімі
            <input className="input" type="date" value={current.data.fridge.date} onChange={(e) => void fam.save(current.owner, 'shop', current.key, { ...current.data, fridge: { ...current.data.fridge, date: e.target.value } })} />
          </label>
          <label className="field">
            Өз суретің (PNG, JPG)
            <input type="file" accept="image/*" onChange={(e) => void photo(current.data.name, e.target.files?.[0])} />
          </label>
          {photoRows.length > 0 && <button className="btn small ghost" onClick={() => photoRows.forEach((r) => void fam.remove(r))}>Бастапқы түрі</button>}
        </div>
      )}

      <h3>Өнім қосу</h3>
      <div className="fr-chips">
        {FOODS.map((f) => <button key={f.name} className="btn small ghost" onClick={() => put(f.name)}>{f.name}</button>)}
      </div>

      <h3>Сатып алу керек</h3>
      {buy.length === 0 && <p className="muted fr-tight">Таусылған өнім осында түседі.</p>}
      {buy.map((r) => (
        <div key={idOf(r)} className="card fam-ev">
          <span className="fam-ev-text"><b>{r.data.name}</b></span>
          <button className="fr-round rush" aria-label={`${r.data.name}: шұғыл алу керек`} aria-pressed={!!r.data.urgent} onClick={() => hurry(r)}><Clock size={18} /></button>
          <button className="btn small ghost" aria-label={`${r.data.name} алдым`} onClick={() => (FOODS.some((f) => f.name === r.data.name) ? put(r.data.name, r) : bought(fam, r))}>Алдым</button>
        </div>
      ))}
    </>
  )
}
