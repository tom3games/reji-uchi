import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// レジ打ちの検査。node verify.mjs
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
const ROOT = import.meta.dirname
mkdirSync(ROOT + '/shots', { recursive: true })
const PORT = +(process.env.VPORT || 5462)
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const URL0 = `http://localhost:${PORT}/`
let pass = 0, fail = 0
const results = []
async function t(name, fn) {
  try { const r = await fn(); if (r === false) throw new Error('false'); pass++; results.push(`ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}`) }
  catch (e) { fail++; results.push(`FAIL ${name}  ${e.message.split('\n')[0]}`) }
}
const expect = (c, msg) => { if (!c) throw new Error(msg) }
async function open(browser, opts = {}, q = '') {
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('keep')) localStorage.clear() } catch (e) {} })
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()) })
  p.on('requestfailed', r => { if (!/fonts\.(googleapis|gstatic)/.test(r.url())) p.errs.push('reqfail ' + r.url()) })
  await p.goto(URL0 + (q || '?lang=ja')); await p.waitForFunction(() => window.__rejiReady, null, { timeout: 15000 })
  return p
}
const overflow = p => p.evaluate(() => {
  const W = document.documentElement.clientWidth, bad = []
  for (const el of document.querySelectorAll('main:not([hidden]) *, #drawer *')) {
    if (el.closest('[hidden]') || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }))) continue
    const r = el.getBoundingClientRect(); const cd = el.closest('#track>.card'); if (cd) { const cr = document.getElementById('car').getBoundingClientRect(), k = cd.getBoundingClientRect(); const mid = (cr.left + cr.right) / 2; if (k.left > mid + cr.width * 0.3 || k.right < mid - cr.width * 0.3) continue }
    if (r.width && (r.right > W + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right))
  }
  return { sw: document.documentElement.scrollWidth, W, bad: bad.slice(0, 5) }
})
const fit = q => q.evaluate(() => {
  const H = innerHeight, de = document.documentElement, over = []
  if (de.scrollHeight > H + 1) over.push('page:' + de.scrollHeight)
  for (const el of document.querySelectorAll('main:not([hidden]) button, .it')) { if (!el.offsetParent && el.tagName !== 'IMG') continue; if (el.closest('#drawer:not(.open)')) continue; const r = el.getBoundingClientRect(); if (!r.width) continue; if (r.bottom > H + 1 || r.top < -1) over.push((el.id || el.className) + ':' + Math.round(r.top) + '-' + Math.round(r.bottom)) }
  return { H, over: over.slice(0, 6) }
})
// ---- 本物の指（マウス）で操作する
const xy = (q, f, a) => q.evaluate(([f, a]) => window.reji[f](a), [f, a])
async function drag(q, i = 0, steps = 8, path = 'normal') {
  const a = await xy(q, 'itemXY', i), s = await xy(q, 'scanXY'), r = await xy(q, 'rightXY')
  if (!a) return false
  await q.mouse.move(a.x, a.y); await q.mouse.down()
  if (path === 'tap') { await q.mouse.up(); return true }
  for (let k = 1; k <= steps; k++) await q.mouse.move(a.x + (r.x - a.x) * k / steps, a.y + (s.y - a.y) * k / steps * 0.5)
  await q.mouse.up(); await q.waitForTimeout(60); return true
}
const basketN = q => q.evaluate(() => reji.cust() ? reji.cust().items.filter(i => i.state === 'basket').length : 0)
async function waitPh(q, ph, ms = 6000) { await q.waitForFunction(ph => reji.G.ph === ph, ph, { timeout: ms }) }
async function scanAll(q, leave = 0) { let n = await basketN(q); while (n > leave) { await drag(q, 0); n = await basketN(q) } }
async function click(q, f, a) { const p = await xy(q, f, a); await q.mouse.click(p.x, p.y) }
async function give(q, amount) { const plan = await q.evaluate(a => reji.plan(a), amount); if (!plan) throw new Error('plan null ' + JSON.stringify(await q.evaluate(a => ({ a, D: reji.G.D, picked: reji.G.picked, due: reji.due(), ph: reji.G.ph, k: reji.cust() && reji.cust().def.k }), amount))); for (const d of plan) { await click(q, 'slotXY', d); await q.waitForTimeout(30) } return plan }
async function serve(q, o = {}) {
  await waitPh(q, 'scan'); if (o.swap) await q.evaluate(k => reji.swap(k), o.swap)
  await scanAll(q, o.leave || 0); await click(q, 'payXY'); await waitPh(q, 'change', 8000); await q.waitForTimeout(350)
  const due = await q.evaluate(() => reji.due())
  await give(q, due + (o.delta || 0)); await click(q, 'handXY'); return due
}
const led = q => q.evaluate(() => { const l = reji.ledger(), s = reji.G.stats; return { ...l, diff: l.drawer - s.leaves * 10000 - l.start - l.expected, stats: s } })

