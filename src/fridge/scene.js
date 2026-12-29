// 3D тоңазытқыш: сахна, өнімдердің пішіні, физика, ұстап ауыстыру.
// three.js ауыр болғандықтан, бұл файл тек тоңазытқыш ашылғанда жүктеледі.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import MODELS from './models.json'

const DAY = 864e5

// Ақ фонды шетінен бастап мөлдір етіп, бос жиектерін қиып тастаймыз
function cutout(img) {
  const k = Math.min(1, 512 / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height)
  const { width: W, height: H } = c, data = g.getImageData(0, 0, W, H), a = data.data
  let clear = false
  for (let n = 3; n < a.length; n += 4) if (a[n] < 250) { clear = true; break }
  if (!clear) {
    const pale = n => a[n*4] > 232 && a[n*4+1] > 232 && a[n*4+2] > 232
    const seen = new Uint8Array(W * H), stack = []
    for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x)
    for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1)
    while (stack.length) {
      const n = stack.pop()
      if (seen[n] || !pale(n)) continue
      seen[n] = 1; a[n*4+3] = 0
      const x = n % W
      if (x > 0) stack.push(n - 1); if (x < W - 1) stack.push(n + 1); if (n >= W) stack.push(n - W); if (n < W * (H - 1)) stack.push(n + W)
    }
    g.putImageData(data, 0, 0)
  }
  let x0 = W, y0 = H, x1 = -1, y1 = -1
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[(y*W+x)*4+3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  if (x1 < 0) return null
  const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1
  out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return out
}
export function createFridge(container, floatEl, cb) {
const now = new Date(); now.setHours(0, 0, 0, 0)
const left = i => i.date ? Math.round((new Date(i.date + 'T00:00') - now) / DAY) : Infinity
const canvas = document.createElement('canvas')
canvas.setAttribute('aria-label', '3D тоңазытқыш. Өнім қосу және өшіру үшін төмендегі түймелерді қолдан.')
container.append(canvas)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
const scene = new THREE.Scene()
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture
scene.environmentIntensity = .7
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(-3, 8, 7); sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 8, bottom: -2 })
scene.add(sun)
const camera = new THREE.PerspectiveCamera(32, 1, .1, 100)
const controls = new OrbitControls(camera, canvas)
controls.enablePan = false; controls.minDistance = 4; controls.maxDistance = 22
controls.minAzimuthAngle = -1; controls.maxAzimuthAngle = 1; controls.minPolarAngle = .8; controls.maxPolarAngle = 1.75

let queued = false, dead = false
const draw = () => { if (queued || dead) return; queued = true; requestAnimationFrame(() => { queued = false; if (!dead) { renderer.render(scene, camera); float() } }) }
// Басылған өнімнің үстінде қалқып тұратын түймелер
function float() {
  if (!picked || held || (open < .7 && picked.slot !== 10)) { floatEl.hidden = true; return }
  const v = picked.obj.getWorldPosition(new THREE.Vector3()); v.y += picked.height * picked.obj.scale.y + .2
  v.project(camera)
  if (Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1 || v.z > 1) { floatEl.hidden = true; return }
  floatEl.hidden = false
  const w = canvas.clientWidth, h = canvas.clientHeight
  floatEl.style.left = Math.max(floatEl.offsetWidth / 2 + 4, Math.min(w - floatEl.offsetWidth / 2 - 4, (v.x + 1) / 2 * w)) + 'px'
  floatEl.style.top = Math.max(floatEl.offsetHeight + 4, (1 - v.y) / 2 * h - 8) + 'px'
}
controls.addEventListener('change', draw)

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .5, ...o })
const steel = mat(0xb6bcc1, { metalness: .85, roughness: .32 })
const white = mat(0xf3f6f8, { roughness: .35 })
const glass = mat(0xcfe8f2, { transparent: true, opacity: .32, roughness: .05, metalness: .1, depthWrite: false })
function mesh(geo, m, x = 0, y = 0, z = 0, parent = scene) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = !m.transparent; o.receiveShadow = true; parent.add(o); return o
}
const box = (w, h, d, m, x, y, z, parent, r = .03) => mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w/2.1, h/2.1, d/2.1)), m, x, y, z, parent)

