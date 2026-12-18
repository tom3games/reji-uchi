// 文言・商品・客・お金のデータ。処理は game.js
// 文言は T(ja, en, ko)
window.T = (ja, en, ko) => ({ ja, en, ko: ko || en })

// 商品。値段は円の整数。sz は絵の大きさ（1 が普通）、lv はこの段階から出る
window.ITEMS = [
  { k: 'onigiri', p: 178, sz: 0.9, lv: 0, n: T('おにぎり 鮭', 'Salmon onigiri', '연어 주먹밥') },
  { k: 'melonpan', p: 158, sz: 0.95, lv: 0, n: T('メロンパン', 'Melon bread', '멜론빵') },
  { k: 'tea', p: 158, sz: 1.05, lv: 0, n: T('緑茶', 'Green tea', '녹차') },
  { k: 'coffee', p: 140, sz: 0.82, lv: 0, n: T('缶コーヒー', 'Canned coffee', '캔커피') },
  { k: 'chips', p: 168, sz: 1.0, lv: 0, n: T('ポテトチップス', 'Potato chips', '감자칩') },
  { k: 'noodle', p: 248, sz: 0.95, lv: 0, n: T('カップ麺', 'Cup noodles', '컵라면') },
  { k: 'banana', p: 108, sz: 0.95, lv: 0, n: T('バナナ', 'Banana', '바나나') },
  { k: 'choco', p: 138, sz: 0.9, lv: 0, n: T('板チョコ', 'Chocolate bar', '판초콜릿') },
  { k: 'pudding', p: 228, sz: 0.85, lv: 1, n: T('プリン', 'Pudding', '푸딩') },
  { k: 'ice', p: 298, sz: 0.85, lv: 1, n: T('バニラアイス', 'Vanilla ice cream', '바닐라 아이스크림') },
  { k: 'sand', p: 348, sz: 0.95, lv: 1, n: T('たまごサンド', 'Egg sandwich', '에그 샌드위치') },
  { k: 'milk', p: 268, sz: 1.0, lv: 1, n: T('牛乳', 'Milk', '우유') },
  { k: 'eggs', p: 278, sz: 1.05, lv: 1, n: T('たまご', 'Eggs', '달걀') },
  { k: 'bento', p: 598, sz: 1.12, lv: 2, n: T('からあげ弁当', 'Karaage bento', '가라아게 도시락') },
  { k: 'gyoza', p: 348, sz: 1.0, lv: 2, n: T('冷凍ぎょうざ', 'Frozen gyoza', '냉동 만두') },
  { k: 'tissue', p: 198, sz: 1.02, lv: 2, n: T('ティッシュ', 'Tissues', '티슈') },
  { k: 'umbrella', p: 770, sz: 1.3, lv: 2, n: T('ビニール傘', 'Plastic umbrella', '비닐우산') },
]

// お金（円）
window.DENOMS = [10000, 5000, 1000, 500, 100, 50, 10, 5, 1]
// 開店時のレジの中（合計 50,000円）
window.START_DRAWER = { 10000: 0, 5000: 2, 1000: 25, 500: 16, 100: 50, 50: 20, 10: 80, 5: 20, 1: 100 }

// 客の性格。mul は待てる時間の倍率、honest は多く渡されたら返す、notice は少なく渡されたら気づく
window.PERSONA = {
  rush: { mul: 0.72, honest: false, notice: true },
  angry: { mul: 0.88, honest: false, notice: true },
  plain: { mul: 1.1, honest: true, notice: true },
  kind: { mul: 1.6, honest: true, notice: false },
  coins: { mul: 2.1, honest: true, notice: false },
  tanuki: { mul: 1.3, honest: false, notice: true },
}

