// 結果のカード3枚を撮る。SIZE=375x553 LANG2=en RANK=0..4 node shot-cards.mjs
import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 5484, ROOT = import.meta.dirname
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const [w, h] = (process.env.SIZE || '390x844').split('x').map(Number), lang = process.env.LANG2 || 'ja'
const b = await chromium.launch(MUTE_LAUNCH)
const ctx = await b.newContext({ locale: 'ja-JP', viewport: { width: w, height: h }, deviceScaleFactor: 1 }); await muteContext(ctx)
const p = await ctx.newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(`http://localhost:${PORT}/?lang=${lang}`); await p.waitForFunction(() => window.__rejiReady, null, { timeout: 15000 })
await p.click('#bStart'); await p.waitForTimeout(700)
if (process.env.MAD) { await p.evaluate(() => { reji.swap('c_k') }); }
await p.evaluate(() => reji.setLeft(0.05)); await p.waitForFunction(() => reji.G.st === 'result', null, { timeout: 15000 }); await p.waitForTimeout(500)
if (process.env.RANK) await p.evaluate(r => { reji.G.stats.rank = RANKS[+r]; document.getElementById('lineC').innerHTML = ''; }, process.env.RANK).catch(() => {})
const tag = process.env.TAG || `${lang}-${w}x${h}`
for (let i = 0; i < 3; i++) {
  await p.waitForTimeout(450)
  await p.screenshot({ path: `shots/card-${tag}-${i + 1}.png` })
  await p.click('#cNext')
}
console.log('errs', errs)
await b.close(); server.kill()
