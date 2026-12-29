import type { RealtimeChannel, Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { dayKey, daysAgo, getState, setState, toast, type Friend } from './store'
import type { CatLook, DialogSession, Profile } from './types'
import type { WordState } from './srs'
import { t } from '../i18n/kk'
import {
  LAST_UID,
  flushOutbox,
  isNetError,
  loadSnapshot,
  pendingWords,
  queueRpc,
  queueWords,
  refreshPending,
  startSnapshotting,
  watchOnline,
  type Rpc,
} from './offline'

// ---------- Кіру / тіркелу ----------

export async function signUp(name: string, email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } })
  if (error) return translateAuthError(error.message)
  // Supabase-те «Confirm email» қосулы болса, сессия бірден ашылмайды
  if (!data.session) return t.checkEmail
  return null
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  return error ? translateAuthError(error.message) : null
}

export async function signOut() {
  try {
    localStorage.removeItem(LAST_UID)
  } catch {
    /* бос */
  }
  await supabase.auth.signOut()
}

function translateAuthError(msg: string) {
  if (/fetch|network/i.test(msg)) return t.errNetwork
  if (/invalid login/i.test(msg)) return t.errLogin
  if (/already registered|already exists/i.test(msg)) return t.errExists
  if (/password/i.test(msg)) return t.errPassword
  if (/email/i.test(msg)) return t.errEmail
  return msg
}

// ---------- Жүктеу ----------

export async function loadMe() {
  const uid = getState().session?.user.id
  if (!uid) return
  const [p, prog, act, words] = await Promise.all([
    supabase.from('profiles').select().eq('id', uid).single(),
    supabase.from('lesson_progress').select('lesson_id, stars').eq('user_id', uid),
    supabase.from('activity').select('day, xp').eq('user_id', uid).gte('day', daysAgo(400)),
    supabase.from('word_progress').select('word, stage, due_on, first_seen, last_seen, correct, wrong').eq('user_id', uid),
  ])
  // Интернет жоқ — телефондағы кэштен ашамыз
  if (p.error && isNetError(p.error)) {
    const snap = loadSnapshot(uid)
    setState({ online: false })
    if (snap) setState({ ...snap, words: { ...snap.words, ...pendingWords(uid) } })
    return
  }
  setState({
    profile: (p.data as Profile) ?? null,
    progress: Object.fromEntries((prog.data ?? []).map((r) => [r.lesson_id, r.stars])),
    days: Object.fromEntries((act.data ?? []).map((r) => [r.day, r.xp])),
    // stage -1 — өшірілген сөз (тест нәтижесін жойғанда), оны мүлде есептемейміз
    words: Object.fromEntries(
      [
        ...((words.data ?? []) as (WordState & { word: string })[]).map(({ word, ...st }) => [word, st] as const),
        // Әлі жіберілмеген (офлайнда үйренген) сөздер серверден жаңарақ
        ...Object.entries(pendingWords(uid)),
      ].filter(([, st]) => st.stage >= 0),
    ),
    // Кесте әлі жасалмаса (миграция орындалмаса) — қате емес, жай бос тізім
    wordsLoaded: !words.error,
  })
  if (words.error) console.warn('word_progress:', words.error.message)
  else await fixLegacyPlacement()
  await applyFreezes()
}

export async function loadFriends() {
  const uid = getState().session?.user.id
  if (!uid) return
  const { data } = await supabase
    .from('friendships')
    .select('id, status, requester, addressee, req:profiles!friendships_requester_fkey(*), adr:profiles!friendships_addressee_fkey(*)')
  if (!data) return // интернет жоқ — бұрынғы тізім қала береді
  const rows = (data ?? []) as unknown as {
    id: number
    status: 'pending' | 'accepted'
    requester: string
    req: Profile
    adr: Profile
  }[]

  const ids = rows.filter((r) => r.status === 'accepted').map((r) => (r.requester === uid ? r.adr.id : r.req.id))
  const [act, prog] = ids.length
    ? await Promise.all([
        supabase.from('activity').select('user_id, day, xp').in('user_id', ids).gte('day', daysAgo(400)),
        supabase.from('word_progress').select('user_id').in('user_id', ids),
      ])
    : [{ data: [] }, { data: [] }]

  const friends: Friend[] = rows.map((r) => {
    const profile = r.requester === uid ? r.adr : r.req
    const days: Record<string, number> = {}
    for (const a of (act.data ?? []) as { user_id: string; day: string; xp: number }[]) if (a.user_id === profile.id) days[a.day] = a.xp
    return {
      friendshipId: r.id,
      status: r.status,
      incoming: r.status === 'pending' && r.requester !== uid,
      profile,
      days,
      wordsLearned: ((prog.data ?? []) as { user_id: string }[]).filter((x) => x.user_id === profile.id).length,
    }
  })
  setState({ friends })
}