// 客。絵は img/<k>.webp、angry は怒った顔、search は小銭を探す顔。v は声の組（snd/v_<v>_*.mp3）。pay は払い方のくせ
window.CUST = [
  { k: 'obachan', angry: 'obachan_x', p: 'rush', v: 'fmid', pay: 'next', name: T('せっかちなおばさん', 'Impatient lady', '성급한 아주머니') },
  { k: 'c_k', angry: 'c_k_x', p: 'angry', v: 'mmid', pay: 'big', name: T('酔ったサラリーマン', 'Drunk salaryman', '취한 회사원') },
  { k: 'c_a', angry: 'c_a_x', p: 'angry', v: 'mold', pay: 'exact', name: T('がま口のおじいさん', 'Grumpy grandpa', '동전지갑 할아버지') },
  { k: 'obaachan', search: 'obaachan_x', p: 'coins', v: 'fold', pay: 'coins', name: T('小銭を探すおばあちゃん', 'Coin-hunting granny', '동전 찾는 할머니') },
  { k: 'c_d', p: 'kind', v: 'fyoung', pay: 'next', name: T('やさしい会社員', 'Kind office worker', '상냥한 회사원') },
  { k: 'n_santa', p: 'kind', v: 'mold', pay: 'mid', name: T('仕事帰りのサンタ', 'Santa, off the clock', '퇴근한 산타') },
  { k: 'n_tourist', p: 'kind', v: 'mmid', pay: 'big', name: T('旅行中のお兄さん', 'Backpacker', '여행 중인 형') },
  { k: 'c_h', angry: 'c_h_x', p: 'rush', v: 'mmid', pay: 'next', name: T('バイク帰りのお兄さん', 'Biker', '바이크 타는 형') },
  { k: 'c_l', angry: 'c_l_x', p: 'rush', v: 'fmid', pay: 'mid', name: T('電話中のお姉さん', 'Woman on the phone', '통화 중인 언니') },
  { k: 'n_babyface', p: 'plain', v: 'mmid', pay: 'adjust', name: T('ふつうのお兄さん', 'Regular guy', '평범한 형') },
  { k: 'c_f', p: 'plain', v: 'fyoung', pay: 'adjust', name: T('エコバッグの学生', 'Eco-bag student', '에코백 학생') },
  { k: 'y_tanuki', p: 'tanuki', v: 'tanuki', pay: 'leaf', name: T('たぬき', 'Tanuki', '너구리') },
]

// 吹き出し（イライラ・怒り）
window.LINES = {
  rush: { m2: [T('ちょっと、急いでくれる？', 'Can you hurry up?', '좀 서둘러 줄래요?'), T('まだなの？', 'Still not done?', '아직이에요?')], m3: [T('後ろも並んでるんだけど！', 'There\'s a line behind me!', '뒤에도 줄 서 있거든요!')] },
  angry: { m2: [T('早くしてくれよ', 'Come on, faster.', '빨리 좀 해'), T('ちっ', 'Tch.', '쯧')], m3: [T('何やってんだよ！', 'What are you doing?!', '뭐 하는 거야!')] },
  plain: { m2: [T('……まだかな', '...Almost?', '……아직인가')], m3: [T('すみません、急いでるんですけど', 'Sorry, I\'m in a hurry.', '죄송한데 좀 급해서요')] },
  kind: { m2: [T('ゆっくりで大丈夫ですよ', 'Take your time.', '천천히 하셔도 돼요')], m3: [T('……あの、大丈夫ですか？', '...Um, are you okay?', '……저기, 괜찮으세요?')] },
  coins: { m2: [T('ゆっくりでいいのよ', 'No rush, dear.', '천천히 해도 돼')], m3: [T('若い人は大変ねぇ', 'You young folks work so hard.', '젊은 사람은 고생이네')] },
  tanuki: { m2: [T('早くするポン', 'Hurry up, pon.', '빨리 해라 퐁')], m3: [T('化けの皮がはがれるポン！', 'My disguise is slipping, pon!', '변신이 풀린다 퐁!')] },
}
window.SAY = {
  search: T('小銭があったはずなんだけど……', 'I know I had some coins...', '동전이 있었을 텐데……'),
  over: T('あの、お釣り多いですよ', 'Um, that\'s too much change.', '저기, 거스름돈이 많은데요'),
  short: T('お釣り、足りないんだけど', 'You shorted me.', '거스름돈 모자라는데요'),
  shortAngry: T('足りねぇだろ！ちゃんと確認してる？', 'That\'s short! Did you even count?!', '모자라잖아! 제대로 세긴 한 거야?'),
  pocket: T('（にやり）', '(smirks)', '(씨익)'),
  leaf: T('ポ、ポン!?', 'P-pon?!', '퐁, 퐁!?'),
  adjust: n => T(`${n}円あります`, `I've got the ${n} yen.`, `${n}엔 있어요`),
  checkReal: T('本物ですけど？', 'It\'s real, you know.', '진짜거든요?'),
}

