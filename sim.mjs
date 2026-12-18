import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// 遊び方ごとの点の分布。人の速さで動く bot を種を変えて回す。node sim.mjs
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const ROOT = import.meta.dirname, PORT = 5463
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const b = await chromium.launch(MUTE_LAUNCH), ctx = await b.newContext(); await muteContext(ctx)
const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/?lang=ja`); await p.waitForFunction(() => window.__rejiReady)
const N = +(process.env.N || 12)
const BOTS = {
  // 丁寧: 全部通して最少の枚数で正確に。1品0.9秒・考える1.4秒・1枚0.45秒
  careful: { item: 0.9, think: 1.4, piece: 0.45, skip: 0, err: 0, inspect: 0.7 },
  // 上手い人
  pro: { item: 0.6, think: 0.8, piece: 0.32, skip: 0, err: 0, inspect: 0.9 },
  // 急ぐ: 最後の1品を30%で通し忘れる・10回に1回お釣りを10円まちがえる
  rush: { item: 0.6, think: 0.7, piece: 0.35, skip: 0.3, err: 0.1, inspect: 0 },
  // 雑なお釣り: 1円玉・5円玉を省いて渡す
  sloppy: { item: 0.8, think: 0.9, piece: 0.4, skip: 0, err: 0, cut: true, inspect: 0 },
  // 二度打ち: pro と同じ腕で、dup=1 なら全部の商品を2回、dup=2 なら見た目で間抜けそうな客（eye 0）にだけ2回、dup=4 なら全部4回
  dupall: { item: 0.6, think: 0.8, piece: 0.32, skip: 0, err: 0, inspect: 0.9, dup: 1 },
  dupsmart: { item: 0.6, think: 0.8, piece: 0.32, skip: 0, err: 0, inspect: 0.9, dup: 2 },
  dupmax: { item: 0.6, think: 0.8, piece: 0.32, skip: 0, err: 0, inspect: 0.9, dup: 4 },
  // 会計だけ連打
  mash: { item: 0, think: 0.5, piece: 0.4, skip: 1, all: true, err: 0, inspect: 0 },
}
const out = {}
for (const [name, B] of Object.entries(BOTS)) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue
  const rows = []
  for (let k = 0; k < N; k++) {
    rows.push(await p.evaluate(async ([B, sd]) => {
      const R = window.reji, G = R.G; let rs = sd * 7919 + 1
      const r = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647 }
      R.pause(true); R.start(sd)
      const wait = sec => R.step(Math.max(1, Math.round(sec * 60 * (0.8 + r() * 0.4))))
      const until = (f, max = 900) => { for (let i = 0; i < max && !f(); i++) R.step(1) }
      let guard = 0
      while (G.st === 'play' && guard++ < 200) {
        until(() => G.ph === 'scan' || G.st !== 'play'); if (G.st !== 'play') break
        const c = G.cust, items = c.items.slice()
        const skipLast = !B.all && r() < B.skip
        for (let i = 0; i < items.length; i++) { if (B.all) break; if (skipLast && i === items.length - 1) break; wait(B.item); if (G.st !== 'play') break; R.scan(items[i]); const extra = B.dup === 1 ? 1 : B.dup === 2 ? (c.eye === 0 ? 1 : 0) : B.dup === 4 ? 3 : 0; for (let e = 0; e < extra; e++) { wait(0.3); R.scan(items[i]) } }
        if (G.st !== 'play') break
        wait(0.3); R.checkout()
        until(() => G.ph === 'change' || G.ph === 'leave' || G.st !== 'play'); if (G.st !== 'play') break
        if (G.ph !== 'change') continue
        if (c.def.k === 'y_tanuki' && r() < B.inspect) { R.inspect(); until(() => G.cust !== c || G.st !== 'play', 600); continue }
        let due = c.due; if (B.cut) due -= due % 10; if (r() < B.err) due += r() < 0.5 ? 10 : -10
        wait(B.think)
        const give = amt => { const plan = R.plan(Math.max(0, amt)) || []; for (const d of plan) { wait(B.piece); if (G.st !== 'play') return; R.take(d) } }
        give(due); if (G.st !== 'play') break
        wait(0.3); R.hand()
        until(() => G.ph !== 'hand' || G.st !== 'play', 200)
        if (G.ph === 'change' && G.cust === c) { // 客に言われて直す
          wait(1.0); while (G.picked.length) R.untake(0); give(c.due); wait(0.3); R.hand()
        }
        until(() => G.cust !== c || G.st !== 'play', 400)
      }
      until(() => G.st === 'result', 2000)
      const s = G.stats; return { score: s.score, rank: s.rank && s.rank.t.ja, served: s.served, ok: s.ok, diff: s.diff, miss: s.missN, wrong: s.wrong, caught: s.caught, leaves: s.leaves, gain: s.dupGain, dup: s.dup, dupCaught: s.dupCaught }
    }, [B, 1000 + k]))
  }
  rows.sort((a, b) => a.score - b.score)
  const med = rows[rows.length >> 1], ranks = {}
  rows.forEach(r => ranks[r.rank] = (ranks[r.rank] || 0) + 1)
  const gm = Math.round(rows.reduce((a, r) => a + (r.gain || 0), 0) / rows.length); const mean = Math.round(rows.reduce((a, r) => a + r.score, 0) / rows.length); out[name] = { gm, mean, dup: med.dup, dupCaught: med.dupCaught, min: rows[0].score, med: med.score, max: rows.at(-1).score, served: med.served, ok: med.ok, diff: med.diff, ranks }
  console.log(name.padEnd(8), JSON.stringify(out[name]))
}
await b.close(); server.kill()
