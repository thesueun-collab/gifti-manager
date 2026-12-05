const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, 'node_modules');
(async () => {
  const b = await chromium.launch();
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
  const files = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(path.join(__dirname, 'samples')).map(f => path.join(__dirname, 'samples', f));
  for (const f of files) {
    const b64 = fs.readFileSync(f).toString('base64');
    const out = await page.evaluate(async b64 => {
      const blob = await (await fetch('data:image/jpeg;base64,' + b64)).blob();
      const [w, cv] = await Promise.all([getWorker(), shrink(blob)]);
      const { data } = await w.recognize(cv);
      const r = parseGifticon(data.text, data.lines);
      return { r: { ...r, cat: guessCat(r.brand, r.name) }, lines: data.lines.map(l => `${Math.round(l.confidence)} h${l.bbox.y1 - l.bbox.y0} y${l.bbox.y0} | ${l.text.trim()}`) };
    }, b64);
    console.log('==', f, JSON.stringify(out.r)); if (process.env.V) console.log(out.lines.join('\n'));
  }
  await b.close();
})();