export async function loadInvites() {
  const uid = getState().session?.user.id
  if (!uid) return
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { data } = await supabase
    .from('dialog_sessions')
    .select()
    .eq('guest', uid)
    .eq('status', 'invited')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
  if (!data) return
  setState({ invites: (data ?? []) as DialogSession[] })
}

/** Аяқталмаған (кідіртілген) онлайн диалогтар — кейін жалғастыру үшін */
export async function loadActiveDialogs() {
  const uid = getState().session?.user.id
  if (!uid) return
  const since = new Date(Date.now() - 30 * 86400000).toISOString()
  const { data } = await supabase
    .from('dialog_sessions')
    .select()
    .or(`host.eq.${uid},guest.eq.${uid}`)
    .eq('status', 'active')
    .gte('updated_at', since)
    .order('updated_at', { ascending: false })
    .limit(10)
  if (!data) return
  setState({ activeDialogs: (data ?? []) as DialogSession[] })
}

// ---------- Realtime ----------

let channel: RealtimeChannel | null = null
let seq = 0 // арна аттары бірегей болуы керек (бір атпен қайта ашылған арна жабылып қалады)
let friendsTimer: ReturnType<typeof setTimeout> | undefined

const refreshFriendsSoon = () => {
  clearTimeout(friendsTimer)
  friendsTimer = setTimeout(() => void loadFriends(), 300)
}

