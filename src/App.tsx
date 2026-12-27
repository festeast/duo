import { useEffect, useState } from 'react'
import { BookOpen, CalendarDays, HeartHandshake, House, ShoppingBag, User } from './components/Icon'
import { Header } from './components/Header'
import { InviteBanner } from './components/InviteBanner'
import { t } from './i18n/kk'
import { initAuth } from './lib/api'
import { sfx } from './lib/sound'
import { useStore } from './lib/store'
import { configured } from './lib/supabase'
import { Auth } from './screens/Auth'
import { DialogPlay } from './screens/DialogPlay'
import { Family } from './screens/Family'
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

type Tab = 'learn' | 'read' | 'together' | 'family' | 'shop' | 'me'
type Screen =
  | { name: 'main'; tab: Tab }
  | { name: 'setup'; first?: boolean }
  | { name: 'session'; plan: Plan }
  | { name: 'story'; id: string }
  | { name: 'placement' }
  | { name: 'topictest'; topic: string }
  | { name: 'dialog'; start: DialogStart }
  | { name: 'result'; r: LessonResult; back: Tab }

const TABS: [Tab, typeof CalendarDays, string][] = [
  ['learn', CalendarDays, t.tabLearn],
  ['read', BookOpen, t.tabRead],
  ['together', HeartHandshake, t.tabTogether],
  ['family', House, t.tabFamily],
  ['shop', ShoppingBag, t.tabShop],
  ['me', User, t.tabProfile],
]

export default function App() {
  const ready = useStore((s) => s.ready)
  const session = useStore((s) => s.session)
  const profile = useStore((s) => s.profile)
  const toastMsg = useStore((s) => s.toast)
  useAchievements()
  const [screen, setScreen] = useState<Screen>({ name: 'main', tab: 'learn' })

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
    body = <Auth onSignedUp={() => setScreen({ name: 'setup', first: true })} />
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
            <Header onCat={() => main('me')} />
            {screen.tab === 'learn' && <Today onStart={(plan) => go({ name: 'session', plan })} onPlacement={() => go({ name: 'placement' })} onTopicTest={(topic) => go({ name: 'topictest', topic })} />}
            {screen.tab === 'read' && <Stories onOpen={(id) => go({ name: 'story', id })} />}
            {screen.tab === 'together' && <Together onDialog={(start) => go({ name: 'dialog', start })} />}
            {screen.tab === 'family' && <Family />}
            {screen.tab === 'shop' && <Shop />}
            {screen.tab === 'me' && <Profile onEdit={() => go({ name: 'setup' })} onPlacement={() => go({ name: 'placement' })} />}
            <nav className="tabbar">
              {TABS.map(([id, Ico, label]) => (
                <button
                  key={id}
                  className={screen.tab === id ? 'on' : ''}
                  onClick={() => {
                    sfx.click()
                    main(id)
                  }}
                >
                  <Ico className="ico" size={26} strokeWidth={screen.tab === id ? 2.4 : 1.8} />
                  {label}
                </button>
              ))}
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