// ---------- Тоңазытқыш ----------
for (const x of [-1.56, 1.56]) box(.14, 6.1, 1.7, steel, x, 3.05, 0)
box(3.26, .16, 1.7, steel, 0, 6.12, 0); box(3.26, .14, 1.7, steel, 0, .03, 0); box(3.26, .14, 1.66, steel, 0, 2.0, 0)
box(3, 6, .08, white, 0, 3.05, -.8)
for (const x of [-1.47, 1.47]) box(.04, 5.9, 1.55, white, x, 3.05, 0)
mesh(new THREE.BoxGeometry(.5, .06, .16), mat(0xfff6c8, { emissive: 0xfff0a0, emissiveIntensity: 1.2 }), 0, 6.0, -.3)
const glow = new THREE.PointLight(0xfff4d6, 2.5, 4); glow.position.set(0, 5.6, .2); scene.add(glow)
for (const y of [3.02, 3.98, 4.94]) { box(2.9, .045, 1.45, glass, 0, y, -.04); box(2.9, .07, .05, steel, 0, y, .69) }
box(2.82, .72, .05, mat(0xcfe8f2, { transparent: true, opacity: .1, roughness: .05, depthWrite: false }), 0, 2.46, .66); box(2.82, .06, .09, white, 0, 2.84, .66)   // көкөніс жәшігі
for (const y of [.12, .74, 1.36]) { box(2.86, .04, 1.4, white, 0, y, 0); box(2.86, .4, .05, glass, 0, y + .22, .72); box(.9, .06, .06, white, 0, y + .44, .74) }
const floor = mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: .18 }), 0, -.05, 0); floor.rotation.x = -Math.PI/2
box(3.0, .08, 1.3, mat(0xc89a6a, { roughness: .7 }), 0, 6.24, 0)                  // үстіңгі сөре

// Есіктер: оң жақ топсаға ілінген
function makeDoor(y0, h) {
  const g = new THREE.Group(); g.position.set(1.63, y0, .86); scene.add(g)
  box(3.26, h, .13, steel, -1.63, h/2, .03, g, .06)
  box(3.02, h - .24, .06, white, -1.63, h/2, -.06, g)
  box(.09, h * .55, .09, mat(0xf0f2f4, { metalness: .9, roughness: .2 }), -3.02, h/2, .18, g, .04)
  return g
}
const doorTop = makeDoor(2.06, 4.12), doorBot = makeDoor(-.03, 2.04)
for (const y of [.45, 1.6, 2.8]) { box(2.8, .06, .42, white, -1.63, y, -.3, doorTop); box(2.8, .34, .03, glass, -1.63, y + .2, -.5, doorTop) }

// Сөрелер: өнім қоюға болатын орындар. x — сөренің басы мен соңы
const S = (place, y, z, parent = scene, x0 = -1.35, x1 = 1.35) => ({ place, y, z, parent, x0, x1 })
const SLOTS = [
  S('Тоңазытқыш', 4.965, .25), S('Тоңазытқыш', 4.005, .25), S('Тоңазытқыш', 3.045, .25),
  S('Тоңазытқыш', 2.1, .2),
  S('Тоңазытқыш', .48, -.3, doorTop, -2.9, -.35), S('Тоңазытқыш', 1.63, -.3, doorTop, -2.9, -.35), S('Тоңазытқыш', 2.83, -.3, doorTop, -2.9, -.35),
  S('Мұздатқыш', 1.38, .25), S('Мұздатқыш', .76, .25), S('Мұздатқыш', .14, .25),
  S('Сөре', 6.28, .1),
]

// ---------- Өнімдер ----------
function label(text, bg, fg = '#fff', w = 256, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h)
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'
  let size = 70; do g.font = `800 ${size -= 2}px system-ui,sans-serif`; while (g.measureText(text).width > w * .42 && size > 20)
  // цилиндр айналасында екі рет жазылады, бір жағы әрқашан көрінеді
  g.fillText(text, w * .25, h/2); g.fillText(text, w * .75, h/2)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.offset.x = .25; t.wrapS = THREE.RepeatWrapping; return t
}
function flat(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 256, 128); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'
  let size = 64; do g.font = `800 ${size -= 2}px system-ui,sans-serif`; while (g.measureText(text).width > 232 && size > 18)
  g.fillText(text, 128, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
const cyl = (r1, r2, h, m, x, y, z, g, open) => mesh(new THREE.CylinderGeometry(r1, r2, h, 28, 1, open), m, x, y, z, g)
const ball = (r, m, x, y, z, g, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, 24, 18), m, x, y, z, g); o.scale.set(sx, sy, sz); return o }
const lathe = (pts, m, g) => mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 32), m, 0, 0, 0, g)
const wrap = (text, bg, r, h, y, g, fg) => cyl(r, r, h, mat(0xffffff, { map: label(text, bg, fg) }), 0, y, 0, g, true)

