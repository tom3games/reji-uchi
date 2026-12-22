// レジ打ち 本体。データは data.js、音は sound.js
;(() => {
'use strict'
window.__jsUp = true
const $ = id => document.getElementById(id)
const DUR = 100
const RUSH_AT = 52
const DUP_CAP = 100, DUP_DIV = 4, DUP_FINE = 70
const qs = new URLSearchParams(location.search)

// ---------- 言語 ----------
let LANG = 'ja'
try { LANG = localStorage.getItem('ru_lang') || '' } catch (e) {}
if (qs.get('lang')) LANG = qs.get('lang')
if (!['ja', 'en', 'ko'].includes(LANG)) { const n = (navigator.language || 'ja').toLowerCase(); LANG = n.startsWith('ja') ? 'ja' : n.startsWith('ko') ? 'ko' : 'en' }
const L = t => (t && typeof t === 'object') ? (t[LANG] || t.ja) : t
const yen = n => (n < 0 ? '-' : '') + '¥' + Math.abs(n).toLocaleString('en-US')

// ---------- 乱数（種で再現できる） ----------
let seed = 1
function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const clamp01 = v => Math.max(0, Math.min(1, v))
const pick = a => a[Math.floor(rnd() * a.length)]
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

// ---------- 保存 ----------
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} } }

// ---------- 絵の読み込み ----------
const IMG = {}
const CUST_IMGS = [...new Set(CUST.flatMap(c => [c.k, c.angry, c.search].filter(Boolean)))]
const FIRST = ['bg', 'obachan', 'c_k', 'c_d', ...ITEMS.map(i => 'i_' + i.k)]
function loadImg(k) {
  return new Promise(res => { const im = new Image(); im.onload = () => { IMG[k] = im; res() }; im.onerror = () => res(); im.src = `img/${k}.webp?v=1` })
}
async function boot() {
  const list = [...new Set(FIRST)]; let done = 0
  const bar = $('loadBar')
  const kill = setTimeout(hideLoad, 12000)
  await Promise.all(list.map(k => loadImg(k).then(() => { done++; bar.style.width = (done / list.length * 100) + '%' })))
  clearTimeout(kill); hideLoad()
  // 残りの客は裏で
  for (const k of CUST_IMGS) if (!IMG[k]) loadImg(k)
}
function hideLoad() { $('load').classList.add('out'); setTimeout(() => { $('load').hidden = true }, 400) }

// ---------- 時計（検証で止められる） ----------
let CLK = 0, paused = false, lastNow = performance.now()
const timers = []
const later = (sec, fn) => timers.push({ at: CLK + sec, fn })
function advance(dt) {
  CLK += dt
  for (let i = 0; i < timers.length; i++) if (timers[i].at <= CLK) { const t = timers.splice(i, 1)[0]; i--; try { t.fn() } catch (e) { console.error(e) } }
  update(dt)
}

// ---------- 状態 ----------
const G = {
  st: 'title', ph: '', left: DUR, t0: 0, idx: 0, line: 2, cust: null, queue: [], D: {}, picked: [], drag: null,
  stats: null, lv: 0, tut: store.get('ru_tut', 0), seen: store.get('ru_seen', []), best: store.get('ru_best', null),
}
function newStats() { return { served: 0, ok: 0, missN: 0, missV: 0, wrong: 0, sales: 0, changeOk: 0, leaves: 0, caught: 0, pts: 0, combo: 0, maxCombo: 0, unfinished: 0, dup: 0, dupCaught: 0, dupGain: 0, luck: 0, angry: 0, expected: 0, start: 0, camMad: null, camLast: null } }
const sumD = D => DENOMS.reduce((s, d) => s + d * (D[d] || 0), 0)
const sumList = a => a.reduce((s, d) => s + d, 0)

// ---------- 画面の寸法 ----------
const cv = $('cv'), cx = cv.getContext('2d')
const LY = {}
function layout() {
  const W = window.innerWidth, H = window.innerHeight
  LY.W = W; LY.H = H
  const footH = $('reg').offsetHeight || 100
  LY.sceneH = Math.round(Math.min(H * 0.43, H - footH - 230))
  LY.cTop = LY.sceneH; LY.cBot = H - footH
  const cH = LY.cBot - LY.cTop
  document.documentElement.style.setProperty('--sceneH', LY.sceneH + 'px')
  LY.drTop = Math.round(Math.max(H * 0.27, H - 540))
  document.documentElement.style.setProperty('--drTop', LY.drTop + 'px')
  // カゴとスキャナー
  const bw = W * 0.4, bh = Math.min(cH * 0.36, bw * 0.55)
  const bBot = LY.cBot - Math.max(10, cH * 0.16)
  LY.bkL = { x: W * 0.01, y: bBot - bh, w: bw, h: bh }
  LY.bkR = { x: W - bw - W * 0.01, y: bBot - bh, w: bw, h: bh }
  const sw = W * 0.17, sh = Math.min(cH * 0.36, sw * 1.45)
  LY.sc = { x: W / 2 - sw / 2, y: bBot - bh * 0.9 - sh * 0.75, w: sw, h: sh }
  LY.hit = { x: W * 0.385, y: LY.cTop - 60, w: W * 0.23, h: cH + 60 }
  LY.isz = Math.min(W * 0.21, cH * 0.33, 100)
  place($('bkLb'), LY.bkL, true); place($('bkRb'), LY.bkR, true); place($('bkLf'), LY.bkL, false); place($('bkRf'), LY.bkR, false)
  const s = $('scanner'); Object.assign(s.style, { left: LY.sc.x + 'px', top: LY.sc.y + 'px', width: LY.sc.w + 'px', height: LY.sc.h + 'px' })
  const ca = $('carton'); ca.style.left = (W / 2) + 'px'; ca.style.top = (LY.cTop + 8) + 'px'
  if (G.cust) for (const it of G.cust.items) if (it.state !== 'drag' && it.state !== 'gone') posItem(it)
  placeTitleItems()
}
// カゴ: 後ろの壁（back）と手前の面（front）を別の層に。手前の面の上から商品がのぞく
const BK_BACK = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8e211b"/><stop offset="1" stop-color="#4a0e0b"/></linearGradient></defs><polygon points="5,0 95,0 100,34 0,34" fill="url(#gb)"/><rect x="5" y="0" width="90" height="4" rx="1.5" fill="#d8443a"/>' +
  Array.from({ length: 7 }, (_, i) => `<rect x="${12 + i * 11.5}" y="9" width="7" height="16" rx="2" fill="#3a0907" opacity=".6"/>`).join('') + '</svg>'
const BK_FRONT = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2463b"/><stop offset=".5" stop-color="#c22f27"/><stop offset="1" stop-color="#9c231d"/></linearGradient></defs><polygon points="0,30 100,30 95,100 5,100" fill="url(#gf)"/><rect x="0" y="30" width="100" height="7" rx="2" fill="#f0574b"/>' +
  [0, 1, 2].map(r => Array.from({ length: 8 }, (_, i) => `<rect x="${9 + i * 10.6 + r * 0.6}" y="${44 + r * 18}" width="6.2" height="11" rx="1.8" fill="#5c120e" opacity=".85"/>`).join('')).join('') +
  '<rect x="3" y="30" width="7" height="12" rx="2" fill="#a8261f"/><rect x="90" y="30" width="7" height="12" rx="2" fill="#a8261f"/></svg>'
function place(el, r, back) {
  if (!el.innerHTML) el.innerHTML = back ? BK_BACK : BK_FRONT
  // back はカゴの縁より上に少し出る（奥の縁）
  const top = r.y - r.h * 0.42, h = r.h * 1.42
  Object.assign(el.style, { left: r.x + 'px', top: top + 'px', width: r.w + 'px', height: h + 'px' })
}
function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cx.setTransform(dpr, 0, 0, dpr, 0, 0); layout(); return true }
  return false
}

