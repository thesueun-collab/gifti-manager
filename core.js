// 페이지와 서비스워커가 함께 쓰는 저장소·알림 로직
/* global self */
const GB = (() => {
  const DB_NAME = 'gifticon-box';
  const DEFAULT_SETTINGS = { days: [7, 1, 0], hour: 9 };
  let dbp;

  function db() {
    if (!dbp) {
      dbp = new Promise((res, rej) => {
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          d.createObjectStore('items', { keyPath: 'id' });
          d.createObjectStore('meta');
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    }
    return dbp;
  }

  function run(store, mode, fn) {
    return db().then(d => new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const r = fn(t.objectStore(store));
      t.oncomplete = () => res(r ? r.result : undefined);
      t.onerror = t.onabort = () => rej(t.error);
    }));
  }

  const allItems = () => run('items', 'readonly', s => s.getAll());
  const putItem = item => run('items', 'readwrite', s => s.put(item));
  const delItem = id => run('items', 'readwrite', s => s.delete(id));
  const getMeta = k => run('meta', 'readonly', s => s.get(k));
  const setMeta = (k, v) => run('meta', 'readwrite', s => s.put(v, k));
  // 로그아웃: 이 기기의 기프티콘과 기록을 지움(알림 설정은 남김)
  async function clearAll() {
    await run('items', 'readwrite', s => s.clear());
    const keys = await run('meta', 'readonly', s => s.getAllKeys());
    await run('meta', 'readwrite', s => { for (const k of keys) if (k !== 'settings') s.delete(k); });
  }

  async function getSettings() {
    return Object.assign({}, DEFAULT_SETTINGS, (await getMeta('settings')) || {});
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function todayStr(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function toUTC(s) { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }
  function daysLeft(expiry) {
    if (!expiry) return null;
    return Math.round((toUTC(expiry) - toUTC(todayStr())) / 864e5);
  }
  function label(it) { return [it.brand, it.name].filter(Boolean).join(' ') || '기프티콘'; }

  // 알림 시점(D-7, D-1, 당일 등)에 해당하는 기프티콘을 알리고, 앱 아이콘 배지를 갱신
  async function checkAndNotify(reg) {
    const [items, settings] = await Promise.all([allItems(), getSettings()]);
    const active = items.filter(it => !it.used && it.expiry && daysLeft(it.expiry) >= 0);
    const soon = active.filter(it => daysLeft(it.expiry) <= 7);

    try {
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      if (nav && nav.setAppBadge) soon.length ? nav.setAppBadge(soon.length) : nav.clearAppBadge();
    } catch (e) { /* 배지 미지원 */ }

    if (!reg || typeof Notification === 'undefined' || Notification.permission !== 'granted') return 0;
    if (await getMeta('pushOn')) return 0; // 서버가 웹 푸시로 보내는 휴대폰은 여기서 또 띄우지 않음

    const notified = (await getMeta('notified')) || {};
    const ids = new Set(items.map(i => i.id));
    for (const k of Object.keys(notified)) if (!ids.has(k.split(':')[0])) delete notified[k];

    let count = 0;
    for (const it of active) {
      const dl = daysLeft(it.expiry);
      const key = `${it.id}:${dl}`;
      if (!settings.days.includes(dl) || notified[key]) continue;
      await reg.showNotification(dl === 0 ? `오늘 마감: ${label(it)}` : `D-${dl} ${label(it)}`, {
        body: (dl === 0 ? '오늘까지 사용해야 해요!' : `유효기간 ${it.expiry.replace(/-/g, '.')}까지 · ${dl}일 남았어요`)
          + (it.isAmount && it.balance > 0 ? ` · ${Number(it.balance).toLocaleString('ko-KR')}원 남음` : '')
          + (it.extendable ? ' · 못 쓸 것 같으면 지금 연장하세요' : ''),
        tag: it.id,
        icon: 'icon-192.png',
        badge: 'icon-192.png',
        data: { id: it.id },
      });
      notified[key] = Date.now();
      count++;
    }
    await setMeta('notified', notified);
    return count;
  }

  return { allItems, putItem, delItem, getMeta, setMeta, clearAll, getSettings, todayStr, daysLeft, label, checkAndNotify, pad };
})();
