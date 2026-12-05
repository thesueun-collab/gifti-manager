const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, 'node_modules');
const S = __dirname;
const font = fs.readFileSync(path.join(NM, '@fontsource/noto-sans-kr/files/noto-sans-kr-korean-400-normal.woff2')).toString('base64');
const font7 = fs.readFileSync(path.join(NM, '@fontsource/noto-sans-kr/files/noto-sans-kr-korean-700-normal.woff2')).toString('base64');
const FONTCSS = `@font-face{font-family:"Noto Sans KR";font-weight:400;src:url(data:font/woff2;base64,${font})}@font-face{font-family:"Noto Sans KR";font-weight:700 800;src:url(data:font/woff2;base64,${font7})}`;
(async () => {
  const b = await chromium.launch();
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


  await page.setContent(`<style>${FONTCSS}</style><canvas id=c width=1080 height=1700></canvas>`);
  await page.evaluate(async () => { await document.fonts.load('700 40px "Noto Sans KR"'); await document.fonts.load('400 40px "Noto Sans KR"'); });
  const png = await page.evaluate(() => {
    const c = document.getElementById('c'), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1080, 1700);
    x.fillStyle = '#5a2d82'; x.fillRect(240, 120, 600, 460);
    x.fillStyle = '#222'; x.font = '400 40px "Noto Sans KR"'; x.fillText('올리브영', 60, 680);
    x.font = '700 54px "Noto Sans KR"'; x.fillText('모바일 금액권 30,000원', 60, 760);
    for (let i = 0; i < 95; i++) { if ((i * 7) % 3) { x.fillRect(140 + i * 8, 840, (i % 4) + 2, 200); } }
    x.font = '400 44px "Noto Sans KR"'; x.fillText('8800 1234 5678 9012', 300, 1100);
    x.fillStyle = '#555'; x.font = '400 38px "Noto Sans KR"';
    x.fillText('교환처   올리브영', 60, 1220);
    x.fillText('유효기간   2027.06.30', 60, 1290);
    x.fillText('잔액 조회는 매장에서 가능합니다', 60, 1360);
    return c.toDataURL('image/png');
  });
  fs.writeFileSync(S + '/sample-amt.png', Buffer.from(png.split(',')[1], 'base64'));
  await page.goto('http://localhost:8765/');
  await page.click('#fab');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#addPhoto')]);
  await fc.setFiles(S + '/sample-amt.png');
  await page.waitForFunction(() => /자동으로|찾지 못|못 했/.test(document.querySelector('#ocrMsg').textContent), null, { timeout: 120000 });
  console.log('OCR', JSON.stringify(await page.evaluate(() => ({ msg: ocrMsg.textContent, exp: fExpiry.value, brand: fBrand.value, name: fName.value, amt: fAmt.checked, face: fFace.value }))));
  await page.evaluate(() => document.querySelector('#amtBox').scrollIntoView());
  await page.screenshot({ path: S + '/20-amt-edit.png' });
  await page.click('#editSave'); await page.waitForTimeout(800);
  await page.click('.gc'); await page.waitForTimeout(300);
  for (const n of ['4500', '12000']) {
    await page.click('#detSpend'); await page.fill('#spendAmt', n); await page.waitForTimeout(100);
    if (n === '12000') await page.screenshot({ path: S + '/21-amt-spend.png' });
    await page.click('#spendSave'); await page.waitForTimeout(600);
  }
  await page.evaluate(() => document.querySelector('.amt-box').scrollIntoView());
  console.log('BOX', await page.$eval('.amt-box', e => e.innerText.replace(/\n/g, ' | ')));
  await page.screenshot({ path: S + '/22-amt-detail.png' });
  await page.click('#detClose'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + '/23-amt-list.png' });
  console.log(logs.filter(l => /ERR|error/.test(l)).join('\n') || 'no errors');
  await b.close();
})();
