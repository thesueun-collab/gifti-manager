// 가족 공유 보관함: 초대 코드로 묶인 사람끼리 '공유'로 표시한 기프티콘을 함께 봄
// 서버(Supabase, 서울)에는 공유한 기프티콘만 올라가고, 나머지는 지금처럼 휴대폰 안에만 있음
/* global GB */
const FAM = (() => {
  const API = 'https://ibroioibsjfzwfmryfue.supabase.co/rest/v1/rpc/';
  const KEY = 'sb_publishable_oTBRbffy8ApxWYmzvStG7g_iwipu506'; // 공개용 키 (함수 호출만 가능, 표는 직접 못 봄)
  const LOCAL_ONLY = ['image', 'imgSynced', 'sharedBy', 'sharedAt'];

  async function rpc(fn, body) {
    const r = await fetch(API + fn, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const t = await r.text();
    if (!r.ok) {
      let msg = t;
      try { msg = JSON.parse(t).message || t; } catch (e) { /* 글 그대로 */ }
      const err = new Error(msg); err.status = r.status; err.code = /invalid_code/.test(msg) ? 'invalid_code' : /not_member/.test(msg) ? 'not_member' : 'net';
      throw err;
    }
    return t ? JSON.parse(t) : null;
  }
  const norm = c => String(c || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  const fmtCode = c => norm(c).replace(/(.{4})(?=.)/g, '$1-');

  async function me() {
    let id = await GB.getMeta('memberId');
    if (!id) {
      id = 'm-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
      await GB.setMeta('memberId', id);
    }
    return id;
  }
  const get = async () => (await GB.getMeta('family')) || null;
  const set = f => GB.setMeta('family', f);

  async function create(name, nick) {
    const member = await me();
    const code = await rpc('gm_create_group', { p_name: name, p_member: member, p_nick: nick });
    const f = { code, name, nick, since: null, members: [{ id: member, nick }] };
    await set(f);
    return f;
  }
  async function join(code, nick) {
    const member = await me();
    const info = await rpc('gm_join', { p_code: norm(code), p_member: member, p_nick: nick });
    const f = { code: norm(code), name: info.name, nick, since: null, members: info.members };
    await set(f);
    return f;
  }
  async function leave() {
    const f = await get();
    if (!f) return;
    try { await rpc('gm_leave', { p_code: f.code, p_member: await me() }); } catch (e) { /* 오프라인이어도 이 휴대폰에서는 나감 */ }
    // 받아온 기프티콘은 내 보관함에 그대로 두고 공유 표시만 뗌
    for (const it of await GB.allItems()) {
      if (!it.shared) continue;
      it.shared = false; delete it.sharedBy; delete it.imgSynced;
      await GB.putItem(it);
    }
    await set(null);
    await GB.setMeta('famPending', {});
  }

  // 사진은 가볍게 줄여서 올림 (긴 쪽 1200px, JPEG)
  async function toData(blob) {
    if (!blob) return null;
    try {
      const bmp = await createImageBitmap(blob);
      const r = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(bmp, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.85);
    } catch (e) {
      return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
    }
  }
  const fromData = async d => (d ? (await fetch(d)).blob() : null);
  const dataOf = it => { const d = { ...it }; for (const k of LOCAL_ONLY) delete d[k]; return d; };

  // 못 보낸 변경은 모아뒀다가 다음 동기화 때 보냄 { id: 'put' | 'del' }
  async function mark(id, op) { const p = (await GB.getMeta('famPending')) || {}; p[id] = op; await GB.setMeta('famPending', p); }
  async function unmark(id) { const p = (await GB.getMeta('famPending')) || {}; delete p[id]; await GB.setMeta('famPending', p); }

  async function pushOne(f, member, it) {
    const withImg = !it.imgSynced;
    const t = await rpc('gm_push', {
      p_code: f.code, p_member: member, p_id: it.id, p_data: dataOf(it),
      p_image: withImg ? await toData(it.image) : null, p_image_set: withImg, p_deleted: false,
    });
    // 최신 것만 표시 갱신 (그 사이 또 바뀌었으면 건드리지 않음)
    const now = (await GB.allItems()).find(i => i.id === it.id);
    if (now) { now.sharedAt = t; if (withImg) now.imgSynced = true; await GB.putItem(now); }
  }
  // 기프티콘 저장·사용·연장 뒤에 부름. 실패해도 나중에 다시 보냄
  async function push(it) {
    const f = await get();
    if (!f || !it || !it.shared) return;
    await mark(it.id, 'put');
    try { await pushOne(f, await me(), it); await unmark(it.id); } catch (e) { if (e.code === 'invalid_code') await gone(); }
  }
  async function pushDelete(id) {
    const f = await get();
    if (!f) return;
    await mark(id, 'del');
    try {
      await rpc('gm_push', { p_code: f.code, p_member: await me(), p_id: id, p_data: {}, p_image: null, p_image_set: false, p_deleted: true });
      await unmark(id);
    } catch (e) { if (e.code === 'invalid_code') await gone(); }
  }
  async function gone() { await set(null); await GB.setMeta('famPending', {}); }

  // 보내기 → 받기. 바뀐 게 있으면 true
  let running = null;
  function sync() { return (running ||= doSync().finally(() => { running = null; })); }
  async function doSync() {
    const f = await get();
    if (!f) return false;
    const member = await me();
    const pending = (await GB.getMeta('famPending')) || {};
    for (const [id, op] of Object.entries(pending)) {
      try {
        if (op === 'del') await rpc('gm_push', { p_code: f.code, p_member: member, p_id: id, p_data: {}, p_image: null, p_image_set: false, p_deleted: true });
        else { const all = await GB.allItems(); const it = all.find(i => i.id === id); if (it && it.shared) await pushOne(f, member, it); }
        await unmark(id);
      } catch (e) {
        if (e.code === 'invalid_code') { await gone(); return true; }
        return false; // 오프라인: 다음에
      }
    }
    // 동시에 저장된 것을 놓치지 않게 60초 겹쳐서 받음
    const since = f.since ? new Date(new Date(f.since).getTime() - 60000).toISOString() : null;
    let res;
    try { res = await rpc('gm_pull', { p_code: f.code, p_since: since }); } catch (e) { if (e.code === 'invalid_code') { await gone(); return true; } return false; }
    try { const info = await rpc('gm_info', { p_code: f.code }); f.members = info.members; f.name = info.name; } catch (e) { /* 다음에 */ }
    const nickOf = id => ((f.members || []).find(m => m.id === id) || {}).nick || '';
    const local = new Map((await GB.allItems()).map(i => [i.id, i]));
    const stillPending = (await GB.getMeta('famPending')) || {};
    let changed = false;
    for (const row of res.items) {
      if (stillPending[row.id]) continue; // 내 쪽 변경이 아직 안 올라감 → 내 것 유지
      const cur = local.get(row.id);
      if (row.deleted) { if (cur && cur.shared) { await GB.delItem(row.id); changed = true; } continue; }
      if (cur && cur.sharedAt === row.updated_at) continue;
      const image = row.image_changed ? await fromData(row.image) : (cur ? cur.image : null);
      await GB.putItem({ ...row.data, id: row.id, shared: true, image, imgSynced: true, sharedBy: row.updated_by === member ? '' : nickOf(row.updated_by), sharedAt: row.updated_at });
      changed = true;
    }
    f.since = res.now;
    await set(f);
    return changed;
  }

  return { get, create, join, leave, push, pushDelete, sync, me, fmtCode, norm };
})();