window.RANKS = [
  { min: 1300, t: T('店長候補', 'Future manager', '점장 후보'), c: T('「明日から社員ね」と言われた', '"You start full-time tomorrow."', '"내일부터 정직원이야"라는 말을 들었다') },
  { min: 750, t: T('頼れる夜勤', 'Reliable night shift', '믿음직한 야간 알바'), c: T('店長がシフトを増やしてきた', 'The manager gave you more shifts.', '점장이 근무를 늘려 줬다') },
  { min: 420, t: T('ふつうのバイト', 'Regular part-timer', '평범한 알바'), c: T('可もなく不可もなく、時給1,100円', 'Not bad, not great. ¥1,100 an hour.', '무난하다. 시급 1,100엔') },
  { min: 160, t: T('研修中', 'Trainee', '연수 중'), c: T('名札に「研修中」のシールが貼られた', 'A "TRAINEE" sticker went on your name tag.', '명찰에 "연수 중" 스티커가 붙었다') },
  { min: -1e9, t: T('シフトを外された', 'Taken off the schedule', '근무표에서 빠졌다'), c: T('グループLINEから外された', 'Removed from the staff group chat.', '직원 단톡방에서 내보내졌다') },
]

// 結果のカード「店のグループLINE」。RANKS と同じ並び（上から評価の高い順）。答え・ヒントは書かない
window.NAMES = { m: T('店長', 'Manager', '점장'), s: T('先輩', 'Coworker', '선배') }
window.CHAT = [
  [{ w: 'm', t: T('今夜のレジ、完璧だったな', 'Flawless register tonight.', '오늘 계산대 완벽했어') }, { w: 's', t: T('夜はもう任せていい？', 'Can I leave nights to you?', '야간은 이제 맡겨도 되지?') }, { w: 'me', t: T('おつかれさまです！', 'Thanks, good night!', '수고하셨습니다!') }],
  [{ w: 's', t: T('今夜のレジ、安心して見てられた', 'Watching you tonight was stress-free.', '오늘 계산대 안심하고 봤어') }, { w: 'm', t: T('来週もシフト入れとくよ', 'Putting you on next week too.', '다음 주도 근무 넣어 둘게') }],
  [{ w: 'm', t: T('おつかれ。明日も同じ時間でよろしく', 'Good work. Same time tomorrow.', '수고. 내일도 같은 시간에') }, { w: 's', t: T('終電のあとは毎日こんな感じだよ', 'After the last train, it\'s always like this.', '막차 뒤엔 매일 이래') }],
  [{ w: 's', t: T('今夜のレジ、にぎやかだったね', 'Lively night at the register.', '오늘 계산대 시끌벅적했네') }, { w: 'm', t: T('名札のシールはもう少しそのままで', 'The sticker stays on your name tag a bit longer.', '명찰 스티커는 조금 더 붙여 둬') }, { w: 's', t: T('ドンマイ！', 'You\'ll be fine!', '힘내!') }],
  [{ w: 'm', t: T('来週のシフト表、更新したよ', 'Updated next week\'s schedule.', '다음 주 근무표 업데이트했어') }, { w: 's', t: T('……名前、なかったよ', '...Your name wasn\'t on it.', '……네 이름 없던데') }, { w: 'sys', t: T('店長があなたを退会させました', 'The manager removed you from the group', '점장이 당신을 내보냈습니다') }],
]