export function startRealtime() {
  stopRealtime()
  const uid = getState().session?.user.id
  if (!uid) return
  channel = supabase
    .channel(`duo-${uid}-${++seq}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, refreshFriendsSoon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'activity' }, refreshFriendsSoon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dialog_sessions', filter: `guest=eq.${uid}` }, () => {
      void loadInvites()
      void loadActiveDialogs()
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dialog_sessions', filter: `host=eq.${uid}` }, () => void loadActiveDialogs())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'gifts', filter: `receiver=eq.${uid}` }, () => void loadGifts())
    .subscribe((status) => {
      // Байланыс үзілсе — біраздан соң қайта қосыламыз
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setTimeout(() => getState().session && startRealtime(), 5000)
    })

  // iPhone фонда тұрғанда байланыс үзіледі, сондықтан қосымшаға оралғанда және
  // әр 15 секунд сайын жаңартып тұрамыз
  if (!pollTimer) {
    pollTimer = setInterval(refreshAll, 15000)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', refreshAll)
  }
}

let pollTimer: ReturnType<typeof setInterval> | undefined

function refreshAll() {
  if (!getState().session || document.visibilityState === 'hidden') return
  void loadFriends()
  void loadInvites()
  void loadActiveDialogs()
  void loadGifts()
}

function onVisible() {
  if (document.visibilityState === 'visible') refreshAll()
}

export function stopRealtime() {
  if (channel) void supabase.removeChannel(channel)
  channel = null
}

function stopPolling() {
  clearInterval(pollTimer)
  pollTimer = undefined
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('focus', refreshAll)
}

// ---------- Профиль ----------

export async function saveProfile(patch: { name?: string; cat?: CatLook }) {
  const uid = getState().session?.user.id
  if (!uid) return
  if (!navigator.onLine) return toast(t.needOnline)
  const { data, error } = await supabase.from('profiles').update(patch).eq('id', uid).select().single()
  if (error) return toast(t.errNetwork)
  setState({ profile: data as Profile })
}

export async function completeLesson(lessonId: string, stars: number, xp: number, coins: number) {
  const day = dayKey()
  // Оптимистік жаңарту: интернет баяу болса да бірден көрінеді
  setState((s) => ({
    progress: { ...s.progress, [lessonId]: Math.max(stars, s.progress[lessonId] ?? 0) },
    days: { ...s.days, [day]: (s.days[day] ?? 0) + xp },
    profile: s.profile ? { ...s.profile, xp: s.profile.xp + xp, coins: s.profile.coins + coins } : s.profile,
  }))
  await callOrQueue({ fn: 'complete_lesson', args: { p_lesson: lessonId, p_stars: stars, p_xp: xp, p_coins: coins, p_day: day } })
}

export async function buyItem(id: string, price: number) {
  if (!navigator.onLine) return toast(t.needOnline)
  const { data, error } = await supabase.rpc('buy_item', { p_item: id, p_price: price })
  if (error) return toast(t.notEnough)
  setState({ profile: data as Profile })
  return true
}

/** Промокод: дұрыс болса тиын қосылады. Қайтарады: қосылған тиын саны немесе null */
export async function redeemPromo(code: string) {
  if (!navigator.onLine) {
    toast(t.needOnline)
    return null
  }
  const { data, error } = await supabase.rpc('redeem_promo', { p_code: code })
  if (error) {
    toast(t.errNetwork)
    return null
  }
  const res = String(data)
  if (res.startsWith('ok:')) {
    await loadMe()
    return Number(res.slice(3))
  }
  toast(res === 'used' ? t.promoUsed : res === 'limit' ? t.promoLimit : t.promoNotFound)
  return null
}

// ---------- Жетістіктер ----------

export async function loadAchievements() {
  const uid = getState().session?.user.id
  if (!uid) return
  const { data, error } = await supabase.from('achievements').select('id').eq('user_id', uid)
  if (error) return // кесте әлі жоқ немесе интернет жоқ
  setState({ achievements: (data as { id: string }[]).map((r) => r.id) })
}

/** Жетістікті алу: қайтарады — тиын (0 — бұрын алынған), null — қате */
export async function claimAchievement(id: string): Promise<number | null> {
  const { data, error } = await supabase.rpc('claim_achievement', { p_id: id })
  if (error) return null
  return Number(data)
}

// ---------- Тақырып тесттері ----------

export async function loadTopicTests() {
  const uid = getState().session?.user.id
  if (!uid) return
  const { data, error } = await supabase.from('topic_tests').select('topic, free, passed, started_at').eq('user_id', uid)
  if (error) return
  const rows = data as { topic: string; free: boolean; passed: boolean; started_at: string }[]
  const weekAgo = Date.now() - 7 * 86400000
  setState({
    topicTests: {
      passed: [...new Set(rows.filter((r) => r.passed).map((r) => r.topic))],
      freeLeft: !rows.some((r) => r.free && new Date(r.started_at).getTime() > weekAgo),
    },
  })
}

/** Тестті бастау: тегін немесе 30 тиын. Қайтарады: тест id немесе null */
export async function startTopicTest(topic: string): Promise<number | null> {
  if (!navigator.onLine) {
    toast(t.needOnline)
    return null
  }
  const { data, error } = await supabase.rpc('start_topic_test', { p_topic: topic })
  if (error) {
    toast(t.errNetwork)
    return null
  }
  if (Number(data) < 0) {
    toast(t.notEnough)
    return null
  }
  await Promise.all([loadMe(), loadTopicTests()])
  return Number(data)
}

export async function finishTopicTest(id: number, score: number, total: number) {
  const { data } = await supabase.rpc('finish_topic_test', { p_id: id, p_score: score, p_total: total })
  await loadTopicTests()
  return data === true
}

// ---------- Серияны сақтау («мұз») ----------

export async function buyFreeze() {
  if (!navigator.onLine) return toast(t.needOnline)
  const { data, error } = await supabase.rpc('buy_freeze')
  if (error) return toast(t.freezeCant)
  setState({ profile: data as Profile })
  return true
}

/** Кеше (немесе 2–3 күн) сабақ өтілмесе және мұз болса — серияны сақтаймыз */
async function applyFreezes() {
  const { profile, days } = getState()
  if (!profile?.freezes) return
  const frozen = new Set(profile.frozen ?? [])
  const active = (d: string) => (days[d] ?? 0) > 0 || frozen.has(d)
  const missed: string[] = []
  for (let n = 1; n <= 3; n++) {
    const d = daysAgo(n)
    if (active(d)) break
    missed.push(d)
  }
  // Үзіліс алдында серия болуы керек және мұз жетуі керек
  if (!missed.length || missed.length > profile.freezes || !active(daysAgo(missed.length + 1))) return
  const { data, error } = await supabase.rpc('use_freezes', { p_days: missed, p_today: dayKey() })
  if (error || !data) return
  const next = data as Profile
  const used = (profile.freezes ?? 0) - (next.freezes ?? 0)
  setState({ profile: next })
  if (used > 0) toast(t.freezeUsed(used))
}

// ---------- Сыйлықтар ----------

/** Досыңа кейіпкер сыйлау */
export async function giftChar(friendId: string, item: string) {
  if (!navigator.onLine) return toast(t.needOnline)
  const { data, error } = await supabase.rpc('gift_char', { p_friend: friendId, p_item: item })
  if (error) return toast(t.errNetwork)
  if (data !== 'ok') {
    const msg: Record<string, string> = { owned: t.giftOwned, no_coins: t.notEnough, not_friend: t.giftNotFriend }
    return toast(msg[data as string] ?? String(data))
  }
  await Promise.all([loadMe(), loadFriends()])
  return true
}

/** Маған келген, әлі көрілмеген сыйлықтар */
export async function loadGifts() {
  const uid = getState().session?.user.id
  if (!uid) return
  const { data } = await supabase.from('gifts').select('id, item, sender, seen, from:profiles!gifts_sender_fkey(name)').eq('receiver', uid).eq('seen', false)
  if (!data) return
  const gifts = (data as unknown as { id: number; item: string; from: { name: string } | null }[]).map((g) => ({
    id: g.id,
    item: g.item,
    from: g.from?.name ?? '',
  }))
  setState({ gifts })
  if (gifts.length) void loadMe()
}

export async function giftsSeen() {
  setState({ gifts: [] })
  await supabase.rpc('gifts_seen')
}

// ---------- Сөздер (аралықпен қайталау) ----------

export async function saveWords(updates: Record<string, WordState>) {
  const uid = getState().session?.user.id
  if (!uid) return
  setState((s) => ({ words: { ...s.words, ...updates } }))
  if (!navigator.onLine) return queueWords(uid, updates)
  const error = await upsertWords(uid, updates)
  if (error && isNetError(error)) queueWords(uid, updates)
  else if (error) toast(t.errNetwork)
}

async function upsertWords(uid: string, updates: Record<string, WordState>) {
  const rows = Object.entries(updates).map(([word, st]) => ({ user_id: uid, word, ...st }))
  const { error } = await supabase.from('word_progress').upsert(rows)
  return error
}

/** XP/сабақ RPC: интернет болмаса — кезекке, кейін жіберіледі (экрандағы сан бірден жаңарған) */
async function callOrQueue(rpc: Rpc) {
  const uid = getState().session?.user.id
  if (!uid) return
  if (!navigator.onLine) return queueRpc(uid, rpc)
  const { data, error } = await supabase.rpc(rpc.fn, rpc.args)
  if (error && isNetError(error)) queueRpc(uid, rpc)
  else if (error) toast(t.errNetwork)
  else setState({ profile: data as Profile })
}

let syncing = false
/** Кезектегі өзгерістерді жіберіп, деректерді серверден жаңарту */
export async function syncNow() {
  const uid = getState().session?.user.id
  if (!uid || syncing || !navigator.onLine) return
  syncing = true
  try {
    const ok = await flushOutbox(uid, {
      words: (w) => upsertWords(uid, w),
      rpc: async (r) => (await supabase.rpc(r.fn, r.args)).error,
    })
    if (ok) {
      setState({ online: true })
      await Promise.all([loadMe(), loadFriends(), loadInvites(), loadActiveDialogs()])
    }
  } finally {
    syncing = false
  }
}

/** Ескі деңгей тесті барлық сөзді бірден «білемін» деп жапқан еді — енді оларды тексерілмеген етеміз */
async function fixLegacyPlacement() {
  const { legacyPlaced, addDays } = await import('./srs')
  const legacy = legacyPlaced(getState().words)
  if (!legacy.length) return
  const today = dayKey()
  const updates: Record<string, WordState> = {}
  legacy.forEach(([tr, st], i) => (updates[tr] = { ...st, stage: 0, correct: 0, due_on: addDays(today, i % 21) }))
  await saveWords(updates)
}

/** Тест нәтижесін жою: тексерілмеген сөздер өшіріледі (тестті қайта тапсыруға болады) */
export async function resetPlacement() {
  const words = getState().words
  const updates: Record<string, WordState> = {}
  for (const [tr, st] of Object.entries(words)) if (st.stage === 0) updates[tr] = { ...st, stage: -1 }
  if (!Object.keys(updates).length) return 0
  await saveWords(updates)
  setState((s) => {
    const w = { ...s.words }
    for (const tr of Object.keys(updates)) delete w[tr]
    return { words: w }
  })
  return Object.keys(updates).length
}

/** Күнделікті жаттығу, әңгіме т.б. үшін XP */
export async function addXp(xp: number, coins: number) {
  const day = dayKey()
  setState((s) => ({
    days: { ...s.days, [day]: (s.days[day] ?? 0) + xp },
    profile: s.profile ? { ...s.profile, xp: s.profile.xp + xp, coins: s.profile.coins + coins } : s.profile,
  }))
  await callOrQueue({ fn: 'add_xp', args: { p_xp: xp, p_coins: coins, p_day: day } })
}

// ---------- Достар ----------

export async function addFriend(code: string) {
  const { data, error } = await supabase.rpc('add_friend', { p_code: code })
  if (error) return toast(t.errNetwork)
  const msg: Record<string, string> = {
    sent: t.friendSent,
    accepted: t.friendAccepted,
    already: t.friendAlready,
    not_found: t.friendNotFound,
    self: t.friendSelf,
  }
  toast(msg[data as string] ?? String(data))
  await loadFriends()
  return data as string
}

export async function acceptFriend(id: number) {
  await supabase.rpc('accept_friend', { p_id: id })
  await loadFriends()
}

export async function removeFriend(id: number) {
  await supabase.from('friendships').delete().eq('id', id)
  await loadFriends()
}

// ---------- Бірге диалог ----------

export async function inviteDialog(dialogId: string, friendId: string, hostRole: 'A' | 'B', turns: string) {
  const uid = getState().session?.user.id
  const { data, error } = await supabase
    .from('dialog_sessions')
    .insert({ dialog_id: dialogId, host: uid, guest: friendId, host_role: hostRole, turns })
    .select()
    .single()
  if (error) {
    toast(t.errNetwork)
    return null
  }
  return data as DialogSession
}

export async function respondDialog(id: string, accept: boolean) {
  await supabase.rpc('respond_dialog', { p_id: id, p_accept: accept })
  setState((s) => ({ invites: s.invites.filter((i) => i.id !== id) }))
}

export async function fetchDialog(id: string) {
  const { data } = await supabase.from('dialog_sessions').select().eq('id', id).single()
  return (data as DialogSession) ?? null
}

export async function dialogSay(id: string, step: number, answer: string, tries: number) {
  const { data, error } = await supabase.rpc('dialog_say', { p_id: id, p_step: step, p_answer: answer, p_tries: tries })
  if (error) toast(t.errNetwork)
  return (data as DialogSession) ?? null
}

export async function dialogQuit(id: string) {
  await supabase.rpc('dialog_quit', { p_id: id })
}

export function watchDialog(id: string, onChange: (s: DialogSession) => void) {
  const ch = supabase
    .channel(`dialog-${id}-${++seq}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'dialog_sessions', filter: `id=eq.${id}` }, (p) =>
      onChange(p.new as DialogSession),
    )
    .subscribe()
  // Realtime үзілсе де жұмыс істеуі үшін — қосымша сұрау
  const poll = setInterval(async () => {
    const s = await fetchDialog(id)
    if (s) onChange(s)
  }, 4000)
  return () => {
    clearInterval(poll)
    void supabase.removeChannel(ch)
  }
}

