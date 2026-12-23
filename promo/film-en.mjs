import '../mute-auto.mjs'   // ブラウザでは音を出さない。音は記録して後から重ねる
// X 用の縦動画（1080x1920・30fps）。node promo/film.mjs
// せっかちなおばさんを待たせて怒らせる → 早送りで次の客 → 「終電が出た」で行列が5人 → 端数を足して払う人に最少の枚数で返す
// → たぬきの1万円札を受け取る（早送り）→ 閉店のレジ締めで1万円札が葉っぱになって過不足 → レシート
// 字幕は結果の予告1つ
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve, open, Recorder, mix, encode, inspect, stills } from '../../_shared/promo-film.mjs'
import { TAP_HAND_INIT } from '../../_shared/tap-hand.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = new URL('..', import.meta.url).pathname
const SEED = +(process.env.SEED || 7)
const TMP = process.env.FRAMES || join(tmpdir(), 'reji-frames-' + Date.now()); mkdirSync(TMP, { recursive: true })
const OUT_DIR = join(homedir(), 'Desktop/バカゲー動画/yt-en/raw'); mkdirSync(OUT_DIR, { recursive: true })
const OUT = join(OUT_DIR, 'reji-uchi-x-1080x1920.mp4')
const srv = await serve(ROOT, {})
const { b, p, errs } = await open({ chromium, port: srv.port, path: '/?lang=en', ready: '__rejiReady' })
await p.context().addInitScript(() => { try { localStorage.setItem('ru_tut', '2'); localStorage.setItem('ru_lang', 'en') } catch (e) {} })
await p.context().addInitScript(TAP_HAND_INIT)
await p.reload(); await p.waitForFunction(() => window.__rejiReady, null, { timeout: 60000 }); await p.waitForTimeout(1500)
await p.evaluate(seed => {
  const F = window.__film
  const st = document.createElement('style')
  st.textContent = `#tmSupport,[id*=upport],ins,iframe,#tut{display:none!important}
  #__cap{position:fixed;left:0;right:0;top:128px;z-index:60;text-align:center;font:900 30px/1.4 "Zen Kaku Gothic New","Hiragino Sans",sans-serif;color:#fff;-webkit-text-stroke:7px #0b0f10;paint-order:stroke fill;pointer-events:none;white-space:nowrap}`
  document.head.appendChild(st)
  F.hookSnd(); F.on()
  Snd.init(); reji.start(seed); reji.swap('obachan'); reji.G.cust.t0 -= 4.6
  const cap = document.createElement('div'); cap.id = '__cap'; cap.innerHTML = 'I worked a convenience store<br>register after the last train'; document.body.appendChild(cap)
  const G = reji.G
  const pe = (el, type, x, y) => el.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, pointerType: 'touch', bubbles: true, cancelable: true }))
  const center = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
  const tapEl = el => { if (!el) return; const c = center(el); __hand.tap(c.x, c.y); el.click() }
  const Q = []; F.speed = 1
  const wait = n => Q.push(k => k >= n)
  const until = fn => Q.push(() => fn())
  const doo = fn => Q.push(() => { fn(); return true })
  // 商品を1つ、n コマでスキャナーの上を通して右のカゴへ
  const drag = (n = 11) => { let a, r, s, tg; Q.push(k => {
    if (k === 0) { a = reji.itemXY(0); if (!a) return true; r = reji.rightXY(); s = reji.scanXY(); tg = document.elementFromPoint(a.x, a.y); pe(tg, 'pointerdown', a.x, a.y); __hand.move(a.x, a.y); return false }
    const e = Math.min(1, k / n), x = a.x + (r.x - a.x) * e, y = a.y + (s.y - a.y) * Math.sin(e * Math.PI) * 0.8 + (r.y - a.y) * e * 0.3
    pe(window, 'pointermove', x, y); __hand.move(x, y)
    if (k >= n) { pe(window, 'pointerup', x, y); setTimeout(() => __hand.hide(), 120); return true }
    return false }) }
  const scanAll = (gap = 6, n = 11) => Q.push(k => { if (k === 0) { const c = G.cust, m = c.items.filter(i => i.state === 'basket').length; for (let i = 0; i < m; i++) { Q.splice(Q.indexOf(F.cur) + 1 + i * 2, 0, k2 => k2 >= gap); Q.splice(Q.indexOf(F.cur) + 2 + i * 2, 0, null) } } return true })
  const pay = () => Q.push(k => { tapEl(document.getElementById('bPay')); return true })
  const coin = (d, gap) => { Q.push(k => k >= gap); Q.push(() => { tapEl(document.querySelector(`#drawer .slot[data-d="${d}"]`)); return true }) }
  const give = (gap = 12, extra = 0) => Q.push(k => { if (k === 0) { const plan = reji.plan(reji.due() + extra) || []; const at = Q.indexOf(F.cur) + 1; const add = []; plan.forEach(d => { add.push(k2 => k2 >= gap, () => { tapEl(document.querySelector(`#drawer .slot[data-d="${d}"]`)); return true }) }); Q.splice(at, 0, ...add) } return true })
  const handOver = () => Q.push(() => { tapEl(document.getElementById('bHand')); return true })
  const toPh = ph => until(() => G.ph === ph)
  const nextCust = () => until(() => G.ph === 'scan' && G.cust && !G.cust.leaving)
  const items = () => { const c = G.cust; return c.items.filter(i => i.state === 'basket').length }
  // 商品の数だけ drag を差し込む
  const scanEach = (gap = 7, n = 11) => Q.push(k => { if (k === 0) { const at = Q.indexOf(F.cur) + 1, add = []; for (let i = 0; i < items(); i++) { add.push(k2 => k2 >= gap); let a, r, s, tg; add.push(k2 => {
      if (k2 === 0) { a = reji.itemXY(0); if (!a) return true; r = reji.rightXY(); s = reji.scanXY(); tg = document.elementFromPoint(a.x, a.y); pe(tg, 'pointerdown', a.x, a.y); __hand.move(a.x, a.y); return false }
      const e = Math.min(1, k2 / n), x = a.x + (r.x - a.x) * e, y = a.y + (s.y - a.y) * Math.sin(e * Math.PI) * 0.8 + (r.y - a.y) * e * 0.3
      pe(window, 'pointermove', x, y); __hand.move(x, y)
      if (k2 >= n) { pe(window, 'pointerup', x, y); __hand.hide(); return true }
      return false }) } Q.splice(at, 0, ...add) } return true })
  const speed = v => doo(() => { F.speed = v })
  const swap = k => doo(() => reji.swap(k))

  // 1 せっかちなおばさん。待たせて怒らせる
  nextCust()
  scanEach(8, 12); wait(6); pay(); toPh('change'); wait(14); give(13); wait(8); handOver(); wait(20)
  // 2 早送りで次の客
  speed(4); nextCust(); swap('c_f'); scanEach(5, 9); wait(4); pay(); toPh('change'); wait(10); give(8); wait(4); handOver(); wait(16)
  // 3 終電が出た → 行列
  doo(() => reji.setLeft(52.6)); speed(1); nextCust(); wait(78)
  // 4 端数を足して払う人に、最少の枚数で返す
  swap('n_babyface'); doo(() => { window.__pf = window.payFor; window.payFor = (t, d, i) => { const add = t % 50 || t % 100 || t % 10; PAYADJ = add; return Math.ceil(t / 1000) * 1000 + add } })
  scanEach(6, 10); wait(5); pay(); toPh('change'); doo(() => { window.payFor = window.__pf }); wait(36); give(12); wait(10); handOver(); wait(22)
  // 5 たぬき（早送りでお釣りを数える）
  speed(2); nextCust(); swap('y_tanuki'); scanEach(5, 9); wait(4); pay(); toPh('change'); wait(12); speed(4); give(7); wait(3); speed(1); handOver(); wait(28)
  // 6 閉店 → レジ締め → レシート
  doo(() => reji.setLeft(0.4)); until(() => G.st === 'result'); wait(110)
  F.Q = Q; F.qi = 0; F.qk = 0
  F.tick = () => { if (F.f === 84) { const c = document.getElementById('__cap'); c.style.transition = 'opacity .3s'; c.style.opacity = '0' }
    const s = Q[F.qi]; if (!s) return true; F.cur = s; if (s(F.qk)) { F.qi++; F.qk = 0 } else F.qk++; return false }
}, SEED)
for (let i = 0; i < 4; i++) await p.evaluate(() => window.__film.adv())
const rec = new Recorder(p, TMP)
await rec.run(F => { let done = F.tick(); for (let i = 1; i < F.speed && !done; i++) { F.adv(1000 / 30); done = F.tick() } return done }, { max: 30 * 60 })
const { recs, gains, res } = await p.evaluate(() => ({ recs: __film.rec, gains: __film.gains, res: (() => { const s = reji.G.stats; return { served: s.served, ok: s.ok, diff: s.diff, rank: s.rank && s.rank.t.ja, smart: s.smart, leaves: s.leaves } })() }))
console.log(JSON.stringify({ sec: rec.sec, errs, res }))
await b.close(); srv.close()
const wav = join(TMP, 'a.wav')
mix({ rec: recs, gains, dur: rec.sec, root: ROOT, out: wav })
encode({ frames: TMP, wav, out: OUT, crf: 19 })
stills(OUT, Array.from({ length: Math.floor(rec.sec / 2) }, (_, i) => i * 2 + 0.3), join(TMP, 's'))
console.log(JSON.stringify(inspect(OUT)))
console.log('stills', TMP)
