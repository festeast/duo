import { useEffect, useState } from 'react'
import { BookOpen, CalendarDays, Ellipsis, Heart, House } from './components/Icon'
import { Header } from './components/Header'
import { InviteBanner } from './components/InviteBanner'
import { t } from './i18n/kk'
import { initAuth } from './lib/api'
import { sfx } from './lib/sound'
import { useStore } from './lib/store'
import { configured } from './lib/supabase'
import { Auth } from './screens/Auth'
import { DialogPlay } from './screens/DialogPlay'
import { Family, type FamilyView } from './screens/Family'
import { Profile } from './screens/Profile'
import { Result, type LessonResult } from './screens/Result'
import { Session } from './screens/Session'
import { Stories, StoryRead } from './screens/Stories'
import { Today } from './screens/Today'
import { Placement } from './screens/Placement'
import type { Plan } from './lib/srs'
import { Setup } from './screens/Setup'
import { GiftModal } from './components/GiftModal'
import { BadgeModal } from './components/Badges'
import { useAchievements } from './lib/achievements'
import { Shop } from './screens/Shop'
import { TopicTest } from './screens/TopicTest'
import { Together, type DialogStart } from './screens/Together'

type Tab = FamilyView | 'learn' | 'read' | 'together' | 'shop' | 'me'
type Screen =
  | { name: 'main'; tab: Tab }
  | { name: 'setup'; first?: boolean }
  | { name: 'session'; plan: Plan }
  | { name: 'story'; id: string }
  | { name: 'placement' }
  | { name: 'topictest'; topic: string }
  | { name: 'dialog'; start: DialogStart }
  | { name: 'result'; r: LessonResult; back: Tab }

// Төменгі мәзір: отбасы планнері негізгі, «Бірге» (түрік тілі) — ішкі бөлім
const NAV: [Tab, typeof CalendarDays, string, Tab[]][] = [
  ['calendar', CalendarDays, t.navCalendar, ['calendar']],
  ['heart', Heart, t.navHeart, ['heart']],
  ['home', House, t.navHome, ['home']],
  ['learn', BookOpen, t.appName, ['learn', 'read', 'together', 'shop']],
  ['more', Ellipsis, t.navMore, ['more', 'me']],
]
const BIRGE: [Tab, string][] = [
  ['learn', t.tabLearn],
  ['read', t.tabRead],
  ['together', t.tabTogether],
  ['shop', t.tabShop],
]
const isFamily = (tab: Tab): tab is FamilyView => tab === 'calendar' || tab === 'heart' || tab === 'home' || tab === 'more'

export default function App() {
  const ready = useStore((s) => s.ready)
  const session = useStore((s) => s.session)
  const profile = useStore((s) => s.profile)
  const toastMsg = useStore((s) => s.toast)
  useAchievements()
  const [screen, setScreen] = useState<Screen>({ name: 'main', tab: 'calendar' })

  useEffect(() => {
    if (configured) initAuth()
  }, [])

  const go = (s: Screen) => {
    setScreen(s)
    window.scrollTo(0, 0)
  }
  const main = (tab: Tab = 'learn') => go({ name: 'main', tab })

  let body
  if (!configured) {
    body = (
      <div className="screen center" style={{ justifyContent: 'center' }}>
        <h1 className="logo">{t.appName}</h1>
        <p className="error">{t.notConfigured}</p>
      </div>
    )
  } else if (!ready) {
    body = (
      <div className="screen center" style={{ justifyContent: 'center' }}>
        <h1 className="logo pulse">{t.appName}</h1>
      </div>
    )
  } else if (!session) {
    body = <Auth onSignedUp={() => setScreen({ name: 'main', tab: 'calendar' })} />
  } else if (!profile) {
    body = (
      <div className="screen center" style={{ justifyContent: 'center' }}>
        <p className="muted">{t.loading}</p>
      </div>
    )
  } else {
    switch (screen.name) {
      case 'setup':
        body = <Setup first={screen.first} onDone={() => main(screen.first ? 'together' : 'me')} />
        break
      case 'session':
        body = <Session plan={screen.plan} onExit={() => main()} onFinish={(r) => go({ name: 'result', r, back: 'learn' })} />
        break
      case 'topictest':
        body = <TopicTest topic={screen.topic} onDone={() => main('learn')} />
        break
      case 'placement':
        body = <Placement onDone={() => main('learn')} />
        break
      case 'story':
        body = <StoryRead id={screen.id} onBack={() => main('read')} />
        break
      case 'dialog':
        body = (
          <DialogPlay
            key={screen.start.kind === 'online' ? screen.start.sessionId : screen.start.dialogId}
            start={screen.start}
            onExit={() => main('together')}
            onFinish={(r) => go({ name: 'result', r, back: 'together' })}
          />
        )
        break
      case 'result':
        body = <Result r={screen.r} onDone={() => main(screen.back)} />
        break
      case 'main':
        body = (
          <>
            {BIRGE.some(([id]) => id === screen.tab) && (
              <>
                <Header onCat={() => main('me')} />
                <div className="sub-tabs">
                  {BIRGE.map(([id, label]) => (
                    <button key={id} className={screen.tab === id ? 'on' : ''} onClick={() => { sfx.click(); main(id) }}>
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
            {isFamily(screen.tab) && <Family view={screen.tab} go={main} />}
            {screen.tab === 'learn' && <Today onStart={(plan) => go({ name: 'session', plan })} onPlacement={() => go({ name: 'placement' })} onTopicTest={(topic) => go({ name: 'topictest', topic })} />}
            {screen.tab === 'read' && <Stories onOpen={(id) => go({ name: 'story', id })} />}
            {screen.tab === 'together' && <Together onDialog={(start) => go({ name: 'dialog', start })} />}
            {screen.tab === 'shop' && <Shop />}
            {screen.tab === 'me' && <Profile onEdit={() => go({ name: 'setup' })} onPlacement={() => go({ name: 'placement' })} />}
            <nav className="tabbar">
              {NAV.map(([id, Ico, label, group]) => {
                const on = group.includes(screen.tab)
                return (
                  <button
                    key={id}
                    className={on ? 'on' : ''}
                    onClick={() => {
                      sfx.click()
                      main(id)
                    }}
                  >
                    <Ico className="ico" size={26} strokeWidth={on ? 2.4 : 1.8} />
                    {label}
                  </button>
                )
              })}
            </nav>
          </>
        )
        break
    }
  }

  const inDialog = screen.name === 'dialog'

  return (
    <div className="app">
      {/* Сабақ/тест үстінде терезе шықпайды — тек басты экрандарда */}
      {session && profile && screen.name === 'main' && <GiftModal />}
      {session && profile && screen.name === 'main' && <BadgeModal />}
      {session && profile && !inDialog && <InviteBanner onJoin={(sessionId) => go({ name: 'dialog', start: { kind: 'online', sessionId } })} />}
      {body}
      {toastMsg && <div className="toast pop">{toastMsg}</div>}
    </div>
  )
}