const bottle = (g, liquid, name, band) => {
  const m = mat(liquid, { roughness: .12, metalness: .05 })
  lathe([[0,0],[.15,0],[.17,.04],[.17,.42],[.155,.5],[.07,.6],[.065,.7],[0,.7]], m, g)
  wrap(name, band, .173, .18, .24, g)
  cyl(.075, .075, .07, mat(band), 0, .73, 0, g)
}
const jar = (g, fill, name) => {
  cyl(.19, .19, .38, mat(fill, { roughness: .1 }), 0, .19, 0, g); wrap(name, '#fffaf0', .193, .15, .19, g, '#6b3a22')
  cyl(.2, .2, .09, mat(0xc8423a), 0, .43, 0, g)
}
const sack = (g, color, name) => {
  box(.44, .5, .26, mat(color, { roughness: .85 }), 0, .25, 0, g, .09)
  box(.36, .1, .1, mat(color, { roughness: .85 }), 0, .53, 0, g)
  mesh(new THREE.PlaneGeometry(.34, .17), mat(0xffffff, { map: flat(name, '#ffffff', '#4a3520') }), 0, .29, .133, g)
}
const stem = (g, x, y, z, h = .09, c = 0x4a7a2c) => cyl(.012, .016, h, mat(c), x, y, z, g)
const tray = (g, color) => box(.56, .08, .4, mat(color), 0, .04, 0, g)

