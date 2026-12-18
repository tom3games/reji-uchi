import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// SNS 用画像 og.png（1200x630）。遊んでいる一番の場面（怒った客・開いたレジ）＋題名。node og.mjs
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
const ROOT = import.meta.dirname, PORT = 5464
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const b = await chromium.launch(MUTE_LAUNCH)
const c1 = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 }); await muteContext(c1)
const p = await c1.newPage(); await p.goto(`http://localhost:${PORT}/?lang=ja`); await p.waitForFunction(() => window.__rejiReady)
await p.evaluate(() => localStorage.setItem('ru_tut', '2'))
await p.reload(); await p.waitForFunction(() => window.__rejiReady); await p.waitForTimeout(500)
await p.click('#bStart'); await p.waitForFunction(() => reji.G.ph === 'scan')
await p.evaluate(() => { reji.swap('obachan'); reji.cust().items.forEach(i => reji.scan(i)) })
await p.evaluate(() => reji.checkout()); await p.waitForFunction(() => reji.G.ph === 'change', null, { timeout: 8000 }); await p.waitForTimeout(400)
await p.evaluate(() => { reji.take(500); reji.take(100); reji.take(10); reji.pause(true); const c = reji.cust(); c.img = 'obachan_x'; c.mood = 3; c.said = 3
  const b = document.getElementById('bubble'); b.textContent = '後ろも並んでるんだけど！'; b.className = 'rage'; b.hidden = false; b.style.animation = 'none' })
await p.waitForTimeout(300)
const shot = (await p.screenshot()).toString('base64')
const bg = readFileSync(ROOT + '/img/bg.webp').toString('base64')
const c2 = await b.newContext({ viewport: { width: 1200, height: 630 } }); await muteContext(c2)
const o = await c2.newPage()
await o.setContent(`<html><head><link href="https://fonts.googleapis.com/css2?family=DotGothic16&family=Shippori+Mincho+B1:wght@800&family=Zen+Kaku+Gothic+New:wght@900&display=swap" rel="stylesheet"><style>
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;background:#07090a;position:relative;font-family:'Zen Kaku Gothic New',sans-serif}
.bg{position:absolute;inset:0;background:url(data:image/webp;base64,${bg}) center 40%/cover;filter:brightness(.45) blur(2px)}
.ph{position:absolute;left:70px;top:24px;width:300px;height:600px;border-radius:26px;overflow:hidden;border:6px solid #111;box-shadow:0 20px 50px #000;transform:rotate(-4deg)}
.ph img{width:100%;height:100%;object-fit:cover;object-position:top}
.t{position:absolute;left:450px;top:70px;right:40px;color:#fff}
.tag{display:inline-block;font-family:'DotGothic16';font-size:24px;letter-spacing:.18em;color:#9ff0c8;border:2px solid rgba(159,240,200,.5);padding:6px 14px;background:rgba(0,0,0,.5)}
h1{font-family:'Shippori Mincho B1';font-weight:800;font-size:190px;line-height:1.05;margin-top:18px;text-shadow:0 6px 24px #000;white-space:nowrap}
h1 span{color:#9ff0c8}
p{font-weight:900;font-size:40px;line-height:1.45;margin-top:18px;text-shadow:0 3px 12px #000}
p b{color:#ffd76b}
</style></head><body><div class="bg"></div><div class="ph"><img src="data:image/png;base64,${shot}"></div>
<div class="t"><div class="tag">LAST TRAIN RUSH 00:40</div><h1>レジ<span>打ち</span></h1><p>お釣りはレジから自分で出す。<br>1円でもズレたら<b>レジ締めでバレる</b></p></div></body></html>`)
await o.waitForTimeout(1500)
await o.screenshot({ path: ROOT + '/og.png' })
await b.close(); server.kill(); console.log('og.png')
