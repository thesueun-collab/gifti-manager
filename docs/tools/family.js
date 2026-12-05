const { chromium } = require('playwright');
// 가짜 서버: Supabase 함수(gm_*)와 같은 규칙
const groups = {}; let tick = Date.parse('2026-12-05T00:00:00Z');
const now = () => new Date(++tick).toISOString();
const norm = c => String(c || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
const err = m => ({ status: 400, body: JSON.stringify({ message: m }) });
function rpc(fn, a) {
  if (fn === 'gm_create_group') { const code = 'ABCD2345EFGH'; groups[code] = { name: a.p_name, members: [{ id: a.p_member, nick: a.p_nick }], items: {} }; return code; }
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
let calls = [];
async function ctxFor(b) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('https://ibroioibsjfzwfmryfue.supabase.co/**', async r => {
    const fn = r.request().url().split('/rpc/')[1];
    if (r.request().headers().apikey !== 'sb_publishable_oTBRbffy8ApxWYmzvStG7g_iwipu506') return r.fulfill({ status: 401, body: '{}' });
    calls.push(fn);
    try { const out = rpc(fn, JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: out == null ? '' : JSON.stringify(out) }); }
    catch (e) { r.fulfill({ status: e.status || 500, contentType: 'application/json', body: e.body || JSON.stringify({ message: String(e) }) }); }
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8765/'); await p.waitForTimeout(400);
  return p;
}
const S = __dirname + '/';
(async () => {
  const b = await chromium.launch();
  const A = await ctxFor(b), B = await ctxFor(b);
  // A: 기프티콘 하나 (사진 포함) + 가족 보관함 만들기
  await A.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#00704A'; x.fillRect(0, 0, 300, 400); x.fillStyle = '#fff'; x.font = 'bold 40px sans-serif'; x.fillText('STARBUCKS', 20, 200);
    const d = new Date(); d.setDate(d.getDate() + 3);
    await GB.putItem({ id: 'a1', createdAt: Date.now(), used: false, brand: '스타벅스', name: '아메리카노', expiry: GB.todayStr(d), category: 'cafe', image: await new Promise(r => c.toBlob(r)) });
    await GB.putItem({ id: 'a2', createdAt: Date.now(), used: false, brand: 'CU', name: '비밀 기프티콘', expiry: GB.todayStr(d), category: 'cvs' });
  });
  await A.reload(); await A.waitForTimeout(300);
  await A.click('nav.tabs [data-tab=fam]');
  await A.fill('#famNick', '엄마'); await A.fill('#famName', '우리 가족');
  // '지금 있는 것 모두 넣기' 물음은 거절하고 a1만 넣기
  A.removeAllListeners('dialog'); A.once('dialog', d => d.dismiss());
  await A.click('#famCreate'); await A.waitForTimeout(500);
  A.on('dialog', d => d.accept());
  await A.screenshot({ path: S + 'fam-A-set.png', fullPage: true });
  console.log('A code', await A.textContent('#famCodeShow'));
  // 상세 화면의 '보관함에 넣기' 버튼으로 a1 넣기
  await A.click('nav.tabs [data-tab=list]'); await A.click('.gc[data-id=a1]');
  console.log('detail share btn', await A.textContent('#detShare'));
  await A.click('#detShare'); await A.waitForTimeout(800);
  console.log('after share btn', await A.textContent('#detUnshare'));
  await A.screenshot({ path: S + 'fam-A-detail.png' });
  await A.evaluate(() => $('#detDlg').close());
  // 설정 → 하나씩 골라 넣기로 a2 넣었다가 a1 빼기 시험
  await A.click('nav.tabs [data-tab=fam]'); await A.click('#famPick'); await A.waitForTimeout(300);
  console.log('pick list', await A.evaluate(() => [...document.querySelectorAll('#pickList input')].map(i => i.value + ':' + i.checked).join(',')));
  await A.check('#pickList input[value=a2]');
  await A.screenshot({ path: S + 'fam-A-pick.png' });
  await A.click('#pickSave'); await A.waitForTimeout(800);
  console.log('server after pick', Object.keys(groups.ABCD2345EFGH.items).map(k => k + (groups.ABCD2345EFGH.items[k].deleted ? '(del)' : '')).join(','));
  await A.click('#famPick'); await A.uncheck('#pickList input[value=a2]'); await A.click('#pickSave'); await A.waitForTimeout(800);
  console.log('server after unpick a2', Object.keys(groups.ABCD2345EFGH.items).map(k => k + (groups.ABCD2345EFGH.items[k].deleted ? '(del)' : '')).join(','));
  // 새 기프티콘은 기본으로 공유 체크
  await A.evaluate(() => openEdit(null)); console.log('new item default share', await A.isChecked('#fShare')); await A.evaluate(() => $('#editDlg').close());

  // B: 초대 링크로 들어와 참여
  await B.goto('http://localhost:8765/?join=ABCD2345EFGH'); await B.waitForTimeout(500);
  console.log('B prefilled', await B.inputValue('#famCode'));
  await B.fill('#famNick', '수은'); await B.click('#famJoin'); await B.waitForTimeout(1200);
  await B.screenshot({ path: S + 'famtab-B.png' });
  await B.click('nav.tabs [data-tab=list]'); await B.waitForTimeout(300);
  const bItems = await B.evaluate(async () => (await GB.allItems()).map(i => ({ id: i.id, name: i.name, shared: i.shared, img: !!i.image, by: i.sharedBy })));
  console.log('B items', JSON.stringify(bItems));
  await B.screenshot({ path: S + 'fam-B-list.png' });
  // B가 사용 완료
  await B.click('.gc[data-id=a1]'); await B.click('#detUse'); await B.waitForTimeout(800);
  // A가 맞추기
  await A.click('nav.tabs [data-tab=fam]'); await A.click('#famSync'); await A.waitForTimeout(1000);
  const aItem = await A.evaluate(async () => (await GB.allItems()).find(i => i.id === 'a1'));
  await A.screenshot({ path: S + 'famtab-A.png' });
  console.log('A sees used', aItem.used, 'by', aItem.sharedBy, 'img kept', !!aItem.image);
  console.log('A members', await A.textContent('#famMembers'));
  // A가 삭제 → B에서 사라짐
  await A.click('nav.tabs [data-tab=list]'); await A.click('[data-f=used], .seg button:has-text("사용 완료")').catch(() => {});
  await A.evaluate(async () => { const it = state.items.find(i => i.id === 'a1'); await removeItem(it); });
  await A.waitForTimeout(500);
  await B.evaluate(() => syncNow()); await B.waitForTimeout(800);
  console.log('B after delete', JSON.stringify(await B.evaluate(async () => (await GB.allItems()).map(i => i.id))));
  // 서버에 a2(공유 안 한 것)가 올라갔는지
  console.log('A a2 still local & unshared', JSON.stringify(await A.evaluate(async () => { const i = (await GB.allItems()).find(x => x.id === 'a2'); return i && { shared: i.shared }; })));
  // 나가기
  await B.click('nav.tabs [data-tab=fam]'); await B.click('#famLeave'); await B.waitForTimeout(500);
  console.log('B left, members', JSON.stringify(groups.ABCD2345EFGH.members.map(m => m.nick)));
  console.log('calls', calls.length);
  await b.close();
})();
