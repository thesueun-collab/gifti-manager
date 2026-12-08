// 실제 서버로 캘린더 구독 시험: 고르기 창, 구독 주소, 내용(알람·사용 완료 반영), 주소 새로 만들기, 계정 삭제 뒤 끊김
// 쓰는 법: 저장소 맨 위에서 python3 -m http.server 8765, 그리고 node docs/tools/calendar-live.js
const { chromium } = require('playwright');
const FN = 'https://ibroioibsjfzwfmryfue.supabase.co/functions/v1/cal?t=';
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, x); };
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8765' });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8765/'); await p.waitForTimeout(1500);
  // 로그인 전: 파일만
  await p.click('#authSkip'); await p.click('nav.tabs [data-tab=cal]'); await p.click('#icsAll'); await p.waitForTimeout(200);
  ok('signed out: only file enabled', JSON.stringify(await p.$$eval('#calPick [data-cal]', bs => bs.map(b => b.disabled))) === '[true,true,true,true,false]');
  await p.screenshot({ path: '/home/user/gifti-manager/docs/design/cal-pick-out.png' });
  await p.click('#calPickClose');
  // 가입하고 기프티콘 둘
  await p.click('nav.tabs [data-tab=set]'); await p.click('#accLogin');
  await p.fill('#authEmail', `gm-e2e-${Date.now()}@example.com`); await p.fill('#authPw', 'gmTest!2468'); await p.click('#authGo'); await p.waitForTimeout(5000);
  await p.evaluate(async () => { const d = n => { const t = new Date(); t.setDate(t.getDate() + n); return GB.todayStr(t); };
    await saveItem({ id: 'c1', brand: '스타벅스', name: '카페 라떼, T', expiry: d(7), code: '1234' });
    await saveItem({ id: 'c2', brand: 'CU', name: '모바일상품권', expiry: d(20), isAmount: true, face: 5000, balance: 3000 });
    await syncNow(); });
  await p.waitForTimeout(2000);
  await p.click('nav.tabs [data-tab=cal]'); await p.click('#icsAll'); await p.waitForTimeout(200);
  ok('signed in: all enabled', JSON.stringify(await p.$$eval('#calPick [data-cal]', bs => bs.map(b => b.disabled))) === '[false,false,false,false,false]');
  await p.click('#calPick [data-cal=copy]'); await p.waitForTimeout(2000);
  const url = await p.textContent('#calGuide code');
  ok('feed url shown', /^https:\/\/gifti-manager\.vercel\.app\/cal\/[0-9a-f]{36}\.ics$/.test(url), url.slice(0, 50));
  ok('copied', (await p.evaluate(() => navigator.clipboard.readText())) === url);
  await p.screenshot({ path: '/home/user/gifti-manager/docs/design/cal-pick-in.png' });
  const tok = url.match(/cal\/(\w+)\.ics/)[1];
  let ics = await (await fetch(FN + tok)).text();
  ok('feed has both items', /UID:c1@/.test(ics) && /UID:c2@/.test(ics) && /카페 라떼\\, T/.test(ics), ics.length);
  ok('feed alarms 7,1,0 at 9h', (ics.match(/BEGIN:VALARM/g) || []).length === 6 && /TRIGGER:-P6DT15H/.test(ics));
  ok('balance in description', ics.includes('3\\,000원'));
  // 사용 완료 → 빠짐, 알림 시점 바꾸면 따라감
  await p.evaluate(async () => { const it = (await GB.allItems()).find(i => i.id === 'c1'); it.used = true; await saveItem(it); await syncNow(); });
  await p.click('#calPickClose'); await p.click('nav.tabs [data-tab=set]');
  await p.evaluate(() => { document.querySelector('#setDays input[value="30"]').click(); });
  await p.waitForTimeout(2500);
  ics = await (await fetch(FN + tok)).text();
  ok('used item gone from feed', !/UID:c1@/.test(ics) && /UID:c2@/.test(ics));
  ok('alarm settings follow (4 alarms)', (ics.match(/BEGIN:VALARM/g) || []).length === 4, (ics.match(/BEGIN:VALARM/g) || []).length);
  // 주소 새로 만들기 → 예전 주소 끊김
  await p.click('nav.tabs [data-tab=cal]'); await p.click('#icsAll'); await p.click('#calPick [data-cal=copy]'); await p.waitForTimeout(1500);
  await p.click('#calRenew'); await p.waitForTimeout(2000);
  const url2 = await p.textContent('#calGuide code');
  ok('renewed url differs', url2 !== url && /cal\/[0-9a-f]{36}\.ics$/.test(url2));
  ok('old url dead', (await fetch(FN + tok)).status === 404);
  ok('new url works', (await fetch(FN + url2.match(/cal\/(\w+)\.ics/)[1])).status === 200);
  // 정리
  await p.click('#calPickClose'); await p.click('nav.tabs [data-tab=set]'); await p.click('#accDel'); await p.waitForTimeout(4000);
  ok('new url dead after account delete', (await fetch(FN + url2.match(/cal\/(\w+)\.ics/)[1])).status === 404);
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS');
})();
