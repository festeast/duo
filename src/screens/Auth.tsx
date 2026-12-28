import { useState } from 'react'
import { t } from '../i18n/kk'
import { signIn, signUp } from '../lib/api'
import { sfx, unlockAudio } from '../lib/sound'

export function Auth({ onSignedUp }: { onSignedUp: () => void }) {
  const [mode, setMode] = useState<'in' | 'up'>('up')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    unlockAudio()
    setBusy(true)
    setError(null)
    const err = mode === 'up' ? await signUp(name.trim(), email.trim(), password) : await signIn(email.trim(), password)
    setBusy(false)
    if (err) {
      sfx.wrong()
      setError(err)
    } else {
      sfx.win()
      if (mode === 'up') onSignedUp()
    }
  }

  const valid = email.includes('@') && password.length >= 6 && (mode === 'in' || name.trim().length > 0)

  return (
    <div className="screen auth">
      <div className="hero">
        <img src="/icon-192.png?v=3" width={88} height={88} alt="" style={{ borderRadius: 22 }} />
        <h1 className="auth-name">{t.appName}</h1>
        <p className="muted">{t.tagline}</p>
      </div>

      <form className="col" onSubmit={submit}>
        {mode === 'up' && (
          <label className="field">
            <input aria-label={t.yourName} placeholder={t.yourName} className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
          </label>
        )}
        <label className="field">
            <input aria-label={t.email} placeholder={t.email} className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="off" />
        </label>
        <label className="field">
            <input aria-label={t.password} placeholder={t.password}
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn wide" disabled={!valid || busy}>
          {busy ? t.loading : mode === 'up' ? t.signUp : t.signIn}
        </button>
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setMode(mode === 'up' ? 'in' : 'up')
            setError(null)
          }}
        >
          {mode === 'up' ? t.haveAccount : t.noAccount}
        </button>
      </form>
    </div>
  )
}
