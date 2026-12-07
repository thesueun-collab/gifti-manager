// 공유서랍: 공유서랍마다 초대 코드가 있고, 코드를 아는 사람끼리 그 공유서랍에 넣은 기프티콘을 함께 봄
// (가족 공유서랍, 친구 공유서랍처럼 여러 개). 서버(Supabase, 서울)에는 공유서랍에 넣은 기프티콘만 올라가고,
// 나머지는 지금처럼 휴대폰 안에만 있음. 서버 쪽 이름은 groups(=공유서랍).
/* global GB */
const FAM = (() => {
  const API = 'https://ibroioibsjfzwfmryfue.supabase.co/rest/v1/rpc/';
  const KEY = 'sb_publishable_oTBRbffy8ApxWYmzvStG7g_iwipu506'; // 공개용 키 (함수 호출만 가능, 표는 직접 못 봄)
  const LOCAL_ONLY = ['image', 'imgSynced', 'sharedBy', 'sharedAt', 'folder', 'shared', 'cloudImg', 'cloudAt'];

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
      const err = new Error(msg);
      err.code = /invalid_code/.test(msg) ? 'invalid_code' : /not_member/.test(msg) ? 'not_member' : 'net';
      throw err;
    }
    return t ? JSON.parse(t) : null;
  }
  const norm = c => String(c || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  const fmtCode = c => norm(c).replace(/(.{4})(?=.)/g, '$1-');

  let meId = null;
  async function me() {
    if (meId) return meId;
    let id = await GB.getMeta('memberId');
    if (!id) {
      id = 'm-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
      await GB.setMeta('memberId', id);
    }
    return (meId = id);
  }

  // 예전 '가족 보관함' 하나짜리 → 공유서랍 목록으로 옮기기 (한 번만)
  let migrated = false;
  async function migrate() {
    if (migrated) return; migrated = true;
    const old = await GB.getMeta('family');
    if (!old) return;
    const list = (await GB.getMeta('folders')) || [];
    if (!list.some(f => f.code === old.code)) list.push(old);
    await GB.setMeta('folders', list);
    await GB.setMeta('family', null);
    for (const it of await GB.allItems()) {
      if (!it.shared || it.folder) continue;
      it.folder = old.code; await GB.putItem(it);
    }
    const p = (await GB.getMeta('famPending')) || {};
    const np = {};
    for (const [k, v] of Object.entries(p)) np[k.includes('|') ? k : `${old.code}|${k}`] = v;
    await GB.setMeta('famPending', np);
  }
  async function list() { await migrate(); return (await GB.getMeta('folders')) || []; }
  async function saveList(l) { await GB.setMeta('folders', l); if (typeof ACC !== 'undefined') ACC.pushMeta().catch(() => {}); } // 계정에도 공유서랍 목록 저장
  async function get(code) { return (await list()).find(f => f.code === code) || null; }
  async function upd(f) { const l = await list(); const i = l.findIndex(x => x.code === f.code); if (i >= 0) l[i] = f; else l.push(f); await saveList(l); }

  async function create(name, nick) {
    const member = await me();
    const code = await rpc('gm_create_group', { p_name: name, p_member: member, p_nick: nick });
    const f = { code, name, nick, since: null, members: [{ id: member, nick }] };
    await upd(f);
    return f;
  }
  async function join(code, nick) {
    const member = await me();
    const info = await rpc('gm_join', { p_code: norm(code), p_member: member, p_nick: nick });
    const f = { code: norm(code), name: info.name, nick, since: null, members: info.members };
    await upd(f);
    return f;
  }
  // 계정에 로그인했을 때: 계정의 멤버 id를 이 기기에서도 씀. 이 기기에서 쓰던 공유서랍에는 새 id로 다시 들어가고 옛 id는 뺌
  async function adoptMe(newId) {
    const old = await me();
    if (old === newId) return;
    await GB.setMeta('memberId', newId); meId = newId;
    for (const f of await list()) {
      try { await rpc('gm_join', { p_code: f.code, p_member: newId, p_nick: f.nick || '새 멤버' }); await rpc('gm_leave', { p_code: f.code, p_member: old }); } catch (e) { /* 다음에 */ }
    }
    for (const it of await GB.allItems()) {
      if (it.owner !== old) continue;
      it.owner = newId; await GB.putItem(it);
      if (it.folder) push(it); // 공유서랍에도 주인 바뀐 걸 알림
    }
  }
  async function rejoin(code, nick) { await rpc('gm_join', { p_code: code, p_member: await me(), p_nick: nick }); }
  // 계정에 있던 공유서랍을 이 기기 목록에 추가 (기프티콘은 다음 동기화 때 받음)
  async function addLocal(c) { if (await get(c.code)) return; await upd({ code: c.code, name: c.name, nick: c.nick, since: null, members: [] }); }
  // 이 공유서랍에서 보일 내 이름 바꾸기 (참여를 다시 부르면 이름만 바뀜)
  async function setNick(code, nick) {
    const info = await rpc('gm_join', { p_code: code, p_member: await me(), p_nick: nick });
    const f = await get(code); if (!f) return;
    f.nick = nick; f.members = info.members; f.name = info.name || f.name;
    await upd(f);
  }
  // 공유서랍에서 나가기: 내가 넣은 건 내 보관함에 남기고, 남이 넣은 건 지움
  async function leave(code) {
    try { await rpc('gm_leave', { p_code: code, p_member: await me() }); } catch (e) { /* 오프라인이어도 이 휴대폰에서는 나감 */ }
    await dropLocal(code);
  }
  async function dropLocal(code) {
    const member = await me();
    for (const it of await GB.allItems()) {
      if (it.folder !== code) continue;
      if (it.owner && it.owner !== member) { await GB.delItem(it.id); continue; }
      delete it.folder; delete it.shared; delete it.sharedBy; delete it.imgSynced; delete it.sharedAt;
      await GB.putItem(it);
    }
    await saveList((await list()).filter(f => f.code !== code));
    const p = (await GB.getMeta('famPending')) || {};
    for (const k of Object.keys(p)) if (k.startsWith(code + '|')) delete p[k];
    await GB.setMeta('famPending', p);
  }

  // 사진은 저장용과 같은 폭 720px로 올림 (JPEG)
  async function toData(blob) {
    if (!blob) return null;
    try {
      const bmp = await createImageBitmap(blob);
      const r = Math.min(1, 720 / bmp.width);
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(bmp, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.9);
    } catch (e) {
      return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
    }
  }
  const fromData = async d => (d ? (await fetch(d)).blob() : null);
  const dataOf = it => { const d = { ...it }; for (const k of LOCAL_ONLY) delete d[k]; return d; };

  // 못 보낸 변경은 모아뒀다가 다음 동기화 때 보냄 { '공유서랍코드|기프티콘id': 'put' | 'del' }
  async function mark(key, op) { const p = (await GB.getMeta('famPending')) || {}; p[key] = op; await GB.setMeta('famPending', p); }
  async function unmark(key) { const p = (await GB.getMeta('famPending')) || {}; delete p[key]; await GB.setMeta('famPending', p); }

  async function pushOne(code, member, it) {
    const withImg = !it.imgSynced;
    const t = await rpc('gm_push', {
      p_code: code, p_member: member, p_id: it.id, p_data: dataOf(it),
      p_image: withImg ? await toData(it.image) : null, p_image_set: withImg, p_deleted: false,
    });
    const now = (await GB.allItems()).find(i => i.id === it.id);
    if (now && now.folder === code) { now.sharedAt = t; if (withImg) now.imgSynced = true; await GB.putItem(now); }
  }
  const delRpc = async (code, id) => rpc('gm_push', { p_code: code, p_member: await me(), p_id: id, p_data: {}, p_image: null, p_image_set: false, p_deleted: true });

  // 기프티콘 저장·사용·연장 뒤에 부름. 실패해도 나중에 다시 보냄
  async function push(it) {
    if (!it || !it.folder || !(await get(it.folder))) return;
    const member = await me();
    if (!it.owner) { it.owner = member; await GB.putItem(it); }
    const key = `${it.folder}|${it.id}`;
    await mark(key, 'put');
    try { await pushOne(it.folder, member, it); await unmark(key); } catch (e) { if (e.code === 'invalid_code') await dropLocal(it.folder); }
  }
  async function pushDelete(code, id) {
    if (!code || !(await get(code))) return;
    const key = `${code}|${id}`;
    await mark(key, 'del');
    try { await delRpc(code, id); await unmark(key); } catch (e) { if (e.code === 'invalid_code') await dropLocal(code); }
  }

  // 모든 공유서랍: 보내기 → 받기. 바뀐 게 있으면 true
  let running = null;
  function sync() { return (running ||= doSync().finally(() => { running = null; })); }
  async function doSync() {
    let changed = false;
    for (const f of await list()) {
      try { if (await syncFolder(f)) changed = true; } catch (e) { /* 이 공유서랍은 다음에 */ }
    }
    return changed;
  }
  async function syncFolder(f) {
    const member = await me();
    const pending = (await GB.getMeta('famPending')) || {};
    for (const [key, op] of Object.entries(pending)) {
      const [code, id] = key.split('|');
      if (code !== f.code) continue;
      try {
        if (op === 'del') await delRpc(code, id);
        else { const it = (await GB.allItems()).find(i => i.id === id); if (it && it.folder === code) await pushOne(code, member, it); }
        await unmark(key);
      } catch (e) {
        if (e.code === 'invalid_code') { await dropLocal(f.code); return true; }
        return false; // 오프라인: 다음에
      }
    }
    // 동시에 저장된 것을 놓치지 않게 60초 겹쳐서 받음
    const since = f.since ? new Date(new Date(f.since).getTime() - 60000).toISOString() : null;
    let res;
    try { res = await rpc('gm_pull', { p_code: f.code, p_since: since }); } catch (e) { if (e.code === 'invalid_code') { await dropLocal(f.code); return true; } return false; }
    try { const info = await rpc('gm_info', { p_code: f.code }); f.members = info.members; f.name = info.name; } catch (e) { /* 다음에 */ }
    const nickOf = id => ((f.members || []).find(m => m.id === id) || {}).nick || '';
    const local = new Map((await GB.allItems()).map(i => [i.id, i]));
    const stillPending = (await GB.getMeta('famPending')) || {};
    let changed = false;
    for (const row of res.items) {
      if (stillPending[`${f.code}|${row.id}`]) continue; // 내 쪽 변경이 아직 안 올라감 → 내 것 유지
      const cur = local.get(row.id);
      if (cur && cur.folder !== f.code) continue; // 내가 다른 공유서랍으로 옮겼거나 뺀 것
      if (row.deleted) {
        if (!cur) continue;
        if (cur.owner && cur.owner !== member) await GB.delItem(row.id); // 남이 넣은 건 지움
        else { delete cur.folder; delete cur.shared; delete cur.sharedBy; delete cur.imgSynced; delete cur.sharedAt; await GB.putItem(cur); } // 내 건 내 보관함에 남김
        changed = true; continue;
      }
      if (cur && cur.sharedAt === row.updated_at) continue;
      const image = row.image_changed ? await fromData(row.image) : (cur ? cur.image : null);
      const cloud = cur && !row.image_changed ? { cloudImg: cur.cloudImg, cloudAt: cur.cloudAt } : {};
      const put = { ...row.data, ...cloud, id: row.id, folder: f.code, image, imgSynced: true, sharedBy: row.updated_by === member ? '' : nickOf(row.updated_by), sharedAt: row.updated_at };
      await GB.putItem(put);
      if (put.owner === member && typeof ACC !== 'undefined') ACC.push(put); // 내 기프티콘을 다른 사람이 바꿈(예: 사용 완료) → 내 계정에도
      changed = true;
    }
    f.since = res.now;
    await upd(f);
    return changed;
  }

  return { list, get, create, join, setNick, leave, adoptMe, rejoin, addLocal, forget: dropLocal, toData, fromData, push, pushDelete, sync, me, fmtCode, norm };
})();