// ---------- 背景・客を描く ----------
const darkCache = {}
function dark(k) {
  if (darkCache[k]) return darkCache[k]; const im = IMG[k]; if (!im) return null
  const c = document.createElement('canvas'); c.width = im.width / 4; c.height = im.height / 4; const x = c.getContext('2d')
  x.drawImage(im, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(8,12,14,.72)'; x.fillRect(0, 0, c.width, c.height)
  return (darkCache[k] = c)
}
function draw() {
  const { W, H, sceneH } = LY; if (!W) return
  cx.clearRect(0, 0, W, H)
  const bg = IMG.bg
  if (bg) {
    const s = Math.max(W / 1536, sceneH / 745), ox = (W - 1536 * s) / 2, oy = sceneH - 750 * s
    cx.drawImage(bg, 0, 0, 1536, 750, ox, oy, 1536 * s, 750 * s)
    if (oy > 0) { cx.fillStyle = '#0b0e0f'; cx.fillRect(0, 0, W, oy) }
  } else { cx.fillStyle = '#0b0e0f'; cx.fillRect(0, 0, W, sceneH) }
  const ch = sceneH * 1.04, cw = ch * 896 / 1344
  // 行列（次の客たち）
  const q = G.st === 'title' ? TITLE_Q : G.queue.slice(0, G.line)
  q.forEach((c, i) => {
    const d = dark(c.k || c); if (!d) return
    const sc = 0.5 - i * 0.06, h = ch * sc, w = h * 896 / 1344
    const x = W / 2 + (i % 2 ? -1 : 1) * W * (0.2 + i * 0.045) - w / 2, y = sceneH - h * 0.9 - sceneH * (0.13 + i * 0.03)
    cx.globalAlpha = 0.9; cx.drawImage(d, x, y, w, h); cx.globalAlpha = 1
  })
  // 今の客
  const c = G.cust
  if (c && IMG[c.img]) {
    const m = c.mood
    const shake = m >= 3 ? Math.sin(CLK * 47) * 3 : m >= 2 ? Math.sin(CLK * 9) * 2.2 : 0
    const bob = Math.sin(CLK * 1.6) * 1.5
    const x = W / 2 - cw / 2 + c.ax * W * 0.9 + shake, y = sceneH - ch * 0.9 + bob
    cx.globalAlpha = Math.max(0, 1 - Math.abs(c.ax) * 1.6)
    let hy = y + ch * 0.1
    if (c.def.neck && c.img === c.def.k) {
      // ろくろ首: 体を少し下げ、見張る時は首が伸びて頭が左右にゆれながらのぞきこむ
      const im = IMG[c.img], k = ch / 1344, e = c.neck, D = ch * 0.05, nh = 150 * k + e * ch * 0.1
      const by = y + D + 560 * k, sway = Math.sin(CLK * 3.2) * e * cw * 0.03

      cx.drawImage(im, 0, 560, im.width, 1344 - 560, x, by, cw, (1344 - 560) * k)
      cx.drawImage(im, 0, 410, im.width, 150, x + sway * 0.5, by - nh, cw, nh + 1)
      cx.drawImage(im, 0, 0, im.width, 410, x + sway, by - nh - 410 * k, cw, 410 * k)
      hy = by - nh - 410 * k + ch * 0.1
    } else cx.drawImage(IMG[c.img], x, y, cw, ch)
    cx.globalAlpha = 1
    c.headX = W / 2 + c.ax * W * 0.9; c.headY = hy; c.cw = cw
  }
  // カウンターの天板
  if (bg) {
    cx.drawImage(bg, 0, 748, 1536, 200, -W * 0.25, sceneH - 2, W * 1.5, H - sceneH + 2)
    const g = cx.createLinearGradient(0, sceneH, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)'); cx.fillStyle = g; cx.fillRect(0, sceneH, W, H - sceneH)
  }
  cx.fillStyle = 'rgba(255,255,255,.18)'; cx.fillRect(0, sceneH - 2, W, 2)
}
const TITLE_Q = ['c_k', 'obachan', 'c_d']

// ---------- タイトルの飾り（カウンターに商品） ----------
function placeTitleItems() {
  const box = $('titleItems'); if (G.st !== 'title' || !LY.W) { box.hidden = true; return }
  box.hidden = false
  const ks = ['onigiri', 'coffee', 'tea', 'melonpan', 'chips']
  if (!box.children.length) box.innerHTML = ks.map(k => `<img alt="" src="img/i_${k}.webp?v=1">`).join('')
  const s = Math.min(LY.W * 0.24, 112)
  ;[...box.children].forEach((im, i) => {
    const I = IMG['i_' + ks[i]], ar = I ? I.width / I.height : 1, h = s * (ar > 1 ? 0.75 : 1.05), w = h * ar
    Object.assign(im.style, { width: w + 'px', height: h + 'px', left: (LY.W * (0.11 + i * 0.195) - w / 2) + 'px', top: (LY.sceneH + (LY.H - LY.sceneH) * 0.3 + (i % 2) * 34 - h) + 'px', transform: `rotate(${(i - 2) * 4}deg)` })
  })
}

// ---------- 客 ----------
function makeQueue() {
  const humans = CUST.filter(c => !c.yokai)
  const q = shuffle(humans.slice()).concat(shuffle(humans.slice()))
  // 最初の客は性格がやさしめ
  const i0 = q.findIndex(c => c.p === 'kind' || c.p === 'plain'); if (i0 > 0) q.unshift(q.splice(i0, 1)[0])
  // 妖怪は3人目から。毎回ちがう3体が、3〜4人目・7〜8人目・10〜11人目あたりに
  const ys = shuffle(CUST.filter(c => c.yokai && c.p !== 'tanuki').slice())
  ;[2 + Math.floor(rnd() * 2), 6 + Math.floor(rnd() * 2), 9 + Math.floor(rnd() * 2)].forEach((at, i) => q.splice(at, 0, ys[i]))
  // たぬきは 5〜8人目のどこかに 75%
  if (rnd() < 0.75) q.splice(4 + Math.floor(rnd() * 4), 0, CUST.find(c => c.p === 'tanuki'))
  return q
}
function itemsFor(idx, rush) {
  const lv = idx < 2 ? 0 : idx < 5 ? 1 : 2
  let n = idx === 0 ? 2 : idx < 3 ? 3 : idx < 5 ? 3 + Math.floor(rnd() * 2) : 4 + Math.floor(rnd() * 3)
  // 終電の後に並ぶ人は、飲み物とおにぎりくらいをさっと買う
  if (rush) n = 2 + Math.floor(rnd() * 2)
  const pool = ITEMS.filter(i => i.lv <= lv)
  const out = []
  for (let i = 0; i < n; i++) out.push(pick(pool))
  return out
}
const ceilTo = (v, u) => Math.ceil(v / u) * u
let PAYADJ = 0
function payFor(total, def, idx) {
  PAYADJ = 0
  if (total <= 0) return 0
  let style = def.pay
  // 3人目からは、お釣りをきりよくしたくて端数を足して出す人が増える（怒りっぽい人はしない）
  if (idx >= 2 && ['next', 'mid', 'big'].includes(style) && def.p !== 'angry' && rnd() < 0.4) style = 'adjust'
  if (style === 'wet') style = 'next'
  if (idx < 2 && style !== 'exact' && style !== 'coins' && style !== 'leaf') style = 'next'
  if (idx < 5 && style === 'big') style = 'mid'
  if (style === 'leaf') return 10000
  if (style === 'exact') return rnd() < 0.7 ? total : ceilTo(total, 100)
  if (style === 'coins') return rnd() < 0.5 ? total : ceilTo(total, 100)
  if (style === 'big') return total < 10000 ? 10000 : ceilTo(total, 1000)
  if (style === 'mid') { const b = total < 2000 && rnd() < 0.5 ? 2000 : total < 5000 ? 5000 : 10000; return Math.max(b, ceilTo(total, 1000)) }
  if (style === 'adjust') {
    const base = ceilTo(total, 1000)
    const r = rnd(); let add = 0
    if (total % 50 && r < 0.45) add = total % 50
    else if (total % 100 && r < 0.75) add = total % 100
    else if (total % 10 && r < 0.92) add = total % 10
    if (base === total) add = 0
    PAYADJ = add; return base + add
  }
  // next: 次の千円
  return total % 1000 === 0 ? total : ceilTo(total, 1000)
}
// 客が出すお金の内訳。大きいお札から
function piecesOf(amount, style) {
  if (style === 'leaf') return ['leaf']
  const out = []; let r = amount
  for (const d of DENOMS) { if (style === 'mid' && d === 5000 && amount === 2000) continue; while (r >= d) { out.push(d); r -= d } }
  return out
}
function newCustomer() {
  if (!G.queue.length) G.queue = makeQueue()
  const def = G.queue.shift()
  const rush = G.line > 2
  const base = def.buy ? def.buy.map(k => ITEMS.find(i => i.k === k)) : itemsFor(G.idx, rush)
  const items = base.map((d, i) => ({ ...d, i, state: 'basket', scanned: false, x: 0, y: 0, w: 0, h: 0, el: null }))
  const eye = def.eye != null ? def.eye : PERSONA[def.p].eye
  // 序盤は待てる時間を長く（最初の3人は特に）。残り52秒（終電）に向けて1倍まで縮む
  const pat = Math.max(1 + clamp01((G.left - RUSH_AT) / (DUR - RUSH_AT)), [2.4, 2.0, 1.6][G.idx] || 1)
  const c = { def, rush, eye, pat, sus: 0, dupN: 0, dupV: 0, caught: false, neck: 0, lookUntil: 0, img: def.k, items, total: 0, n: 0, t0: CLK, mood: 0, extra: 0, said: 0, ax: 1, leaving: false, wrong: false, checked: false, pay: 0, pieces: [], due: 0 }
  G.cust = c; G.stats.camLast = { def, t: null }
  if (!G.seen.includes(def.k)) { G.seen.push(def.k); store.set('ru_seen', G.seen) }
  Snd.sfx('door')
  G.ph = 'arrive'
  buildItems(c)
  updateReg()
  later(0.45, () => { if (G.cust === c && G.ph === 'arrive') { G.ph = 'scan'; c.t0 = CLK; maybeTutScan(); if (def.hello) say(c, def.hello, false) } })
}

// ---------- 商品 ----------
const SLOTS = [[0.3, 0.2], [0.7, 0.24], [0.5, 0.06], [0.2, 0.02], [0.8, 0.04], [0.5, 0.34]]
function slotPos(r, k) {
  const s = SLOTS[k % SLOTS.length]
  return { cx: r.x + r.w * s[0], by: r.y + r.h * s[1] }
}
function buildItems(c) {
  const box = $('items'); box.innerHTML = ''
  c.items.forEach((it, k) => {
    const el = document.createElement('img'); el.className = 'it'; el.alt = L(it.n); el.draggable = false
    el.src = `img/i_${it.k}.webp?v=1`; el._it = it; it.el = el; it.slot = k
    box.appendChild(el); posItem(it)
  })
}
function itemSize(it) {
  const im = IMG['i_' + it.k], base = LY.isz * it.sz
  const ar = im ? im.width / im.height : 1
  return ar >= 1 ? { w: base, h: base / ar } : { w: base * ar, h: base }
}
function posItem(it, anim) {
  const s = itemSize(it); it.w = s.w; it.h = s.h; it.el.style.width = s.w + 'px'; it.el.style.height = s.h + 'px'
  const r = it.state === 'done' ? LY.bkR : LY.bkL
  const p = slotPos(r, it.slot)
  it.x = p.cx - s.w / 2; it.y = p.by - s.h
  it.el.style.zIndex = String(Math.round(p.by))
  it.el.classList.toggle('fly', !!anim)
  it.el.style.transform = `translate(${it.x}px,${it.y}px)`
}
function segHitsRect(x1, y1, x2, y2, r) {
  // 線分と四角の当たり（前のコマと今のコマを結んで判定。速いスワイプでも抜けない）
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1
  const p = [-dx, dx, -dy, dy], q = [x1 - r.x, r.x + r.w - x1, y1 - r.y, r.y + r.h - y1]
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false } else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t } else { if (t < t0) return false; if (t < t1) t1 = t } }
  }
  return true
}
function scanItem(it) {
  const c = G.cust; if (!c) return
  // 同じ商品を何回でも通せる。通すたびにピッと鳴って合計が増える（二度打ち）
  it.scanned = true; it.passes = (it.passes || 0) + 1; c.total += it.p; c.n++
  if (it.passes > 1) dupScan(c, it)
  Snd.sfx('scan')
  const s = $('scanner'); s.classList.add('hit'); setTimeout(() => s.classList.remove('hit'), 130)
  const pop = document.createElement('div'); pop.className = 'pop'; pop.textContent = '+' + yen(it.p)
  pop.style.left = (LY.sc.x + LY.sc.w / 2) + 'px'; pop.style.top = (LY.sc.y - 4) + 'px'; document.body.appendChild(pop); setTimeout(() => pop.remove(), 750)
  updateReg(); hideTut()
  if (G.tut < 1) { G.tut = 1; store.set('ru_tut', G.tut) }
}
// 二度打ちをした時の客の反応（見つかる前の手がかり）。しっかり者は1回目で「ん？」、ふつうの人は2回目で「あれ？」、間抜けな人は何も言わない
function dupScan(c, it) {
  c.dupN++; c.dupV += it.p; c.sus++
  const eye = c.eye
  if (eye >= 2 && c.sus === 1) { say(c, SAY.sus1, false); Snd.voice(c.def.v, 'irk') }
  else if (eye >= 2 && c.sus === 2) say(c, SAY.sus2, false)
  else if (eye === 1 && c.sus === 2) say(c, SAY.huh, false)
  if (eye >= 1 && c.sus >= (eye >= 2 ? 1 : 2)) c.lookUntil = CLK + 2.2
}
function toRight(it) {
  const c = G.cust; const was = it.state; it.state = 'done'
  if (was !== 'done') it.slot = c.items.filter(x => x.state === 'done').length - 1
  it.el.classList.remove('drag'); it.el.classList.add('done')
  posItem(it, true); Snd.sfx('drop')
}
function toLeft(it) { it.state = 'basket'; it.el.classList.remove('drag'); posItem(it, true); Snd.sfx('back') }
function onDown(e) {
  const el = e.target.closest && e.target.closest('.it'); if (!el || G.st !== 'play' || G.ph !== 'scan' || G.drag) return
  const it = el._it; if (!it || (it.state !== 'basket' && it.state !== 'done')) return
  e.preventDefault(); Snd.init()
  try { el.setPointerCapture(e.pointerId) } catch (er) {}
  it.from = it.state; it.state = 'drag'; el.classList.add('drag'); el.classList.remove('fly', 'done'); $('items').classList.add('up'); clearTimeout(G.upT)
  G.drag = { it, id: e.pointerId, ox: e.clientX - it.x, oy: e.clientY - it.y, px: e.clientX, py: e.clientY, hist: [{ x: e.clientX, y: e.clientY, t: performance.now() }], moved: 0, scans: 0, touch: false }
  el.style.zIndex = '999'
}
function onMove(e) {
  const d = G.drag; if (!d || e.pointerId !== d.id) return
  const it = d.it, nx = e.clientX - d.ox, ny = e.clientY - d.oy
  const ax = it.x + it.w / 2, ay = it.y + it.h / 2, bx = nx + it.w / 2, by = ny + it.h / 2
  // 指の線も見る（商品の真ん中か指のどちらかがスキャナーの帯を通れば1回スキャン）。帯から完全に出てからもう一度通れば、また1回
  const inR = (x, y) => x >= LY.hit.x && x <= LY.hit.x + LY.hit.w && y >= LY.hit.y && y <= LY.hit.y + LY.hit.h
  const touchNow = segHitsRect(ax, ay, bx, by, LY.hit) || segHitsRect(d.px, d.py, e.clientX, e.clientY, LY.hit)
  if (touchNow && !d.touch) { d.touch = true; d.scans++; scanItem(it) }
  if (!touchNow && !inR(bx, by) && !inR(e.clientX, e.clientY)) d.touch = false
  d.moved += Math.hypot(e.clientX - d.px, e.clientY - d.py); d.px = e.clientX; d.py = e.clientY
  it.x = nx; it.y = ny; it.el.style.transform = `translate(${nx}px,${ny}px) scale(1.08)`
  d.hist.push({ x: e.clientX, y: e.clientY, t: performance.now() }); if (d.hist.length > 8) d.hist.shift()
}
function onUp(e) {
  const d = G.drag; if (!d || e.pointerId !== d.id) return
  G.drag = null; const it = d.it; G.upT = setTimeout(() => $('items').classList.remove('up'), 260)
  if (G.ph !== 'scan') { toLeft(it); return }
  if (!d.scans) {
    // はじいた勢いで、指の先の線がスキャナーを通るならスキャン
    const h = d.hist, a = h[0], b = h[h.length - 1], dt = Math.max(16, b.t - a.t)
    const vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt
    if (Math.hypot(vx, vy) > 0.35 && segHitsRect(b.x, b.y, b.x + vx * 260, b.y + vy * 260, LY.hit)) scanItem(it)
  }
  if (it.passes) toRight(it); else toLeft(it)
}
function cancelDrag() { if (G.drag) { const it = G.drag.it; G.drag = null; if (it.passes) toRight(it); else toLeft(it) } }