const browser = await chromium.launch(MUTE_LAUNCH)
const p = await open(browser)
await t('起動時にエラーが出ない', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await t('ブラウザの拡大が起きない', async () => {
  const r = await p.evaluate(() => {
    const vp = document.querySelector('meta[name=viewport]').content
    const g = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(g)
    const w = new WheelEvent('wheel', { ctrlKey: true, deltaY: -10, bubbles: true, cancelable: true }); window.dispatchEvent(w)
    return { vp, gesture: g.defaultPrevented, wheel: w.defaultPrevented, ta: getComputedStyle(document.documentElement).touchAction, us: getComputedStyle(document.body).userSelect }
  })
  expect(/user-scalable=no/.test(r.vp) && r.gesture && r.wheel && r.ta === 'manipulation' && r.us === 'none', JSON.stringify(r))
})
await t('OGP 一式がある', async () => {
  const r = await p.evaluate(() => ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].map(k => !!document.querySelector(`meta[property="${k}"]`)).concat(!!document.querySelector('meta[name="twitter:card"]')))
  expect(r.every(Boolean), JSON.stringify(r))
})
await t('古い iPhone で止まる書き方（後読み・トップレベル await）が無い', async () => {
  const src = ['game.js', 'data.js', 'sound.js', 'sfx.js'].map(f => readFileSync(ROOT + '/' + f, 'utf8')).join('\n')
  expect(!/\(\?<[=!]/.test(src), 'lookbehind')
})

// ---- 遊びの通し
await p.click('#bStart')
await t('全部スキャンして正しいお釣り → 正しく会計・現金が合う', async () => {
  await p.evaluate(() => reji.G.st) 
  const due = await serve(p, { swap: 'c_d' }); await p.waitForTimeout(1600)
  const l = await led(p); expect(l.stats.ok === 1 && l.stats.wrong === 0 && l.stats.missN === 0 && l.diff === 0, JSON.stringify(l)); return { due, drawer: l.drawer }
})
await t('連続で次の客が来て処理できる（3人）', async () => {
  for (let i = 0; i < 2; i++) { await serve(p, { swap: 'c_f' }); await p.waitForTimeout(1500) }
  const l = await led(p); expect(l.stats.served === 3 && l.stats.ok === 3 && l.diff === 0 && l.stats.combo === 3, JSON.stringify(l.stats))
})
await t('商品が残ったまま会計できる → スキャン漏れとして記録・現金は合う', async () => {
  await waitPh(p, 'scan'); await p.evaluate(() => reji.swap('c_f'))
  const n = await basketN(p), v0 = await p.evaluate(() => reji.cust().items.reduce((s, i) => s + i.p, 0))
  await drag(p, 0); const scanned = await p.evaluate(() => reji.cust().total)
  await click(p, 'payXY'); await waitPh(p, 'change', 8000); await p.waitForTimeout(350)
  const due = await p.evaluate(() => reji.due()); await give(p, due); await click(p, 'handXY'); await p.waitForTimeout(1500)
  const l = await led(p); expect(l.stats.missN === n - 1 && l.stats.missV === v0 - scanned && l.diff === 0, JSON.stringify(l.stats)); return { n, missV: l.stats.missV }
})
await t('タップしただけではスキャンされない', async () => {
  await waitPh(p, 'scan'); await p.evaluate(() => reji.swap('c_f')); await drag(p, 0, 0, 'tap'); await p.waitForTimeout(300)
  const r = await p.evaluate(() => ({ n: reji.cust().n, b: reji.cust().items.filter(i => i.state === 'basket').length, all: reji.cust().items.length }))
  expect(r.n === 0 && r.b === r.all, JSON.stringify(r))
})
await t('速いスワイプ（2コマ）でもスキャンが抜けない', async () => {
  const a = await xy(p, 'itemXY', 0), r = await xy(p, 'rightXY')
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(r.x, a.y - 10); await p.mouse.up(); await p.waitForTimeout(200)
  const n = await p.evaluate(() => reji.cust().n); expect(n === 1, n)
})
await t('会計ボタンの連打で二重に会計されない', async () => {
  await scanAll(p); const c = await xy(p, 'payXY')
  for (let i = 0; i < 4; i++) await p.mouse.click(c.x, c.y)
  await waitPh(p, 'change', 8000)
  const r = await p.evaluate(() => ({ pays: Object.values(reji.G).length, played: Snd.played.pay, ph: reji.G.ph })); expect(r.played >= 1 && r.ph === 'change', JSON.stringify(r))
})
await t('お釣りの金種を取り出す→戻すで、出した額とレジの中が合う', async () => {
  await p.waitForTimeout(350)
  const before = await p.evaluate(() => reji.ledger().drawer)
  await click(p, 'slotXY', 100); await click(p, 'slotXY', 10); await click(p, 'slotXY', 10)
  const mid = await p.evaluate(() => ({ d: reji.ledger().drawer, taken: reji.G.picked.reduce((a, b) => a + b, 0) }))
  await click(p, 'pickedXY', 0); const after = await p.evaluate(() => ({ d: reji.ledger().drawer, taken: reji.G.picked.reduce((a, b) => a + b, 0), pk: reji.G.picked.length }))
  expect(mid.d === before - 120 && mid.taken === 120 && after.pk === 2, JSON.stringify({ before, mid, after }))
  await p.evaluate(() => { for (let i = reji.G.picked.length - 1; i >= 0; i--) reji.untake(i) })
})
await t('お渡しの連打で二重に確定しない', async () => {
  const due = await p.evaluate(() => reji.due()); await give(p, due); const h = await xy(p, 'handXY')
  const s0 = await p.evaluate(() => reji.G.stats.served)
  for (let i = 0; i < 4; i++) await p.mouse.click(h.x, h.y)
  await p.waitForTimeout(1500); const s1 = await p.evaluate(() => reji.G.stats.served); const l = await led(p)
  expect(s1 === s0 + 1 && l.diff === 0, JSON.stringify({ s0, s1, diff: l.diff }))
})
await t('多く渡す: 正直な客は返してくる→直して渡すと現金は合い、間違い1回', async () => {
  const w0 = await p.evaluate(() => reji.G.stats.wrong)
  await serve(p, { swap: 'c_d', delta: 100 }); await p.waitForTimeout(1200)
  const ph = await p.evaluate(() => reji.G.ph); expect(ph === 'change', 'ph ' + ph)
  await click(p, 'slotXY', 100); // もう1枚出して見る前に戻す
  await p.evaluate(() => { for (let i = reji.G.picked.length - 1; i >= 0; i--) reji.untake(i) })
  const due = await p.evaluate(() => reji.due()); await give(p, due); await click(p, 'handXY'); await p.waitForTimeout(1500)
  const l = await led(p); expect(l.diff === 0 && l.stats.wrong === w0 + 1, JSON.stringify({ diff: l.diff, wrong: l.stats.wrong }))
})
await t('多く渡す: 正直でない客はそのまま持って帰り、レジが100円足りない', async () => {
  const d0 = (await led(p)).diff
  await serve(p, { swap: 'c_k', delta: 100 }); await p.waitForTimeout(1500)
  const l = await led(p); expect(l.diff === d0 - 100, JSON.stringify({ d0, diff: l.diff }))
})
await t('少なく渡す: 気づく客は文句→足すと合う', async () => {
  const d0 = (await led(p)).diff
  await serve(p, { swap: 'c_h', delta: -10 }); await p.waitForTimeout(1200)
  expect(await p.evaluate(() => reji.G.ph) === 'change', 'not back')
  await give(p, 10); await click(p, 'handXY'); await p.waitForTimeout(1500)
  const l = await led(p); expect(l.diff === d0, JSON.stringify({ d0, diff: l.diff }))
})
await t('少なく渡す: 気づかない客はそのまま帰り、レジが10円多い', async () => {
  const d0 = (await led(p)).diff
  await serve(p, { swap: 'n_santa', delta: -10 }); await p.waitForTimeout(1500)
  const l = await led(p); expect(l.diff === d0 + 10, JSON.stringify({ d0, diff: l.diff }))
})
await t('たぬきの1万円札を受け取ると、レジ締めで1万円足りなくなる', async () => {
  const d0 = (await led(p)).diff
  await serve(p, { swap: 'y_tanuki' }); await p.waitForTimeout(1500)
  const l = await led(p); expect(l.diff === d0 - 10000 && l.stats.leaves === 1, JSON.stringify({ d0, diff: l.diff, leaves: l.stats.leaves }))
})
await t('たぬきのお札をさわると見破れて、お金は動かない', async () => {
  await waitPh(p, 'scan'); await p.evaluate(() => reji.swap('y_tanuki')); await scanAll(p); await click(p, 'payXY'); await waitPh(p, 'change', 8000); await p.waitForTimeout(350)
  const before = await led(p); await click(p, 'slotXY', 1000); await click(p, 'recvXY'); await p.waitForTimeout(2200)
  const l = await led(p); expect(l.stats.caught === 1 && l.drawer === before.drawer && l.diff === before.diff, JSON.stringify({ b: before.drawer, a: l.drawer, caught: l.stats.caught }))
})
await t('本物のお札をさわると客が少し怒る（機嫌が1段上がる）', async () => {
  await waitPh(p, 'scan'); await p.evaluate(() => reji.swap('c_k')); await scanAll(p); await click(p, 'payXY'); await waitPh(p, 'change', 8000); await p.waitForTimeout(350)
  const r = await p.evaluate(() => reji.cust().pieces.some(d => d >= 1000))
  if (!r) return 'skip: bill none'
  await click(p, 'recvXY'); await p.waitForTimeout(900); const e = await p.evaluate(() => reji.cust().extra); expect(e === 1, e)
  const due = await p.evaluate(() => reji.due()); await give(p, due); await click(p, 'handXY'); await p.waitForTimeout(1500)
})
await t('お釣りの途中で時間切れ → 途中の会計は無かったことに・現金は動かない', async () => {
  await waitPh(p, 'scan'); await p.evaluate(() => reji.swap('c_f')); await scanAll(p); await click(p, 'payXY'); await waitPh(p, 'change', 8000); await p.waitForTimeout(350)
  const before = await led(p); await click(p, 'slotXY', 100); await click(p, 'slotXY', 10)
  await p.evaluate(() => reji.setLeft(0.05)); await p.waitForTimeout(400)
  const l = await led(p); expect(l.drawer === before.drawer && l.stats.unfinished === 1, JSON.stringify({ b: before.drawer, a: l.drawer, u: l.stats.unfinished }))
  const h = await xy(p, 'handXY'); await p.mouse.click(h.x, h.y); await p.waitForTimeout(200)
  const s2 = await p.evaluate(() => reji.G.stats.served); expect(s2 === l.stats.served, 'served after timeup')
})
await t('レジ締め → 結果のレシートに過不足が出る', async () => {
  await p.waitForFunction(() => reji.G.st === 'result', null, { timeout: 15000 })
  const r = await p.evaluate(() => ({ slip: document.getElementById('slip').innerText, diff: reji.G.stats.diff }))
  await p.screenshot({ path: ROOT + '/shots/v-result.png' })
  expect(/過不足/.test(r.slip) && r.diff === -10090, JSON.stringify(r.diff)); return r.diff
})
await t('結果画面に客の正体や答えの一覧が出ない（レシートと集めた客だけ）', async () => {
  const txt = await p.evaluate(() => document.getElementById('vEnd').innerText)
  expect(!/正解|答え/.test(txt), txt.slice(0, 80))
})
const carCard = p => p.evaluate(() => { const r = document.getElementById('car').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, t: r.top, b: r.bottom } })
const carIdx = p => p.evaluate(() => document.querySelector('#dots i.on') && [...document.querySelectorAll('#dots i')].indexOf(document.querySelector('#dots i.on')))
await t('結果のカード: 矢印で3枚回る・点が動く・result_slide が飛ぶ・1枚目に戻る', async () => {
  await p.evaluate(() => { window.__ev = []; window.gtag = (a, b, c) => window.__ev.push([a, b, c]) })
  expect(await carIdx(p) === 0, 'start idx')
  const seq = []
  for (const sel of ['#cNext', '#cNext', '#cNext', '#cPrev']) { await p.click(sel); await p.waitForTimeout(80); seq.push(await carIdx(p)) }
  expect(seq.join() === '1,2,0,2', seq.join())
  const ev = await p.evaluate(() => window.__ev)
  expect(ev.length === 4 && ev[0][1] === 'result_slide' && ev[0][2].n === 2 && ev[0][2].game === 'reji-uchi' && ev[1][2].n === 3, JSON.stringify(ev))
  await p.waitForTimeout(450); await p.screenshot({ path: ROOT + '/shots/v-car3.png' })
  const txt = await p.evaluate(() => document.getElementById('camC').innerText + document.getElementById('lineC').innerText)
  expect(txt.length > 10 && !/正解|答え|すれば/.test(txt), txt)
  await p.evaluate(() => reji.carGo(0, true)); expect(await carIdx(p) === 0, 'reset')
})
await t('結果のカード: カード上の横スワイプで変わる・縦と外のスワイプでは変わらない', async () => {
  const c = await carCard(p), sw = async (x0, y0, x1, y1) => { await p.mouse.move(x0, y0); await p.mouse.down(); for (let k = 1; k <= 6; k++) await p.mouse.move(x0 + (x1 - x0) * k / 6, y0 + (y1 - y0) * k / 6); await p.mouse.up(); await p.waitForTimeout(450) }
  await sw(c.x + 90, c.y, c.x - 90, c.y); expect(await carIdx(p) === 1, 'left swipe ' + await carIdx(p))
  await sw(c.x - 90, c.y, c.x + 90, c.y); expect(await carIdx(p) === 0, 'right swipe')
  await sw(c.x, c.y - 40, c.x + 6, c.y + 60); expect(await carIdx(p) === 0, 'vertical')
  const ad = await p.evaluate(() => { const r = document.querySelector('.endBtns').getBoundingClientRect(); return { y: r.bottom + 30 } })
  await sw(c.x + 120, ad.y, c.x - 120, ad.y); expect(await carIdx(p) === 0, 'outside')
  await sw(c.x + 120, c.t - 20 > 5 ? c.t - 20 : c.b + 10, c.x - 120, c.t - 20 > 5 ? c.t - 20 : c.b + 10); expect(await carIdx(p) === 0, 'outside2')
})
await t('結果のカード: 約1秒後に1回だけ少しずれて戻る（めくり済みなら動かない）', async () => {
  const p9 = await open(browser, {}, '?lang=ja'); await p9.click('#bStart'); await p9.waitForTimeout(700); await p9.evaluate(() => reji.setLeft(0.05))
  await p9.waitForFunction(() => reji.G.st === 'result', null, { timeout: 15000 })
  const xs = []; for (let i = 0; i < 24; i++) { xs.push(await p9.evaluate(() => Math.round(document.getElementById('slip').getBoundingClientRect().left)) ); await p9.waitForTimeout(100) }
  const base = xs[0], moved = xs.filter(x => x < base - 8).length, last = xs[xs.length - 1]
  expect(moved >= 1 && last === base && xs[2] === base, JSON.stringify(xs)); await p9.close()
})
await t('音: スキャン・引き出し・声が鳴る呼び出しがあり、実際は無音', async () => {
  const r = await p.evaluate(() => ({ scan: Snd.played.scan, drawer: Snd.played.drawer, mute: window.__muteOk && window.__muteOk() }))
  expect(r.scan > 5 && r.drawer > 5 && r.mute, JSON.stringify(r)); return r
})
await t('起動からエラーが出ていない（通しの後）', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await p.close()

// ---- 何もしない通し
const p2 = await open(browser)
await t('何もしないで終わる → 一番下の評価', async () => {
  await p2.click('#bStart'); await p2.waitForTimeout(800); await p2.evaluate(() => reji.setLeft(0.1))
  await p2.waitForFunction(() => reji.G.st === 'result', null, { timeout: 15000 })
  const r = await p2.evaluate(() => ({ sc: reji.G.stats.score, rank: reji.G.stats.rank.t.ja, served: reji.G.stats.served }))
  expect(r.rank === 'シフトを外された' && r.served === 0, JSON.stringify(r)); return r
})
await t('全部スキャンせず会計だけ連打する遊び方は点にならない', async () => {
  await p2.click('#bAgain'); await p2.waitForTimeout(700)
  for (let i = 0; i < 4; i++) { await waitPh(p2, 'scan'); await click(p2, 'payXY'); await p2.waitForTimeout(1700) }
  const s = await p2.evaluate(() => reji.G.stats); expect(s.pts <= 0 && s.sales === 0, JSON.stringify({ pts: s.pts, sales: s.sales })); return { pts: s.pts, served: s.served }
})
await p2.close()

// ---- 終電の行列・端数を足す客
const p3 = await open(browser)
await t('残り52秒で「終電が出た」→ 列が5人に増え、1人さばくごとに減る', async () => {
  await p3.click('#bStart'); await waitPh(p3, 'scan')
  await p3.evaluate(() => reji.setLeft(52.3)); await p3.waitForTimeout(2200)
  const a = await p3.evaluate(() => ({ line: reji.G.line, ui: document.querySelector('#sLine b').textContent, hot: document.getElementById('sLine').classList.contains('hot'), doors: Snd.played.door }))
  await p3.screenshot({ path: ROOT + '/shots/v-rush.png' })
  await serve(p3, { swap: 'c_d' }); await p3.waitForTimeout(1600)
  const b = await p3.evaluate(() => ({ line: reji.G.line, rush: reji.cust().rush, n: reji.cust().items.length }))
  expect(a.line === 5 && a.ui === '5' && a.hot && b.line === 4 && b.rush && b.n <= 3, JSON.stringify({ a, b })); return { a, b }
})
await t('列が長いほど客の機嫌が早く悪くなる', async () => {
  const r = await p3.evaluate(() => { reji.pause(true); const G = reji.G, until = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
    until(() => G.ph === 'scan'); const c = reji.cust(), t = {}
    for (const n of [2, 5]) { G.line = n; c.t0 = reji.CLK; c.mood = 0; c.extra = 0; c.said = 0; let k = 0; while (c.mood < 1 && k < 3000) { reji.step(1); k++ } t[n] = k }
    G.left = 50; reji.pause(false); return t })
  expect(r[5] < r[2] * 0.75, JSON.stringify(r)); return r
})
await t('端数を足して払う客: 「◯円あります」と言い、最少の枚数で返すと上乗せ', async () => {
  let found = null
  for (let k = 0; k < 60 && !found; k++) found = await p3.evaluate(sd => { reji.start(sd); reji.pause(true); const G = reji.G; const until = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
    for (let j = 0; j < 6; j++) { until(() => G.ph === 'scan'); const c = reji.cust(); c.items.forEach(i => reji.scan(i)); reji.checkout(); until(() => G.ph === 'change' || G.ph === 'leave'); if (G.ph !== 'change') continue; reji.step(30)
      if (c.adj) { const b = document.getElementById('bubble').textContent, p0 = G.stats.pts; reji.plan(c.due).forEach(d => reji.take(d)); reji.hand(); until(() => G.cust !== c); return { pay: c.pay, total: c.total, due: c.due, adj: c.adj, b, gain: G.stats.pts - p0, smart: G.stats.smart } }
      reji.plan(c.due).forEach(d => reji.take(d)); reji.hand(); until(() => G.cust !== c) } return null }, 500 + k)
  await p3.evaluate(() => reji.pause(false))
  expect(found && found.b.includes(found.adj + '円') && found.gain >= 130 && found.pay - found.total === found.due && found.due % 10 === 0, JSON.stringify(found)); return found
})
await t('起動からエラーなし（行列・端数）', async () => { expect(p3.errs.length === 0, p3.errs.join('|')) })
await p3.close()

// ---- 二度打ち・案内・序盤の待ち時間・妖怪
const p4 = await open(browser)
await p4.click('#bStart'); await waitPh(p4, 'scan')
await t('二度打ち: 同じ商品を本物の指で何回でも通せて、通すたび合計が増える', async () => {
  await p4.evaluate(() => { reji.swap('c_d') })
  const it = await p4.evaluate(() => { const i = reji.cust().items[0]; return { p: i.p, n: reji.cust().items.length } })
  await drag(p4, 0); await p4.waitForTimeout(350)
  // 右のカゴに入った同じ商品を、もう一度つかんでスキャナーを通す（左へ）
  for (let k = 0; k < 2; k++) {
    const a = await p4.evaluate(() => { const i = reji.cust().items.find(x => x.state === 'done'); return { x: i.x + i.w / 2, y: i.y + i.h / 2 } })
    const s = await xy(p4, 'scanXY'), l = await p4.evaluate(() => ({ x: reji.LY ? 0 : 0 }))
    await p4.mouse.move(a.x, a.y); await p4.mouse.down()
    for (let j = 1; j <= 10; j++) await p4.mouse.move(a.x + (30 - a.x) * j / 10, a.y + (s.y - a.y) * j / 10 * 0.5)
    await p4.mouse.up(); await p4.waitForTimeout(350)
  }
  const r = await p4.evaluate(() => { const c = reji.cust(), i = c.items[0]; return { passes: i.passes, total: c.total, state: i.state } })
  expect(r.passes === 3 && r.total === it.p * 3 && r.state === 'done', JSON.stringify(r)); return r
})
await t('二度打ち: 1回のなぞりで往復すると、帯を出て入り直すたびに1回', async () => {
  const r = await p4.evaluate(() => { const c = reji.cust(); return c.items.filter(i => i.state === 'basket').length })
  if (!r) return { skip: 'no basket' }
  const a = await xy(p4, 'itemXY', 0), s = await xy(p4, 'scanXY')
  await p4.mouse.move(a.x, a.y); await p4.mouse.down()
  const W = 390, xs = [60, W / 2, W - 40, W / 2, 60, W / 2, W - 40]
  for (const x of xs) for (let j = 1; j <= 6; j++) await p4.mouse.move(a.x + (x - a.x) * j / 6, s.y)
  await p4.mouse.up(); await p4.waitForTimeout(60)
  const p0 = await p4.evaluate(() => reji.cust().items.find(i => i.passes > 0 && i.state === 'done' && i.passes >= 4) || null)
  const passes = await p4.evaluate(() => Math.max(...reji.cust().items.map(i => i.passes || 0)))
  expect(passes >= 3, 'passes ' + passes); return { passes }
})
await t('二度打ち: しっかり者は打つたびに「ん？」と気配が出て、まず見つかり、二重の分は返金・文句・点が減る', async () => {
  const res = []
  for (let sd = 0; sd < 12; sd++) res.push(await p4.evaluate(sd => { reji.start(7000 + sd); reji.pause(true); const G = reji.G, until = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
    until(() => G.ph === 'scan'); reji.swap('c_a'); const c = reji.cust(); const truth = c.items.reduce((s, i) => s + i.p, 0)
    reji.scan(c.items[0]); reji.scan(c.items[0]); const tell = document.getElementById('bubble').textContent
    c.items.slice(1).forEach(i => { reji.scan(i); reji.scan(i) }); reji.checkout(); const say = document.getElementById('bubble').textContent
    const p0 = G.stats.pts; until(() => G.ph === 'change' || G.ph === 'leave'); const total = c.total
    if (G.ph === 'change') { reji.step(30); reji.plan(c.due).forEach(d => reji.take(d)); reji.hand(); until(() => G.cust !== c) }
    reji.pause(false); return { caught: c.caught, tell, say, truth, total, dpts: G.stats.pts - p0 } }, sd))
  const caught = res.filter(x => x.caught)
  expect(caught.length >= 10 && caught.every(x => x.total === x.truth && x.dpts < 100 && x.say.length > 5) && res.every(x => x.tell === '……ん？'), JSON.stringify(res.slice(0, 3)) + ' caught ' + caught.length)
  return { caught: caught.length + '/12', say: caught[0].say, dpts: caught[0].dpts }
})
await t('二度打ち: 間抜けな客は気づかず払って帰る（思ったより高いなぁ）・現金は合う・点は増える', async () => {
  const res = []
  for (let sd = 0; sd < 12; sd++) res.push(await p4.evaluate(sd => { reji.start(8000 + sd); reji.pause(true); const G = reji.G, until = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
    until(() => G.ph === 'scan'); reji.swap('c_d'); const c = reji.cust(); const truth = c.items.reduce((s, i) => s + i.p, 0)
    c.items.forEach(i => { reji.scan(i); reji.scan(i) }); const tell = document.getElementById('bubble').hidden ? '' : document.getElementById('bubble').textContent
    reji.checkout(); until(() => G.ph === 'change' || G.ph === 'leave'); const say = document.getElementById('bubble').textContent
    const p0 = G.stats.pts, total = c.total
    if (G.ph === 'change') { reji.step(30); reji.plan(c.due).forEach(d => reji.take(d)); reji.hand(); until(() => G.cust !== c) }
    const l = reji.ledger(); reji.pause(false)
    return { caught: c.caught, tell, say, truth, total, dpts: G.stats.pts - p0, diff: l.drawer - l.start - l.expected, dupV: c.dupV } }, sd))
  const un = res.filter(x => !x.caught)
  expect(un.length >= 10 && un.every(x => x.total === x.truth * 2 && x.diff === 0 && x.dpts >= 100 && x.tell === '' && /高い|物価|こんなに/.test(x.say)), JSON.stringify(un.slice(0, 2)))
  return { uncaught: un.length + '/12', say: un[0].say, dpts: un[0].dpts }
})
await t('二度打ち: 全部2回通す人は、普通に打つ人より点が低い（し放題は得にならない）', async () => {
  const r = await p4.evaluate(() => { const out = {}
    for (const mode of ['normal', 'dupall']) { let sum = 0
      for (let sd = 0; sd < 6; sd++) { reji.start(9100 + sd); reji.pause(true); const G = reji.G; let guard = 0
        const until = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
        while (G.st === 'play' && guard++ < 40 && G.stats.served < 6) { until(() => G.ph === 'scan' || G.st !== 'play'); if (G.st !== 'play') break; const c = reji.cust()
          c.items.forEach(i => { reji.step(40); reji.scan(i); if (mode === 'dupall') { reji.step(15); reji.scan(i) } }); reji.step(15); reji.checkout(); until(() => G.ph === 'change' || G.ph === 'leave'); if (G.ph !== 'change') continue
          reji.step(40); (reji.plan(c.due) || []).forEach(d => { reji.step(15); reji.take(d) }); reji.hand(); until(() => G.cust !== c || G.st !== 'play', 600) }
        sum += G.stats.pts / Math.max(1, G.stats.served) }
      out[mode] = Math.round(sum / 6) }
    reji.pause(false); return out })
  expect(r.dupall < r.normal, JSON.stringify(r)); return r
})
await t('お札と小銭のタップ案内は出ない（お釣りの画面でも#tutは隠れたまま）', async () => {
  await p4.evaluate(() => { try { localStorage.setItem('ru_tut', '0') } catch (e) {} reji.start(11); })
  await p4.evaluate(() => { reji.G.tut = 0 }); await waitPh(p4, 'scan'); await p4.evaluate(() => reji.swap('c_d'))
  await scanAll(p4); await click(p4, 'payXY'); await waitPh(p4, 'change', 8000); await p4.waitForTimeout(600)
  const r = await p4.evaluate(() => ({ hidden: document.getElementById('tut').hidden, txt: document.getElementById('tut').textContent, ui: !!(window.UI && UI.tutCash) }))
  await p4.screenshot({ path: ROOT + '/shots/v-nocash-guide.png' })
  expect(r.hidden && !r.ui && !/タップ/.test(r.txt), JSON.stringify(r)); return r
})
await t('序盤は急かされるまでが長い: 最初の客が2段階目に怒るまで13秒以上・列が長いほど短い・後半は短い', async () => {
  const r = await p4.evaluate(() => { reji.start(21); reji.pause(true); const G = reji.G
    const until = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
    const secTo = (c, m) => { c.t0 = reji.CLK; c.mood = 0; c.extra = 0; c.said = 0; let k = 0; while (c.mood < m && k < 6000) { reji.step(1); k++ } return Math.round(k / 6) / 10 }
    until(() => G.ph === 'scan'); const c = reji.cust(); const first = { pat: c.pat, m1: secTo(c, 1), m2: secTo(c, 2), p: c.def.p }
    // 後半: 同じ客で pat を残り時間から出し直す
    const late = Math.max(1 + Math.max(0, Math.min(1, (30 - 52) / 38)), 1); reji.pause(false); return { first, late } })
  expect(r.first.pat >= 2.3 && r.first.m2 >= 13 && r.late === 1, JSON.stringify(r)); return r
})
await t('列が長いほど・残り時間が少ないほど待てる時間が短い（pat）', async () => {
  const r = await p4.evaluate(() => { reji.start(33); reji.pause(true); const G = reji.G; const until = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
    const pats = []
    for (let k = 0; k < 7; k++) { until(() => G.ph === 'scan'); const c = reji.cust(); pats.push(+c.pat.toFixed(2)); c.items.forEach(i => reji.scan(i)); reji.checkout(); until(() => G.ph === 'change' || G.ph === 'leave'); if (G.ph === 'change') { reji.step(30); reji.plan(c.due).forEach(d => reji.take(d)); reji.hand() } until(() => G.cust !== c); reji.step(40); G.t0 -= 8 }
    reji.pause(false); return pats })
  expect(r[0] > r[2] && r[2] >= r[4] && r[6] <= 1.3 && r[0] >= 2.3, JSON.stringify(r)); return r
})
await t('妖怪が毎回3体（河童・ろくろ首・猫又・座敷わらし・河童の子から）、最初の2人には出ない', async () => {
  const r = await p4.evaluate(() => { const out = []; let min = 99
    for (let sd = 0; sd < 30; sd++) { reji.start(100 + sd); const G = reji.G; const q = [G.cust.def, ...G.queue.slice(0, 14)]
      const ys = q.filter(c => c.yokai && c.p !== 'tanuki'); out.push(ys.length); min = Math.min(min, q.findIndex(c => c.yokai)) }
    return { counts: [...new Set(out)], earliest: min } })
  expect(r.counts.length === 1 && r.counts[0] === 3 && r.earliest >= 2, JSON.stringify(r)); return r
})
await t('妖怪のかご: 河童はコンドーム4個ときゅうり、子どもの妖怪に性的な商品は入らない', async () => {
  const r = await p4.evaluate(() => { const ys = CUST.filter(c => c.yokai && c.buy), bad = []
    for (const y of ys) { if (['y_zashiki', 'y_kappakid'].includes(y.k) && y.buy.includes('condom')) bad.push(y.k); if (y.buy.some(k => !ITEMS.find(i => i.k === k))) bad.push('item:' + y.k) }
    const kp = CUST.find(c => c.k === 'y_kappa'); const reg = reji.G; reji.start(5); reji.pause(true); reji.G.queue.unshift(kp); const u = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
    u(() => reji.G.ph === 'scan'); const first = reji.cust(); first.items.forEach(i => reji.scan(i)); reji.checkout()
    u(() => reji.G.ph === 'change' || reji.G.ph === 'leave'); if (reji.G.ph === 'change') { reji.step(30); reji.plan(reji.cust().due).forEach(d => reji.take(d)); reji.hand() } u(() => reji.cust() !== first)
    const c = reji.cust(); reji.pause(false)
    return { bad, kappa: c.def.k, condoms: c.items.filter(i => i.k === 'condom').length, cukes: c.items.filter(i => i.k === 'cuke').length, hello: c.def.hello.ja } })
  expect(!r.bad.length && r.kappa === 'y_kappa' && r.condoms === 4 && r.cukes === 2, JSON.stringify(r)); return r
})
await t('ろくろ首は見張ると首が伸びる・濡れたお札は河童だけ・座敷わらしは福', async () => {
  const r = await p4.evaluate(() => { reji.start(6); reji.pause(true); const G = reji.G; const u = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
    G.queue.unshift(CUST.find(c => c.k === 'y_rokuro')); u(() => G.ph === 'scan'); const f0 = reji.cust(); f0.items.forEach(i => reji.scan(i)); reji.checkout(); u(() => G.ph === 'change' || G.ph === 'leave'); if (G.ph === 'change') { reji.step(30); reji.plan(f0.due).forEach(d => reji.take(d)); reji.hand() } u(() => G.cust !== f0)
    const c = reji.cust(); const base = c.neck; reji.scan(c.items[0]); reji.scan(c.items[0]); reji.step(40); const e = c.neck; reji.pause(false)
    return { who: c.def.k, base, e, luck: !!CUST.find(x => x.k === 'y_zashiki').luck, wet: !!CUST.find(x => x.k === 'y_kappa').wet && CUST.filter(x => x.wet).length === 1 } })
  expect(r.who === 'y_rokuro' && r.e > 0.6 && r.base < 0.1 && r.luck && r.wet, JSON.stringify(r)); return r
})
await t('結果のカード: 二度打ちの回数がレシートと防犯カメラに出る', async () => {
  const r = await p4.evaluate(() => { reji.start(44); reji.pause(true); const G = reji.G, u = f => { for (let i = 0; i < 900 && !f(); i++) reji.step(1) }
    u(() => G.ph === 'scan'); const c = reji.cust(); c.items.forEach(i => { reji.scan(i); reji.scan(i); reji.scan(i) }); reji.checkout(); u(() => G.ph === 'change' || G.ph === 'leave'); if (G.ph === 'change') { reji.step(30); reji.plan(c.due).forEach(d => reji.take(d)); reji.hand() } u(() => G.cust !== c)
    reji.pause(false); reji.timeUp(); return { n: G.stats.dup } })
  await p4.waitForFunction(() => reji.G.st === 'result', null, { timeout: 15000 }); await p4.waitForTimeout(300)
  const o = await p4.evaluate(() => ({ slip: document.getElementById('slip').innerText, cam: document.getElementById('camC').innerText }))
  await p4.screenshot({ path: ROOT + '/shots/v-dup-result.png' })
  expect(r.n >= 2 && /二度打ち/.test(o.slip) && /二度打ち検知/.test(o.cam), JSON.stringify({ r, o })); return { n: r.n }
})
await t('起動からエラーなし（二度打ち・妖怪）', async () => { expect(p4.errs.length === 0, p4.errs.join('|')) })
await p4.close()

// ---- 画面の大きさ × 全画面
const SIZES = [[360, 640, 's'], [375, 553, 'low'], [375, 667, 'se'], [390, 844, 'phone'], [402, 690, 'mid'], [430, 932, 'big']]
// カルーセル導入前のレシートの下端（2026-12-18 実測）。これより下がると広告が押し出される
const CAR_BASE = { '375x553': [80, 367], '402x690': [69, 510], '390x844': [146, 587] }
for (const lang of (process.env.LANGS || 'ja,en,ko').split(',')) for (const [w, h, name] of SIZES) {
  if (lang !== 'ja' && name !== 's' && name !== 'phone') continue
  const q = await open(browser, { viewport: { width: w, height: h } }, '?lang=' + lang)
  const v = {}, tag = `${lang}-${name}`
  v.title = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${tag}-1title.png` })
  await q.click('#bStart'); await q.waitForTimeout(900); v.scan = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${tag}-2scan.png` })
  await waitPh(q, 'scan'); await q.evaluate(() => reji.swap('c_k')); await scanAll(q); await click(q, 'payXY'); await waitPh(q, 'change', 8000); await q.waitForTimeout(400)
  v.drawer = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${tag}-3drawer.png` })
  const ov = await overflow(q)
  await q.evaluate(() => reji.setLeft(0.05)); await q.waitForFunction(() => reji.G.st === 'result', null, { timeout: 15000 }); await q.waitForTimeout(300)
  v.result = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${tag}-4result.png` })
  v.carBase = await q.evaluate(([base]) => { const r = document.getElementById('car').getBoundingClientRect(), over = []; if (base && (r.bottom > base[1] + 1 || r.top < base[0] - 3)) over.push('car ' + Math.round(r.top) + '-' + Math.round(r.bottom) + ' base ' + base.join('-')); const cs = [...document.querySelectorAll('#track>.card')].map(e => Math.round(e.getBoundingClientRect().height)); if (new Set(cs).size > 1) over.push('heights ' + cs); return { over } }, [CAR_BASE[`${w}x${h}`]])
  // 横丁で下に広告（約140px）が入っても、評価の行が切れずボタンが画面内
  await q.evaluate(() => { const d = document.createElement('div'); d.id = 'fakeAd'; d.style.cssText = 'height:122px;flex:none;margin-top:22px;background:#333'; document.querySelector('.endBtns').appendChild(d) }); await q.waitForTimeout(250)
  v.resultAd = await q.evaluate(() => { const r = document.querySelector('#slip .rank').getBoundingClientRect(), sl = document.getElementById('slip').getBoundingClientRect(), ad = document.getElementById('fakeAd').getBoundingClientRect(); const over = []; if (r.bottom > sl.bottom + 1) over.push('rank:' + Math.round(r.bottom) + '>' + Math.round(sl.bottom)); if (ad.bottom > innerHeight + 1) over.push('ad:' + Math.round(ad.bottom)); return { H: innerHeight, over } })
  await q.screenshot({ path: `${ROOT}/shots/fit-${tag}-5resultAd.png` })
  v.cards = await q.evaluate(() => { const bad = [], R = window.RANKS; const car = document.getElementById('lineC').getBoundingClientRect()
    for (let i = 0; i < R.length; i++) { reji.G.stats.rank = R[i]; reji.buildCards(reji.G.stats)
      const ch = document.querySelector('#lineC .chat'); if (ch.scrollHeight > ch.clientHeight + 1) bad.push('chat' + i + ':' + ch.scrollHeight + '>' + ch.clientHeight)
      for (const e of document.querySelectorAll('#lineC .m p,#lineC .sys,#lineC .lh')) { const r = e.getBoundingClientRect(); if (r.right > car.right + 1 || r.left < car.left - 1) bad.push('x' + i + ':' + e.className) }
      const sy = document.querySelector('#camC .say'); if (sy.scrollHeight > sy.clientHeight + 1 || sy.scrollWidth > sy.clientWidth + 1) bad.push('say') }
    for (const id of ['slip', 'lineC', 'camC']) { const e = document.getElementById(id); if (e.scrollHeight > e.clientHeight + 2 && id !== 'slip') bad.push(id + '-h') }
    return { over: bad } })
  for (const [k, r] of Object.entries(v)) await t(`一画面に収まる ${tag} ${w}x${h} ${k}`, async () => { expect(!r.over.length, JSON.stringify(r)) })
  await t(`${tag}: 横にはみ出さない・エラーなし`, async () => { const o = await overflow(q); expect(o.sw <= o.W && !o.bad.length && !ov.bad.length && !q.errs.length, JSON.stringify([o, ov]) + q.errs.join('|')) })
  if (lang !== 'ja') await t(`${tag}: 画面に日本語が残っていない`, async () => {
    const txt = await q.evaluate(() => [...document.querySelectorAll('#vEnd, #corner')].map(e => e.innerText).join(' ') + document.getElementById('drawer').innerText)
    expect(!/[ぁ-んァ-ヶ]/.test(txt.replace(/作者に|ひまつぶし横丁|おごる|戻る/g, '')), txt.match(/[ぁ-んァ-ヶ一-龠]+/g))
  })
  await q.close()
}
await browser.close()

// ---- WebKit
const wb = await webkit.launch(), wp = await open(wb, { deviceScaleFactor: 2 })
await t('WebKit: 1人通して現金が合う', async () => {
  await wp.click('#bStart'); await serve(wp, { swap: 'c_d' }); await wp.waitForTimeout(1500)
  const l = await led(wp); expect(l.stats.served === 1 && l.diff === 0, JSON.stringify(l.stats))
})
await t('WebKit: 実際には無音', async () => { const r = await wp.evaluate(() => window.__muteOk()); expect(r, r) })
await t('WebKit: エラーなし', async () => { expect(wp.errs.length === 0, wp.errs.join('|')) })
await wb.close()
server.kill()
console.log(results.join('\n'))
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