// Тегін (CC0) модельдер: KayKit (Kay Lousberg) және Kenney
const shapes = {}
const modelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, envMapIntensity: .25, toneMapped: false, color: 0xd8d8d8 })
const appleMat = modelMat.clone(); appleMat.color.set(0xd07070)
function model(g, name, size, x = 0, z = 0, turn = 0) {
  if (!shapes[name]) {
    const d = MODELS[name], geo = shapes[name] = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3))
  }
  const o = mesh(shapes[name], name === 'apple' ? appleMat : modelMat, x, 0, z, g); o.scale.setScalar(size); o.rotation.y = turn
  return o
}
const F = 'Тоңазытқыш', M = 'Мұздатқыш', P = 'Сөре'
// атауы: [топ, орны, шамамен күні, моделі]
const CATALOG = {
  'Сүт': ['door', F, 5, g => {
    box(.3, .52, .3, mat(0xf7fbff), 0, .26, 0, g, .02)
    for (const z of [.152, -.152]) { const p = mesh(new THREE.PlaneGeometry(.29, .2), mat(0xffffff, { map: flat('СҮТ', '#3d86cf', '#fff') }), 0, .2, z, g); if (z < 0) p.rotation.y = Math.PI }
    const roof = mesh(new THREE.CylinderGeometry(.001, .212, .16, 4), mat(0xe3eef8), 0, .6, 0, g); roof.rotation.y = Math.PI/4
    cyl(.05, .05, .05, mat(0x3d7fc4), .06, .62, .06, g) }],
  'Айран': ['door', F, 5, g => bottle(g, 0xf4f6ee, 'АЙРАН', '#3f9b5b')],
  'Шырын': ['door', F, 7, g => bottle(g, 0xf59b1f, 'ШЫРЫН', '#2f8a4a')],
  'Су': ['door', P, 0, g => bottle(g, 0x9fd4f2, 'СУ', '#1f78c1')],
  'Тосап': ['door', F, 120, g => jar(g, 0x8e1c36, 'ТОСАП')],
  'Қаймақ': ['door', F, 10, g => { cyl(.19, .15, .3, mat(0xfbf8ef), 0, .15, 0, g); wrap('ҚАЙМАҚ', '#e8f1fb', .177, .13, .17, g, '#1e5c99'); cyl(.2, .2, .04, mat(0x3d86cf), 0, .32, 0, g) }],
  'Жұмыртқа': ['door', F, 21, g => { box(.56, .1, .3, mat(0xb9b2a3, { roughness: .9 }), 0, .05, 0, g)
    for (const x of [-.18, 0, .18]) for (const z of [-.07, .07]) ball(.08, mat(0xeac9a0, { roughness: .6 }), x, .17, z, g, 1, 1.3, 1) }],
  'Ірімшік': ['shelf', F, 14, g => model(g, 'cheese', .5)],
  'Сары май': ['shelf', F, 30, g => { box(.46, .2, .26, mat(0xf8dc62, { roughness: .3, metalness: .15 }), 0, .1, 0, g)
    mesh(new THREE.PlaneGeometry(.34, .13), mat(0xffffff, { map: flat('САРЫ МАЙ', '#ffffff', '#8a6200') }), 0, .1, .133, g) }],
  'Қазы': ['shelf', F, 30, g => { const c = new THREE.CatmullRomCurve3([[-.3,.09,0],[-.1,.16,.06],[.12,.08,.04],[.3,.14,-.02]].map(p => new THREE.Vector3(...p)))
    mesh(new THREE.TubeGeometry(c, 40, .085, 16), mat(0x7d2b25, { roughness: .35 }), 0, 0, 0, g)
    for (const x of [-.3, .3]) ball(.087, mat(0x9c3b30), x, x < 0 ? .09 : .14, x < 0 ? 0 : -.02, g) }],
  'Ет': ['shelf', M, 90, g => { tray(g, 0x2f3437); model(g, 'steak', .46).position.y = .08 }],
  'Тауық': ['shelf', M, 90, g => { tray(g, 0xe8e8e4); const m = mat(0xe3a876, { roughness: .35 }); ball(.19, m, -.05, .2, 0, g, 1.15, .85, .95); ball(.08, m, .17, .17, .09, g, 1.5, 1, 1); ball(.04, white, .27, .17, .09, g) }],
  'Балық': ['shelf', M, 60, g => { const m = mat(0x8fb0c4, { metalness: .6, roughness: .3 }); ball(.2, m, -.04, .13, 0, g, 1.45, .6, .4)
    const t = mesh(new THREE.ConeGeometry(.11, .17, 4), m, .31, .13, 0, g); t.rotation.z = Math.PI/2; t.scale.z = .3
    ball(.025, mat(0x112233), -.24, .15, .065, g) }],
  'Алма': ['veg', F, 21, g => [[-.13,-.04],[.14,-.02],[.01,.12]].forEach(([x,z], i) => model(g, 'apple', .27, x, z, i))],
  'Қызанақ': ['veg', F, 7, g => [[-.12,-.03],[.12,-.03],[0,.11]].forEach(([x,z], i) => model(g, 'tomato', .26, x, z, i * 2))],
  'Қияр': ['veg', F, 7, g => [[-.06,.07],[.07,-.07]].forEach(([x,z]) => { const o = mesh(new THREE.CapsuleGeometry(.065, .36, 8, 18), mat(0x3f8a2f, { roughness: .35 }), x, .07, z, g); o.rotation.z = Math.PI/2; o.rotation.y = .25 })],
  'Сәбіз': ['veg', F, 30, g => [-.13, 0, .13].forEach((x, i) => model(g, 'carrot', .42, x, i === 1 ? .08 : 0, i))],
  'Банан': ['veg', P, 5, g => [-.09, 0, .09].forEach(z => model(g, 'banana', .46, 0, z))],
  'Пияз': ['veg', P, 30, g => model(g, 'onion', .36)],
  'Картоп': ['veg', P, 30, g => [[-.13,0],[.13,-.03],[.02,.11]].forEach(([x,z], i) => model(g, 'potato', .24, x, z, i * 2))],
  'Нан': ['shelf', P, 3, g => { ball(.22, mat(0xc47f34, { roughness: .75 }), 0, .14, 0, g, 1.3, .75, .9); for (const x of [-.11, .02, .15]) { const o = box(.04, .03, .2, mat(0xf2d29a), x, .29, 0, g); o.rotation.y = .5 } }],
  'Күріш': ['shelf', P, 0, g => sack(g, 0xc99a55, 'КҮРІШ')], 'Ұн': ['shelf', P, 0, g => sack(g, 0xe6dcc6, 'ҰН')],
  'Макарон': ['shelf', P, 0, g => sack(g, 0xe8a92e, 'МАКАРОН')], 'Қант': ['shelf', P, 0, g => sack(g, 0x6fa8d6, 'ҚАНТ')],
}
const PREF = { door: [4,5,6], veg: [3], shelf: [0,1,2] }
const slotsFor = (name, place) => place === M ? [7,8,9] : place === P ? [10] : PREF[CATALOG[name][0]]


