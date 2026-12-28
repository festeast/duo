import { Star } from '../components/Icon'
import { useEffect } from 'react'
import { Coin, PartyPopper } from '../components/Icon'
import { Cat } from '../components/Cat'
import { t } from '../i18n/kk'
import { sfx } from '../lib/sound'
import { levelOf, useStore } from '../lib/store'

export type LessonResult = {
  title: string
  stars: number
  xp: number
  coins: number
  accuracy: number
  levelUp: boolean
  summary?: string
}

export function Result({ r, onDone }: { r: LessonResult; onDone: () => void }) {
  const me = useStore((s) => s.profile)!
  const lvl = levelOf(me.xp)

  useEffect(() => {
    sfx.win()
    const id = setTimeout(() => sfx.coin(), 900)
    return () => clearTimeout(id)
  }, [])

  return (
    <div className="screen center result">
      <div className="confetti" aria-hidden>
        {Array.from({ length: 18 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.15}s`, ['--h' as string]: `${(i * 47) % 360}` }} />
        ))}
      </div>
      <h1 className="pop">{r.title}</h1>
      {r.summary && <p className="muted" style={{ margin: 0 }}>{r.summary}</p>}
      <div className="big-stars">
        {[1, 2, 3].map((n) => (
          <span key={n} className={n <= r.stars ? 'on pop' : ''} style={{ animationDelay: `${n * 0.15}s` }}>
            <Star size={46} fill="currentColor" />
          </span>
        ))}
      </div>
      <Cat look={me.cat} size={170} mood="happy" bounce />

      <div className="stat-row">
        <div className="stat">
          <span className="muted small">XP</span>
          <b className="xp-text">+{r.xp}</b>
        </div>
        <div className="stat">
          <span className="muted small ih">
            <Coin size={16} /> {t.coins}
          </span>
          <b className="coin-text">+{r.coins}</b>
        </div>
        <div className="stat">
          <span className="muted small">{t.accuracy}</span>
          <b className="ok-text">{r.accuracy}%</b>
        </div>
      </div>

      {r.levelUp && (
        <div className="card level-up pop">
          <h3 className="ih">
            <PartyPopper size={22} /> {t.levelUp}
          </h3>
          <span>
            {t.level} {lvl.level}: {lvl.name}
          </span>
        </div>
      )}

      <button className="btn wide" onClick={onDone}>
        {t.continue}
      </button>
    </div>
  )
}