// ---------- レジの表示 ----------
function updateReg() {
  const c = G.cust
  $('tot').textContent = yen(c ? c.total : 0)
  $('cnt').textContent = c ? `${c.n} ${L(UI.items) || 'items'}`.trim() : ''
  const s = G.stats
  if (s) {
    $('sServed').lastChild.textContent = s.served
    $('sSales').lastChild.textContent = yen(s.sales)
    $('combo').lastChild.textContent = s.combo
  }
}
function updateClock() {
  const l = Math.max(0, Math.ceil(G.left)), el = $('clk')
  el.textContent = `${String(Math.floor(l / 60)).padStart(2, '0')}:${String(l % 60).padStart(2, '0')}`
  el.classList.toggle('low', l <= 10)
}

// ---------- 会計 ----------
function checkout() {
  const c = G.cust; if (G.st !== 'play' || G.ph !== 'scan' || !c) return
  cancelDrag()
  const b = $('bPay'); b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 120)
  Snd.sfx('pay')
  G.ph = 'pay'
  c.missN = c.items.filter(i => !i.scanned).length; c.missV = c.items.filter(i => !i.scanned).reduce((s, i) => s + i.p, 0)
  if (c.total <= 0) { // 1つも通さずに会計: お金は動かず帰る
    say(c, T('え？', 'Huh?', '네?'), false); Snd.voice(c.def.v, 'irk')
    later(1.0, () => finish(c, 0, true))
    return
  }
  c.dupN = c.items.reduce((n, i) => n + Math.max(0, (i.passes || 0) - 1), 0)
  c.dupV = c.items.reduce((n, i) => n + Math.max(0, (i.passes || 0) - 1) * i.p, 0)
  // 二度打ちがあれば、客ごとに気づくかを決める（しっかり者はまず気づく・間抜けはまず気づかない）
  if (c.dupN > 0) c.caught = rng() < catchChance(c)
  if (c.caught) {
    // 文句を言われ、レシートを見直す時間を取られ、二重の分は返金。機嫌も悪くなる
    const t = CATCH[c.def.p] || CATCH.plain
    say(c, t, true); G.stats.camMad = { def: c.def, t }; Snd.voice(c.def.v, 'mad'); Snd.sfx('bad')
    c.said = 3; c.mood = Math.max(c.mood, 2); c.extra = Math.min(3, c.extra + 1); c.lookUntil = CLK + 3
    if (c.def.angry) c.img = c.def.angry
    later(1.8, () => {
      if (G.cust !== c || G.ph !== 'pay') return
      c.total -= c.dupV
      const pop = document.createElement('div'); pop.className = 'pop'; pop.textContent = '-' + yen(c.dupV)
      pop.style.left = (LY.sc.x + LY.sc.w / 2) + 'px'; pop.style.top = (LY.sc.y - 4) + 'px'; pop.style.color = '#ff7b6e'; document.body.appendChild(pop); setTimeout(() => pop.remove(), 900)
      updateReg(); proceedPay(c)
    })
    return
  }
  proceedPay(c)
}
function rng() { return rnd() }
// 気づく確率。eye 2: 1回で6割・増えるほど上がる／eye 1: 1回で2割強／eye 0: ほぼ気づかない。高い物の二度打ちほど目立つ
function catchChance(c) {
  const n = c.dupN, base = c.eye >= 2 ? 0.6 + 0.2 * n : c.eye === 1 ? 0.2 + 0.22 * n : 0.025 * n
  const cap = c.eye >= 2 ? 0.97 : c.eye === 1 ? 0.88 : 0.15
  return Math.min(cap, base + Math.min(c.eye === 0 ? 0.03 : 0.12, c.dupV / 5000))
}
function proceedPay(c) {
  c.pay = payFor(c.total, c.def, G.idx); c.adj = PAYADJ; c.pieces = piecesOf(c.pay, c.def.pay); c.due = c.pay - c.total
  const wait = c.def.search ? 2.2 : 0.55
  if (c.def.search) { c.img = c.def.search; say(c, SAY.search, false); G.stats.camLast = { def: c.def, t: SAY.search }; Snd.sfx('fumble') }
  later(wait, () => {
    if (G.cust !== c || G.ph !== 'pay') return
    if (c.def.search) c.img = c.def.k
    showCarton(c); Snd.sfx('recv')
    if (c.dupN && !c.caught) {
      // 二度打ちに気づかないまま払う
      const t = c.eye === 0 ? (c.def.pricey || pick(SAY.pricey)) : SAY.hmm
      say(c, t, false); G.stats.camLast = { def: c.def, t }
    } else if (c.adj) say(c, SAY.adjust(c.adj), false)
    later(0.45, () => { if (G.cust === c && G.ph === 'pay') openDrawer(c) })
  })
}
function moneyEl(d, small) {
  const el = document.createElement('div')
  if (d === 'leaf') { el.className = 'm bn d10000 leaf'; el.innerHTML = `<b style="font-size:23cqw">10000</b><small>${LANG === 'ja' ? '円' : ''}</small>` }
  else if (d >= 1000) { el.className = `m bn d${d}`; el.innerHTML = `<b style="font-size:${d >= 10000 ? 23 : 28}cqw">${d}</b><small>${LANG === 'ja' ? '円' : ''}</small>` }
  else { el.className = `m cn d${d}${d === 50 || d === 5 ? ' h' : ''}`; el.innerHTML = `<b>${d}</b>` }
  if (G.cust && G.cust.def.wet && typeof d === 'number' && d >= 1000) el.classList.add('wet')
  el.dataset.d = d
  return el
}
function showCarton(c) {
  const ca = $('carton'); ca.innerHTML = ''
  const show = c.pieces.slice(0, 10); show.forEach(d => { const m = moneyEl(d); m.style.width = (typeof d === 'number' && d < 1000) ? '24px' : '52px'; ca.appendChild(m) })
  ca.hidden = false
}
function buildDrawer() {
  const mk = (box, list) => {
    box.innerHTML = ''
    for (const d of list) {
      const s = document.createElement('button'); s.type = 'button'; s.className = 'slot'; s.dataset.d = d; s.setAttribute('aria-label', yen(d))
      const st = document.createElement('div'); st.className = 'stack'
      for (let i = 0; i < 3; i++) { const m = moneyEl(d); m.style.transform = d >= 1000 ? `translate(${i * 1.5}px,${-i * 2}px) rotate(${(i - 1) * 1.2}deg)` : `translate(${(i - 1) * 2}px,${-i * 3}px)`; st.appendChild(m) }
      s.appendChild(st)
      if (d >= 1000) { const cl = document.createElement('i'); cl.className = 'clip'; s.appendChild(cl) }
      box.appendChild(s)
    }
  }
  mk($('bills'), [10000, 5000, 1000]); mk($('coins'), [500, 100, 50, 10, 5, 1])
}
function renderDrawer() {
  const c = G.cust; if (!c) return
  for (const s of document.querySelectorAll('#drawer .slot')) {
    const d = +s.dataset.d, n = G.D[d] || 0
    s.classList.toggle('empty', n <= 0); s.disabled = n <= 0
    const st = s.querySelector('.stack'); [...st.children].forEach((m, i) => { m.style.visibility = n > i ? '' : 'hidden' })
  }
  const pk = $('picked'); [...pk.querySelectorAll('.m')].forEach(m => m.remove())
  const sorted = G.picked.map((d, i) => ({ d, i })).sort((a, b) => b.d - a.d)
  for (const { d, i } of sorted) { const m = moneyEl(d); m.dataset.i = i; pk.appendChild(m) }
  const given = sumList(G.picked)
  $('dRecv').textContent = yen(c.pay); $('dBill').textContent = yen(c.total)
}
function openDrawer(c) {
  G.ph = 'change'; G.picked = []
  const rv = $('recv'); [...rv.querySelectorAll('.m')].forEach(m => m.remove())
  c.pieces.slice(0, 8).forEach(d => rv.appendChild(moneyEl(d)))
  $('carton').hidden = true
  renderDrawer()
  $('drawer').classList.add('open'); $('drawer').setAttribute('aria-hidden', 'false')
  Snd.sfx('drawer')
  G.lockUntil = CLK + 0.3
}
function closeDrawer() { $('drawer').classList.remove('open'); $('drawer').setAttribute('aria-hidden', 'true'); Snd.sfx('close') }
function take(d) {
  if (G.st !== 'play' || G.ph !== 'change' || CLK < (G.lockUntil || 0)) return
  if (!(G.D[d] > 0)) return
  G.D[d]--; G.picked.push(d)
  Snd.sfx(d >= 1000 ? 'bill' : 'coin')
  renderDrawer(); hideTut()
  if (G.tut < 2) { G.tut = 2; store.set('ru_tut', G.tut) }
}
function untake(i) {
  if (G.st !== 'play' || G.ph !== 'change') return
  const d = G.picked[i]; if (d == null) return
  G.picked.splice(i, 1); G.D[d] = (G.D[d] || 0) + 1
  Snd.sfx('unpick'); renderDrawer()
}
function returnPicked() { for (const d of G.picked) G.D[d] = (G.D[d] || 0) + 1; G.picked = [] }
// 預かったお札をさわって確かめる
function inspect() {
  const c = G.cust; if (G.st !== 'play' || G.ph !== 'change' || !c || c.checked) return
  if (!c.pieces.some(d => d === 'leaf' || d >= 1000)) return
  c.checked = true
  const bill = $('recv').querySelector('.m.bn'); if (bill) bill.classList.add('check')
  Snd.sfx('check')
  if (c.def.pay === 'leaf') {
    G.ph = 'hand'
    later(0.55, () => {
      if (G.cust !== c) return
      if (bill) { bill.style.background = 'url(img/leaf.svg) center/contain no-repeat'; bill.innerHTML = '' }
      const r = (bill || $('recv')).getBoundingClientRect(), lf = document.createElement('img'); lf.src = 'img/leaf.svg'; lf.className = 'leafPop'
      lf.style.left = (r.left + r.width / 2) + 'px'; lf.style.top = (r.top + r.height / 2) + 'px'; document.body.appendChild(lf); setTimeout(() => lf.remove(), 1500)
      Snd.sfx('leaf'); say(c, SAY.leaf, true); G.stats.camMad = { def: c.def, t: SAY.leaf }; Snd.voice(c.def.v, 'mad'); c.mood = 3
      returnPicked(); renderDrawer()
      G.stats.caught++; G.stats.pts += 150
      later(0.9, () => { closeDrawer(); leave(c) })
    })
  } else {
    later(0.6, () => { if (G.cust === c && G.ph === 'change') { say(c, SAY.checkReal, false); c.extra = Math.min(3, c.extra + 1); Snd.voice(c.def.v, 'irk') } })
  }
}
function hand() {
  const c = G.cust; if (G.st !== 'play' || G.ph !== 'change' || !c || CLK < (G.lockUntil || 0)) return
  const given = sumList(G.picked), p = PERSONA[c.def.p]
  if (given !== c.due) c.wrong = true
  if (given > c.due && p.honest && !c.returned) {
    c.returned = true; G.ph = 'hand'; say(c, SAY.over, false); Snd.voice(c.def.v, 'irk'); Snd.sfx('bad')
    later(0.9, () => { if (G.cust === c && G.ph === 'hand') { G.ph = 'change'; G.lockUntil = CLK + 0.2 } })
    return
  }
  if (given < c.due && p.notice) {
    G.ph = 'hand'; const mad = c.def.p === 'angry' || c.def.p === 'rush'
    say(c, mad ? SAY.shortAngry : SAY.short, mad); Snd.voice(c.def.v, mad ? 'mad' : 'irk'); Snd.sfx('bad')
    c.extra = Math.min(3, c.extra + 1)
    later(0.9, () => { if (G.cust === c && G.ph === 'hand') { G.ph = 'change'; G.lockUntil = CLK + 0.2 } })
    return
  }
  if (given > c.due) say(c, SAY.pocket, false)
  finish(c, given, false)
}
// ---------- 終電のあとの行列 ----------
function rush() {
  G.rushDone = true
  const r = $('rush'); r.firstChild.textContent = L(UI.rush); r.lastChild.textContent = L(UI.rushSub)
  r.hidden = false; r.style.animation = 'none'; void r.offsetWidth; r.style.animation = ''
  Snd.sfx('door')
  ;[0.35, 0.8, 1.25].forEach(t => later(t, () => { if (G.st !== 'play') return; G.line = Math.min(5, G.line + 1); lineUI(); Snd.sfx('door') }))
  later(2.6, () => { r.hidden = true })
}
function lineUI() {
  const el = $('sLine'); if (!el) return
  el.lastChild.textContent = G.st === 'play' ? G.line : 0; el.classList.toggle('hot', G.line > 2)
}
// 会計を確定してお金を動かす
function finish(c, given, noPay) {
  const s = G.stats
  G.ph = 'hand'; c.done = true
  if (!noPay) {
    for (const d of c.pieces) { if (d === 'leaf') { G.D[10000] = (G.D[10000] || 0) + 1; s.leaves++ } else G.D[d] = (G.D[d] || 0) + 1 }
    Snd.sfx('hand')
  }
  G.picked = []
  s.served++; s.sales += c.total; s.expected += c.total
  s.missN += c.missN || 0; s.missV += c.missV || 0
  const exact = noPay || given === c.due
  if (c.wrong) s.wrong++
  if (exact && !noPay) s.changeOk += c.due
  const perfect = !c.missN && !c.wrong && !c.caught && exact && !noPay
  if (perfect) s.ok++
  let pts = 100
  // 端数を足してくれた人に、最少の枚数で返せたら少し上乗せ
  if (perfect && c.adj && G.picked.length === (window.reji.plan(c.due) || []).length) { pts += 30; s.smart = (s.smart || 0) + 1 }
  if (c.missN) pts -= 45
  // 二度打ち: 気づかれなければ得（上限あり）、見つかれば大きく損
  s.dup += c.dupN || 0
  if (c.dupN && !c.caught && !noPay) { const g = Math.min(DUP_CAP, Math.round(c.dupV / DUP_DIV)); pts += g; s.dupGain += c.dupV }
  if (c.caught) { pts -= DUP_FINE; s.dupCaught++ }
  if (perfect && c.def.luck && !c.caught) { pts += 40; s.luck++; say(c, SAY.luck, false) }
  if (c.wrong) pts -= 35
  if (!exact) pts -= 40
  if (noPay) pts = 0
  if (perfect && c.mood < 3) { s.combo++; s.maxCombo = Math.max(s.maxCombo, s.combo); pts += 15 * Math.min(s.combo, 8) } else if (!c.caught) s.combo = 0
  if (c.mood >= 3) { s.angry++; pts -= 20 }
  s.pts += Math.max(-20, pts)
  updateReg()
  if (!noPay) later(0.25, closeDrawer)
  if (perfect) { Snd.sfx('good'); if (c.mood < 2) Snd.voice(c.def.v, 'ok') }
  else if (!exact || c.missN) Snd.sfx('bad')
  later(0.7, () => leave(c))
}
function leave(c) {
  if (G.cust !== c) return
  if (G.st === 'play') G.ph = 'leave'
  c.leaving = true
  for (const it of c.items) if (it.el) { it.el.style.transition = 'opacity .25s'; it.el.style.opacity = '0' }
  Snd.sfx('leave')
  later(0.5, () => {
    if (G.cust !== c) return
    $('items').innerHTML = ''; hideBubble()
    G.idx++
    if (G.line > 2) G.line--
    lineUI()
    if (G.st === 'play' && G.left > 0) newCustomer(); else G.cust = null
  })
}

