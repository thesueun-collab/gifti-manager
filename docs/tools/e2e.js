const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, 'node_modules');
const S = __dirname;
const font = fs.readFileSync(path.join(NM, '@fontsource/noto-sans-kr/files/noto-sans-kr-korean-400-normal.woff2')).toString('base64');
const font7 = fs.readFileSync(path.join(NM, '@fontsource/noto-sans-kr/files/noto-sans-kr-korean-700-normal.woff2')).toString('base64');
const FONTCSS = `@font-face{font-family:"Noto Sans KR";font-weight:400;src:url(data:font/woff2;base64,${font})}@font-face{font-family:"Noto Sans KR";font-weight:700 800;src:url(data:font/woff2;base64,${font7})}`;
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const logs = [];
  await ctx.route('https://cdn.jsdelivr.net/**', async r => {
    const u = new URL(r.request().url());
    // /npm/<pkg>@ver/path
    let p = u.pathname.replace(/^\/npm\//, '');
    p = p.replace(/^(@[^/]+\/[^@/]+|[^@/]+)@[^/]+/, '$1');
    const f = path.join(NM, p);
    logs.push('CDN ' + p + (fs.existsSync(f) ? '' : ' MISSING'));
    if (!fs.existsSync(f)) return r.fulfill({ status: 404 });
    const ct = f.endsWith('.js') ? 'application/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
    r.fulfill({ body: fs.readFileSync(f), contentType: ct, headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await ctx.newPage();
  page.on('console', m => logs.push('console ' + m.type() + ': ' + m.text()));
  page.on('pageerror', e => logs.push('PAGEERROR ' + e.message));

  // 1) 가짜 기프티콘 캡처 이미지 만들기
  await page.setContent(`<style>${FONTCSS}</style><canvas id=c width=1080 height=1900></canvas>`);
  await page.evaluate(async () => { await document.fonts.load('700 40px "Noto Sans KR"'); await document.fonts.load('400 40px "Noto Sans KR"'); });
  const png = await page.evaluate(() => {
    const c = document.getElementById('c'), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1080, 1900);
    x.fillStyle = '#fee500'; x.fillRect(0, 0, 1080, 140);
    x.fillStyle = '#000'; x.font = '700 44px "Noto Sans KR"'; x.fillText('카카오톡 선물하기', 60, 90);
    x.fillStyle = '#00704a'; x.fillRect(240, 220, 600, 600);
    x.fillStyle = '#222'; x.font = '400 40px "Noto Sans KR"'; x.fillText('스타벅스', 60, 920);
    x.font = '700 54px "Noto Sans KR"'; x.fillText('아이스 카페 아메리카노 T', 60, 1000);
    for (let i = 0; i < 95; i++) { if ((i * 7) % 3) { x.fillRect(140 + i * 8, 1080, (i % 4) + 2, 200); } }
    x.font = '400 44px "Noto Sans KR"'; x.fillText('9012 3456 7890 12', 330, 1340);
    x.fillStyle = '#555'; x.font = '400 38px "Noto Sans KR"';
    x.fillText('교환처   스타벅스', 60, 1460);
    x.fillText('유효기간   2027.01.15', 60, 1530);
    x.fillText('주문번호   20261103-55821', 60, 1600);
    return c.toDataURL('image/png');
  });
  fs.writeFileSync(S + '/sample.png', Buffer.from(png.split(',')[1], 'base64'));

  // 2) 앱 열기
  await page.goto('http://localhost:8765/');
  await page.addStyleTag({ content: FONTCSS });
  await page.waitForTimeout(500);
  await page.screenshot({ path: S + '/01-empty.png' });

  await page.click('#fab');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#addPhoto')]);
  await fc.setFiles(S + '/sample.png');
  await page.waitForFunction(() => /자동으로|찾지 못|못 했/.test(document.querySelector('#ocrMsg').textContent), null, { timeout: 120000 });
  const vals = await page.evaluate(() => ({ msg: ocrMsg.textContent, exp: fExpiry.value, brand: fBrand.value, name: fName.value, code: fCode.value, ext: fExt.checked }));
  console.log('OCR RESULT', JSON.stringify(vals));
  await page.screenshot({ path: S + '/02-edit.png' });
  await page.click('#editSave');
  await page.waitForTimeout(600);

  // 수동으로 2개 더 (곧 만료 / 사용완료)
  for (const [brand, name, add] of [['GS25', '바나나맛 우유', 2], ['배스킨라빈스', '파인트 아이스크림', 20], ['CGV', '2D 일반 관람권', 40], ['동네치킨집', '후라이드 반반', 10], ['메가커피', '아이스 아메리카노', 5]]) {
    await page.click('#fab'); await page.click('#addManual');
    await page.fill('#fBrand', brand); await page.fill('#fName', name);
    await page.evaluate(n => { const d = new Date(); d.setDate(d.getDate() + n); fExpiry.value = d.toISOString().slice(0, 10); }, add);
    await page.click('#editSave'); await page.waitForTimeout(400);
  }
  await page.waitForTimeout(2600);
  await page.screenshot({ path: S + '/03-list.png' });
  const cats = await page.$$eval('#cats button', bs => bs.map(b => b.textContent));
  console.log('CATS', JSON.stringify(cats));
  await page.click('#cats button[data-c=cafe]'); await page.waitForTimeout(200);
  console.log('CAFE', JSON.stringify(await page.$$eval('.gc .nm', e => e.map(x => x.textContent))));
  await page.screenshot({ path: S + '/03b-cafe.png' });
  await page.click('#cats button[data-c=all]');
  await page.click('#fab'); await page.click('#addManual'); await page.fill('#fBrand', '투썸');
  await page.evaluate(() => document.querySelector('#fCat').scrollIntoView());
  await page.screenshot({ path: S + '/03c-form.png' });
  console.log('FORM CAT', await page.$eval('#fCat input:checked', i => i.value));
  await page.click('#editClose');

  // 연장 테스트: 스타벅스 열기
  await page.click('.gc:has-text("스타벅스")'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + '/07-ext-before.png' });
  await page.click('#detExtend'); await page.click('#extQuick button[data-add="90"]');
  console.log('EXT DATE', await page.inputValue('#extDate'));
  await page.screenshot({ path: S + '/08-ext-sheet.png' });
  page.once('dialog', d => d.dismiss());
  await page.click('#extSave'); await page.waitForTimeout(800);
  console.log('AFTER', await page.$eval('#detBody .det-d', e => e.textContent), '|', await page.$eval('#detBody .ext-box .hint', e => e.textContent));
  await page.screenshot({ path: S + '/09-ext-after.png' });
  await page.click('#detClose');
  await page.click('.gc >> nth=0'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + '/04-detail.png' });
  // ICS 다운로드
  await page.click('#detCal');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#calIcs')]);
  await dl.saveAs(S + '/one.ics');
  await page.click('#detClose').catch(() => {});
  await page.keyboard.press('Escape');
  await page.click('nav.tabs button[data-tab=cal]'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + '/05-cal.png' });
  await page.click('nav.tabs button[data-tab=set]'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + '/06-set.png', fullPage: true });
  console.log(logs.filter(l => !/^CDN/.test(l)).join('\n') || 'no logs');
  await b.close();
})();
