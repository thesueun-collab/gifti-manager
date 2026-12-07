// 계정 시험: Supabase Auth·REST와 같은 규칙의 가짜 서버로 브라우저 두 개(사파리·크롬처럼)를 흉내 냄
// 로그인 없이 쓰다가 가입 → 이 기기 기프티콘이 계정으로 올라감 → 다른 브라우저에서 로그인하면 그대로 보임 →
// 사용 완료·삭제가 서로 반영 → 공유서랍 목록도 따라옴 → 틀린 비밀번호 → 로그아웃 → 계정 삭제까지 확인
// 쓰는 법: 저장소 맨 위에서 python3 -m http.server 8765, 그리고 node docs/tools/account.js
const { chromium } = require('playwright');
const fs = require('fs');
let tick = Date.parse('2026-12-07T00:00:00Z');
const now = () => new Date(++tick).toISOString();
const users = {}; // email → { id, pw }
const tokens = {}; // access/refresh token → user id
const items = {}; // uid → { id → row }
const meta = {}; // uid → row
const groups = {}; let gseq = 0;
const norm = c => String(c || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
let tn = 0;
function session(uid, email) {
  const a = 'at' + (++tn), r = 'rt' + tn;
  tokens[a] = uid; tokens[r] = uid;
  return { access_token: a, refresh_token: r, expires_in: 3600, token_type: 'bearer', user: { id: uid, email } };
}
function handle(url, method, headers, body) {
  const u = new URL(url), path = u.pathname;
  const bearer = (headers.authorization || '').replace('Bearer ', '');
  const uid = tokens[bearer];
  const J = (status, obj) => ({ status, body: obj == null ? '' : JSON.stringify(obj) });
  if (path === '/auth/v1/signup') {
    if (users[body.email]) return J(422, { code: 'user_already_exists', msg: 'User already registered' });
    if ((body.password || '').length < 6) return J(422, { code: 'weak_password', msg: 'Password should be at least 6 characters.' });
    const id = 'u' + Object.keys(users).length; users[body.email] = { id, pw: body.password };
    return J(200, session(id, body.email));
  }
  if (path === '/auth/v1/token') {
    if (u.searchParams.get('grant_type') === 'password') {
      const us = users[body.email];
      if (!us || us.pw !== body.password) return J(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
      return J(200, session(us.id, body.email));
    }
    const id = tokens[body.refresh_token]; if (!id) return J(400, { msg: 'Invalid Refresh Token' });
    const email = Object.keys(users).find(e => users[e].id === id);
    return J(200, session(id, email));
  }
  if (path === '/auth/v1/logout') return J(204, null);
  if (path.startsWith('/rest/v1/rpc/gm_')) return groupRpc(path.split('/rpc/')[1], body);
  if (path.startsWith('/rest/v1/') && !uid) return J(401, { message: 'JWT expired' });
  if (path === '/rest/v1/rpc/me_push') {
    const t = now(), box = (items[uid] ||= {}), cur = box[body.p_id] || {};
    box[body.p_id] = { id: body.p_id, data: body.p_data, deleted: !!body.p_deleted, updated_at: t,
      image: body.p_deleted ? null : body.p_image_set ? body.p_image : cur.image, image_at: body.p_image_set || body.p_deleted ? t : cur.image_at };
    return J(200, t);
  }
  if (path === '/rest/v1/rpc/me_pull') {
    const s = body.p_since;
    const list = Object.values(items[uid] || {}).filter(r => !s || r.updated_at > s)
      .map(r => ({ id: r.id, data: r.data, deleted: r.deleted, updated_at: r.updated_at, image_changed: !s || (r.image_at || '') > s, image: !s || (r.image_at || '') > s ? r.image : null }));
    return J(200, { now: now(), items: list });
  }
  if (path === '/rest/v1/rpc/me_delete_account') {
    delete items[uid]; delete meta[uid];
    const e = Object.keys(users).find(k => users[k].id === uid); delete users[e];
    for (const k of Object.keys(tokens)) if (tokens[k] === uid) delete tokens[k];
    return J(200, null);
  }
  if (path === '/rest/v1/user_meta') {
    if (method === 'GET') return J(200, meta[uid] ? [meta[uid]] : []);
    meta[uid] = { member_id: body.member_id, folders: body.folders, updated_at: body.updated_at };
    return J(201, null);
  }
  return J(404, { message: 'no route ' + path });
}
function groupRpc(fn, a) {
  const J = (status, obj) => ({ status, body: obj == null ? '' : JSON.stringify(obj) });
  if (fn === 'gm_create_group') { const code = ['FAMI2345LYAA', 'FRND6789CLUB'][gseq++]; groups[code] = { name: a.p_name, members: [{ id: a.p_member, nick: a.p_nick }], items: {} }; return J(200, code); }
  const g = groups[norm(a.p_code)]; if (!g) return J(400, { message: 'invalid_code' });
  if (fn === 'gm_join') { g.members = g.members.filter(m => m.id !== a.p_member).concat({ id: a.p_member, nick: a.p_nick }); return J(200, { name: g.name, members: g.members }); }
  if (fn === 'gm_info') return J(200, { name: g.name, members: g.members });
  if (fn === 'gm_leave') { g.members = g.members.filter(m => m.id !== a.p_member); return J(200, null); }
  if (fn === 'gm_push') { const t = now(); g.items[a.p_id] = { id: a.p_id, data: a.p_data, deleted: !!a.p_deleted, updated_at: t, updated_by: a.p_member, image: a.p_image, image_at: t }; return J(200, t); }
  if (fn === 'gm_pull') return J(200, { now: now(), items: Object.values(g.items).filter(i => !a.p_since || i.updated_at > a.p_since).map(i => ({ ...i, image_changed: true })) });
  return J(404, null);
}

let fails = 0;
const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', name, extra); };
async function browser(b, name) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('https://ibroioibsjfzwfmryfue.supabase.co/**', async r => {
    const q = r.request(); let body = null; try { body = JSON.parse(q.postData() || 'null'); } catch (e) { /* */ }
    const out = handle(q.url(), q.method(), q.headers(), body);
    r.fulfill({ status: out.status, contentType: 'application/json', body: out.body });
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log(name, 'PAGEERROR', e.message));
  p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8765/'); await p.waitForTimeout(500);
  return p;
}
const ids = p => p.evaluate(async () => (await GB.allItems()).map(i => `${i.id}${i.used ? '(used)' : ''}${i.image ? '+img' : ''}`).sort().join(','));
const sync = p => p.evaluate(() => syncNow());
const cloud = uid => Object.values(items[uid] || {}).filter(r => !r.deleted).map(r => r.id + (r.data.used ? '(used)' : '') + (r.image ? '+img' : '')).sort().join(',');

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  // 사파리: 처음 열면 로그인 화면
  const A = await browser(b, 'A');
  ok('first open shows login screen', await A.isVisible('#authView'));
  await A.click('#authSkip'); await A.waitForTimeout(200);
  ok('skip hides login', !(await A.isVisible('#authView')));
  // 로그인 없이 두 개 넣기 (하나는 사진 있음)
  await A.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 300; c.getContext('2d').fillRect(0, 0, 200, 300);
    const img = await new Promise(r => c.toBlob(r));
    const d = new Date(); d.setDate(d.getDate() + 5);
    await saveItem({ id: 's1', brand: '스타벅스', name: '아메리카노', expiry: GB.todayStr(d), image: img });
    await saveItem({ id: 's2', brand: 'CU', name: '상품권', expiry: GB.todayStr(d) });
  });
  ok('nothing uploaded before login', !Object.keys(items).length);
  await A.reload(); await A.waitForTimeout(400);
  ok('skip remembered after reload', !(await A.isVisible('#authView')));
  // 설정 → 가입
  await A.click('nav.tabs [data-tab=set]'); await A.click('#accLogin');
  await A.fill('#authEmail', 'me@example.com'); await A.fill('#authPw', '123'); await A.click('#authGo'); await A.waitForTimeout(200);
  ok('short password rejected', /6자/.test(await A.textContent('#authMsg')));
  await A.fill('#authPw', 'secret12'); await A.click('#authGo'); await A.waitForTimeout(1500);
  const uid = users['me@example.com'].id;
  ok('signed up and login hidden', !(await A.isVisible('#authView')));
  ok('local items uploaded with photo', cloud(uid) === 's1+img,s2', cloud(uid));
  ok('settings shows email', /me@example.com/.test(await A.textContent('#accEmail')));
  ok('member id saved to account', !!(meta[uid] && meta[uid].member_id));

  // 크롬: 같은 계정으로 로그인 → 그대로 보임
  const B = await browser(b, 'B');
  await B.click('#authSeg [data-mode=in]');
  await B.fill('#authEmail', 'me@example.com'); await B.fill('#authPw', 'wrongpw'); await B.click('#authGo'); await B.waitForTimeout(300);
  ok('wrong password message', /맞지 않아요/.test(await B.textContent('#authMsg')), await B.textContent('#authMsg'));
  await B.fill('#authPw', 'secret12'); await B.click('#authGo'); await B.waitForTimeout(1500);
  ok('other browser sees same items with photo', (await ids(B)) === 's1+img,s2', await ids(B));
  ok('same member id on both', (await A.evaluate(() => FAM.me())) === (await B.evaluate(() => FAM.me())));
  ok('existing email signup refused', await (async () => {
    const C = await browser(b, 'C');
    await C.fill('#authEmail', 'me@example.com'); await C.fill('#authPw', 'whatever1'); await C.click('#authGo'); await C.waitForTimeout(300);
    const t = await C.textContent('#authMsg'); await C.context().close(); return /이미 가입/.test(t);
  })());

  // B에서 사용 완료 → A에 반영
  await B.evaluate(async () => { const it = (await GB.allItems()).find(i => i.id === 's1'); it.used = true; await saveItem(it); });
  await sync(A); await A.waitForTimeout(300);
  ok('used on B shows on A', (await ids(A)) === 's1(used)+img,s2', await ids(A));
  ok('photo not re-uploaded on edit', Object.values(items[uid]).find(r => r.id === 's1').image_at < Object.values(items[uid]).find(r => r.id === 's1').updated_at);
  // A에서 새로 추가 → B에 반영, A에서 삭제 → B에서 빠짐
  await A.evaluate(async () => { const d = new Date(); d.setDate(d.getDate() + 9); await saveItem({ id: 's3', brand: '배스킨라빈스', name: '파인트', expiry: GB.todayStr(d) }); });
  await A.evaluate(async () => { const it = (await GB.allItems()).find(i => i.id === 's2'); await removeItem(it); });
  await sync(B); await B.waitForTimeout(300);
  ok('add/delete on A shows on B', (await ids(B)) === 's1(used)+img,s3', await ids(B));

  // 공유서랍: A에서 만들면 B 목록에도 생김
  await A.click('nav.tabs [data-tab=fam]'); await A.fill('#famName', '우리 가족'); await A.click('#famCreate'); await A.waitForTimeout(500);
  await A.fill('#nickInput', '엄마'); await A.click('#nickSave'); await A.waitForTimeout(500);
  ok('folder saved to account', (meta[uid].folders || []).map(f => f.code).join() === 'FAMI2345LYAA', JSON.stringify(meta[uid].folders));
  await sync(B); await B.waitForTimeout(300);
  ok('folder appears on B', (await B.evaluate(async () => (await FAM.list()).map(f => f.name).join())) === '우리 가족');

  // 로그인 없이 자기 공유서랍을 쓰던 브라우저가 같은 계정으로 로그인 → 두 공유서랍이 합쳐지고, 계정의 멤버 id로 바뀜
  const D = await browser(b, 'D');
  await D.click('#authSkip');
  await D.click('nav.tabs [data-tab=fam]'); await D.fill('#famName', '대학 친구'); await D.click('#famCreate'); await D.waitForTimeout(500);
  await D.fill('#nickInput', '수은'); await D.click('#nickSave'); await D.waitForTimeout(300);
  const oldD = await D.evaluate(() => FAM.me());
  await D.evaluate(async () => { const d = new Date(); d.setDate(d.getDate() + 4); await saveItem({ id: 'd1', brand: '메가커피', name: '라떼', expiry: GB.todayStr(d), folder: 'FRND6789CLUB' }); });
  await D.click('nav.tabs [data-tab=set]'); await D.click('#accLogin'); await D.click('#authSeg [data-mode=in]');
  await D.fill('#authEmail', 'me@example.com'); await D.fill('#authPw', 'secret12'); await D.click('#authGo'); await D.waitForTimeout(2500);
  const accMember = meta[uid].member_id;
  ok('device adopts account member id', (await D.evaluate(() => FAM.me())) === accMember && accMember !== oldD);
  ok('folders merged on device', (await D.evaluate(async () => (await FAM.list()).map(f => f.code).sort().join())) === 'FAMI2345LYAA,FRND6789CLUB');
  ok('folders merged in account', meta[uid].folders.map(f => f.code).sort().join() === 'FAMI2345LYAA,FRND6789CLUB', JSON.stringify(meta[uid].folders));
  ok('friends folder now has account member, old id gone', groups.FRND6789CLUB.members.map(m => m.id).join() === accMember, JSON.stringify(groups.FRND6789CLUB.members));
  ok('device item owner switched and uploaded', (await D.evaluate(async () => (await GB.allItems()).find(i => i.id === 'd1').owner)) === accMember && !!items[uid].d1);
  ok('device also got account items', (await ids(D)).includes('s1(used)+img') && (await ids(D)).includes('s3'), await ids(D));
  await sync(A); await A.waitForTimeout(300);
  ok('A gets merged folder and its item', (await A.evaluate(async () => (await FAM.list()).length)) === 2 && (await ids(A)).includes('d1'), await ids(A));

  // 로그아웃 → 이 기기에서 지워지고 로그인 화면
  await B.click('nav.tabs [data-tab=set]'); await B.click('#accOut'); await B.waitForTimeout(1200);
  ok('logout clears device and shows login', (await ids(B)) === '' && (await B.isVisible('#authView')));
  ok('account data kept after logout', cloud(uid) === 'd1,s1(used)+img,s3', cloud(uid));

  // 계정 삭제
  await A.click('nav.tabs [data-tab=set]'); await A.click('#accDel'); await A.waitForTimeout(1500);
  ok('delete account removes server data', !items[uid] && !users['me@example.com']);
  ok('delete account clears device', (await ids(A)) === '' && (await A.isVisible('#authView')));

  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