let items = [], picked = null
const photos = {}
// Әр сөреде орын саны шектеулі
const spots = n => { const { x0, x1 } = SLOTS[n], r = []; for (let x = x0 + .28; x <= x1 - .2; x += .58) r.push(x); return r }
// Сөреде сан бойынша да, ені бойынша да орын болуы керек
const on = (n, self) => items.filter(i => i !== self && i.slot === n)
const room = (n, r, self) => { const list = on(n, self), { x0, x1 } = SLOTS[n]; return list.length < spots(n).length && list.reduce((a, i) => a + 2 * i.r, 2 * r) <= x1 - x0 }
function freeX(n, r) {
  const { x0, x1 } = SLOTS[n], list = on(n)
  for (let x = x0 + r; x <= x1 - r + .001; x += .04) if (list.every(i => Math.abs(i.x - x) >= i.r + r)) return x
  return (x0 + x1) / 2
}
function freeSpot(name, place, r) {
  const order = [...slotsFor(name, place), ...(place === F ? [0,1,2,4,5,6,3] : [])]
  const n = order.find(n => room(n, r))
  return n === undefined ? null : { slot: n, x: freeX(n, r) }
}
function settle(i) { const s = SLOTS[i.slot]; s.parent.add(i.obj); i.obj.position.set(i.x, s.y + i.y, s.z); i.obj.rotation.set(0, 0, i.tilt) }
// Сурет бар болса — сол, болмаса дайын 3D пішін
function dress(i) {
  if (i.body) i.body.removeFromParent()
  const body = i.body = new THREE.Group(), p = photos[i.name]
  if (p) {
    const k = Math.min(.46 / p.w, .6 / p.h), w = p.w * k, h = p.h * k
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: p.map, alphaTest: .4, toneMapped: false }))
    sprite.center.set(.5, 0); sprite.scale.set(w * 1.22, h * 1.22, 1); sprite.scale.divideScalar(1.22); body.add(sprite)
    i.height = h; i.r = Math.max(.13, Math.min(.29, w / 2))
  } else {
    CATALOG[i.name][3](body)
    const size = new THREE.Box3().setFromObject(body.clone()); i.height = size.max.y; i.r = Math.max(.13, Math.min(.29, (size.max.x - size.min.x) * 1.22 / 2))
  }
  i.obj.add(body)
}
// Әр өнімнің үстіндегі мерзім жазуы
function tag(i) {
  if (i.tag) { i.tag.removeFromParent(); i.tag.material.map.dispose(); i.tag.material.dispose(); i.tag = null }
  const n = left(i)
  if (n === Infinity) return
  const text = n < 0 ? 'өтіп кетті' : n === 0 ? 'бүгін' : n + ' күн'
  const c = document.createElement('canvas'); c.width = 256; c.height = 80
  const g = c.getContext('2d'); g.font = '800 46px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  const w = Math.min(252, g.measureText(text).width + 34)
  g.fillStyle = n <= 0 ? '#b3261e' : n <= 3 ? '#e8930c' : '#ffffff'; g.beginPath(); g.roundRect(128 - w/2, 6, w, 68, 34); g.fill()
  if (n > 3) { g.strokeStyle = '#8a9096'; g.lineWidth = 3; g.stroke() }
  g.fillStyle = n > 3 ? '#24211d' : n > 0 ? '#2b1800' : '#ffffff'; g.fillText(text, 128, 42)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  i.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, toneMapped: false, depthTest: false, transparent: true }))
  i.tag.scale.set(.48, .15, 1); i.tag.position.set(0, i.height + .09, .08)
  i.tag.renderOrder = 10
  i.obj.add(i.tag)
}
// Қатар тұрған жазулар бірін-бірі жаппас үшін кезекпен биіктетіледі; жабық есіктің артында көрсетілмейді
function layoutTags() {
  SLOTS.forEach((s, n) => items.filter(i => i.slot === n).sort((a, b) => a.x - b.x).forEach((i, k) => {
    if (!i.tag) return
    i.tag.position.y = i.height + .09 + (s.parent === doorTop && k % 2 ? .16 : 0)
    i.tag.visible = n === 10 || open > .7
  }))
}
const ring = mesh(new THREE.TorusGeometry(.27, .018, 8, 40), mat(0x2f9e7f, { emissive: 0x2f9e7f, emissiveIntensity: .8 })); ring.rotation.x = Math.PI/2; ring.visible = false
const guide = box(1, .03, .3, mat(0x2f9e7f, { emissive: 0x2f9e7f, emissiveIntensity: .7, transparent: true, opacity: .55 }), 0, 0, 0); guide.visible = false
function select(i) {
  picked = i
  if (i) { i.obj.parent.add(ring); ring.position.set(i.x, SLOTS[i.slot].y + .02, SLOTS[i.slot].z); ring.visible = true } else ring.visible = false
  layoutTags(); cb.select(i ? i.id : null); draw()
}
// ---------- Физика: салмақ, соғылу, шайқалу ----------
let running = false, last = 0, push = null // push — қолдағы өнім сөредегілерді ығыстырады
function wake() { if (!running && !dead) { running = true; last = performance.now(); requestAnimationFrame(step) } }
function step(t) {
  if (dead) return
  const dt = Math.max(0, Math.min(.033, (t - last) / 1000)); last = t
  let busy = false
  const loose = items.filter(i => i !== held?.item || !held.moved)
  for (const i of loose) {
    i.vy -= 9 * dt; i.y += i.vy * dt; i.x += i.vx * dt
    if (i.y <= 0) {
      if (i.vy < -1) { i.spin += (i.id % 2 ? 1 : -1) * -i.vy * .5; i.vy = -i.vy * .28 } else i.vy = 0
      i.y = 0; i.vx *= Math.pow(.02, dt)
    }
    // тік тұрғысы келетін серіппе
    i.spin += (-90 * i.tilt - 7 * i.spin) * dt; i.tilt = Math.max(-.35, Math.min(.35, i.tilt + i.spin * dt))
  }
  for (let pass = 0; pass < 6; pass++) {
    for (let a = 0; a < loose.length; a++) {
      const p = loose[a]
      if (push && push.slot === p.slot) {
        const d = p.x - push.x, over = p.r + push.r - Math.abs(d)
        if (over > 0) { const dir = Math.sign(d) || 1; p.x += dir * over; p.vx = dir * .5; p.spin -= dir * .25; busy = true }
      }
      for (let b = a + 1; b < loose.length; b++) {
        const q = loose[b]
        if (p.slot !== q.slot || Math.abs(p.y - q.y) > Math.min(p.height, q.height)) continue
        const d = q.x - p.x, over = p.r + q.r - Math.abs(d)
        if (over <= .002) continue
        const dir = Math.sign(d) || (p.id < q.id ? 1 : -1)
        p.x -= dir * over / 2; q.x += dir * over / 2
        const rel = (q.vx - p.vx) * dir
        if (rel < 0) { p.vx += dir * rel * .7; q.vx -= dir * rel * .7; p.spin += dir * rel * 1.5; q.spin -= dir * rel * 1.5 }
      }
    }
    // сөренің шеті — қабырға
    for (const i of loose) {
      const { x0, x1 } = SLOTS[i.slot]
      if (i.x < x0 + i.r) { i.x = x0 + i.r; i.vx = Math.abs(i.vx) * .3 }
      if (i.x > x1 - i.r) { i.x = x1 - i.r; i.vx = -Math.abs(i.vx) * .3 }
    }
  }
  for (const i of loose) {
    settle(i)
    if (i.y > .001 || Math.abs(i.vy) > .05 || Math.abs(i.vx) > .02 || Math.abs(i.tilt) > .004 || Math.abs(i.spin) > .03) busy = true
  }
  if (picked && ring.visible) ring.position.x = picked.x
  draw()
  if (busy) requestAnimationFrame(step); else running = false
}

