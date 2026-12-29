// Отбасы планнерінің деректері: planner_items кестесі + құрылғыдағы көшірме
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { toast } from './store'
import { t } from '../i18n/kk'

export type Kind = 'event' | 'shop' | 'bday' | 'name' | 'pray' | 'log' | 'daily' | 'goals' | 'cfg' | 'menu' | 'budget' | 'expense' | 'goal'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = { owner: string; kind: Kind; key: string; data: any; updated_at: string }
export type Pick = { user_id: string; member_id: string }
export type Status = 'loading' | 'ready' | 'offline' | 'nodb'

type Cache = { rows: Row[]; picks: Pick[] }
const same = (a: Row, b: { owner: string; kind: Kind; key: string }) => a.owner === b.owner && a.kind === b.kind && a.key === b.key

function readCache(uid: string): Cache {
  try {
    const c = JSON.parse(localStorage.getItem(`duo-family-${uid}`) ?? '') as Cache
    return { rows: c.rows ?? [], picks: c.picks ?? [] }
  } catch {
    return { rows: [], picks: [] }
  }
}

export function useFamily(uid: string) {
  const [cache, setCache] = useState<Cache>(() => readCache(uid))
  const [status, setStatus] = useState<Status>('loading')
  const seq = useRef(0)

  const load = useCallback(async () => {
    const n = ++seq.current
    const [items, picks] = await Promise.all([
      supabase.from('planner_items').select('owner,kind,key,data,updated_at').order('updated_at').limit(5000),
      supabase.from('family_picks').select('user_id,member_id'),
    ])
    if (n !== seq.current) return
    const err = items.error ?? picks.error
    if (err) {
      setStatus(err.code === 'PGRST205' || err.code === '42P01' ? 'nodb' : 'offline')
      return
    }
    const next = { rows: items.data as Row[], picks: picks.data as Pick[] }
    setCache(next)
    setStatus('ready')
    try {
      localStorage.setItem(`duo-family-${uid}`, JSON.stringify(next))
    } catch {
      /* бос */
    }
  }, [uid])

  useEffect(() => {
    void load()
    let timer: number | undefined
    const soon = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void load(), 300)
    }
    const ch = supabase
      .channel(`family-${uid}-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'planner_items' }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'family_picks' }, soon)
      .subscribe()
    document.addEventListener('visibilitychange', soon)
    window.addEventListener('online', soon)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', soon)
      window.removeEventListener('online', soon)
      void supabase.removeChannel(ch)
    }
  }, [uid, load])

  // Алдымен экранда өзгереді, сервер қабылдамаса — қайта жүктеледі
  const failed = useCallback((code?: string) => {
    // 23514 — базада жаңа бөлімдер әлі қосылмаған
    toast(code === '23514' ? t.fam.needSql : t.fam.saveFailed)
    void load()
  }, [load])

  const save = useCallback(
    async (owner: string, kind: Kind, key: string, data: unknown) => {
      seq.current++
      const row: Row = { owner, kind, key, data, updated_at: new Date().toISOString() }
      setCache((c) => ({ ...c, rows: [...c.rows.filter((r) => !same(r, row)), row] }))
      const { error } = await supabase.from('planner_items').upsert(row, { onConflict: 'owner,kind,key' })
      if (error) failed(error.code)
    },
    [failed],
  )

  const remove = useCallback(
    async (row: Row) => {
      seq.current++
      setCache((c) => ({ ...c, rows: c.rows.filter((r) => !same(r, row)) }))
      const { error } = await supabase.from('planner_items').delete().match({ owner: row.owner, kind: row.kind, key: row.key })
      if (error) failed()
    },
    [failed],
  )

  const pick = useCallback(
    async (member: string, on: boolean) => {
      const q = supabase.from('family_picks')
      const { error } = on ? await q.insert({ user_id: uid, member_id: member }) : await q.delete().match({ user_id: uid, member_id: member })
      if (error) failed()
      else void load()
    },
    [uid, failed, load],
  )

  return { rows: cache.rows, picks: cache.picks, status, save, remove, pick }
}

export type FamilyData = ReturnType<typeof useFamily>
export type Member = { id: string; name: string }

// ---------- Күндер ----------
const pad = (n: number) => String(n).padStart(2, '0')
export const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addD = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const today = () => fmt(new Date())
export const MONTHS = ['Қаңтар', 'Ақпан', 'Наурыз', 'Сәуір', 'Мамыр', 'Маусым', 'Шілде', 'Тамыз', 'Қыркүйек', 'Қазан', 'Қараша', 'Желтоқсан']
const WEEKDAYS = ['жексенбі', 'дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі']
export const WD_SHORT = ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сн', 'Жс']
export const dayLabel = (s: string) => {
  const d = parse(s)
  return `${d.getDate()} ${MONTHS[d.getMonth()].toLowerCase()}, ${WEEKDAYS[d.getDay()]}`
}
export const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export type Repeat = '' | 'd' | 'w' | 'm' | 'y'
export type EventData = {
  title: string
  date: string
  time: string
  who: string
  repeat: Repeat
  note: string
  urgent: boolean
  done: Record<string, boolean>
  sum?: number // қайталанатын төлем болса — сомасы
}

export function occurs(date: string, repeat: Repeat, ds: string) {
  if (ds < date) return false
  if (!repeat) return ds === date
  if (repeat === 'd') return true
  const a = parse(date)
  const b = parse(ds)
  if (repeat === 'w') return a.getDay() === b.getDay()
  const day = Math.min(a.getDate(), new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate())
  if (repeat === 'm') return b.getDate() === day
  return a.getMonth() === b.getMonth() && b.getDate() === day
}

/** «Орындалды» белгісі. Төлем болса — бюджетке шығын болып қосылады (белгіні алса — өшеді) */
export function toggleDone(fam: FamilyData, me: string, row: Row, ds: string) {
  const e = row.data as EventData
  const done = { ...e.done }
  const paid = !done[ds]
  if (paid) done[ds] = true
  else delete done[ds]
  void fam.save(row.owner, 'event', row.key, { ...e, done })
  if (!e.sum) return
  const key = `bill-${row.key}-${ds}`
  if (paid) void fam.save(me, 'expense', key, { title: e.title, sum: e.sum, date: today() })
  else fam.rows.filter((r) => r.kind === 'expense' && r.key === key).forEach((r) => void fam.remove(r))
}
