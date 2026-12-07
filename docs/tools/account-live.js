// 실제 서버(배포된 사이트 + Supabase)로 하는 계정 시험: 가입부터 계정 삭제까지. 시험 계정은 끝에 지워짐
// Supabase에서 Confirm email이 꺼져 있어야 함(메일이 나가지 않음)
// 쓰는 법: node docs/tools/account-live.js
const { chromium } = require('playwright');
const fs = require('fs');
const EMAIL = `gm-e2e-${Date.now()}@example.com`, PW = 'gmTest!2468', URL = 'https://gifti-manager.vercel.app/';
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, x); };
async function open(b, name) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log(name, 'PAGEERROR', e.message));
  p.on('response', r => { if (r.url().includes('supabase.co') && r.status() >= 400) console.log(name, 'NET', r.status(), r.url().replace(/^https:\/\/[^/]+/, '')); });
  p.on('dialog', d => d.accept());
  await p.goto(URL); await p.waitForTimeout(1500); return p;
}
const ids = p => p.evaluate(async () => (await GB.allItems()).map(i => `${i.id}${i.used ? '(used)' : ''}${i.image ? '+img' : ''}`).sort().join(','));
const until = async (p, want, ms = 20000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await ids(p); if (v === want) return v; await p.evaluate(() => syncNow()).catch(() => {}); await p.waitForTimeout(1500); } return v; };
const login = async (p, pw) => { await p.click('#authSeg [data-mode=in]'); await p.fill('#authEmail', EMAIL); await p.fill('#authPw', pw); await p.click('#authGo'); await p.waitForTimeout(4000); };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const A = await open(b, 'A');
  ok('A: login screen on first open', await A.isVisible('#authView'));
  // 로그인 없이 쓰다가 설정에서 가입 → 이 기기 기프티콘이 계정으로 올라감
  await A.click('#authSkip'); await A.waitForTimeout(300);
  await A.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#1A4862'; g.fillRect(0, 0, 200, 300);
    const img = await new Promise(r => c.toBlob(r));
    const d = new Date(); d.setDate(d.getDate() + 5);
    await saveItem({ id: 'e2e1', brand: '스타벅스', name: '아메리카노', expiry: GB.todayStr(d), image: img });
    await saveItem({ id: 'e2e2', brand: 'CU', name: '상품권', expiry: GB.todayStr(d) });
  });
  await A.click('nav.tabs [data-tab=set]'); await A.click('#accLogin');
  await A.fill('#authEmail', EMAIL); await A.fill('#authPw', PW); await A.click('#authGo'); await A.waitForTimeout(6000);
  ok('A: signed up', !(await A.isVisible('#authView')), await A.textContent('#authMsg'));
  await A.click('nav.tabs [data-tab=set]'); await A.waitForTimeout(300);
  ok('A: settings shows email', (await A.textContent('#accEmail')).includes(EMAIL));
  await A.screenshot({ path: require('os').tmpdir() + '/live-settings.png' });

  const B = await open(b, 'B');
  await B.fill('#authEmail', EMAIL); await B.fill('#authPw', 'other123'); await B.click('#authGo'); await B.waitForTimeout(3000);
  ok('B: existing email signup refused', /이미 가입/.test(await B.textContent('#authMsg')), await B.textContent('#authMsg'));
  await login(B, 'wrongpass1');
  ok('B: wrong password message', /맞지 않아요/.test(await B.textContent('#authMsg')), await B.textContent('#authMsg'));
  await B.fill('#authPw', PW); await B.click('#authGo'); await B.waitForTimeout(4000);
  { const v = await until(B, 'e2e1+img,e2e2'); ok('B: same items with photo', v === 'e2e1+img,e2e2', v); }
  await B.evaluate(async () => { const it = (await GB.allItems()).find(i => i.id === 'e2e1'); it.used = true; await saveItem(it); await syncNow(); });
  await B.waitForTimeout(1500);
  { const v = await until(A, 'e2e1(used)+img,e2e2'); ok('A: sees used from B', v === 'e2e1(used)+img,e2e2', v); }
  await A.evaluate(async () => { const it = (await GB.allItems()).find(i => i.id === 'e2e2'); await removeItem(it); await syncNow(); });
  await A.waitForTimeout(1500);
  { const v = await until(B, 'e2e1(used)+img'); ok('B: delete from A applied', v === 'e2e1(used)+img', v); }

  await B.click('nav.tabs [data-tab=set]'); await B.click('#accOut'); await B.waitForTimeout(3000); await B.waitForFunction(() => typeof GB !== 'undefined' && typeof ACC !== 'undefined' && document.readyState === 'complete', null, { timeout: 15000 }); await B.waitForTimeout(800);
  ok('B: logout clears device', (await ids(B)) === '' && (await B.isVisible('#authView')));
  await A.click('nav.tabs [data-tab=set]'); await A.click('#accDel'); await A.waitForTimeout(4000); await A.waitForFunction(() => typeof GB !== 'undefined' && typeof ACC !== 'undefined' && document.readyState === 'complete', null, { timeout: 15000 }); await A.waitForTimeout(800);
  ok('A: delete account clears device', (await ids(A)) === '' && (await A.isVisible('#authView')));
  await login(B, PW);
  ok('B: deleted account cannot log in', await B.isVisible('#authView'), await B.textContent('#authMsg'));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
})();
