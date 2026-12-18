import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const ROOT = import.meta.dirname, PORT = 5461
mkdirSync(ROOT + '/shots', { recursive: true })
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const [w, h] = (process.env.SIZE || '390x844').split('x').map(Number)
const b = await chromium.launch(MUTE_LAUNCH)
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: false, locale: 'ja-JP' })
await muteContext(ctx)
const p = await ctx.newPage(); const errs = []
p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(`http://localhost:${PORT}/?lang=${process.env.LANG2 || 'ja'}`); await p.waitForFunction(() => window.__rejiReady, null, { timeout: 15000 })
await p.waitForTimeout(600)
const tag = process.env.TAG || ''
await p.screenshot({ path: `shots/${tag}1title.png` })
await p.click('#bStart'); await p.waitForTimeout(900)
await p.screenshot({ path: `shots/${tag}2scan.png` })
// 1つ目をなぞってスキャン
const drag = async (i) => {
  const a = await p.evaluate(i => reji.itemXY(i), i), s = await p.evaluate(() => reji.scanXY()), r = await p.evaluate(() => reji.rightXY())
  await p.mouse.move(a.x, a.y); await p.mouse.down()
  for (let k = 1; k <= 8; k++) await p.mouse.move(a.x + (r.x - a.x) * k / 8, a.y + (s.y - a.y) * k / 8 * 0.6)
  await p.mouse.up(); await p.waitForTimeout(300)
}
await drag(0)
await p.screenshot({ path: `shots/${tag}3scanned.png` })
const n = await p.evaluate(() => reji.cust().items.filter(i => i.state === 'basket').length)
for (let i = 0; i < n; i++) await drag(0)
const pay = await p.evaluate(() => reji.payXY()); await p.mouse.click(pay.x, pay.y)
await p.waitForTimeout(1600)
await p.screenshot({ path: `shots/${tag}4drawer.png` })
const due = await p.evaluate(() => reji.due()), plan = await p.evaluate(d => reji.plan(d), due)
for (const d of plan.slice(0, -1)) { const xy = await p.evaluate(d => reji.slotXY(d), d); await p.mouse.click(xy.x, xy.y); await p.waitForTimeout(80) }
await p.screenshot({ path: `shots/${tag}5picking.png` })
for (const d of plan.slice(-1)) { const xy = await p.evaluate(d => reji.slotXY(d), d); await p.mouse.click(xy.x, xy.y) }
const hx = await p.evaluate(() => reji.handXY()); await p.mouse.click(hx.x, hx.y)
await p.waitForTimeout(400); await p.screenshot({ path: `shots/${tag}6hand.png` })
await p.waitForTimeout(1500); await p.screenshot({ path: `shots/${tag}7next.png` })
console.log(JSON.stringify(await p.evaluate(() => ({ st: reji.G.st, ph: reji.G.ph, stats: reji.G.stats, led: reji.ledger() }))))
await p.evaluate(() => reji.setLeft(0.5)); await p.waitForTimeout(1800); await p.screenshot({ path: `shots/${tag}8closing.png` })
await p.waitForTimeout(4500); await p.screenshot({ path: `shots/${tag}9result.png` })
console.log('errs', errs)
await b.close(); server.kill()