// ---------- 吹き出し ----------
let bubbleT = 0
function say(c, t, rage) {
  const b = $('bubble'); b.textContent = L(t); b.classList.toggle('rage', !!rage); b.hidden = false
  bubbleT = CLK + 0.9 + L(t).length * 0.09
  posBubble()
}
function hideBubble() { $('bubble').hidden = true }
function posBubble() {
  const c = G.cust, b = $('bubble'); if (!c || b.hidden || c.headX == null) return
  const bw = b.offsetWidth, bh = b.offsetHeight
  // 顔にかぶせない: 右に入らなければ左、どちらも無理なら胸の前
  const fr = c.headX + c.cw * 0.17, fl = c.headX - c.cw * 0.17
  let x, y = Math.max(c.headY + c.cw * 0.02, 96)
  if (fr + bw <= LY.W - 6) x = fr
  else if (fl - bw >= 6) x = fl - bw
  else { x = Math.min(Math.max(6, c.headX - bw / 2), LY.W - bw - 6); y = Math.max(c.headY + c.cw * 0.42, 96) }
  b.style.left = x + 'px'; b.style.top = y + 'px'
}

// ---------- 毎フレーム ----------
function update(dt) {
  const c = G.cust
  if (c) {
    // 入る・出る
    if (c.leaving) c.ax = Math.max(-1, c.ax - dt * 3.2)
    else c.ax = Math.max(0, c.ax - dt * 4.5)
    if (c.def.neck) c.neck += ((CLK < c.lookUntil ? 1 : 0) - c.neck) * Math.min(1, dt * 5)
    // 機嫌
    if (G.st === 'play' && ['scan', 'pay', 'change', 'hand'].includes(G.ph)) {
      const p = PERSONA[c.def.p], lim = (3.5 + 2.0 * c.items.length) * p.mul * c.pat * Math.max(0.6, 1 - 0.1 * (G.line - 2))
      const el = CLK - c.t0, base = el > lim ? 3 : el > lim * 0.66 ? 2 : el > lim * 0.33 ? 1 : 0
      const m = Math.min(3, base + c.extra)
      if (m > c.mood) {
        if (m >= 2 && c.said < m) {
          c.said = m; const ln = LINES[c.def.p]
          if (m === 2) { const t = pick(ln.m2); say(c, t, false); G.stats.camLast = { def: c.def, t }; Snd.voice(c.def.v, 'irk') }
          if (m === 3) { const t = pick(ln.m3); say(c, t, true); G.stats.camMad = { def: c.def, t }; Snd.voice(c.def.v, 'mad'); if (c.def.angry) c.img = c.def.angry }
        }
        c.mood = m
      }
    }
  }
  if (!$('bubble').hidden && CLK > bubbleT) hideBubble()
  // 時間
  if (G.st === 'play') {
    G.left = DUR - (CLK - G.t0)
    updateClock()
    if (!G.rushDone && G.left <= RUSH_AT) rush()
    if (G.left <= 0) timeUp()
  }
}
function moodUI() {
  const c = G.cust, el = $('mood')
  if (!c || G.st !== 'play' || c.leaving) { el.style.visibility = 'hidden'; return }
  el.style.visibility = ''
  const dots = el.children; for (let i = 0; i < 3; i++) dots[i].classList.toggle('on', c.mood > i)
  el.classList.toggle('calm', c.mood < 2)
  if (c.headX != null) { el.style.left = (c.headX + c.cw * 0.28) + 'px'; el.style.top = (Math.min(LY.sceneH, G.ph === 'change' || G.ph === 'hand' ? LY.drTop : 1e9) - 26) + 'px' }
}
function frame(now) {
  const dt = Math.min(0.1, (now - lastNow) / 1000); lastNow = now
  resizeCanvas()
  if (!paused) advance(dt)
  draw(); moodUI(); posBubble(); tutFrame()
  requestAnimationFrame(frame)
}

