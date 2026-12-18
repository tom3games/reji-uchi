import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// 公開URLの確認。node live.mjs（ログインしていないブラウザで見る）。SKIPGH=1 で GitHub ページの確認を省く
import { chromium, webkit } from 'playwright'
import { execSync } from 'node:child_process'
// 個人のアカウント名は公開リポジトリに書かない。実行時に gh から取る（2026-11-02 live.mjs に名前が文字で入ったまま5本公開していた）
const OWNER = (() => { try { return execSync('gh api user -q .login', { encoding: 'utf8' }).trim().toLowerCase() } catch { return '' } })()
const URL0 = process.env.URL0 || 'https://tom3games.com/play/reji-uchi/'
const out = []
for (const [name, bt, opts] of [['chromium', chromium, {}], ['webkit', webkit, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const b = await bt.launch(bt === chromium ? MUTE_LAUNCH : {}), ctx = await b.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  const p = await ctx.newPage()
  const errs = []
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('requestfailed', r => errs.push('fail ' + r.url()))
  await p.goto(URL0 + '?t=' + Date.now(), { waitUntil: 'networkidle' })
  await p.waitForFunction(() => window.__rejiReady, null, { timeout: 15000 })
  await p.click('#bStart'); await p.waitForFunction(() => reji.G.ph === 'scan', null, { timeout: 10000 })
  await p.evaluate(() => { reji.swap('c_d'); reji.cust().items.forEach(i => reji.scan(i)) }); await p.click('#bPay')
  await p.waitForFunction(() => reji.G.ph === 'change', null, { timeout: 10000 }); await p.waitForTimeout(400)
  await p.evaluate(() => { reji.plan(reji.due()).forEach(d => reji.take(d)) }); await p.click('#bHand'); await p.waitForTimeout(1500)
  const led = await p.evaluate(() => ({ ok: reji.G.stats.ok, d: reji.ledger().drawer - reji.ledger().start - reji.ledger().expected }))
  if (led.ok !== 1 || led.d !== 0) errs.push('play ' + JSON.stringify(led))
  await p.evaluate(() => reji.setLeft(0.1)); await p.waitForFunction(() => reji.G.st === 'result', null, { timeout: 15000 })
  const mute = await p.evaluate(() => window.__muteOk ? window.__muteOk() : 'n/a'); if (mute !== true) errs.push('mute ' + mute)
  await p.screenshot({ path: `shots/live-${name}.png` })
  const og = await p.evaluate(async () => { const r = await fetch(document.querySelector('meta[property="og:image"]').content); return r.status + ' ' + r.headers.get('content-type') })
  out.push(`${name}: og=${og} errors=${errs.length ? errs.join(' | ') : 'none'}`)
  await b.close()
}
if (process.env.SKIPGH) { console.log(out.join('\n')); process.exit(0) }
// ログアウト状態でリポジトリ・更新履歴に個人のIDが出ていないか
const b = await chromium.launch(MUTE_LAUNCH), p = await b.newPage()
for (const u of ['https://github.com/tom3games/reji-uchi', 'https://github.com/tom3games/reji-uchi/commits/main']) {
  const res = await p.goto(u, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500)
  out.push(`${u} status=${res.status()} owner=${OWNER && (await p.content()).toLowerCase().includes(OWNER) ? 'FOUND' : 'none'}`)
}
await b.close()
console.log(out.join('\n'))