// ---------- Бастау ----------

let authStarted = false

export function initAuth() {
  if (authStarted) return
  authStarted = true
  startSnapshotting()
  watchOnline(() => {
    // Интернет қайта келді: сессияны жаңартып, кезекті жібереміз
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session && data.session.user.id === getState().session?.user.id) setState({ session: data.session })
      void syncNow()
    })
  })
  void supabase.auth.getSession().then(({ data, error }) => {
    if (!data.session && (error || !navigator.onLine)) {
      // Интернетсіз ашылды және токен ескірген: соңғы кірген адамның кэшімен жалғастырамыз
      let uid: string | null = null
      try {
        uid = localStorage.getItem(LAST_UID)
      } catch {
        /* бос */
      }
      if (uid && loadSnapshot(uid)) return handleSession({ user: { id: uid } } as unknown as Session)
    }
    return handleSession(data.session)
  })
  supabase.auth.onAuthStateChange((_e, session) => {
    if (session?.user.id !== getState().session?.user.id) void handleSession(session)
    else setState({ session })
  })
}

async function handleSession(session: Session | null) {
  setState({ session })
  if (!session) {
    stopRealtime()
    stopPolling()
    setState({ ready: true, profile: null, friends: [], invites: [], activeDialogs: [], progress: {}, days: {}, words: {}, gifts: [], achievements: null, newBadges: [], topicTests: null })
    return
  }
  refreshPending(session.user.id)
  // Телефонда сақталған дерек болса — бірден ашамыз, серверден жаңасы артынан келеді
  const cached = loadSnapshot(session.user.id)
  if (cached?.profile) setState({ ...cached, words: { ...cached.words, ...pendingWords(session.user.id) }, ready: true })
  if (navigator.onLine) {
    // Алдымен офлайнда жиналған өзгерістер, сосын жаңа деректер
    const uid = session.user.id
    await flushOutbox(uid, {
      words: (w) => upsertWords(uid, w),
      rpc: async (r) => (await supabase.rpc(r.fn, r.args)).error,
    })
  }
  await Promise.all([loadMe(), loadFriends(), loadInvites(), loadActiveDialogs(), loadGifts(), loadAchievements(), loadTopicTests()])
  startRealtime()
  setState({ ready: true })
}
