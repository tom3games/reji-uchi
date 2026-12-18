// 客の反応の声（言葉でなく声だけ）を VOICEVOX（localhost:50021）で作る。node art/make-voice.mjs
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const D = new URL('../', import.meta.url).pathname, VV = 'http://localhost:50021', tmp = process.env.TMPDIR || '/tmp'
const V = {
  fmid: { irk: [20, 'はぁ…', 'もう…'], mad: [78, 'はぁーっ！', 'んもうっ！'], ok: [20, 'ふん', 'はい'], pitch: -0.03 },
  mmid: { irk: [82, 'ちっ', 'はぁ…'], mad: [82, 'おいっ！', 'ああっ？！'], ok: [13, 'おう', 'うっす'], pitch: 0 },
  mold: { irk: [42, 'んん…', 'むぅ…'], mad: [42, 'ぬおぉっ！', 'むぐぅっ！'], ok: [42, 'ほい', 'うむ'], pitch: 0 },
  fold: { irk: [80, 'あらまぁ', 'えぇと…'], mad: [80, 'あらあら…', 'まぁまぁ…'], ok: [80, 'ふふふ', 'はいはい'], pitch: -0.07 },
  fyoung: { irk: [14, 'あ…', 'えっと…'], mad: [14, 'えぇ…？', 'うそ…'], ok: [14, 'ふふっ', 'あっ、はい'], pitch: 0 },
  tanuki: { irk: [12, 'ぽん…', 'ぽんぽん…'], mad: [34, 'ぽぉーんっ！', 'ぽんっ！？'], ok: [32, 'ぽーん', 'ぽんぽこ'], pitch: 0.02 },
}
for (const [g, v] of Object.entries(V)) for (const t of ['irk', 'mad', 'ok']) {
  const [spk, ...texts] = v[t]
  for (let i = 0; i < texts.length; i++) {
    const q = await (await fetch(`${VV}/audio_query?speaker=${spk}&text=${encodeURIComponent(texts[i])}`, { method: 'POST' })).json()
    const loud = t === 'mad'
    q.speedScale = loud ? 1.1 : 1.0; q.intonationScale = loud ? 1.7 : 1.3; q.pitchScale = v.pitch + (loud ? 0.03 : 0)
    if (/ー|ぉ|…/.test(texts[i])) for (const ph of q.accent_phrases) for (const m of ph.moras) m.vowel_length *= 1.3
    q.prePhonemeLength = 0.02; q.postPhonemeLength = 0.06; q.outputSamplingRate = 24000
    const w = Buffer.from(await (await fetch(`${VV}/synthesis?speaker=${spk}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q) })).arrayBuffer())
    const wav = `${tmp}/vv_${g}${t}${i}.wav`; writeFileSync(wav, w)
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-af', 'highpass=f=90,loudnorm=I=-16:TP=-1.5', '-ar', '24000', '-ac', '1', '-b:a', '56k', `${D}snd/v_${g}_${t}${i}.mp3`])
  }
  console.log('ok', g)
}
