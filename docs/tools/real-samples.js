const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, 'node_modules');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  await ctx.route('https://cdn.jsdelivr.net/**', async r => {
    let p = new URL(r.request().url()).pathname.replace(/^\/npm\//, '').replace(/^(@[^/]+\/[^@/]+|[^@/]+)@[^/]+/, '$1');
    const f = path.join(NM, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404 });
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'application/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('ERR', e.message));
  await page.goto('http://localhost:8765/');
  if (process.env.V) await page.evaluate(() => { window.__V = 1; });
  const files = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(path.join(__dirname, 'samples')).map(f => path.join(__dirname, 'samples', f));
  for (const f of files) {
    const b64 = fs.readFileSync(f).toString('base64');
    const out = await page.evaluate(async b64 => {
      const blob = await (await fetch('data:image/jpeg;base64,' + b64)).blob();
      const t0 = performance.now(); const r = await readGifticon(blob);
      let lines = [];
      if (window.__V) { const w = await getWorker(); for (const W of [OCR_W, OCR_RETRY_W]) { const { data } = await w.recognize(await shrink(blob, W)); lines.push("--" + W); for (const l of data.lines) lines.push(`h=${Math.round(l.bbox.y1 - l.bbox.y0)} y=${Math.round(l.bbox.y0)} c=${Math.round(l.confidence)} | ${l.text.trim()}`); } }
      return { r: { ...r, cat: guessCat(r.brand, r.name), ms: Math.round(performance.now() - t0) }, lines };
    }, b64);
    console.log('==', f, JSON.stringify(out.r)); if (process.env.V) console.log(out.lines.join('\n'));
  }
  await b.close();
})();
