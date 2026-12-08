/* 기프티콘 매니저 서비스워커: 오프라인 실행, 공유받기, 백그라운드 유효기간 확인 */
importScripts('./core.js');

const CACHE = 'gifticon-v65';
const ASSETS = ['./', './index.html', './app.js', './core.js', './family.js', './account.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './logo-mark.png', './logo-person.webp', './logo-box.webp', './logo-lw.webp', './logo-rw.webp', './star-patch.webp', './login-top.webp', './login-mid.webp', './login-bot.webp', './heart-patch.webp', './fonts/Galmuri11-Bold.woff2', './fonts/HanGulim-Bold-title.woff2', './fonts/Hippie-sub.woff2', './favicon-64.png', './fonts/pretendardvariable-dynamic-subset.css', './fonts/berry.css'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k !== 'gifticon-shared') await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // 갤러리 등에서 "공유 → 기프티콘 매니저" 로 보낸 사진 받기 (안드로이드)
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      const fd = await e.request.formData();
      const c = await caches.open('gifticon-shared');
      let i = 0;
      for (const f of fd.getAll('images')) {
        if (!(f instanceof File)) continue;
        await c.put(`./shared/${Date.now()}-${i++}`, new Response(f, { headers: { 'content-type': f.type || 'image/png' } }));
      }
      return Response.redirect('./?shared=1', 303);
    })());
    return;
  }

  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/cal/')) return; // 캘린더 구독 주소는 늘 서버에서

  // 우리 파일: 캐시 먼저 보여주고 뒤에서 새 버전 받아두기
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then(r => {
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    }).catch(() => cached);
    return cached || fresh;
  })());
});

// 크롬(안드로이드)에 설치한 경우: 하루 한 번쯤 브라우저가 깨워주면 유효기간 확인
self.addEventListener('periodicsync', e => {
  if (e.tag === 'gifticon-check') e.waitUntil(GB.checkAndNotify(self.registration));
});

// 서버(웹 푸시)가 보낸 유효기간 알림: 앱이 닫혀 있어도 받음
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (x) { m = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(m.title || '기프티콘 매니저', {
      body: m.body || '', tag: m.tag || 'gifticon', icon: 'icon-192.png', badge: 'icon-192.png', data: { id: m.id || null },
    });
    if (m.id && m.dl != null) { // 앱을 열었을 때 같은 알림을 또 띄우지 않게
      const n = (await GB.getMeta('notified')) || {}; n[`${m.id}:${m.dl}`] = Date.now(); await GB.setMeta('notified', n);
    }
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  e.waitUntil((async () => {
    const target = new URL(id ? `./?id=${id}` : './', self.location).href;
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) { await w.focus(); if (id) w.postMessage({ open: id }); return; }
    }
    await self.clients.openWindow(target);
  })());
});