// ---------- Ұстап ауыстыру ----------
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3()
const fingers = new Set()
let held = null, tap = null // бос жерді басу
const aim = e => { const r = canvas.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ptr, camera); return r }
const toScreen = (v, r) => { const p = v.clone().project(camera); return [(p.x + 1) / 2 * r.width + r.left, (1 - p.y) / 2 * r.height + r.top] }
function nearest(e, r) {
  let best = null
  SLOTS.forEach((s, n) => {
    s.parent.updateWorldMatrix(true, false)
    const a = toScreen(s.parent.localToWorld(new THREE.Vector3(s.x0, s.y + .2, s.z)), r)
    const b = toScreen(s.parent.localToWorld(new THREE.Vector3(s.x1, s.y + .2, s.z)), r)
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const k = Math.max(0, Math.min(1, ((e.clientX - a[0]) * dx + (e.clientY - a[1]) * dy) / (dx*dx + dy*dy || 1)))
    const dist = Math.hypot(e.clientX - a[0] - dx*k, e.clientY - a[1] - dy*k)
    if (!best || dist < best.dist) best = { slot: n, dist, x: Math.max(s.x0 + .2, Math.min(s.x1 - .2, s.x0 + (s.x1 - s.x0) * k)) }
  })
  return best
}
canvas.addEventListener('pointerdown', e => {
  fingers.add(e.pointerId)
  if (fingers.size > 1) { tap = null; if (held) { push = null; settle(held.item); held = null; guide.visible = false }; controls.enabled = true; draw(); return }
  aim(e)
  const h = ray.intersectObjects(items.map(i => i.obj), true)[0]
  // жабық есіктің артындағы өнім ұсталмайды
  const front = ray.intersectObjects([doorTop, doorBot], true)[0]
  if (!h || (front && front.distance < h.distance && !front.object.material.transparent)) { tap = { x: e.clientX, y: e.clientY }; return }
  let o = h.object; while (!o.userData.item) o = o.parent
  held = { item: o.userData.item, x: e.clientX, y: e.clientY, moved: false }
  controls.enabled = false
}, true)
canvas.addEventListener('pointermove', e => {
  if (!held) return
  if (!held.moved && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 8) return
  const o = held.item.obj
  if (!held.moved) {
    held.moved = true; canvas.setPointerCapture(e.pointerId); ring.visible = false
    scene.attach(o); o.rotation.set(0, 0, 0)
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), o.position)
  }
  const r = aim(e)
  if (ray.ray.intersectPlane(plane, hit)) o.position.copy(hit).y -= .2
  floatEl.hidden = true
  const n = nearest(e, r), s = SLOTS[n.slot]
  const fits = room(n.slot, held.item.r, held.item)
  held.target = fits ? { slot: n.slot, x: n.x } : { full: true }
  // өнім сөреге жақын болса, көршілері ығысады
  const near = o.position.y - s.parent.localToWorld(new THREE.Vector3(0, s.y, 0)).y
  push = fits && near < .45 ? { slot: n.slot, x: n.x, r: held.item.r } : null
  if (!fits) guide.visible = false
  else { s.parent.add(guide); guide.position.set(n.x, s.y + .02, s.z); guide.scale.x = held.item.r * 2; guide.visible = true }
  if (push) wake()
  draw()
})
function drop(e) {
  fingers.delete(e.pointerId)
  // бос жерді басса түймелер жабылады; айналдыру үшін сүйресе — қалады
  if (tap && e.type === 'pointerup' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) select(null)
  tap = null
  if (!held) { controls.enabled = true; return }
  const { item, moved, target } = held; held = null; guide.visible = false; controls.enabled = true
  push = null
  if (moved && target?.full) cb.say('Бұл сөреде бос орын жоқ')
  else if (moved && target) {
    const to = SLOTS[target.slot]
    // қай биіктікте жіберсең, сол жерден құлайды
    item.y = Math.max(0, Math.min(.7, item.obj.position.y - to.parent.localToWorld(new THREE.Vector3(0, to.y, 0)).y))
    item.slot = target.slot; item.x = target.x; item.place = to.place; item.vx = item.vy = 0
    cb.move(item.id, item.slot, item.x)
  }
  if (moved) { settle(item); wake() }
  select(item)
}
canvas.addEventListener('pointerup', drop)
canvas.addEventListener('pointercancel', drop)

