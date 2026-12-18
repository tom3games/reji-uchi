// 結果画面のカード群の下端・上端を測る。node measure.mjs
import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 5483
const server = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const b = await chromium.launch(MUTE_LAUNCH)
for (const [w, h] of [[375, 553], [402, 690], [390, 844]]) for (const lang of ['ja', 'en', 'ko']) {
  const ctx = await b.newContext({ locale: 'ja-JP', viewport: { width: w, height: h } }); await muteContext(ctx)
  const p = await ctx.newPage()
  await p.goto(`http://localhost:${PORT}/?lang=${lang}`); await p.waitForFunction(() => window.__rejiReady, null, { timeout: 15000 })
  await p.click('#bStart'); await p.waitForTimeout(600)
  await p.evaluate(() => reji.setLeft(0.05)); await p.waitForFunction(() => reji.G.st === 'result', null, { timeout: 15000 }); await p.waitForTimeout(400)
  console.log(w, h, lang, await p.evaluate(() => { const e = document.getElementById('car') || document.getElementById('slip'); const r = e.getBoundingClientRect(); const bt = document.querySelector('.endBtns').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(bt.top), Math.round(bt.bottom)].join(' ') }))
  await ctx.close()
}
await b.close(); server.kill()
