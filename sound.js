// 音の割り当て（全部録音素材。出所は CREDITS.md）。game.js は Snd.sfx(名前) / Snd.voice(声の組, 種類) / Snd.setTrack を呼ぶ
(() => {
  const KEY = 'ru_mute'
  try { Snd.muted = localStorage.getItem(KEY) === '1' } catch (e) {}
  const setM = Snd.setMute
  Snd.setMute = function (m) { setM.call(this, m); try { localStorage.setItem(KEY, m ? '1' : '0') } catch (e) {} }
  const V = {}
  for (const g of ['fmid', 'mmid', 'mold', 'fold', 'fyoung', 'tanuki']) for (const t of ['irk', 'mad', 'ok']) V[`v_${g}_${t}`] = [0, 1].map(i => `snd/v_${g}_${t}${i}.mp3`)
  Snd.def({
    scan1: 'snd/scan1.mp3', scan2: 'snd/scan2.mp3', drawer: 'snd/drawer.mp3', drclose: 'snd/drclose.mp3', key: 'snd/key.mp3',
    coin: ['snd/coinput1.mp3', 'snd/coinput2.mp3', 'snd/coinput3.mp3'], coins: 'snd/coins.mp3', coinsH: 'snd/coins_h1.mp3', coinDrop: 'snd/coin.mp3',
    bill: ['snd/bill1.mp3', 'snd/bill2.mp3'], billput: 'snd/billput.mp3', paper: 'snd/paper1.mp3', put: 'snd/put.mp3', wood: 'snd/wood.mp3', plop: 'snd/plop.mp3',
    chime1: 'snd/chime1.mp3', chime2: 'snd/chime2.mp3', dooropen: 'snd/dooropen.mp3', doorclose: 'snd/doorclose.mp3',
    fumble: ['snd/fumble1.mp3', 'snd/fumble2.mp3'], ok: 'snd/ok.mp3', ng: 'snd/ng.mp3', stamp: 'snd/stamp1.mp3', slam: 'snd/slam.mp3', thwack: 'snd/thwack.mp3', complaint: 'snd/complaint.mp3', refuse: 'snd/refuse.mp3',
    ...V,
  })
  const init0 = Snd.init
  Snd.init = function () { const first = !this.ctx; init0.call(this); if (first && this.ctx) for (const k in this.loops) { const l = this.loops[k]; if (l && l.url && !l.node) this.loop(k, l.url, l.vol) } }
  const CUE = {
    scan: [['scan2', { vol: 0.55, jitter: 0 }], ['scan1', { vol: 0.25, jitter: 0 }]],
    drop: [['put', { vol: 0.45 }]],
    back: [['plop', { vol: 0.4 }]],
    pay: [['key', { vol: 0.6, jitter: 0 }]],
    drawer: [['drawer', { vol: 0.75, jitter: 0 }]],
    close: [['drclose', { vol: 0.55 }]],
    coin: [['coin', { vol: 0.75 }]],
    bill: [['bill', { vol: 0.8 }]],
    unpick: [['coin', { vol: 0.4, rate: 0.9 }]],
    recv: [['billput', { vol: 0.7 }], ['coinsH', { vol: 0.5, delay: 0.12 }]],
    hand: [['coins', { vol: 0.6 }], ['billput', { vol: 0.5, delay: 0.08 }]],
    good: [['ok', { vol: 0.45 }]],
    bad: [['ng', { vol: 0.5 }]],
    door: [['chime1', { vol: 0.35, jitter: 0 }], ['chime2', { vol: 0.3, delay: 0.32, jitter: 0 }]],
    leave: [['doorclose', { vol: 0.35, room: 0.3 }]],
    fumble: [0, 0.35, 0.8, 1.3].map(d => ['fumble', { vol: 0.5, delay: d }]),
    check: [['paper', { vol: 0.7 }]],
    leaf: [['thwack', { vol: 0.7, rate: 1.3 }], ['paper', { vol: 0.6, rate: 0.7, delay: 0.1 }]],
    slam: [['slam', { vol: 0.8, rate: 0.85 }]],
    stamp: [['stamp', { vol: 1 }]],
    count: [['coinsH', { vol: 0.5 }]],
    tick: [['key', { vol: 0.35, rate: 1.4, jitter: 0 }]],
  }
  Snd.sfx = function (n) {
    this.played[n] = (this.played[n] || 0) + 1
    if (!this.ctx) return
    for (const [k, o] of CUE[n] || []) this.play(k, o)
  }
  // 客の声（言葉でなく声だけ。全言語で同じ）
  Snd.voice = function (g, t) {
    const k = `v_${g}_${t}`; this.played[k] = (this.played[k] || 0) + 1
    if (!this.ctx || !this.files[k]) return
    this.play(k, { vol: t === 'mad' ? 0.95 : 0.8, jitter: 0.03 })
  }
  // 曲は入れない。冷蔵庫のうなりと外の通り
  Snd.setTrack = function (t) {
    this.track = t; this.played['bgm:' + t] = (this.played['bgm:' + t] || 0) + 1
    this.loop('amb', 'snd/hum.mp3', t === 'end' ? 0.12 : 0.2, 1)
    this.loop('bed', 'snd/street.mp3', t === 'end' ? 0.05 : 0.08, 1)
  }
})()