// ---------- Есік, жақындату ----------
let open = 1, goal = 1
function doors() { doorTop.rotation.y = 1.72 * open; doorBot.rotation.y = 1.72 * open }
function swing() { open += (goal - open) * .16; if (Math.abs(goal - open) < .002) open = goal; doors(); layoutTags(); draw(); if (open !== goal) requestAnimationFrame(swing) }
const zoom = k => { const v = camera.position.clone().sub(controls.target); v.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, v.length() * k))); camera.position.copy(controls.target).add(v); controls.update() }
function home() {
  // бүкіл тоңазытқыш экранға сыятын қашықтық
  const t = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(3.55 / t, 2.5 / (t * camera.aspect))
  controls.target.set(.55, 3.3, .3); camera.position.set(.55 - dist * .14, 3.3 + dist * .08, .3 + dist * .98); controls.update(); draw()
}
let shown = false
const resize = new ResizeObserver(() => {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
  if (!shown) { shown = true; home() }
  draw()
})
resize.observe(canvas)
doors()

function spotFor(name) { const [, place] = CATALOG[name]; const s = freeSpot(name, place, .29); return s && { ...s, place } }
function addEntry(e, drop) {
  const obj = new THREE.Group(); obj.scale.setScalar(1.22)
  const i = { id: e.id, name: e.name, date: e.date, obj, y: drop ? .35 : 0, vx: 0, vy: 0, tilt: 0, spin: 0 }
  obj.userData.item = i; dress(i)
  const at = e.slot !== undefined && SLOTS[e.slot] ? { slot: e.slot, x: e.x } : freeSpot(e.name, CATALOG[e.name][1], i.r) ?? { slot: slotsFor(e.name, CATALOG[e.name][1])[0], x: 0 }
  Object.assign(i, at); i.place = SLOTS[i.slot].place; i.savedSlot = e.slot; i.savedX = e.x
  settle(i); tag(i); items.push(i)
}
let first = true
// Базадағы тізіммен сахнаны теңестіру
function sync(list) {
  const want = new Map(list.filter(e => CATALOG[e.name]).map(e => [e.id, e]))
  for (const i of items.filter(i => !want.has(i.id))) { if (held?.item === i) held = null; if (picked === i) select(null); i.obj.removeFromParent() }
  items = items.filter(i => want.has(i.id))
  for (const e of want.values()) {
    const i = items.find(i => i.id === e.id)
    if (!i) { addEntry(e, !first); continue }
    if (i.date !== e.date) { i.date = e.date; tag(i) }
    // Отбасының басқа мүшесі орнын ауыстырса
    if (e.slot !== undefined && SLOTS[e.slot] && (e.slot !== i.savedSlot || e.x !== i.savedX) && held?.item !== i) {
      i.slot = e.slot; i.x = e.x; i.place = SLOTS[e.slot].place; settle(i); if (picked === i) select(i)
    }
    i.savedSlot = e.slot; i.savedX = e.x
  }
  if (list.length) first = false
  layoutTags(); wake(); draw()
}
// Өз суретің: атауы бойынша
const loaded = {}
function setPhotos(map) {
  for (const name of Object.keys(loaded)) if (!map[name]) { delete loaded[name]; photos[name]?.map.dispose(); delete photos[name]; redress(name) }
  for (const [name, src] of Object.entries(map)) {
    if (loaded[name] === src) continue
    loaded[name] = src
    const img = new Image()
    img.onload = () => {
      if (dead || loaded[name] !== src) return
      const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true
      photos[name]?.map.dispose(); photos[name] = { map: t, w: img.width, h: img.height }; redress(name)
    }
    img.src = src
  }
}
function redress(name) { items.filter(i => i.name === name).forEach(i => { dress(i); tag(i) }); layoutTags(); draw() }

