// Тоңазытқыштағы өнім — сатып алу тізімінің жазбасы: fridge бар болса тоңазытқышта, жоқ болса алу керек.
import { addD, fmt, parse, today, type FamilyData, type Row } from './family'

export type FoodData = {
  name: string
  qty: string
  done: boolean
  urgent?: boolean // шұғыл алу керек
  was?: boolean // тоңазытқыштан шыққан: алынса, қайта тоңазытқышқа түседі
  days?: number // әдетте неше күн сақталады
  fridge?: { slot?: number; x?: number; date: string }
}

export const inDays = (days?: number) => (days ? fmt(addD(parse(today()), days)) : '')
export const daysLeft = (date: string) => (date ? Math.round((parse(date).getTime() - parse(today()).getTime()) / 864e5) : Infinity)
export const stocked = (rows: Row[]) => rows.filter((r) => r.kind === 'shop' && r.data.fridge)
export const toBuy = (rows: Row[]) => rows.filter((r) => r.kind === 'shop' && !r.data.fridge)
export const urgentFood = (rows: Row[]) => rows.filter((r) => r.kind === 'shop' && r.data.urgent && !r.data.done)

/** «Алдым»: тоңазытқыш өнімі жаңа мерзіммен орнына қайтады, басқасы алынды деп белгіленеді */
export function bought(fam: FamilyData, row: Row) {
  const d = row.data as FoodData
  const next: FoodData = d.fridge || d.was
    ? { ...d, done: false, urgent: false, was: true, fridge: { ...d.fridge, date: inDays(d.days) } }
    : { ...d, done: true, urgent: false }
  void fam.save(row.owner, 'shop', row.key, next)
}
