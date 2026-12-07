// 인식용 이미지 크기별 속도·정확도 비교: samples/ 의 진짜 캡처 + 가짜 기프티콘을 여러 폭으로 읽어봄
// 쓰는 법: 저장소 맨 위에서 python3 -m http.server 8765, 이 폴더에서 node ocr-speed.js [폭들...]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, 'node_modules');
const widths = process.argv.slice(2).map(Number).filter(Boolean);
const W = widths.length ? widths : [1400, 1000, 720, 600, 420];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  await ctx.route('https://cdn.jsdelivr.net/**', async r => {
    const p = new URL(r.request().url()).pathname.replace(/^\/npm\//, '').replace(/^(@[^/]+\/[^@/]+|[^@/]+)@[^/]+/, '$1');
    const f = path.join(NM, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404 });
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'application/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('ERR', e.message));
  await page.goto('http://localhost:8765/');
  await page.evaluate(() => getWorker());
  const files = fs.readdirSync(path.join(__dirname, 'samples')).map(f => path.join(__dirname, 'samples', f));
  if (fs.existsSync(path.join(__dirname, 'sample.png'))) files.push(path.join(__dirname, 'sample.png'));
  for (const f of files) {
    const b64 = fs.readFileSync(f).toString('base64');
    for (const w of W) {
      const out = await page.evaluate(async ([b64, w]) => {
        const blob = await (await fetch('data:image/png;base64,' + b64)).blob();
        const worker = await getWorker();
        const t0 = performance.now();
        const cv = await shrink(blob, w);
        const { data } = await worker.recognize(cv);
        const ms = performance.now() - t0;
        const r = parseGifticon(data.text, data.lines);
        return { ms: Math.round(ms), size: `${cv.width}x${cv.height}`, r: { exp: r.expiry, brand: r.brand, name: r.name, code: r.code } };
      }, [b64, w]);
      console.log(path.basename(f), String(w).padStart(5), out.size.padEnd(10), String(out.ms).padStart(6) + 'ms', JSON.stringify(out.r));
    }
  }
  await b.close();
})();