return {
  sync, setPhotos, spotFor,
  deselect: () => select(null),
  select: id => { const i = items.find(i => i.id === id); if (i) select(i) },
  zoom, home,
  toggleDoor() {
    items.filter(i => SLOTS[i.slot].parent === doorTop).forEach(i => { i.spin += items.indexOf(i) % 2 ? 2 : -2 })
    wake(); goal = goal ? 0 : 1; if (!goal) select(null); swing(); return !!goal
  },
  openDoor() { if (!goal) { goal = 1; swing() } },
  destroy() {
    dead = true; resize.disconnect(); controls.dispose()
    scene.traverse(o => { o.geometry?.dispose(); [o.material].flat().forEach(m => { m?.map?.dispose(); m?.dispose() }) })
    renderer.dispose(); renderer.forceContextLoss(); canvas.remove()
  },
}
}

export const FOODS = [{ name: 'Сүт', place: 'Тоңазытқыш', days: 5 }, { name: 'Айран', place: 'Тоңазытқыш', days: 5 }, { name: 'Шырын', place: 'Тоңазытқыш', days: 7 }, { name: 'Су', place: 'Сөре', days: 0 }, { name: 'Тосап', place: 'Тоңазытқыш', days: 120 }, { name: 'Қаймақ', place: 'Тоңазытқыш', days: 10 }, { name: 'Жұмыртқа', place: 'Тоңазытқыш', days: 21 }, { name: 'Ірімшік', place: 'Тоңазытқыш', days: 14 }, { name: 'Сары май', place: 'Тоңазытқыш', days: 30 }, { name: 'Қазы', place: 'Тоңазытқыш', days: 30 }, { name: 'Ет', place: 'Мұздатқыш', days: 90 }, { name: 'Тауық', place: 'Мұздатқыш', days: 90 }, { name: 'Балық', place: 'Мұздатқыш', days: 60 }, { name: 'Алма', place: 'Тоңазытқыш', days: 21 }, { name: 'Қызанақ', place: 'Тоңазытқыш', days: 7 }, { name: 'Қияр', place: 'Тоңазытқыш', days: 7 }, { name: 'Сәбіз', place: 'Тоңазытқыш', days: 30 }, { name: 'Банан', place: 'Сөре', days: 5 }, { name: 'Пияз', place: 'Сөре', days: 30 }, { name: 'Картоп', place: 'Сөре', days: 30 }, { name: 'Нан', place: 'Сөре', days: 3 }, { name: 'Күріш', place: 'Сөре', days: 0 }, { name: 'Ұн', place: 'Сөре', days: 0 }, { name: 'Макарон', place: 'Сөре', days: 0 }, { name: 'Қант', place: 'Сөре', days: 0 }]

/** Таңдалған суретті кішірейтіп, ақ фонын алып, PNG мәтіні ретінде қайтарады */
export function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const c = cutout(img)
      if (!c) return reject(new Error('empty'))
      const k = Math.min(1, 220 / Math.max(c.width, c.height)), s = document.createElement('canvas')
      s.width = Math.max(1, Math.round(c.width * k)); s.height = Math.max(1, Math.round(c.height * k))
      s.getContext('2d').drawImage(c, 0, 0, s.width, s.height)
      resolve(s.toDataURL('image/png'))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad')) }
    img.src = url
  })
}
