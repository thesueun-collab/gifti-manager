const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, 'node_modules');
const f4 = fs.readFileSync(path.join(NM, '@fontsource/noto-sans-kr/files/noto-sans-kr-korean-400-normal.woff2')).toString('base64');
const f7 = fs.readFileSync(path.join(NM, '@fontsource/noto-sans-kr/files/noto-sans-kr-korean-700-normal.woff2')).toString('base64');
const FONTCSS = `@font-face{font-family:N;font-weight:400;src:url(data:font/woff2;base64,${f4})}@font-face{font-family:N;font-weight:700;src:url(data:font/woff2;base64,${f7})}`;
// 시험용 기프티콘 그림들: [이름, 배경, 글자색, 줄들 [글, 크기, 굵기, y]]
const ONLY = process.env.ONLY;
const CASES0 = [
  ['kakao-label', '#fff', '#222', [['9:41', 30, 400, 50], ['선물함', 40, 700, 130], ['투썸플레이스', 34, 400, 860], ['스트로베리 초콜릿 생크림', 56, 700, 940], ['케이크 1호', 56, 700, 1015], ['교환처   투썸플레이스', 36, 400, 1400], ['유효기간   2027년 02월 10일', 36, 400, 1460], ['주문번호   1234567890', 36, 400, 1520]], {brand:'투썸플레이스', name:'스트로베리 초콜릿 생크림 케이크 1호', cat:'cafe'}],
  ['bracket', '#fff', '#111', [['[교촌치킨] 허니콤보+콜라1.25L', 44, 700, 900], ['유효기간 : 2027.03.01', 36, 400, 1400], ['쿠폰번호 : 9876 5432 1098', 36, 400, 1460]], {brand:'교촌치킨', name:'허니콤보+콜라1.25L', cat:'food'}],
  ['unknown-brand', '#fff', '#222', [['동네빵집 연남점', 34, 400, 860], ['소금빵 3개 세트', 58, 700, 940], ['교환처', 34, 400, 1380], ['동네빵집 연남점', 34, 400, 1430], ['유효기간', 34, 400, 1500], ['2027-01-20', 34, 400, 1550]], {brand:'동네빵집 연남', name:'소금빵 3개 세트', cat:'dessert'}],
  ['dark', '#1c1c1e', '#f2f2f2', [['메가MGC커피', 34, 400, 860], ['(ICE)아메리카노', 58, 700, 940], ['교환처 메가MGC커피', 34, 400, 1400], ['유효기간 2027.04.30', 34, 400, 1460]], {brand:'메가MGC커피', name:'(ICE)아메리카노', cat:'cafe'}],
  ['giftishow', '#fff', '#222', [['기프티쇼', 40, 700, 100], ['상품명 : 배스킨라빈스 파인트 아이스크림', 34, 400, 1380], ['사용처 : 배스킨라빈스', 34, 400, 1440], ['유효기간 : 2027.05.05', 34, 400, 1500]], {brand:'배스킨라빈스', name:'파인트 아이스크림', cat:'dessert'}],
];
const CASES = ONLY ? CASES0.filter(c => c[0] === ONLY) : CASES0;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  await ctx.route('https://cdn.jsdelivr.net/**', async r => {
    let p = new URL(r.request().url()).pathname.replace(/^\/npm\//, '').replace(/^(@[^/]+\/[^@/]+|[^@/]+)@[^/]+/, '$1');
    const f = path.join(NM, p);
    if (!fs.existsSync(f)) { console.log('MISSING', p); return r.fulfill({ status: 404 }); }
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'application/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('ERR', e.message));
  await page.goto('http://localhost:8765/');
  if (process.env.RAWCV) await page.evaluate(() => (window.RAWCV = 1));
  await page.addStyleTag({ content: FONTCSS });
  await page.evaluate(async () => { await document.fonts.load('700 40px N'); await document.fonts.load('400 40px N'); });
  let pass = 0;
  for (const [nm, bg, fg, rows, exp] of CASES) {
    const out = await page.evaluate(async ([bg, fg, rows]) => {
      const c = document.createElement('canvas'); c.width = 1080; c.height = 1700; const x = c.getContext('2d');
      x.fillStyle = bg; x.fillRect(0, 0, 1080, 1700); x.fillStyle = '#c96'; x.fillRect(290, 250, 500, 500);
      for (let i = 0; i < 90; i++) if ((i * 7) % 3) { x.fillStyle = fg; x.fillRect(150 + i * 8, 1130, (i % 4) + 2, 160); }
      x.fillStyle = fg;
      for (const [t, s, w, y] of rows) { x.font = `${w} ${s}px N`; x.fillText(t, 60, y); }
      const blob = await new Promise(r => c.toBlob(r));
      const [w, cv] = await Promise.all([getWorker(), window.RAWCV ? c : shrink(blob)]);
      const { data } = await w.recognize(cv);
      const r = parseGifticon(data.text, data.lines);
      return { ...r, cat: guessCat(r.brand, r.name), raw: data.text.slice(0, 400) };
    }, [bg, fg, rows]);
    const ok = out.brand === exp.brand && (out.name || '').replace(/\s/g,'') === exp.name.replace(/\s/g,'') && out.cat === exp.cat;
    if (ok) pass++;
    console.log(ok ? 'PASS' : 'FAIL', nm, JSON.stringify({ brand: out.brand, name: out.name, cat: out.cat, exp: out.expiry, code: out.code }));
    if (!ok) console.log('   raw:', JSON.stringify(out.raw));
  }
  console.log(`${pass}/${CASES.length}`);
  await b.close();
})();
