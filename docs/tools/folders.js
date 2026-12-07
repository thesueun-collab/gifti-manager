// 공유서랍 시험: 휴대폰 세 대(엄마·수은·지민)를 흉내 내고, Supabase 함수와 같은 규칙의 가짜 서버로
// 공유서랍 두 개 만들기 → 상세에서 넣기 → 골라 넣기 → 초대 링크로 참여 → 사용 완료 반영 → 공유서랍 옮기기 →
// 남이 넣은 것 빼기 → 나가기 → 예전 '가족 보관함' 데이터 옮기기까지 확인
// 쓰는 법: 저장소 맨 위에서 python3 -m http.server 8765, 그리고 이 공유서랍에서 node folders.js
const { chromium } = require('playwright');
const fs = require('fs');
const groups = {}; let tick = Date.parse('2026-12-05T00:00:00Z'); let seq = 0;
const now = () => new Date(++tick).toISOString();
const norm = c => String(c || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
const err = m => ({ status: 400, body: JSON.stringify({ message: m }) });
function rpc(fn, a) {
  if (fn === 'gm_create_group') { const code = ['FAMI2345LYAA', 'FRND6789CLUB'][seq++] || 'XXXX' + seq; groups[code] = { name: a.p_name, members: [{ id: a.p_member, nick: a.p_nick }], items: {} }; return code; }
  const g = groups[norm(a.p_code)]; if (!g) throw err('invalid_code');
  const info = () => ({ name: g.name, members: g.members });
  if (fn === 'gm_join') { g.members = g.members.filter(m => m.id !== a.p_member).concat({ id: a.p_member, nick: a.p_nick }); return info(); }
  if (fn === 'gm_info') return info();
  if (fn === 'gm_leave') { g.members = g.members.filter(m => m.id !== a.p_member); if (!g.members.length) delete groups[norm(a.p_code)]; return null; }
  if (fn === 'gm_push') {
    if (!g.members.some(m => m.id === a.p_member)) throw err('not_member');
    const t = now(), cur = g.items[a.p_id] || {};
    g.items[a.p_id] = { id: a.p_id, data: a.p_data, image: a.p_image_set ? a.p_image : (a.p_deleted ? null : cur.image), image_at: a.p_image_set || a.p_deleted ? t : cur.image_at, updated_at: t, updated_by: a.p_member, deleted: !!a.p_deleted };
    return t;
  }
  if (fn === 'gm_pull') {
    const since = a.p_since;
    const items = Object.values(g.items).filter(i => !since || i.updated_at > since).sort((x, y) => x.updated_at.localeCompare(y.updated_at))
      .map(i => ({ id: i.id, data: i.data, deleted: i.deleted, updated_at: i.updated_at, updated_by: i.updated_by, image: !since || i.image_at > since ? i.image : null, image_changed: !since || (i.image_at || '') > since }));
    return { now: now(), items };
  }
}
const S = __dirname + '/';
const live = code => Object.values((groups[code] || { items: {} }).items).filter(i => !i.deleted).map(i => i.id).sort().join(',');
async function phone(b, url = 'http://localhost:8765/') {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('https://ibroioibsjfzwfmryfue.supabase.co/**', async r => {
    const fn = r.request().url().split('/rpc/')[1];
    try { const out = rpc(fn, JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: out == null ? '' : JSON.stringify(out) }); }
    catch (e) { r.fulfill({ status: e.status || 500, contentType: 'application/json', body: e.body || JSON.stringify({ message: String(e) }) }); }
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  p.on('dialog', d => d.accept());
  await p.goto(url); await p.waitForTimeout(400);
  await p.evaluate(async () => { await GB.setMeta('authSkip', true); hideAuth(); }); // 로그인 없이 쓰기
  return p;
}
const ids = p => p.evaluate(async () => (await GB.allItems()).map(i => `${i.id}${i.folder ? '@' + i.folder.slice(0, 4) : ''}${i.used ? '(used)' : ''}`).sort().join(','));
let fails = 0;
const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', name, extra); };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const A = await phone(b);
  await A.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#00704A'; x.fillRect(0, 0, 300, 400);
    x.fillStyle = '#fff'; x.font = 'bold 40px sans-serif'; x.fillText('STARBUCKS', 20, 200);
    const d = new Date(); d.setDate(d.getDate() + 3);
    const img = await new Promise(r => c.toBlob(r));
    await GB.putItem({ id: 'a1', createdAt: 1, used: false, brand: '스타벅스', name: '아메리카노', expiry: GB.todayStr(d), category: 'cafe', image: img });
    await GB.putItem({ id: 'a2', createdAt: 2, used: false, brand: 'BBQ', name: '황금올리브', expiry: GB.todayStr(d), category: 'food' });
    await GB.putItem({ id: 'a3', createdAt: 3, used: false, brand: 'CU', name: '나만 볼 것', expiry: GB.todayStr(d), category: 'cvs' });
  });
  await A.reload(); await A.waitForTimeout(300);
  await A.click('nav.tabs [data-tab=fam]');
  await A.screenshot({ path: S + 'fd-empty.png' });
  await A.fill('#famName', '우리 가족'); await A.click('#famCreate'); await A.waitForTimeout(400);
  ok('nick asked after create', await A.locator('#nickSheet[open]').count() === 1 && !(await A.inputValue('#nickInput')));
  await A.fill('#nickInput', '엄마'); await A.click('#nickSave'); await A.waitForTimeout(300);
  ok('nick saved to server', groups.FAMI2345LYAA.members.map(m => m.nick).join() === '엄마', groups.FAMI2345LYAA.members.map(m => m.nick).join());
  ok('opens folder after create', await A.isVisible('#fdView'), await A.textContent('#fdTitle'));
  await A.click('#fdBack'); await A.fill('#famName', '대학 친구'); await A.click('#famCreate'); await A.waitForTimeout(400);
  ok('2nd create uses last nick', groups.FRND6789CLUB.members[0].nick === '엄마'); await A.click('#nickLater');
  await A.click('#fdBack'); await A.waitForTimeout(200);
  ok('two folders listed', (await A.$$('.fdcard')).length === 2);
  // 상세 → 공유서랍에 넣기 → 우리 가족
  await A.click('nav.tabs [data-tab=list]'); await A.click('.gc[data-id=a1]'); await A.click('.useview [data-act=detail]'); await A.waitForTimeout(200);
  await A.click('#detFolder');
  await A.screenshot({ path: S + 'fd-choose.png' });
  await A.check('#folderChoices input[value=FAMI2345LYAA]'); await A.click('#folderSave'); await A.waitForTimeout(600);
  ok('detail put a1 in family', live('FAMI2345LYAA') === 'a1', live('FAMI2345LYAA'));
  await A.evaluate(() => $('#detDlg').close());
  // 친구 공유서랍 → 골라 넣기 a2
  await A.click('nav.tabs [data-tab=fam]'); await A.click('.fdcard[data-code=FRND6789CLUB]'); await A.click('#famPick');
  await A.screenshot({ path: S + 'fd-pick.png' });
  await A.check('#pickList input[value=a2]'); await A.click('#pickSave'); await A.waitForTimeout(600);
  ok('pick put a2 in friends', live('FRND6789CLUB') === 'a2', live('FRND6789CLUB'));
  // 새 기프티콘 기본 공유서랍 = 보고 있던 공유서랍
  await A.evaluate(() => openEdit(null)); ok('new item default folder = current', (await A.inputValue('#fFolder')) === 'FRND6789CLUB'); await A.evaluate(() => $('#editDlg').close());
  await A.click('#fdBack'); await A.waitForTimeout(200);
  await A.screenshot({ path: S + 'fd-home.png' });
  await A.click('nav.tabs [data-tab=list]'); await A.waitForTimeout(200);
  await A.screenshot({ path: S + 'fd-list.png' });

  // B: 가족 공유서랍 초대 링크
  const B = await phone(b, 'http://localhost:8765/?join=FAMI2345LYAA');
  await B.click('#famJoin'); await B.waitForTimeout(800); await B.fill('#nickInput', '수은'); await B.click('#nickSave'); await B.waitForTimeout(300);
  ok('B sees only family item', (await ids(B)) === 'a1@FAMI', await ids(B));
  await B.screenshot({ path: S + 'fd-B.png' });
  // C: 친구 공유서랍
  const C = await phone(b, 'http://localhost:8765/?join=FRND6789CLUB');
  await C.click('#famJoin'); await C.waitForTimeout(800); await C.fill('#nickInput', '지민'); await C.click('#nickSave'); await C.waitForTimeout(300);
  ok('C sees only friends item', (await ids(C)) === 'a2@FRND', await ids(C));
  // B 사용 완료 → A
  await B.evaluate(async () => { const it = state.items.find(i => i.id === 'a1'); it.used = true; await saveItem(it); }); await B.waitForTimeout(400);
  await A.evaluate(() => syncNow()); await A.waitForTimeout(600);
  ok('A sees B used a1', (await ids(A)).includes('a1@FAMI(used)'), await ids(A));
  // A가 a2를 친구 → 가족으로 옮김
  await A.evaluate(async () => { await setFolder(state.items.find(i => i.id === 'a2'), 'FAMI2345LYAA'); }); await A.waitForTimeout(500);
  await B.evaluate(() => syncNow()); await C.evaluate(() => syncNow()); await B.waitForTimeout(600);
  ok('move: B gets a2', (await ids(B)).includes('a2@FAMI'), await ids(B));
  ok('move: C loses a2', (await ids(C)) === '', await ids(C));
  // B(남이 넣은 것)가 a2를 공유서랍에서 빼기 → B 휴대폰에서 빠지고, A는 내 보관함에 남음
  await B.evaluate(async () => { await setFolder(state.items.find(i => i.id === 'a2'), ''); }); await B.waitForTimeout(400);
  await A.evaluate(() => syncNow()); await A.waitForTimeout(600);
  ok('non-owner remove: gone on B', !(await ids(B)).includes('a2'), await ids(B));
  ok('non-owner remove: A keeps a2 unshared', (await ids(A)).split(',').includes('a2'), await ids(A));
  ok('a3 never uploaded', !JSON.stringify(groups).includes('"a3"'));
  // A가 친구 공유서랍 나가기
  await A.click('nav.tabs [data-tab=fam]'); await A.click('.fdcard[data-code=FRND6789CLUB]'); await A.click('#famLeave'); await A.waitForTimeout(400);
  ok('A left friends, C still there', JSON.stringify(groups.FRND6789CLUB.members.map(m => m.nick)) === '["지민"]');
  ok('A folder list now 1', (await A.$$('.fdcard')).length === 1);

  // 예전 '가족 보관함' 데이터 옮기기
  const D = await phone(b);
  await D.evaluate(async () => {
    await GB.setMeta('family', { code: 'FAMI2345LYAA', name: '우리 가족', nick: '아빠', since: null, members: [] });
    await GB.putItem({ id: 'old1', createdAt: 1, used: false, brand: '투썸', name: '케이크', expiry: '2027-01-01', shared: true });
  });
  await D.reload(); await D.waitForTimeout(500);
  const dm = await D.evaluate(async () => ({ folders: (await FAM.list()).map(f => f.name), it: (await GB.allItems()).find(i => i.id === 'old1').folder, fam: await GB.getMeta('family') }));
  ok('migrate old family → folder', dm.folders[0] === '우리 가족' && dm.it === 'FAMI2345LYAA' && !dm.fam, JSON.stringify(dm));
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await b.close();
})();
