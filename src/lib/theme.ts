// Тақырып: 'auto' (20:00–06:00 түнгі, қалған уақытта күндізгі) | 'light' | 'dark'
export type Theme = 'auto' | 'light' | 'dark'
const KEY = 'duo-theme'

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

export const isNight = (d = new Date()) => d.getHours() >= 20 || d.getHours() < 6

export function applyTheme(t: Theme = getTheme()) {
  const dark = t === 'dark' || (t === 'auto' && isNight())
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1d080d' : '#faf6ef')
}

export function setTheme(t: Theme) {
  try {
    localStorage.setItem(KEY, t)
  } catch {
    /* бос */
  }
  applyTheme(t)
}