window.UI = {
  title: T('レジ打ち', 'REGISTER RUSH', '계산대 러시'),
  titleA: T('レジ', 'REGISTER', '계산대'),
  titleB: T('打ち', 'RUSH', '러시'),
  tag: T('LAST TRAIN RUSH 00:40', 'LAST TRAIN RUSH 00:40', 'LAST TRAIN RUSH 00:40'),
  sub: T('終電のあと、コンビニのレジに行列', 'After the last train, a line at the register', '막차가 끊긴 뒤, 편의점 계산대에 긴 줄'),
  start: T('レジに入る', 'Clock in', '계산대에 서기'),
  how: T('遊び方', 'How to play', '하는 법'),
  how1: T('左のカゴの商品を、指でなぞってスキャナーに通す', 'Swipe each item from the left basket across the scanner.', '왼쪽 바구니의 상품을 손가락으로 끌어 스캐너에 통과시킨다'),
  how2: T('「会計」を押すと、お客さんがお金を出す', 'Press CHECKOUT and the customer pays.', '"계산"을 누르면 손님이 돈을 낸다'),
  how3: T('レジからお札と小銭をタップしてお釣りを作り「お渡し」', 'Tap bills and coins in the drawer to make change, then HAND OVER.', '금고에서 지폐와 동전을 눌러 거스름돈을 만들고 "건네기"'),
  how4: T('90秒で何人さばけるか。最後にレジ締めで現金を数える', '90 seconds. At closing, the cash gets counted.', '90초 동안 몇 명을 받을까. 마지막에 정산으로 현금을 센다'),
  how5: T('怪しいお札は、さわって確かめられる', 'Suspicious bill? Tap it to check.', '수상한 지폐는 눌러서 확인할 수 있다'),
  close: T('とじる', 'Close', '닫기'),
  left: T('残り', 'TIME', '남은 시간'),
  served: T('客', 'GUESTS', '손님'),
  sales: T('売上', 'SALES', '매출'),
  combo: T('連続', 'COMBO', '연속'),
  total: T('合計', 'TOTAL', '합계'),
  checkout: T('会計', 'CHECKOUT', '계산'),
  recv: T('お預かり', 'Received', '받은 돈'),
  bill: T('お会計', 'Total', '결제액'),
  change: T('お釣り', 'Change', '거스름돈'),
  hand: T('お渡し', 'HAND OVER', '건네기'),
  closed: T('営業終了', 'CLOSED', '영업 종료'),
  actual: T('レジ内の現金', 'Cash in drawer', '금고 안 현금'),
  should: T('あるべき現金', 'Should be', '있어야 할 현금'),
  diff: T('過不足', 'Over / short', '과부족'),
  leafTurn: T('1万円札が葉っぱになっていた', 'A ¥10,000 bill turned into a leaf', '1만 엔 지폐가 나뭇잎이 되어 있었다'),
  again: T('もう一回', 'Again', '한 번 더'),
  post: T('Xでポスト', 'Post on X', 'X에 올리기'),
  rCust: T('お客さん', 'Customers', '손님'),
  rOk: T('正しく会計', 'Clean checkouts', '정확한 계산'),
  rMiss: T('スキャン漏れ', 'Missed scans', '스캔 누락'),
  rWrong: T('お釣り間違い', 'Wrong change', '거스름돈 실수'),
  rSales: T('売上', 'Sales', '매출'),
  rChange: T('正しく渡したお釣り', 'Correct change', '정확한 거스름돈'),
  rCaught: T('見破ったたぬき', 'Tanuki caught', '간파한 너구리'),
  rBest: T('自己ベスト', 'Best', '최고 기록'),
  rNew: T('自己ベスト更新', 'NEW BEST', '최고 기록 갱신'),
  rScore: T('点数', 'Score', '점수'),
  rBook: T('来店した客', 'Customers met', '만난 손님'),
  store: T('よふかしマート 横丁店', 'YOFUKASHI MART', '요후카시 마트'),
  group: T('よふかしマート 夜勤 (4)', 'Yofukashi Mart Night Crew (4)', '요후카시 마트 야간조 (4)'),
  slip: T('レジ点検 精算', 'REGISTER CLOSING REPORT', '계산대 정산'),
  person: T('人', ' ', '명'),
  times: T('回', ' ', '회'),
  items: T('点', ' ', '개'),
  hashtag: '#レジ打ちゲーム',
  shareA: T('終電後のコンビニでレジ打ち90秒', '90 seconds on a convenience store register', '편의점 계산대 90초'),
  zero: T('1円も狂いなし', 'Not a single yen off', '1엔도 틀리지 않았다'),
  loading: T('レジを開けています', 'Opening the register', '계산대 여는 중'),
  tutScan: T('なぞってスキャナーへ', 'Swipe it over the scanner', '끌어서 스캐너로'),
  rush: T('終電が出た', 'LAST TRAIN GONE', '막차 끊김'),
  rushSub: T('行列が来る', 'Here comes the line', '줄이 밀려온다'),
  line: T('列', 'Line', '줄'),
  tutCash: T('お札と小銭をタップ', 'Tap bills and coins', '지폐와 동전을 탭'),
}
