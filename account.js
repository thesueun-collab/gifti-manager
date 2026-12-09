// 계정: 이메일+비밀번호로 가입·로그인(Supabase Auth). 로그인하면 내 보관함 전체(사진 포함)를
// 서버에 맞춰 두어서 다른 브라우저·휴대폰에서 로그인해도 같은 보관함이 보임.
// 로그인 안 하면 지금처럼 이 브라우저 안에만 저장됨.
/* global GB, FAM */
const ACC = (() => {
  const BASE = 'https://ibroioibsjfzwfmryfue.supabase.co';
  const KEY = 'sb_publishable_oTBRbffy8ApxWYmzvStG7g_iwipu506'; // 공개용 키
  const CLOUD_LOCAL = ['image', 'cloudImg', 'cloudAt', 'imgSynced', 'sharedAt', 'sharedBy', 'shared'];
  let ses = null; // { access_token, refresh_token, expires_at(초), user:{id,email} }

  /* ── 로그인 상태 ── */
  async function load() { ses = (await GB.getMeta('session')) || null; return ses; }
  const signedIn = () => !!ses;
  const email = () => (ses && ses.user && ses.user.email) || '';
  async function keep(s) {
    ses = {
      access_token: s.access_token, refresh_token: s.refresh_token,
      expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (+s.expires_in || 3600),
      user: s.user ? { id: s.user.id, email: s.user.email } : (ses && ses.user) || null,
    };
    await GB.setMeta('session', ses);
  }
  async function forget() { ses = null; await GB.setMeta('session', null); }

  function fail(j, status) {
    const msg = (j && (j.msg || j.error_description || j.message || j.error)) || `HTTP ${status}`;
    const code = (j && (j.error_code || j.code)) || '';
    const e = new Error(msg); e.status = status; e.code = code;
    e.kind = /invalid.*(credentials|grant)/i.test(msg + code) ? 'wrong'
      : /already.*(registered|exists)/i.test(msg + code) ? 'exists'
      : /not.*confirmed/i.test(msg + code) ? 'confirm'
      : /password/i.test(msg + code) && /(weak|short|least|characters)/i.test(msg + code) ? 'weak'
      : /rate|too many|security purposes/i.test(msg + code) || status === 429 ? 'rate'
      : /email/i.test(msg + code) && /invalid/i.test(msg + code) ? 'bademail'
      : status === 0 ? 'net' : 'other';
    return e;
  }
  async function auth(path, body, { method = 'POST', token } = {}) {
    let r;
    try {
      r = await fetch(`${BASE}/auth/v1/${path}`, {
        method,
        headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { throw fail({ msg: 'network' }, 0); }
    const t = await r.text();
    let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* 글 그대로 */ }
    if (!r.ok) throw fail(j || { msg: t }, r.status);
    return j;
  }
  const here = () => location.origin + location.pathname;

  // 가입: 이메일 확인을 꺼 두면 바로 로그인, 켜 두면 확인 메일을 보냄
  async function signUp(mail, pw) {
    const j = await auth(`signup?redirect_to=${encodeURIComponent(here())}`, { email: mail, password: pw });
    if (j && j.access_token) { await keep(j); return { signedIn: true }; }
    return { confirm: true };
  }
  async function signIn(mail, pw) { await keep(await auth('token?grant_type=password', { email: mail, password: pw })); }
  async function refresh() {
    if (!ses) return;
    try { await keep(await auth('token?grant_type=refresh_token', { refresh_token: ses.refresh_token })); }
    catch (e) { if (e.status && e.status < 500) { await forget(); throw Object.assign(new Error('expired'), { kind: 'expired' }); } throw e; }
  }
  async function token() {
    if (!ses) throw Object.assign(new Error('not signed in'), { kind: 'signedout' });
    if (ses.expires_at * 1000 - 60000 < Date.now()) await refresh();
    return ses.access_token;
  }
  const recover = mail => auth(`recover?redirect_to=${encodeURIComponent(here())}`, { email: mail });
  async function setPassword(pw) { await auth('user', { password: pw }, { method: 'PUT', token: await token() }); }
  // 메일 링크(가입 확인·비밀번호 재설정)를 눌러 돌아왔을 때: 주소의 #access_token=... 으로 로그인
  async function fromLink() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('error_description')) { history.replaceState(null, '', here() + location.search); return { error: h.get('error_description') }; }
    if (!h.get('access_token')) return null;
    const s = { access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: h.get('expires_in'), expires_at: +h.get('expires_at') || 0 };
    history.replaceState(null, '', here() + location.search);
    try { s.user = await auth('user', null, { method: 'GET', token: s.access_token }); } catch (e) { return { error: e.message }; }
    await keep(s);
    await GB.setMeta('accFirst', true);
    return { type: h.get('type') || 'signup' };
  }
  async function signOut() {
    try { if (ses) await auth('logout', {}, { token: ses.access_token }); } catch (e) { /* 서버에서 못 해도 이 기기에서는 로그아웃 */ }
    await forget();
  }

  /* ── 서버 호출 ── */
  async function rest(path, { method = 'POST', body, prefer } = {}, retried) {
    const r = await fetch(`${BASE}/rest/v1/${path}`, {
      method,
      headers: { apikey: KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401 && !retried) { await refresh(); return rest(path, { method, body, prefer }, true); }
    const t = await r.text();
    if (!r.ok) { let j = null; try { j = JSON.parse(t); } catch (e) { /* */ } throw fail(j || { msg: t }, r.status); }
    return t ? JSON.parse(t) : null;
  }
  const rpc = (fn, body) => rest(`rpc/${fn}`, { body });

  /* ── 내 보관함 맞추기 ── */
  const dataOf = it => { const d = { ...it }; for (const k of CLOUD_LOCAL) delete d[k]; return d; };
  const mine = async it => !it.owner || it.owner === (await FAM.me()); // 남이 공유서랍에 넣은 건 그 공유서랍에서 받음
  async function mark(id, op) { const p = (await GB.getMeta('accPending')) || {}; p[id] = op; await GB.setMeta('accPending', p); }
  async function unmark(id) { const p = (await GB.getMeta('accPending')) || {}; delete p[id]; await GB.setMeta('accPending', p); }

  async function pushOne(it) {
    const withImg = !it.cloudImg && !!it.image;
    const t = await rpc('me_push', { p_id: it.id, p_data: dataOf(it), p_image: withImg ? await FAM.toData(it.image) : null, p_image_set: withImg, p_deleted: false });
    const now = (await GB.allItems()).find(i => i.id === it.id);
    if (now) { now.cloudAt = t; if (withImg) now.cloudImg = true; await GB.putItem(now); }
  }
  // 저장·사용·연장·공유서랍에서 바뀐 뒤에 부름. 실패하면 모아뒀다가 다음에 보냄
  async function push(it) {
    if (!ses || !it || !(await mine(it))) return;
    await mark(it.id, 'put');
    try { await pushOne(it); await unmark(it.id); } catch (e) { /* 다음 동기화 때 */ }
  }
  async function pushDelete(it) {
    if (!ses || !it || !(await mine(it))) return;
    await mark(it.id, 'del');
    try { await rpc('me_push', { p_id: it.id, p_data: {}, p_image: null, p_image_set: false, p_deleted: true }); await unmark(it.id); } catch (e) { /* 다음에 */ }
  }

  // 공유서랍 목록·멤버 id도 계정에 저장 → 다른 기기에서 로그인해도 같은 공유서랍이 보임
  const folderSig = l => JSON.stringify(l.map(f => [f.code, f.name, f.nick]));
  async function pushMeta(force) {
    if (!ses) return;
    const list = await FAM.list();
    const sig = folderSig(list);
    if (!force && sig === (await GB.getMeta('accMetaSig'))) return;
    const at = new Date().toISOString();
    await rest('user_meta?on_conflict=user_id', {
      body: { member_id: await FAM.me(), folders: list.map(f => ({ code: f.code, name: f.name, nick: f.nick })), updated_at: at },
      prefer: 'resolution=merge-duplicates,return=minimal',
    });
    await GB.setMeta('accMetaSig', sig); await GB.setMeta('accMetaAt', at);
  }
  async function syncMeta(first) {
    const rows = await rest('user_meta?select=member_id,folders,updated_at', { method: 'GET' });
    const row = rows && rows[0];
    if (!row) { await pushMeta(true); return false; }
    let changed = false;
    const local = await FAM.list();
    if (first) {
      // 처음 로그인: 계정의 멤버 id를 이 기기에서도 쓰고, 이 기기에서 쓰던 공유서랍도 계정에 합침
      if (row.member_id && row.member_id !== (await FAM.me())) { await FAM.adoptMe(row.member_id); changed = true; }
      for (const f of local) if (!row.folders.some(c => c.code === f.code)) { try { await FAM.rejoin(f.code, f.nick || '새 멤버'); } catch (e) { /* 다음에 */ } }
      for (const c of row.folders) if (!local.some(f => f.code === c.code)) { await FAM.addLocal(c); changed = true; }
      await pushMeta(true);
      return changed;
    }
    if (row.updated_at && row.updated_at !== (await GB.getMeta('accMetaAt')) && new Date(row.updated_at) > new Date((await GB.getMeta('accMetaAt')) || 0)) {
      // 다른 기기에서 공유서랍을 만들거나 나갔음 → 계정 목록을 따름
      for (const c of row.folders) if (!local.some(f => f.code === c.code)) { await FAM.addLocal(c); changed = true; }
      for (const f of local) if (!row.folders.some(c => c.code === f.code)) { await FAM.forget(f.code); changed = true; }
      await GB.setMeta('accMetaAt', row.updated_at);
      await GB.setMeta('accMetaSig', folderSig(await FAM.list()));
    }
    return changed;
  }

  let running = null;
  function sync() { return (running ||= doSync().finally(() => { running = null; })); }
  async function doSync() {
    if (!ses) return false;
    const first = !!(await GB.getMeta('accFirst'));
    let changed = await syncMeta(first);
    if (first) {
      // 이 기기에 있던 기프티콘을 모두 계정으로 올림
      const p = (await GB.getMeta('accPending')) || {};
      for (const it of await GB.allItems()) {
        if (!(await mine(it))) continue;
        if (it.cloudImg || it.cloudAt) { delete it.cloudImg; delete it.cloudAt; await GB.putItem(it); }
        p[it.id] = 'put';
      }
      await GB.setMeta('accPending', p);
      await GB.setMeta('accSince', null);
      await GB.setMeta('accFirst', false);
    }
    // 보내기
    const pending = (await GB.getMeta('accPending')) || {};
    for (const [id, op] of Object.entries(pending)) {
      if (op === 'del') await rpc('me_push', { p_id: id, p_data: {}, p_image: null, p_image_set: false, p_deleted: true });
      else { const it = (await GB.allItems()).find(i => i.id === id); if (it && (await mine(it))) await pushOne(it); }
      await unmark(id);
    }
    // 받기 (동시에 저장된 걸 놓치지 않게 60초 겹쳐서)
    const since = await GB.getMeta('accSince');
    const res = await rpc('me_pull', { p_since: since ? new Date(new Date(since).getTime() - 60000).toISOString() : null });
    const me = await FAM.me();
    const local = new Map((await GB.allItems()).map(i => [i.id, i]));
    const still = (await GB.getMeta('accPending')) || {};
    for (const row of res.items) {
      if (still[row.id]) continue;
      const cur = local.get(row.id);
      if (row.deleted) {
        if (cur && (!cur.owner || cur.owner === me)) { await GB.delItem(row.id); changed = true; }
        continue;
      }
      if (cur && cur.cloudAt === row.updated_at) continue;
      const image = row.image_changed ? await FAM.fromData(row.image) : (cur ? cur.image : null);
      const keepLocal = cur && cur.folder === row.data.folder ? { imgSynced: cur.imgSynced, sharedAt: cur.sharedAt, sharedBy: cur.sharedBy } : {};
      await GB.putItem({ ...row.data, ...keepLocal, id: row.id, image, cloudImg: true, cloudAt: row.updated_at });
      changed = true;
    }
    await GB.setMeta('accSince', res.now);
    return changed;
  }

  // 계정 지우기: 서버의 계정·보관함을 모두 지움
  async function deleteAccount() { await rpc('me_delete_account', {}); await forget(); }

  /* ── 웹 푸시: 앱을 안 열어도 서버가 유효기간 알림을 보냄 ── */
  // 공개 키(VAPID). 짝인 비밀 키는 서버(Supabase Vault)에만 있음
  const VAPID = 'BM0dPXbE8sW17TgcW7XgCrqJSYyiXTSrWOGhkYyaqgEF9r-LsxGCPCVmope231qTMJZ1HOfqyuADHNiLQuGtBqw';
  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul'; } catch (e) { return 'Asia/Seoul'; } };
  async function pushSubscribe(sub, settings) {
    const j = sub.toJSON();
    await rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth,
      p_days: settings.days, p_hour: settings.hour == null ? 9 : settings.hour, p_tz: tz() });
  }
  const pushUnsubscribe = endpoint => rpc('push_unsubscribe', { p_endpoint: endpoint });
  // 지금 내 휴대폰들로 알림 보내보기 (알림 받을 날인 기프티콘이 있으면 그 알림, 없으면 시험 알림)
  // 상품 가격 찾기(로그인 없이도 됨) → 숫자 또는 null
  // 가격 찾기(로그인한 사람만): 제미나이 + 구글 검색으로 공식 정가 → { price, src } (못 찾으면 price null)
  async function price(brand, name) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch(`${BASE}/functions/v1/price`, {
        method: 'POST', signal: ctl.signal,
        headers: { apikey: KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand: brand || '', name }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw Object.assign(new Error((j && j.error) || 'http_' + r.status), { kind: (j && j.error) || 'http' });
      return j || {};
    } finally { clearTimeout(tm); }
  }
  // AI 사진 읽기(로그인한 사람만, 하루 30장) — b64: 바코드를 가린 JPEG
  // 실패하면 kind가 붙은 오류: 'signin'(로그인 필요) · 'limit'(오늘 다 씀) · 'busy'(제미나이 바쁨) 등
  async function readPhoto(b64) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 25000);
    try {
      const r = await fetch(`${BASE}/functions/v1/read-gifticon`, {
        method: 'POST', signal: ctl.signal,
        headers: { apikey: KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: b64, mime: 'image/jpeg' }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw Object.assign(new Error((j && j.error) || 'http_' + r.status), { kind: (j && j.error) || 'http' });
      return j;
    } finally { clearTimeout(tm); }
  }
  async function pushTest() {
    const r = await fetch(`${BASE}/functions/v1/push`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: '{}' });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw fail(j, r.status);
    return j;
  }

  /* ── 캘린더 구독 주소 ── */
  // 내 비밀 구독 주소의 토큰(없으면 만듦). renew면 새로 만들어 예전 주소를 끊음. 알림 시점·시각도 같이 저장
  // 의견 보내기(익명): 로그인했어도 계정 토큰 없이 공개 키로만 보냄 → 서버에 누가 보냈는지 안 남음
  async function sendFeedback(body) {
    const r = await fetch(`${BASE}/rest/v1/feedback`, {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ body }),
    });
    if (!r.ok) { let j = null; try { j = await r.json(); } catch (e) { /* */ } throw fail(j || {}, r.status); }
  }
  const adminFeedback = () => rpc('admin_feedback', { p_limit: 50 });
  // 관리자(앱 주인) 계정만 숫자를 받음, 다른 사람은 null
  const adminStats = () => rpc('admin_stats', {});
  const calToken = (renew, settings) => rpc('cal_token', { p_new: !!renew, p_days: settings ? settings.days : null, p_hour: settings ? settings.hour : null });

  return { load, signedIn, email, signUp, signIn, signOut, recover, setPassword, fromLink, push, pushDelete, pushMeta, sync, deleteAccount,
    VAPID, pushSubscribe, pushUnsubscribe, pushTest, calToken, price, readPhoto, adminStats, sendFeedback, adminFeedback };
})();