// ---------- チュートリアル（最初の1回だけ・ひとことだけ） ----------
let tutMode = null
function maybeTutScan() { if (G.tut < 1 && G.idx === 0) { tutMode = 'scan'; const t = $('tut'); t.textContent = L(UI.tutScan); t.hidden = false } }
function hideTut() { tutMode = null; $('tut').hidden = true }
function tutFrame() {
  if (!tutMode) return
  const t = $('tut')
  t.style.left = (LY.W / 2) + 'px'; t.style.top = (LY.cTop + 6) + 'px'
}

// ---------- 始める・終わる ----------
function startGame(sd) {
  seed = sd != null ? sd : (Date.now() ^ (Math.random() * 1e9)) | 0
  Snd.init(); Snd.setTrack('play')
  G.st = 'play'; G.idx = 0; G.line = 2; G.rushDone = false; G.queue = makeQueue(); G.D = { ...START_DRAWER }; G.picked = []; G.drag = null
  G.stats = newStats(); G.stats.start = sumD(G.D); G.t0 = CLK; G.left = DUR; timers.length = 0
  carGo(0, true); $('vTitle').hidden = true; $('titleItems').hidden = true; $('vEnd').hidden = true; $('vPlay').hidden = false
  $('closing').hidden = true; $('stamp').hidden = true; $('drawer').classList.remove('open'); $('carton').hidden = true
  $('bLang').hidden = true; $('langMenu').hidden = true
  hideBubble(); $('rush').hidden = true; layout(); updateClock(); lineUI(); newCustomer()
}
function timeUp() {
  if (G.st !== 'play') return
  G.st = 'over'; G.left = 0; updateClock(); $('rush').hidden = true
  cancelDrag(); hideTut()
  const c = G.cust
  if (c && !c.leaving && !c.done && G.ph !== 'leave') {
    // 途中の会計は無かったことに（お金は動かさない）
    returnPicked(); G.stats.unfinished++
    if ($('drawer').classList.contains('open')) closeDrawer()
    $('carton').hidden = true
  }
  G.ph = 'over'
  const st = $('stamp'); st.textContent = L(UI.closed); st.hidden = false; st.classList.remove('in')
  requestAnimationFrame(() => requestAnimationFrame(() => st.classList.add('in')))
  Snd.sfx('stamp'); Snd.setTrack('end')
  later(1.6, closing)
}
function closing() {
  $('stamp').hidden = true
  const s = G.stats, actualRaw = sumD(G.D), actual = actualRaw - s.leaves * 10000, should = s.start + s.expected, diff = actual - should
  s.actual = actual; s.should = should; s.diff = diff
  const box = $('closing'); box.hidden = false
  $('clAct').textContent = '¥0'; $('clShould').textContent = yen(should); $('clDiff').textContent = ''; $('clNote').textContent = ''
  $('clDfW').className = 'df'; $('clLeaf').classList.remove('on')
  let k = 0
  const steps = 14
  const tick = () => {
    k++; $('clAct').textContent = yen(Math.round(actualRaw * Math.min(1, k / steps))); if (k % 3 === 0) Snd.sfx('count')
    if (k < steps) later(0.05, tick)
    else if (s.leaves) later(0.5, () => { $('clLeaf').classList.add('on'); Snd.sfx('leaf'); $('clNote').textContent = L(UI.leafTurn) + (s.leaves > 1 ? ` ×${s.leaves}` : ''); $('clAct').textContent = yen(actual); later(1.2, showDiff) })
    else later(0.4, showDiff)
  }
  const showDiff = () => {
    $('clDiff').textContent = (diff > 0 ? '+' : '') + yen(diff)
    $('clDfW').className = 'df' + (diff < 0 ? ' neg' : diff > 0 ? ' pos' : '')
    if (!s.leaves) $('clNote').textContent = diff === 0 ? L(UI.zero) : ''
    Snd.sfx(diff === 0 ? 'good' : 'slam')
    later(1.8, result)
  }
  later(0.3, tick)
}
function score(s) { return Math.round(s.pts - Math.min(400, Math.abs(s.diff) / 25)) }
function rankOf(sc) { return RANKS.find(r => sc >= r.min) }
function result() {
  const s = G.stats, sc = score(s), rk = rankOf(sc)
  const newBest = G.best == null || sc > G.best
  if (newBest) { G.best = sc; store.set('ru_best', sc) }
  s.score = sc; s.rank = rk; s.newBest = newBest
  G.st = 'result'
  $('closing').hidden = true; $('vPlay').hidden = true; $('vEnd').hidden = false; $('bLang').hidden = false
  buildSlip(s); carGo(0, true); carNudge()
}
function buildSlip(s) {
  const d = new Date(), pad = n => String(n).padStart(2, '0')
  const r = (a, b, cls) => `<div class="r ${cls || ''}"><span>${a}</span><span>${b}</span></div>`
  const u = (n, t) => `${n}${L(t)}`
  const book = CUST.map(c => G.seen.includes(c.k) ? `<i style="background-image:url(img/${c.k}.webp?v=1)"></i>` : '<i class="no"></i>').join('')
  $('slip').innerHTML =
    `<div class="hd">${L(UI.store)}<small>${L(UI.slip)}　${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} 00:40-00:42</small></div><hr>` +
    r(L(UI.rCust), u(s.served, UI.person)) + r(L(UI.rOk), u(s.ok, UI.person)) +
    r(L(UI.rMiss), `${u(s.missN, UI.items)}${s.missV ? ` (${yen(s.missV)})` : ''}`) + r(L(UI.rWrong), u(s.wrong, UI.times)) +
    (s.caught ? r(L(UI.rCaught), u(s.caught, UI.times)) : '') +
    (s.dup ? r(L(UI.rDup), u(s.dup, UI.times) + (s.dupCaught ? ` (${L(UI.rDupC)} ${s.dupCaught})` : '')) : '') +
    r(L(UI.rSales), yen(s.sales)) + r(L(UI.rChange), yen(s.changeOk), 'opt') + '<hr>' +
    r(L(UI.actual), yen(s.actual)) + r(L(UI.should), yen(s.should)) +
    `<div class="r big ${s.diff < 0 ? 'neg' : ''}"><span>${L(UI.diff)}</span><b>${(s.diff > 0 ? '+' : '') + yen(s.diff)}</b></div><hr>` +
    r(L(UI.rScore), `${s.score}`) + r(L(UI.rBest), `${G.best}`, 'opt') +
    `<div class="rank"><b>${L(s.rank.t)}</b><span class="opt">${L(s.rank.c)}</span></div>` +
    (s.newBest && s.served ? `<div class="newb"><span>${L(UI.rNew)}</span></div>` : '') +
    `<div class="bkt opt">${L(UI.rBook)} ${G.seen.length}/${CUST.length}</div><div class="book opt">${book}</div>`
  buildCards(s); fitSlip()
}
// ---------- 結果のカード（レシート／店のグループLINE／防犯カメラ） ----------
function buildCards(s) {
  const ri = Math.max(0, RANKS.indexOf(s.rank)), esc = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const msgs = CHAT[ri].map(m => m.w === 'sys' ? `<div class="sys">${esc(L(m.t))}</div>` : `<div class="m ${m.w}">${m.w === 'me' ? '' : `<i class="av ${m.w}"></i>`}<div><small>${m.w === 'me' ? '' : esc(L(NAMES[m.w]))}</small><p>${esc(L(m.t))}</p></div></div>`).join('')
  $('lineC').innerHTML = `<div class="lh">${esc(L(UI.group))}</div><div class="chat">${msgs}</div>`
  const cam = s.camMad || s.camLast || { def: CUST[0], t: null }
  const def = cam.def, t = cam.t || (def.search ? SAY.search : LINES[def.p].m2[0]), mad = !!s.camMad, k = mad && def.angry ? def.angry : def.k
  const d = new Date(), pad = n => String(n).padStart(2, '0')
  $('camC').innerHTML = `<div class="ph" style="background-image:url(img/${k}.webp?v=1)"></div><div class="scan"></div>` +
    `<div class="ct"><span class="rec">REC</span><span>CAM 02</span></div><div class="cb">${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} 00:41:07</div>` +
    (s.dup ? `<div class="dupt">${esc(L(UI.camDup))} x${s.dup}</div>` : '') +
    `<div class="say">${esc(L(t))}</div>`
}
let carI = 0, carDrag = null, carTouched = false
const carN = () => $('track').children.length
function carPaint(px) { $('track').style.transform = `translateX(calc(${-carI * 100}% + ${px || 0}px))` }
function carGo(i, silent) {
  const n = carN(); carI = ((i % n) + n) % n
  const tr = $('track'); tr.style.transition = silent ? 'none' : ''; carPaint(0)
  if (silent) { carTouched = false; void tr.offsetWidth; tr.style.transition = '' }
  document.querySelectorAll('#dots i').forEach((d, j) => d.classList.toggle('on', j === carI))
  if (!silent && typeof window.gtag === 'function') window.gtag('event', 'result_slide', { n: carI + 1, game: 'reji-uchi' })
}
function carNudge() {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return
  setTimeout(() => {
    if (G.st !== 'result' || carTouched || carI !== 0) return
    carPaint(-26); setTimeout(() => { if (!carTouched && carI === 0) carPaint(0) }, 380)
  }, 1000)
}
{
  const tr = $('track')
  $('cPrev').addEventListener('click', () => { carTouched = true; carGo(carI - 1) })
  $('cNext').addEventListener('click', () => { carTouched = true; carGo(carI + 1) })
  tr.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; carDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false } })
  tr.addEventListener('pointermove', e => {
    const d = carDrag; if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.on && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) { d.on = true; carTouched = true; tr.style.transition = 'none'; try { tr.setPointerCapture(e.pointerId) } catch (er) {} }
    if (d.on) carPaint(dx)
  })
  const end = e => {
    const d = carDrag; if (!d || d.id !== e.pointerId) return; carDrag = null
    if (!d.on) return
    const dx = e.clientX - d.x; tr.style.transition = ''
    carGo(Math.abs(dx) > 40 ? carI + (dx < 0 ? 1 : -1) : carI)
  }
  tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', e => { const d = carDrag; carDrag = null; if (d && d.on) { tr.style.transition = ''; carGo(carI) } })
}
// 背の低い画面では字を小さくし、足りなければ控えの行を隠す（下に広告の場所が入っても切れない）
function fitSlip() {
  const el = $('slip'); if (!el || $('vEnd').hidden) return
  let f = 13; el.style.fontSize = f + 'px'; el.querySelectorAll('.opt').forEach(o => o.classList.remove('off'))
  let hid = false
  for (let i = 0; i < 40 && el.scrollHeight > el.clientHeight + 1; i++) {
    if (f <= 11.5 && !hid) { el.querySelectorAll('.opt').forEach(o => o.classList.add('off')); hid = true; continue }
    if (f <= 8) break
    f -= 0.5; el.style.fontSize = f + 'px'
  }
}
let fitRaf = 0, lastEndH = 0
if (window.ResizeObserver) new ResizeObserver(() => { cancelAnimationFrame(fitRaf); fitRaf = requestAnimationFrame(() => { const h = $('vEnd').clientHeight; if (h !== lastEndH) { lastEndH = h; fitSlip() } }) }).observe($('vEnd'))
new MutationObserver(() => { cancelAnimationFrame(fitRaf); fitRaf = requestAnimationFrame(fitSlip) }).observe($('vEnd').querySelector('.endBtns'), { childList: true, subtree: true })
function share() {
  const s = G.stats; if (!s) return
  const txt = `${L(UI.shareA)}\n${L(UI.rCust)} ${s.served}${L(UI.person)} / ${L(UI.diff)} ${(s.diff > 0 ? '+' : '') + yen(s.diff)}\n${L(s.rank.t)}\n${UI.hashtag}`
  const url = 'https://tom3games.com/play/reji-uchi/'
  window.open('https://x.com/intent/post?text=' + encodeURIComponent(((t, c) => /\n#[^\n]*$/.test(t) ? t.replace(/\n(#[^\n]*)$/, '\n' + c + '\n$1') : t + '\n' + c)(txt, ({ ja: '作', ko: '제작' }[(document.documentElement.lang || '').slice(0, 2)] || 'by') + ' @ktomo_dev')) + '&url=' + encodeURIComponent(url), '_blank', 'noopener')
}

// ---------- 言語・音・遊び方 ----------
function applyLang() {
  document.documentElement.lang = LANG
  $('bLang').textContent = LANG.toUpperCase()
  for (const b of document.querySelectorAll('#langMenu button')) b.setAttribute('aria-checked', b.dataset.l === LANG ? 'true' : 'false')
  $('tTag').textContent = L(UI.tag); $('tTitle').innerHTML = `${L(UI.titleA)}<span>${L(UI.titleB)}</span>`; $('tSub').textContent = L(UI.sub)
  $('bStart').textContent = L(UI.start); $('bHow').setAttribute('aria-label', L(UI.how))
  $('hT').textContent = L(UI.how); ['how1', 'how2', 'how3', 'how4', 'how5'].forEach((k, i) => { $('h' + (i + 1)).textContent = L(UI[k]) }); $('hClose').textContent = L(UI.close)
  $('sServed').firstChild.textContent = L(UI.served); $('sSales').firstChild.textContent = L(UI.sales); $('combo').firstChild.textContent = L(UI.combo); $('sLine').firstChild.textContent = L(UI.line)
  $('tTot').textContent = L(UI.total); $('bPay').textContent = L(UI.checkout)
  $('tRecv').textContent = L(UI.recv); $('tRecv2').textContent = L(UI.recv); $('tBill').textContent = L(UI.bill)
  $('tTray').textContent = L(UI.change); $('bHand').textContent = L(UI.hand)
  $('tAct').textContent = L(UI.actual); $('tShould').textContent = L(UI.should); $('tDiff').textContent = L(UI.diff)
  $('bAgain').textContent = L(UI.again); $('bPost').setAttribute('aria-label', L(UI.post)); $('loadTx').textContent = L(UI.loading)
  document.title = LANG === 'ja' ? 'レジ打ち | コンビニのレジ打ちゲーム' : LANG === 'ko' ? '계산대 러시 | 편의점 계산대 게임' : 'Register Rush | Convenience store cashier game'
  if (G.st === 'result' && G.stats) buildSlip(G.stats)
  buildDrawer()
}
function setLang(l) { LANG = l; try { localStorage.setItem('ru_lang', l) } catch (e) {} applyLang(); $('langMenu').hidden = true; $('bLang').setAttribute('aria-expanded', 'false') }
function muteUI() { $('icoSnd').innerHTML = Snd.muted ? '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>' }

// ---------- 入力 ----------
$('items').addEventListener('pointerdown', onDown)
window.addEventListener('pointermove', onMove, { passive: true })
window.addEventListener('pointerup', onUp)
window.addEventListener('pointercancel', onUp)
$('bPay').addEventListener('click', () => { Snd.init(); checkout() })
$('bills').addEventListener('click', e => { const s = e.target.closest('.slot'); if (s) take(+s.dataset.d) })
$('coins').addEventListener('click', e => { const s = e.target.closest('.slot'); if (s) take(+s.dataset.d) })
$('picked').addEventListener('click', e => { const m = e.target.closest('.m'); if (m && m.dataset.i != null) untake(+m.dataset.i) })
$('recv').addEventListener('click', () => inspect())
$('bHand').addEventListener('click', () => hand())
$('bStart').addEventListener('click', () => startGame())
$('bAgain').addEventListener('click', () => startGame())
$('bPost').addEventListener('click', share)
$('bHow').addEventListener('click', () => { Snd.init(); $('how').hidden = false })
$('hClose').addEventListener('click', () => { $('how').hidden = true })
$('bMute').addEventListener('click', () => { Snd.init(); Snd.setMute(!Snd.muted); muteUI() })
$('bLang').addEventListener('click', e => { e.stopPropagation(); const m = $('langMenu'); m.hidden = !m.hidden; $('bLang').setAttribute('aria-expanded', String(!m.hidden)) })
$('langMenu').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setLang(b.dataset.l) })
document.addEventListener('click', e => { if (!e.target.closest('#langMenu,#bLang')) $('langMenu').hidden = true })
window.addEventListener('resize', layout)
if (window.visualViewport) visualViewport.addEventListener('resize', layout)
document.addEventListener('selectstart', e => e.preventDefault())

// ---------- 検証用の窓口 ----------
const rectOf = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })
const elXY = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
window.reji = {
  G, LY, get CLK() { return CLK }, start: startGame,
  pause(p = true) { paused = p }, step(n = 1) { for (let i = 0; i < n; i++) { advance(1 / 60) } },
  itemXY(i) { const c = G.cust; if (!c) return null; const it = c.items.filter(x => x.state === 'basket')[i]; return it ? { x: it.x + it.w / 2, y: it.y + it.h / 2 } : null },
  scanXY: () => rectOf(LY.sc), rightXY: () => rectOf(LY.bkR), payXY: () => elXY($('bPay')), handXY: () => elXY($('bHand')),
  slotXY: d => elXY(document.querySelector(`#drawer .slot[data-d="${d}"]`)), recvXY: () => elXY($('recv')), pickedXY: i => elXY($('picked').querySelector(`.m[data-i="${i}"]`)),
  due: () => G.cust ? G.cust.due : null, cust: () => G.cust,
  ledger: () => ({ drawer: sumD(G.D), start: G.stats && G.stats.start, expected: G.stats && G.stats.expected, leaves: G.stats && G.stats.leaves, D: { ...G.D } }),
  setLeft(sec) { G.t0 = CLK - (DUR - sec) },
  // お釣りの最少の組み合わせ（検証の bot 用。ゲームの画面には出さない）
  plan(due) { const out = []; let r = due; for (const d of DENOMS) { let n = G.D[d] || 0; while (r >= d && n > 0) { out.push(d); r -= d; n-- } } return r === 0 ? out : null },
  swap(k) { const c = G.cust; if (!c) return; c.def = CUST.find(x => x.k === k); c.img = c.def.k; c.eye = c.def.eye != null ? c.def.eye : PERSONA[c.def.p].eye },
  CUST, PERSONA,
  rush, buildCards, carGo, scan: scanItem, checkout, take, untake, hand, inspect, timeUp, score, rankOf,
}

// ---------- 起動 ----------
applyLang(); muteUI(); layout()
requestAnimationFrame(t => { lastNow = t; requestAnimationFrame(frame) })
boot().then(() => { layout(); window.__rejiReady = true })
})()
