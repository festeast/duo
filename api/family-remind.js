// Отбасы планнерінің таңғы еске салуы: Vercel Cron күнде 04:00 UTC (Қазақстанда 09:00) іске қосады.
// Бүгінгі орындалмаған істер мен бүгін/ертең болатын туған күндер бір хабарламамен келеді.
import { admin, initPush, sendTo, todayKz } from './_push.js'

const nextDay = (ds) => new Date(Date.parse(ds) + 864e5).toISOString().slice(0, 10)

export function occurs(date, repeat, ds) {
  if (!date || ds < date) return false
  if (!repeat) return ds === date
  if (repeat === 'd') return true
  const a = new Date(date)
  const b = new Date(ds)
  if (repeat === 'w') return a.getUTCDay() === b.getUTCDay()
  const last = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate()
  const day = Math.min(a.getUTCDate(), last)
  if (repeat === 'm') return b.getUTCDate() === day
  return a.getUTCMonth() === b.getUTCMonth() && b.getUTCDate() === day
}

/** Бір адамға арналған мәтін; еске салатын ештеңе болмаса — null */
export function digest(rows, name, today) {
  const events = rows
    .filter((r) => r.kind === 'event' && occurs(r.data.date, r.data.repeat, today) && !r.data.done?.[today])
    .filter((r) => !r.data.who || r.data.who === 'Бәріміз' || r.data.who === name)
    .sort((a, b) => Number(b.data.urgent) - Number(a.data.urgent) || (a.data.time || '99').localeCompare(b.data.time || '99'))
  const lines = events.slice(0, 3).map((r) => [r.data.urgent ? 'Шұғыл:' : '', r.data.time, r.data.title].filter(Boolean).join(' '))
  if (events.length > 3) lines.push(`тағы ${events.length - 3} іс`)
  const rush = rows.filter((r) => r.kind === 'shop' && r.data.urgent && !r.data.done).map((r) => r.data.name)
  if (rush.length) lines.push(`Шұғыл алу керек: ${rush.join(', ')}`)
  // Ертеңгі төлемдер алдын ала еске салынады
  const tmr = nextDay(today)
  for (const r of rows)
    if (r.kind === 'event' && r.data.sum && occurs(r.data.date, r.data.repeat, tmr) && !r.data.done?.[tmr]) lines.push(`Ертең төлем: ${r.data.title}`)
  for (const [ds, label] of [[today, 'Бүгін'], [tmr, 'Ертең']])
    for (const r of rows) if (r.kind === 'bday' && occurs(r.data.date, 'y', ds)) lines.push(`${label} ${r.data.name} туған күні`)
  return lines.length ? lines.join('\n') : null
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'unauthorized' })
  try {
    initPush()
    const db = admin()
    const today = todayKz()
    const { data: subs, error } = await db.from('push_subs').select('endpoint, user_id, p256dh, auth')
    if (error) throw error
    let sent = 0
    for (const uid of new Set(subs.map((s) => s.user_id))) {
      // Отбасы: екі жақ та бір-бірін таңдаған және дос болып қалған адамдар
      const [{ data: mine }, { data: theirs }, { data: me }] = await Promise.all([
        db.from('family_picks').select('member_id').eq('user_id', uid),
        db.from('family_picks').select('user_id').eq('member_id', uid),
        db.from('profiles').select('name').eq('id', uid).single(),
      ])
      const back = new Set((theirs ?? []).map((r) => r.user_id))
      const owners = [uid]
      for (const { member_id } of mine ?? []) {
        if (!back.has(member_id)) continue
        const { data: ok } = await db.rpc('is_friend', { a: uid, b: member_id })
        if (ok) owners.push(member_id)
      }
      const { data: rows, error: e2 } = await db.from('planner_items').select('kind, data').in('owner', owners).in('kind', ['event', 'bday', 'shop'])
      if (e2) throw e2
      const body = digest(rows ?? [], me?.name, today)
      if (!body) continue
      sent += await sendTo(db, subs.filter((s) => s.user_id === uid), { title: 'Бүгінгі жоспар', body, url: '/' })
    }
    res.json({ sent })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: String(e?.message ?? e) })
  }
}
