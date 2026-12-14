/* 나만의 기프티콘 매니저 — 화면 로직 */
/* global GB, Tesseract */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = { items: [], filter: 'active', cat: 'all', q: '', tab: 'list', month: new Date(), selDay: null, settings: null, folders: [], folder: null };
const urls = new Map();

/* ───────── 공통 ───────── */
// 내용이 그대로면 다시 그리지 않음: 새로 그리면 그림(하트 스티커 등)이 다시 해독되며 잠깐 깜빡임
function setHTML(el, html) { if (el.__h !== html) { el.innerHTML = html; el.__h = html; } }
function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false; t.style.opacity = 1;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => { t.style.opacity = 0; setTimeout(() => (t.hidden = true), 300); }, ms);
}
function imgURL(it) {
  if (!it.image) return '';
  let u = urls.get(it.id);
  if (!u || u.blob !== it.image) {
    if (u) URL.revokeObjectURL(u.url);
    u = { blob: it.image, url: URL.createObjectURL(it.image) };
    urls.set(it.id, u);
  }
  return u.url;
}
function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  return GB.todayStr(new Date(y, m - 1, d + n));
}
const won = n => `${Number(n || 0).toLocaleString('ko-KR')}원`;
const toNum = v => Number(String(v || '').replace(/[^\d]/g, '')) || 0;
function fmt(ymd) { if (!ymd) return '기한 없음'; const [y, m, d] = ymd.split('-'); return `${y}.${m}.${d}`; }
function ddInfo(it) {
  if (it.used) return { txt: '사용완료', cls: 'off' };
  const dl = GB.daysLeft(it.expiry);
  if (dl === null) return { txt: '기한 없음', cls: '' };
  if (dl < 0) return { txt: '기간 지남', cls: 'off' };
  if (dl === 0) return { txt: 'D-DAY', cls: 'urgent' };
  return { txt: `D-${dl}`, cls: dl <= 3 ? 'urgent' : dl <= 7 ? 'soon' : '' };
}
function status(it) {
  if (it.used) return 'used';
  const dl = GB.daysLeft(it.expiry);
  if (dl !== null && dl < 0) return 'expired';
  return 'active';
}
/* ───────── 카테고리 ───────── */
const CATS = [
  ['cafe', '카페', '☕'], ['dessert', '디저트·베이커리', '🍰'], ['food', '외식·배달', '🍗'], ['cvs', '편의점', '🏪'],
  ['shop', '쇼핑·상품권', '🛍️'], ['culture', '영화·문화', '🎬'], ['etc', '기타', '🎁'],
];
const CAT = Object.fromEntries(CATS.map(([id, name, emoji]) => [id, { name, emoji }]));
// 브랜드 사전: [이름, 찾는 규칙, 카테고리]. 위에 있을수록 먼저 맞춰봄 (이마트24 → 이마트 순서처럼)
const BRAND_DB = [
  // 카페
  ['스타벅스', /스타벅스|starbucks/i, 'cafe'], ['투썸플레이스', /투썸|twosome/i, 'cafe'], ['이디야커피', /이디야|ediya/i, 'cafe'],
  ['메가MGC커피', /메가\s*(mgc|m\s*g\s*c)?\s*커피|메가.{1,5}커피|mega\s*(mgc)?\s*coffee/i, 'cafe'], ['컴포즈커피', /컴포즈|compose\s*coffee/i, 'cafe'],
  ['빽다방', /빽다방|빽\s*다방/, 'cafe'], ['폴바셋', /폴\s*바셋|paul\s*bassett/i, 'cafe'], ['할리스', /할리스|hollys/i, 'cafe'],
  ['커피빈', /커피빈|coffee\s*bean/i, 'cafe'], ['파스쿠찌', /파스쿠찌|pascucci/i, 'cafe'], ['공차', /공차|gong\s*cha/i, 'cafe'],
  ['엔제리너스', /엔제리너스|엔젤리너스|angel-?in-?us/i, 'cafe'], ['탐앤탐스', /탐앤탐스|탐탐|tom\s*n\s*toms/i, 'cafe'],
  ['더벤티', /더\s*벤티|the\s*venti/i, 'cafe'], ['매머드커피', /매머드/, 'cafe'], ['카페베네', /카페\s*베네/, 'cafe'],
  ['커피나무', /커피나무/, 'cafe'], ['블루보틀', /블루\s*보틀|blue\s*bottle/i, 'cafe'], ['스무디킹', /스무디\s*킹|smoothie\s*king/i, 'cafe'],
  ['쥬씨', /쥬씨|juicy/i, 'cafe'], ['텐퍼센트커피', /텐퍼센트|10\s*%\s*커피/, 'cafe'], ['감성커피', /감성\s*커피/, 'cafe'],
  ['하삼동커피', /하삼동/, 'cafe'], ['달콤커피', /달콤\s*커피/, 'cafe'], ['테라로사', /테라로사/, 'cafe'], ['아티제', /아티제|artisee/i, 'cafe'],
  ['카페봄봄', /카페\s*봄봄/, 'cafe'], ['요거프레소', /요거프레소/, 'cafe'], ['셀렉토커피', /셀렉토/, 'cafe'],
  // 디저트·베이커리
  ['배스킨라빈스', /배스킨|베스킨|스킨\s*라빈스|라빈스|baskin/i, 'dessert'], ['던킨', /던킨|dunkin/i, 'dessert'], ['파리바게뜨', /파리\s*바게/, 'dessert'],
  ['뚜레쥬르', /뚜레쥬르|tous\s*les\s*jours/i, 'dessert'], ['설빙', /설빙/, 'dessert'], ['크리스피크림', /크리스피\s*크림|krispy/i, 'dessert'],
  ['노티드', /노티드|knotted/i, 'dessert'], ['성심당', /성심당/, 'dessert'], ['하겐다즈', /하겐다즈|haagen/i, 'dessert'],
  ['나뚜루', /나뚜루/, 'dessert'], ['요아정', /요아정|요거트\s*아이스크림의\s*정석/, 'dessert'], ['디저트39', /디저트\s*39/, 'dessert'],
  ['도레도레', /도레도레/, 'dessert'], ['삼송빵집', /삼송빵집/, 'dessert'], ['이성당', /이성당/, 'dessert'], ['신라명과', /신라명과/, 'dessert'],
  // 편의점 (이마트 앞에)
  ['이마트24', /이마트\s*24|emart\s*24/i, 'cvs'], ['CU', /\bCU\b|씨유/, 'cvs'], ['GS25', /GS\s*25|지에스\s*25|(?<![\d.])[G6C0O][S5]25(?![\d.])/i, 'cvs'],
  ['세븐일레븐', /세븐\s*일레븐|7\s*-?\s*eleven/i, 'cvs'], ['미니스톱', /미니스톱/, 'cvs'],
  // 외식·배달
  ['맥도날드', /맥도날드|mcdonald/i, 'food'], ['버거킹', /버거킹|burger\s*king/i, 'food'], ['롯데리아', /롯데리아|lotteria/i, 'food'],
  ['KFC', /\bKFC\b|케이에프씨/i, 'food'], ['맘스터치', /맘스터치|mom'?s\s*touch/i, 'food'], ['쉐이크쉑', /쉐이크\s*쉑|shake\s*shack/i, 'food'],
  ['노브랜드버거', /노브랜드\s*버거/, 'food'], ['프랭크버거', /프랭크\s*버거/, 'food'], ['서브웨이', /서브웨이|써브웨이|subway/i, 'food'],
  ['이삭토스트', /이삭\s*토스트/, 'food'], ['에그드랍', /에그\s*드랍/, 'food'],
  ['BBQ', /\bBBQ\b|비비큐/i, 'food'], ['BHC', /\bBHC\b|비에이치씨/i, 'food'], ['교촌치킨', /교촌/, 'food'], ['굽네치킨', /굽네/, 'food'],
  ['60계치킨', /60\s*계/, 'food'], ['처갓집양념치킨', /처갓집/, 'food'], ['네네치킨', /네네\s*치킨/, 'food'], ['페리카나', /페리카나/, 'food'],
  ['멕시카나', /멕시카나/, 'food'], ['노랑통닭', /노랑\s*통닭/, 'food'], ['자담치킨', /자담/, 'food'], ['호식이두마리치킨', /호식이/, 'food'],
  ['푸라닭', /푸라닭/, 'food'], ['지코바', /지코바/, 'food'], ['또래오래', /또래오래/, 'food'], ['깐부치킨', /깐부/, 'food'], ['바른치킨', /바른\s*치킨/, 'food'],
  ['도미노피자', /도미노/, 'food'], ['피자헛', /피자헛|pizza\s*hut/i, 'food'], ['파파존스', /파파존스|papa\s*john/i, 'food'],
  ['미스터피자', /미스터\s*피자/, 'food'], ['피자스쿨', /피자스쿨/, 'food'], ['반올림피자', /반올림\s*피자/, 'food'], ['피자알볼로', /알볼로/, 'food'],
  ['엽기떡볶이', /엽기\s*떡볶이|동대문\s*엽기/, 'food'], ['신전떡볶이', /신전\s*떡볶이/, 'food'], ['배떡', /배떡/, 'food'], ['죠스떡볶이', /죠스/, 'food'],
  ['두끼', /두끼/, 'food'], ['본죽', /본죽/, 'food'], ['본도시락', /본도시락/, 'food'], ['한솥도시락', /한솥/, 'food'],
  ['애슐리', /애슐리|ashley/i, 'food'], ['아웃백', /아웃백|outback/i, 'food'], ['빕스', /빕스|\bVIPS\b/i, 'food'],
  ['쿠우쿠우', /쿠우쿠우/, 'food'], ['명륜진사갈비', /명륜진사/, 'food'], ['역전우동', /역전\s*우동/, 'food'],
  ['배달의민족', /배달의\s*민족|배민/, 'food'], ['요기요', /요기요/, 'food'], ['쿠팡이츠', /쿠팡\s*이츠/, 'food'],
  // 영화·문화 (메가박스·롯데시네마는 롯데·메가 계열 앞에)
  ['CGV', /\bCGV\b/i, 'culture'], ['메가박스', /메가\s*박스|megabox/i, 'culture'], ['롯데시네마', /롯데\s*시네마/, 'culture'],
  ['교보문고', /교보문고/, 'culture'], ['예스24', /예스\s*24|yes\s*24/i, 'culture'], ['알라딘', /알라딘/, 'culture'],
  ['영풍문고', /영풍문고/, 'culture'], ['인터파크', /인터파크/, 'culture'], ['멜론', /멜론\s*(이용권|스트리밍)/, 'culture'],
  // 쇼핑·상품권
  ['올리브영', /올리브\s*영|olive\s*young/i, 'shop'], ['다이소', /다이소/, 'shop'], ['이마트', /이마트|e-?mart/i, 'shop'],
  ['홈플러스', /홈플러스/, 'shop'], ['롯데마트', /롯데\s*마트/, 'shop'], ['롯데백화점', /롯데\s*백화점|롯데\s*상품권/, 'shop'],
  ['현대백화점', /현대\s*백화점/, 'shop'], ['신세계상품권', /신세계/, 'shop'], ['갤러리아', /갤러리아/, 'shop'],
  ['컬처랜드', /컬처랜드|컬쳐랜드|문화상품권/, 'shop'], ['해피머니', /해피머니/, 'shop'], ['북앤라이프', /북앤라이프|도서문화상품권/, 'shop'],
  ['네이버페이', /네이버\s*페이|naver\s*pay/i, 'shop'], ['카카오페이', /카카오\s*페이/, 'shop'], ['구글플레이', /구글\s*플레이|google\s*play/i, 'shop'],
  ['쿠팡', /쿠팡/, 'shop'], ['무신사', /무신사/, 'shop'], ['이니스프리', /이니스프리/, 'shop'], ['러쉬', /러쉬|\bLUSH\b/i, 'shop'],
  ['시코르', /시코르/, 'shop'], ['아리따움', /아리따움/, 'shop'], ['GS더프레시', /GS\s*더\s*프레시/i, 'shop'],
];
const BRANDS = BRAND_DB.map(([n, rx]) => [n, rx]);
const BRAND_CAT = {};
for (const [n, , c] of BRAND_DB) (BRAND_CAT[c] ||= []).push(n);
const findBrand = s => s && BRAND_DB.find(([n, rx]) => n === s || rx.test(s) || rx.test(s.replace(/\s+/g, '')));
function guessCat(brand = '', name = '') {
  const known = findBrand(brand);
  if (known) return known[2];
  const t = `${brand} ${name}`;
  if (/커피|카페|라떼|아메리카노|에스프레소|음료|\b티\b|밀크티|스무디|프라푸치노|에이드|주스|버블티/.test(t)) return 'cafe';
  if (/케이크|케익|아이스크림|도넛|도너츠|빵|베이커리|마카롱|빙수|디저트|쿠키|와플|파이|타르트|젤라또|요거트/.test(t)) return 'dessert';
  if (/편의점|삼각김밥|컵라면|바나나우유/.test(t)) return 'cvs';
  if (/치킨|통닭|피자|버거|햄버거|세트|식사|레스토랑|떡볶이|족발|보쌈|배달|뷔페|식당|분식|김밥|초밥|스시|고기|갈비|삼겹|국밥|우동|라멘|파스타|샌드위치|토스트|도시락|죽\b/.test(t)) return 'food';
  if (/영화|관람|시네마|도서|책|공연|문화|전시|티켓|입장권|스트리밍|이용권/.test(t)) return 'culture';
  if (/상품권|기프트카드|금액권|포인트|화장품|마트|백화점|쇼핑|페이|충전|교환권/.test(t)) return 'shop';
  return 'etc';
}
const catOf = it => (CAT[it.category] ? it.category : guessCat(it.brand, it.name));
const catEmoji = it => CAT[catOf(it)].emoji;

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// 저장하면서 가족 공유 기프티콘이면 서버에도 보냄
// 금액권 '사용 취소': 남은 금액이 0원이면 마지막 사용 기록을 되돌려 다시 쓸 수 있게 함
function undoLastUse(it) {
  if (!it.isAmount || it.balance > 0) return;
  const u = (it.uses || []).slice(-1)[0];
  if (u) { it.balance = (Number(u.left) || 0) + (Number(u.used) || 0); it.uses = it.uses.slice(0, -1); }
  else if (it.face) it.balance = it.face;
}
async function saveItem(it) { await GB.putItem(it); if (it.folder) FAM.push(it); ACC.push(it); }
async function removeItem(it) { await GB.delItem(it.id); if (it.folder) FAM.pushDelete(it.folder, it.id); ACC.pushDelete(it); }
const folderOf = code => state.folders.find(f => f.code === code);
const folderName = code => (folderOf(code) || {}).name || '공유서랍';
let syncing = false;
async function syncNow(quiet = true) {
  if (syncing) return; syncing = true;
  try {
    let changed = false;
    if (ACC.signedIn()) {
      try { changed = await ACC.sync(); }
      catch (e) { if (e.kind === 'expired') { toast('로그인이 풀렸어요. 다시 로그인해 주세요', 3000); showAuth('in'); } else throw e; }
    }
    if (await FAM.sync()) changed = true;
    state.folders = await FAM.list();
    renderAccount();
    if (changed) { state.items = await GB.allItems(); render(); if (state.tab === 'cal') renderCal(); }
    if (!quiet) toast(changed ? '새로고침했어요' : '이미 최신이에요');
    if (state.tab === 'fam') renderFamily();
  } catch (e) { if (!quiet) toast('지금은 연결이 안 돼요. 나중에 다시 맞출게요'); }
  finally { syncing = false; }
}

async function reload() {
  state.items = await GB.allItems();
  state.folders = await FAM.list();
  render();
  swReg().then(reg => GB.checkAndNotify(reg)).catch(() => {}); // 화면 갱신은 알림 확인을 기다리지 않음
  syncNow();
}

/* ───────── 보관함 목록 ───────── */
function cardHTML(it) {
    const dd = ddInfo(it);
    const u = imgURL(it);
    return `<button class="gc ${status(it) !== 'active' ? 'dim' : ''}${state.sel && state.sel.has(it.id) ? ' sel' : ''}" data-id="${it.id}"><span class="ck" aria-hidden="true"></span>
      <span class="dd ${dd.cls}">${dd.txt}</span>${it.folder ? `<span class="fam">📁 ${esc(folderName(it.folder))}${it.sharedBy ? ' · ' + esc(it.sharedBy) : ''}</span>` : ''}
      <div class="th" style="${u ? `background-image:url('${u}')` : ''}">${u ? '' : catEmoji(it)}</div>
      <div class="bd"><div class="br">${catEmoji(it)} ${esc(it.brand || '브랜드 미입력')}${it.paper ? '<span class="paper-mini">종이쿠폰</span>' : ''}</div>
      <div class="nm">${esc(it.name || '상품명 미입력')}</div>
      ${it.isAmount ? `<div class="amt-mini"><b>${won(it.balance)}</b> 남음</div>` : it.price ? `<div class="pr-mini">${won(it.price)}</div>` : ''}
      <div class="ex">~ ${fmt(it.expiry)}${it.extendable && !it.used ? ' · <b class="ext-mini">연장가능</b>' : ''}</div></div></button>`;
}
/* ───────── 보관함 여러 개 선택(한꺼번에 삭제·공유서랍에 넣기) ───────── */
function setSelecting(on) {
  state.sel = on ? new Set() : null;
  document.body.classList.toggle('selecting', !!on);
  $('#selBar').hidden = !on;
  $('#selBtn').textContent = on ? '선택 취소' : '☑ 선택';
  $('#fab').hidden = !!on || state.tab !== 'list';
  render();
}
// 지금 화면(필터·검색)에 보이는 것 중 고른 것
const selItems = () => {
  const shown = new Set([...document.querySelectorAll('#grid [data-id]')].map(b => b.dataset.id));
  return state.items.filter(i => state.sel && state.sel.has(i.id) && shown.has(i.id));
};
function updSel() {
  if (!state.sel) return;
  const n = selItems().length, total = $$('#grid [data-id]').length;
  $('#selCount').textContent = n ? `${n}개 선택` : '눌러서 고르세요';
  $('#selAll').textContent = n && n === total ? '전체 해제' : '전체 선택';
  $('#selDel').disabled = $('#selFold').disabled = !n;
}
$('#selBtn').onclick = () => setSelecting(!state.sel);
$('#selAll').onclick = () => {
  const ids = $$('#grid [data-id]').map(b => b.dataset.id);
  const all = ids.length && ids.every(id => state.sel.has(id));
  ids.forEach(id => (all ? state.sel.delete(id) : state.sel.add(id)));
  render();
};
$('#selDel').onclick = async () => {
  const its = selItems(); if (!its.length) return;
  const inFd = its.filter(i => i.folder).length;
  if (!confirm(`기프티콘 ${its.length}개를 삭제할까요?${inFd ? `\n공유서랍에 들어 있는 ${inFd}개는 공유서랍에서도 지워져요.` : ''}`)) return;
  for (const it of its) await removeItem(it);
  toast(`${its.length}개를 삭제했어요`);
  setSelecting(false); reload();
};
$('#selFold').onclick = () => {
  const its = selItems(); if (!its.length) return;
  if (!state.folders.length) return toast('먼저 선물공유 탭에서 공유서랍을 만들어 주세요');
  openFolderSheet(its);
};

function render() {
  const its = state.items;
  const active = its.filter(i => status(i) === 'active');
  $('#s-active').textContent = active.length;
  $('#s-soon').textContent = active.filter(i => GB.daysLeft(i.expiry) !== null && GB.daysLeft(i.expiry) <= 7).length;
  $('#s-used').textContent = its.filter(i => i.used).length;
  // 사용 가능한 기프티콘 금액 합계(금액권은 남은 금액, 나머지는 찾은 가격)
  const total = active.reduce((t, i) => t + (i.isAmount ? +i.balance || 0 : +i.price || 0), 0);
  $('#sumTotal').hidden = !total;
  $('#sumTotal').innerHTML = total ? `사용 가능 총 <b>${won(total)}</b>` : '';

  const q = state.q.trim().toLowerCase().replace(/\s+/g, '');
  let list = its.filter(i => {
    const st = status(i);
    if (state.filter === 'active' && st !== 'active') return false;
    if (state.filter === 'soon' && !(st === 'active' && GB.daysLeft(i.expiry) !== null && GB.daysLeft(i.expiry) <= 7)) return false;
    if (state.filter === 'used' && st !== 'used') return false;
    if (state.filter === 'expired' && st !== 'expired') return false;
    if (state.cat !== 'all' && catOf(i) !== state.cat) return false;
    if (q && !`${i.brand}${i.name}${i.memo}${CAT[catOf(i)].name}${i.isAmount ? '금액권' : ''}`.toLowerCase().replace(/\s+/g, '').includes(q)) return false;
    return true;
  });
  renderCats(its, q);
  const rank = { active: 0, expired: 1, used: 2 };
  list.sort((a, b) => rank[status(a)] - rank[status(b)]
    || (status(a) === 'active' ? (a.expiry || '9999').localeCompare(b.expiry || '9999') : (b.expiry || '').localeCompare(a.expiry || '')));

  $('#grid').innerHTML = list.map(cardHTML).join('');
  updSel();

  const empty = $('#empty');
  empty.hidden = list.length > 0;
  if (!list.length) {
    empty.innerHTML = its.length
      ? '<div class="big">🔍</div><p>이 조건에 맞는 기프티콘이 없어요.</p>'
      : '<div class="big">🎁</div><p><b>아직 보관한 기프티콘이 없어요</b><br>카톡 등에서 받은 기프티콘을 캡처하거나 저장해서<br>아래 <b>＋</b> 버튼으로 올려주세요.</p>';
  }
  $('#brandList').innerHTML = [...new Set([...its.map(i => i.brand).filter(Boolean), ...BRANDS.map(b => b[0])])]
    .map(b => `<option value="${esc(b)}">`).join('');
  if (state.tab === 'cal') renderCal();
  if (state.tab === 'fam') renderFamList();
}

$('#grid').addEventListener('click', e => {
  const b = e.target.closest('.gc');
  if (b && state.sel) { // 선택 중이면 눌러서 고르기
    const id = b.dataset.id;
    if (state.sel.has(id)) state.sel.delete(id); else state.sel.add(id);
    b.classList.toggle('sel', state.sel.has(id)); updSel(); return;
  }
  if (b) openFromGrid('#grid', b.dataset.id);
});
function matchStatus(i) {
  const st = status(i);
  if (state.filter === 'all') return true;
  if (state.filter === 'soon') return st === 'active' && GB.daysLeft(i.expiry) !== null && GB.daysLeft(i.expiry) <= 7;
  return st === state.filter;
}
function renderCats(its, q) {
  const base = its.filter(i => matchStatus(i) && (!q || `${i.brand}${i.name}${i.memo}${CAT[catOf(i)].name}`.toLowerCase().replace(/\s+/g, '').includes(q)));
  const cnt = {};
  for (const i of base) cnt[catOf(i)] = (cnt[catOf(i)] || 0) + 1;
  $('#cats').innerHTML = `<button data-c="all" class="${state.cat === 'all' ? 'on' : ''}">전체 ${base.length}</button>` +
    CATS.filter(([id]) => cnt[id] || state.cat === id)
      .map(([id, name, emoji]) => `<button data-c="${id}" class="${state.cat === id ? 'on' : ''}">${emoji} ${name} ${cnt[id] || 0}</button>`).join('');
  $('#cats').hidden = !its.length;
}
$('#cats').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  state.cat = state.cat === b.dataset.c ? 'all' : b.dataset.c;
  render();
});
$('#filter').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  state.filter = b.dataset.f;
  $$('#filter button').forEach(x => x.classList.toggle('on', x === b));
  render();
});
$('#q').addEventListener('input', e => { state.q = e.target.value; render(); });

/* ───────── 탭 ───────── */
function showTab(t) {
  if (state.sel && t !== 'list') setSelecting(false);
  state.tab = t;
  $$('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $('#tab-list').hidden = t !== 'list';
  $('#tab-cal').hidden = t !== 'cal';
  $('#tab-set').hidden = t !== 'set';
  $('#tab-fam').hidden = t !== 'fam';
  $('#fab').hidden = !((t === 'list' && !state.sel) || (t === 'fam' && state.folder));
  if (t === 'cal') renderCal();
  if (t === 'set') renderSettings();
  if (t === 'fam') { renderFamily(); syncNow(); }
  scrollTo(0, 0);
}
$('nav.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });

/* ───────── 캘린더 ───────── */
// 달별 색: ta 제목·포인트, tb 보조색, tod 오늘 칸, bg 바탕, msoft 빈칸 무늬, mgrid 칸 선, st 스티커, nt 아래 문구 끝
const snow = (c = '#ffffffcc') => `radial-gradient(${c} 1.4px,#0000 2px) 0 0/24px 24px,radial-gradient(${c} 1px,#0000 1.6px) 12px 12px/24px 24px`;
const MONTH_THEME = [
  { ta: '#3B8BC2', tb: '#86BEDF', tod: '#E1F1FB', bg: `${snow('#fff')},linear-gradient(160deg,#CFE8F7,#F4FAFE 55%,#BFDDF2)`, msoft: '#E3F1FA', mgrid: '#D3E6F2', st: '⛄', nt: '❄️' }, // 1월 겨울: 흰색·하늘색
  { ta: '#C2456A', tb: '#8A5A44', tod: '#FBE3EA', bg: 'radial-gradient(#ffffff99 1.5px,#0000 2px) 0 0/20px 20px,linear-gradient(160deg,#F7CFDA,#FCEFF2 55%,#E9C9B8)', msoft: '#F8E1E7', mgrid: '#EFD3DA', st: '🍫', nt: '💗' }, // 2월 발렌타인: 분홍·초콜릿
  { ta: '#5E9636', tb: '#D0A21E', tod: '#EAF5DA', bg: 'linear-gradient(160deg,#E2F2C9,#FFFBE6 55%,#FFF0B3)', msoft: '#EEF6DF', mgrid: '#DEEBC9', st: '🌱', nt: '🌼' }, // 3월 새싹: 연두·노랑
  { ta: '#D86F96', tb: '#7FA86A', tod: '#FDE6EE', bg: 'radial-gradient(#ffffffd9 2px,#0000 2.6px) 0 0/22px 22px,linear-gradient(160deg,#FAD3E0,#FFF7FA 55%,#F7DDE6)', msoft: '#FCE8EF', mgrid: '#F3D6E0', st: '🌸', nt: '🌸' }, // 4월 벚꽃: 연분홍·흰색
  { ta: '#3E8B57', tb: '#D9534F', tod: '#E2F2E6', bg: 'linear-gradient(160deg,#D3EDD5,#FBFFF7 55%,#FBD9D5)', msoft: '#E5F3E7', mgrid: '#D3E8D7', st: '💐', nt: '🌿' }, // 5월 가정의 달: 초록·카네이션
  { ta: '#6B62B8', tb: '#3E9C9C', tod: '#ECE9FA', bg: 'linear-gradient(160deg,#DED9F6,#F6F5FF 55%,#CBEDEC)', msoft: '#ECEAF9', mgrid: '#DCD9F0', st: '☂️', nt: '💜' }, // 6월 장마·수국: 보라·청록
  { ta: '#1F7EC0', tb: '#E3A400', tod: '#DDF0FB', bg: 'repeating-linear-gradient(170deg,#0000 0 18px,#ffffff59 18px 22px),linear-gradient(160deg,#BFE5F8,#F2FBFF 55%,#FFF0B8)', msoft: '#E0F1FA', mgrid: '#CFE5F2', st: '🏖️', nt: '🌊' }, // 7월 바다: 파랑·노랑
  { ta: '#DD4646', tb: '#3E9A4A', tod: '#FFE3DF', bg: 'linear-gradient(160deg,#FFD3CC,#FFF8F5 55%,#CDEBC0)', msoft: '#FDE5E1', mgrid: '#F2D3CE', st: '🍉', nt: '☀️' }, // 8월 한여름: 수박 빨강·초록
  { ta: '#C27A2A', tb: '#8A6DB8', tod: '#FCEBD6', bg: 'linear-gradient(160deg,#FBE2C2,#FFFAF2 55%,#E2DBF3)', msoft: '#FBEEDD', mgrid: '#EEDDC6', st: '🌕', nt: '🌾' }, // 9월 한가위: 달빛 노랑·코스모스 보라
  { ta: '#C8531D', tb: '#7A5230', tod: '#FBE3D1', bg: 'linear-gradient(160deg,#F7CFA8,#FFF6EC 55%,#EBD5B8)', msoft: '#FAE6D4', mgrid: '#EDD4BE', st: '🍁', nt: '🎃' }, // 10월 단풍: 주황·갈색
  { ta: '#8A5A3B', tb: '#B5871B', tod: '#F3E7DA', bg: 'repeating-linear-gradient(45deg,#0000 0 12px,#ffffff40 12px 14px),linear-gradient(160deg,#E6D3BD,#FBF6EE 55%,#EEDFB8)', msoft: '#F2E7DA', mgrid: '#E4D6C5', st: '🍂', nt: '🧣' }, // 11월 늦가을: 갈색·머스터드
  null, // 12월: 크리스마스 테마(.xmas)
];
function renderCal() {
  const m = state.month;
  const y = m.getFullYear(), mo = m.getMonth();
  const EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  $('#calTitle').textContent = EN[mo];
  $('#calSub').textContent = `${y}년 ${mo + 1}월`;
  // 달마다 다른 색 조합. 12월은 크리스마스 테마(빨강·초록, 눈송이)
  const xmas = mo === 11, th = MONTH_THEME[mo], board = $('.board');
  board.classList.toggle('xmas', xmas);
  board.classList.toggle('th', !!th);
  for (const k of ['ta', 'tb', 'tod', 'bg', 'msoft', 'mgrid']) board.style.setProperty('--' + k, th ? th[k] : '');
  $('.board .sticker').textContent = xmas ? '🎄' : th ? th.st : '🎁';
  const first = new Date(y, mo, 1).getDay();
  const days = new Date(y, mo + 1, 0).getDate();
  const today = GB.todayStr();
  const byDay = {};
  for (const it of state.items) if (it.expiry) (byDay[it.expiry] ||= []).push(it);
  const rank = it => ({ urgent: 0, soon: 1, ok: 2, off: 3 }[ddInfo(it).cls] ?? 2);

  let h = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map(w => `<div class="w">${w}</div>`).join('');
  for (let i = 0; i < first; i++) h += `<div class="x p${(i + 2) % 4}"></div>`;
  for (let d = 1; d <= days; d++) {
    const key = `${y}-${GB.pad(mo + 1)}-${GB.pad(d)}`;
    const its = (byDay[key] || []).slice().sort((a, b) => rank(a) - rank(b));
    const top = its[0], u = top && imgURL(top), dd = top && ddInfo(top);
    const cls = ['d', key === today && 'today', key === state.selDay && 'sel', u && 'img', top && 'has', top && dd.cls === 'off' && 'off'].filter(Boolean).join(' ');
    h += `<button class="${cls}" data-day="${key}" ${u ? `style="background-image:url('${u}')"` : ''} aria-label="${mo + 1}월 ${d}일${its.length ? `, 만료 ${its.length}개` : ''}">`
      + `<span class="n">${GB.pad(d)}</span>`
      + (xmas && d === 25 && !top ? '<span class="em">🎅</span>' : '')
      + (top && !u ? `<span class="em">${catEmoji(top)}</span><span class="br">${esc(top.brand || top.name || '')}</span>` : '')
      + (its.length > 1 ? `<span class="more">+${its.length - 1}</span>` : '')
      + (top && (dd.cls === 'urgent' || dd.cls === 'soon') && u ? `<span class="tg ${dd.cls}">${dd.txt}</span>` : '')
      + '</button>';
  }
  const tail = (7 - (first + days) % 7) % 7;
  for (let i = 0; i < tail; i++) h += `<div class="x p${i % 4}"></div>`;
  const cnt = state.items.filter(it => it.expiry && it.expiry.startsWith(`${y}-${GB.pad(mo + 1)}`) && ddInfo(it).cls !== 'off').length;
  $('#calNote').textContent = (cnt ? `이번 달 챙길 기프티콘 ${cnt}개 ` : '이번 달은 마감되는 기프티콘이 없어요 ') + (xmas ? '🎄' : th ? th.nt : '♡');
  $('#cal').innerHTML = h;

  // 선택한 날짜, 없으면 이번 달 만료 목록
  const inMonth = state.items.filter(it => it.expiry && it.expiry.startsWith(`${y}-${GB.pad(mo + 1)}`));
  const shown = state.selDay ? (byDay[state.selDay] || []) : inMonth;
  shown.sort((a, b) => a.expiry.localeCompare(b.expiry));
  const head = state.selDay ? `${fmt(state.selDay)} 만료` : `${mo + 1}월에 만료되는 기프티콘`;
  $('#dayList').innerHTML = `<p class="hint" style="margin:0 0 6px">${head} · ${shown.length}개</p>` + shown.map(it => {
    const u = imgURL(it), dd = ddInfo(it);
    return `<button class="li" data-id="${it.id}"><span class="t" style="${u ? `background-image:url('${u}')` : ''}">${u ? '' : catEmoji(it)}</span>
      <span class="x"><b>${esc(GB.label(it))}</b><small>${fmt(it.expiry)} · ${dd.txt}</small></span></button>`;
  }).join('');
  const cd = $('#calDays'); if (cd) cd.textContent = daysText();
}
$('#cal').addEventListener('click', e => {
  const b = e.target.closest('[data-day]');
  if (!b) return;
  const its = state.items.filter(it => it.expiry === b.dataset.day);
  state.selDay = its.length ? b.dataset.day : (state.selDay === b.dataset.day ? null : b.dataset.day);
  renderCal();
  // 기프티콘이 있는 날은 바로 크게 띄워서 매장에서 보여주기 (쓸 수 있는 것 먼저)
  const rk = it => (it.used ? 2 : GB.daysLeft(it.expiry) < 0 ? 1 : 0);
  if (its.length) openUseView(its.slice().sort((a, b) => rk(a) - rk(b)));
});

/* ───────── 크게 보기 (계산대 모드) ─────────
   흰 바탕에 바코드·QR을 크게. 이미지 칸과 아래 버튼 칸을 위아래로 나눠서 버튼이 바코드를 절대 가리지 않음.
   X 나가기 · 사용완료 토글(도장) · 이전/다음 · '사용완료하고 다음' 한 번에 → 창을 닫지 않고 여러 장 연속 사용 */
// Code128 바코드 → SVG (숫자는 C세트로 촘촘하게, 글자가 섞이면 B세트)
const C128 = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
function code128Svg(text) {
  const s = String(text);
  const vals = [];
  if (/^\d+$/.test(s) && s.length >= 2) {
    const even = s.length - (s.length % 2);
    vals.push(105);
    for (let k = 0; k < even; k += 2) vals.push(+s.slice(k, k + 2));
    if (even < s.length) { vals.push(100); vals.push(s.charCodeAt(even) - 32); }
  } else {
    vals.push(104);
    for (const ch of s) { const c = ch.charCodeAt(0); if (c < 32 || c > 126) return ''; vals.push(c - 32); }
  }
  let sum = vals[0];
  for (let k = 1; k < vals.length; k++) sum += vals[k] * k;
  vals.push(sum % 103, 106);
  let x = 10, bars = '';
  for (const v of vals) {
    const p = C128[v];
    for (let k = 0; k < p.length; k++) { const w = +p[k]; if (k % 2 === 0) bars += `M${x} 0h${w}v1h-${w}z`; x += w; }
  }
  const W = x + 10;
  return `<svg class="uv-bc" viewBox="0 0 ${W} 1" preserveAspectRatio="none" role="img" aria-label="바코드 ${s}"><path d="${bars}" fill="#000"/></svg>`;
}
let wakeLock = null;
function openUseView(its, start = 0) {
  its = its.filter(Boolean);
  if (!its.length) return;
  let i = Math.max(0, Math.min(start, its.length - 1));
  const v = document.createElement('div');
  v.className = 'useview';
  v.innerHTML = `
    <div class="uv-top">
      <button class="uv-x" data-act="close" aria-label="나가기">✕</button>
      <div class="uv-title"><b class="uv-name"></b><span class="uv-sub"></span><span class="uv-price"></span></div>
      <span class="uv-cnt"></span>
    </div>
    <div class="uv-stage">
      <div class="uv-card"><div class="uv-cb"></div><div class="uv-cn"></div><div class="uv-bcw"></div><div class="uv-cd"></div></div>
      <img class="uv-img" alt="">
      <div class="uv-noimg"></div>
      <div class="uv-stamp" aria-hidden="true"><img src="star-patch.webp" alt=""><span>사용<br>완료</span></div>
    </div>
    <div class="uv-bottom">
      <p class="uv-paper" hidden>실물 쿠폰 꼭 챙기는 거 잊지 마세요😉</p>
      <p class="uv-code"></p>
      <div class="uv-row">
        <button class="uv-nav" data-act="prev" aria-label="이전 장">‹ 이전</button>
        <button class="uv-toggle" data-act="toggle"></button>
        <button class="uv-nav" data-act="next" aria-label="다음 장">다음 ›</button>
      </div>
      <button class="uv-go" data-act="usenext"></button>
      <div class="uv-links"><button data-act="detail">상세 보기</button><button data-act="spend" class="uv-spend">💳 쓴 금액 입력</button></div>
    </div>`;
  document.body.appendChild(v);
  document.body.style.overflow = 'hidden';
  const $v = sel => v.querySelector(sel);

  function show() {
    const it = its[i], u = imgURL(it), dd = ddInfo(it);
    $v('.uv-name').textContent = GB.label(it);
    $v('.uv-sub').innerHTML = `<i class="uv-dd ${dd.cls}">${dd.txt}</i>${it.isAmount ? ` 남은 금액 <b>${won(it.balance)}</b>` : ''}${it.folder ? ` · 📁 ${esc(folderName(it.folder))}` : ''}`;
    // 가격(금액권 아닌 것): 직접 넣은 가격이 아니면 '검색 기반' 안내를 옆에 붙임
    const showPrice = !it.isAmount && it.price;
    $v('.uv-price').hidden = !showPrice;
    $v('.uv-price').innerHTML = showPrice ? `가격 ${won(it.price)}${!it.priceManual ? ' <small>· 검색 기반이라 약간 다를 수 있어요. 참고해 주세요</small>' : ''}` : '';
    $v('.uv-cnt').textContent = its.length > 1 ? `${i + 1}/${its.length}` : '';
    const img = $v('.uv-img');
    // 번호가 있으면 사진 대신 브랜드·상품명·바코드를 크게(사진은 '상세 보기'에서)
    const bc = it.code ? code128Svg(it.code) : '';
    $v('.uv-card').hidden = !bc;
    if (bc) {
      $v('.uv-cb').textContent = it.brand || '';
      $v('.uv-cn').textContent = it.name || '';
      $v('.uv-bcw').innerHTML = bc;
      $v('.uv-cd').textContent = it.code.replace(/(\d{4})(?=\d)/g, '$1 ');
      img.hidden = true; img.removeAttribute('src'); $v('.uv-noimg').hidden = true;
    } else if (u) { img.src = u; img.hidden = false; $v('.uv-noimg').hidden = true; }
    else { img.hidden = true; img.removeAttribute('src'); $v('.uv-noimg').hidden = false; $v('.uv-noimg').innerHTML = `${catEmoji(it)}<small>저장된 사진이 없어요${it.code ? ' · 아래 번호를 보여주세요' : ''}</small>`; }
    $v('.uv-code').textContent = it.code ? it.code.replace(/(\d{4})(?=\d)/g, '$1 ') : '';
    $v('.uv-code').hidden = !it.code || !!bc;
    $v('.uv-paper').hidden = !(it.paper && !it.used);
    v.classList.toggle('used', !!it.used);
    $v('.uv-toggle').textContent = it.used ? '↩ 사용 취소' : '✓ 사용 완료';
    $v('.uv-toggle').classList.toggle('on', !!it.used);
    $v('[data-act=prev]').disabled = i === 0;
    $v('[data-act=next]').disabled = i === its.length - 1;
    const last = i === its.length - 1;
    $v('.uv-go').textContent = it.used ? (last ? '나가기' : '다음 장 ›') : (last ? '✓ 사용 완료하고 끝내기' : '✓ 사용 완료하고 바로 다음 ›');
    $v('.uv-spend').hidden = !(it.isAmount && !it.used);
  }
  async function setUsed(it, on) {
    it.used = on; it.usedAt = on ? GB.todayStr() : null;
    // 금액권을 다 쓴 걸로 하면 남은 금액을 0으로, 취소하면 방금 쓴 기록을 되돌림
    if (on && it.isAmount && it.balance > 0) { it.uses = [...(it.uses || []), { date: GB.todayStr(), used: it.balance, left: 0, all: true }]; it.balance = 0; }
    if (!on) undoLastUse(it);
    await saveItem(it);
    state.items = await GB.allItems();
    its[i] = state.items.find(x => x.id === it.id) || it;
  }
  const go = d => { const n = i + d; if (n < 0 || n >= its.length) return; i = n; show(); };

  const close = () => {
    v.remove(); document.body.style.overflow = '';
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    window.removeEventListener('popstate', onPop);
    render();
  };
  const onPop = () => close();
  history.pushState({ uv: 1 }, ''); // 휴대폰 뒤로가기로 닫기
  window.addEventListener('popstate', onPop);
  const shut = () => { if (history.state && history.state.uv) history.back(); else close(); };
  try { navigator.wakeLock && navigator.wakeLock.request('screen').then(l => (wakeLock = l)).catch(() => {}); } catch (e) { /* 미지원 */ }

  v.addEventListener('click', async e => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const it = its[i], act = btn.dataset.act;
    if (act === 'close') return shut();
    if (act === 'prev') return go(-1);
    if (act === 'next') return go(1);
    // 남은 금액이 있는 금액권은 '사용 완료' 대신 얼마 썼는지 묻기
    if ((act === 'toggle' || act === 'usenext' || act === 'spend') && !it.used && it.isAmount && it.balance > 0) {
      return openSpend(it, async (_, msg) => {
        state.items = await GB.allItems();
        its[i] = state.items.find(x => x.id === it.id) || its[i];
        show(); toast(msg, 1500);
        if (act === 'usenext') { if (i === its.length - 1) return setTimeout(shut, 700); setTimeout(() => go(1), 450); }
      });
    }
    if (act === 'toggle') {
      await setUsed(it, !it.used); show();
      return toast(it.used ? '사용 완료로 바꿨어요' : '사용 완료를 취소했어요', 1200);
    }
    if (act === 'usenext') {
      if (!it.used) { await setUsed(it, true); show(); }
      if (i === its.length - 1) { toast('모두 끝났어요 🎉', 1500); return setTimeout(shut, 500); }
      return setTimeout(() => go(1), 350); // 도장을 잠깐 보여주고 넘어감
    }
    if (act === 'detail' || act === 'spend') {
      shut();
      setTimeout(() => { openDetail(it.id); if (act === 'spend') setTimeout(() => openSpend(state.items.find(x => x.id === it.id)), 50); }, 60);
    }
  });
  // 옆으로 밀어서 이전/다음
  let sx = null, sy = 0;
  const stage = $v('.uv-stage');
  stage.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  }, { passive: true });
  show();
}
// 화면에 보이는 순서대로 묶어서 크게 보기 (누른 것부터)
function openFromGrid(gridSel, id) {
  const ids = [...document.querySelectorAll(`${gridSel} [data-id]`)].map(b => b.dataset.id);
  const its = ids.map(x => state.items.find(i => i.id === x)).filter(Boolean);
  openUseView(its, Math.max(0, ids.indexOf(id)));
}

$('#dayList').addEventListener('click', e => { const b = e.target.closest('.li'); if (b) openFromGrid('#dayList', b.dataset.id); });
$('#prevM').onclick = () => { state.month = new Date(state.month.getFullYear(), state.month.getMonth() - 1, 1); state.selDay = null; renderCal(); };
$('#nextM').onclick = () => { state.month = new Date(state.month.getFullYear(), state.month.getMonth() + 1, 1); state.selDay = null; renderCal(); };
$('#icsAll').onclick = openCalPick;

/* 어느 캘린더에 넣을지 고르기: 로그인했으면 구독(자동 반영), 아니면 파일로 한 번 */
const CAL_HOST = 'gifti-manager.vercel.app';
let calTok = null;
async function calUrl(renew) {
  if (!calTok || renew) { calTok = await ACC.calToken(renew, state.settings); await GB.setMeta('calOn', true); }
  return `https://${CAL_HOST}/cal/${calTok}.ics`;
}
function openCalPick() {
  const on = ACC.signedIn();
  $('#calPickNote').innerHTML = on
    ? '한 번 넣어두면 <b>새로 추가하거나 다 쓴 기프티콘이 그 캘린더에 알아서 반영</b>돼요. (반영까지 몇 시간 걸릴 수 있어요)'
    : '로그인하면 캘린더에 한 번만 넣어두고 계속 자동으로 맞출 수 있어요. 지금은 <b>파일로 한 번만 넣기</b>만 돼요.';
  $$('#calPick [data-cal]').forEach(b => { b.disabled = !on && b.dataset.cal !== 'file'; });
  $('#calGuide').hidden = true; $('#calRenew').hidden = true;
  $('#calPick').showModal();
}
function calGuide(html, renew = true) { $('#calGuide').innerHTML = html; $('#calGuide').hidden = false; $('#calRenew').hidden = !renew; }
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } }
$('#calPick').addEventListener('click', async e => {
  const b = e.target.closest('[data-cal]'); if (!b) return;
  const kind = b.dataset.cal;
  if (kind === 'file') {
    const list = state.items.filter(it => status(it) === 'active' && it.expiry);
    if (!list.length) return toast('캘린더에 넣을 사용 가능한 기프티콘이 없어요');
    downloadICS(list, '기프티콘_유효기간.ics');
    return calGuide('받은 파일을 열면 캘린더 앱이 <b>추가</b>를 물어봐요. 이 방법은 지금 있는 것만 들어가서, 새로 추가한 기프티콘은 다시 넣어야 해요.', false);
  }
  let url;
  try { url = await calUrl(); } catch (err) { return toast('구독 주소를 만들지 못했어요 (인터넷 연결 확인)', 3000); }
  const web = url.replace(/^https:/, 'webcal:');
  const code = `<code>${url}</code>`;
  if (kind === 'apple') {
    copyText(url);
    location.href = web;
    calGuide('캘린더 앱에서 <b>구독</b>을 누르고, 다음 화면에서 <b>알림 제거를 끄고</b> 추가하세요. 그래야 알람이 울려요.<br>'
      + '창이 안 뜨면: 설정 → 앱 → 캘린더 → 캘린더 계정 → 계정 추가 → 기타 → <b>구독 캘린더 추가</b>에 아래 주소를 붙여넣어요. (복사해 뒀어요)' + code);
  } else if (kind === 'google') {
    copyText(url);
    open(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(web)}`, '_blank');
    calGuide('구글 캘린더가 열리면 <b>추가</b>를 누르세요. 몇 분 뒤 휴대폰 구글 캘린더와 삼성 캘린더(구글 계정 연결 시)에도 보여요.<br>'
      + '안 열리면: PC에서 구글 캘린더 → 다른 캘린더 <b>+</b> → <b>URL로 추가</b>에 아래 주소를 붙여넣어요. (복사해 뒀어요)<br>'
      + '구글 캘린더는 구독한 캘린더의 알람을 안 울려줄 수 있어요. 알림은 앱 알림으로 받으세요.' + code);
  } else if (kind === 'naver') {
    const ok = await copyText(url);
    calGuide(`${ok ? '구독 주소를 복사했어요. ' : ''}<b>PC</b>에서 네이버 캘린더를 열고, 캘린더 목록의 <b>+ (캘린더 추가) → 구독 캘린더</b>에서 URL로 추가하세요. 메뉴 이름은 조금 다를 수 있어요. 한 번 넣으면 휴대폰 네이버 캘린더에도 보여요.` + code);
  } else if (kind === 'copy') {
    const ok = await copyText(url);
    calGuide(`${ok ? '구독 주소를 복사했어요. ' : ''}쓰는 캘린더에서 <b>구독 캘린더 추가 / URL로 추가</b>에 붙여넣으세요.` + code);
  }
});
$('#calRenew').onclick = async () => {
  if (!confirm('구독 주소를 새로 만들까요? 예전 주소로 구독한 캘린더는 더 이상 바뀌지 않아요. 새 주소로 다시 넣어야 해요.')) return;
  try { const url = await calUrl(true); await copyText(url); calGuide('새 주소를 만들고 복사했어요. 예전 구독은 캘린더에서 지우고 새 주소로 다시 넣어 주세요.' + `<code>${url}</code>`); }
  catch (err) { toast('새로 만들지 못했어요 (인터넷 연결 확인)', 3000); }
};
$('#calPickClose').onclick = () => $('#calPick').close();
// 알림 시점·시각을 바꾸면 구독 캘린더 알람도 따라가게
async function syncCalSettings() { if (ACC.signedIn() && (await GB.getMeta('calOn'))) { try { await ACC.calToken(false, state.settings); } catch (e) { /* */ } } }

function daysText() {
  const d = [...state.settings.days].sort((a, b) => b - a);
  return d.length ? d.map(n => (n === 0 ? '당일' : n === 1 ? '하루 전' : `${n}일 전`)).join(', ') : '알람 없음';
}

/* ───────── .ics 캘린더 파일 ───────── */
function icsEsc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function icsFold(line) {
  const out = []; let cur = ''; let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > 73) { out.push(cur); cur = ' '; bytes = 1; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n');
}
function icsDur(mins) {
  if (mins === 0) return 'PT0M';
  const sign = mins < 0 ? '-' : ''; const a = Math.abs(mins);
  const D = Math.floor(a / 1440), H = Math.floor((a % 1440) / 60), M = a % 60;
  return `${sign}P${D ? D + 'D' : ''}${H || M ? 'T' + (H ? H + 'H' : '') + (M ? M + 'M' : '') : ''}`;
}
function buildICS(items) {
  const s = state.settings;
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gifticon-box//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:기프티콘 유효기간'];
  for (const it of items) {
    const desc = [`${GB.label(it)} 기프티콘 유효기간 마지막 날이에요.`, it.code && `쿠폰번호: ${it.code}`, it.memo && `메모: ${it.memo}`].filter(Boolean).join('\n');
    L.push('BEGIN:VEVENT', `UID:${it.id}@gifticon-box`, `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${it.expiry.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(it.expiry, 1).replace(/-/g, '')}`,
      `SUMMARY:${icsEsc(`🎁 ${GB.label(it)} 유효기간 마감`)}`, `DESCRIPTION:${icsEsc(desc)}`, 'TRANSP:TRANSPARENT');
    for (const n of s.days) {
      // 종일 일정은 그날 0시 기준 → n일 전 설정 시각
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY',
        `DESCRIPTION:${icsEsc(n === 0 ? `오늘 마감: ${GB.label(it)}` : n === 1 ? `내일 마감: ${GB.label(it)}` : `${n}일 뒤 마감: ${GB.label(it)}`)}`,
        `TRIGGER:${icsDur(-n * 1440 + s.hour * 60)}`, 'END:VALARM');
    }
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}
function downloadICS(items, name) {
  const blob = new Blob([buildICS(items)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('캘린더 파일을 열어서 "추가"를 눌러주세요');
}
function googleCalURL(it) {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: `🎁 ${GB.label(it)} 유효기간 마감`,
    dates: `${it.expiry.replace(/-/g, '')}/${addDays(it.expiry, 1).replace(/-/g, '')}`,
    details: [`${GB.label(it)} 기프티콘 유효기간 마지막 날이에요.`, it.code && `쿠폰번호: ${it.code}`, it.memo].filter(Boolean).join('\n'),
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

/* ───────── 상세 ───────── */
let curId = null;
function openDetail(id) {
  const it = state.items.find(i => i.id === id);
  if (!it) return;
  curId = id;
  if (it.paper && !it.used) toast('실물 쿠폰 꼭 챙기는 거 잊지 마세요😉', 3000);
  const dd = ddInfo(it), u = imgURL(it);
  $('#detBody').innerHTML = `
    ${it.used ? `<div class="used-banner">${it.usedAt ? fmt(it.usedAt) + '에 ' : ''}사용 완료한 기프티콘</div>` : ''}
    ${u ? `<img class="det-img" src="${u}" alt="기프티콘 이미지" id="detImg"><p class="hint" style="text-align:center">이미지를 누르면 크게 보여요 · 매장에서 화면 밝기를 올려주세요</p>` : ''}
    <div class="det-h">${catEmoji(it)} ${CAT[catOf(it)].name} · ${esc(it.brand || '브랜드 미입력')}</div>
    <div class="det-n">${esc(it.name || '상품명 미입력')}</div>
    ${!it.isAmount && it.price ? `<div class="det-p">${won(it.price)}</div>` : ''}
    <div class="det-d"><span class="dd ${dd.cls}">${dd.txt}</span><span>~ ${fmt(it.expiry)} 까지</span>${it.extendable ? '<span class="ext-tag">연장 가능</span>' : ''}</div>
    ${it.isAmount ? `<div class="amt-box">
      <div class="amt-row"><span>남은 금액</span><b>${won(it.balance)}</b><small>/ ${won(it.face)}</small></div>
      <div class="amt-bar"><i style="width:${it.face ? Math.max(0, Math.min(100, it.balance / it.face * 100)) : 0}%"></i></div>
      ${!it.used && it.balance > 0 ? '<button class="btn pri wide" id="detSpend">💳 일부 사용했어요</button>' : ''}
      ${(it.uses || []).length ? `<ul class="amt-hist">${[...it.uses].reverse().map(u => `<li><span>${fmt(u.date)}</span><span>-${won(u.used)}</span><span>${won(u.left)} 남음</span></li>`).join('')}</ul>` : ''}
    </div>` : ''}
    ${it.extendable && !it.used ? `<div class="ext-box">
      <button class="btn wide" id="detExtend">📅 유효기간 연장했어요</button>
      ${(it.extensions || []).length ? `<p class="hint">처음 유효기간 ${fmt(it.extensions[0].from)} · ${it.extensions.length}번 연장 (${it.extensions.map(x => `${fmt(x.from)} → ${fmt(x.to)}`).join(', ')})</p>` : '<p class="hint">카카오톡 선물하기 등에서 먼저 연장한 뒤 눌러서 새 날짜를 적어주세요.</p>'}
    </div>` : ''}
    ${it.code ? `<div class="code"><span>${esc(it.code.replace(/(\d{4})(?=\d)/g, '$1 '))}</span><button id="copyCode">복사</button></div>` : ''}
    ${it.memo ? `<div class="memo">${esc(it.memo)}</div>` : ''}
    ${it.folder ? `<p class="hint">📁 ${esc(folderName(it.folder))} 공유서랍에 있어요${it.sharedBy ? ` · 마지막으로 ${esc(it.sharedBy)}님이 바꿨어요` : ''}</p>` : ''}
    ${state.folders.length ? `<button class="btn ${it.folder ? '' : 'pri '}wide famtoggle" id="detFolder">📁 ${it.folder ? '공유서랍 바꾸기 · 빼기' : '공유서랍에 넣기'}</button>` : ''}
    <button class="btn danger wide" id="detDel">삭제</button>`;
  $('#detUse').textContent = it.used ? '사용 안 함으로 되돌리기' : '✅ 사용 완료';
  $('#detCal').hidden = !it.expiry;
  $('#detDlg').showModal();
  $('#detBody').scrollTop = 0;
}
$('#detClose').onclick = () => $('#detDlg').close();
$('#detBody').addEventListener('click', async e => {
  const it = state.items.find(i => i.id === curId);
  if (e.target.id === 'detImg') showFull(imgURL(it));
  if (e.target.id === 'copyCode') {
    try { await navigator.clipboard.writeText(it.code); toast('쿠폰 번호를 복사했어요'); } catch { toast('복사하지 못했어요'); }
  }
  if (e.target.id === 'detFolder') openFolderSheet(it);
  if (e.target.id === 'detExtend') openExtend(it);
  if (e.target.id === 'detSpend') openSpend(it);
  if (e.target.id === 'detDel') {
    if (!confirm(it.folder ? `'${GB.label(it)}' 기프티콘을 삭제할까요?\n${folderName(it.folder)} 공유서랍에서도 지워져요.` : `'${GB.label(it)}' 기프티콘을 삭제할까요?`)) return;
    await removeItem(it);
    $('#detDlg').close(); toast('삭제했어요'); reload();
  }
});
$('#detUse').onclick = async () => {
  const it = state.items.find(i => i.id === curId);
  if (!it.used && it.isAmount && it.balance > 0) return openSpend(it);
  it.used = !it.used; it.usedAt = it.used ? GB.todayStr() : null;
  if (!it.used) undoLastUse(it);
  await saveItem(it);
  $('#detDlg').close();
  toast(it.used ? '사용 완료로 옮겼어요 🎉' : '다시 사용 가능으로 옮겼어요');
  reload();
};
$('#detEdit').onclick = () => { $('#detDlg').close(); openEdit(state.items.find(i => i.id === curId)); };
$('#detCal').onclick = () => $('#calSheet').showModal();
$('#calIcs').onclick = () => { const it = state.items.find(i => i.id === curId); $('#calSheet').close(); downloadICS([it], `${GB.label(it)}.ics`.replace(/[\\/:*?"<>|]/g, '')); };
$('#calGoogle').onclick = () => { const it = state.items.find(i => i.id === curId); $('#calSheet').close(); window.open(googleCalURL(it), '_blank'); };
$('#calCancel').onclick = () => $('#calSheet').close();

/* ───────── 금액권 일부 사용 ───────── */
// 금액권 사용: 쓴 금액 입력 또는 전부 사용. done(it, n)이 있으면 그걸로 마무리(바코드 화면 등)
let spendCtx = null;
function openSpend(it, done) {
  spendCtx = { id: it.id, done };
  $('#spendBal').textContent = won(it.balance);
  $('#spendAmt').value = '';
  $('#spendLeft').textContent = '';
  $('#spendSheet').showModal();
  $('#spendAmt').focus();
}
const spendItem = () => state.items.find(i => i.id === (spendCtx && spendCtx.id));
function spendPreview() {
  const it = spendItem(); if (!it) return;
  const n = toNum($('#spendAmt').value);
  $('#spendLeft').textContent = n ? (n > it.balance ? '남은 금액보다 많아요' : `쓰고 나면 ${won(it.balance - n)} 남아요`) : '';
}
$('#spendAmt').addEventListener('input', spendPreview);
$('#spendAmt').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#spendSave').click(); } });
$('#spendCancel').onclick = () => $('#spendSheet').close();
async function spendCommit(n, all) {
  const it = spendItem(); if (!it) return;
  if (!n) return toast('쓴 금액을 넣어주세요');
  if (n > it.balance) return toast('남은 금액보다 많아요');
  it.balance -= n;
  it.uses = [...(it.uses || []), { date: GB.todayStr(), used: n, left: it.balance, ...(all ? { all: true } : {}) }];
  if (it.balance === 0) { it.used = true; it.usedAt = GB.todayStr(); }
  await saveItem(it);
  $('#spendSheet').close();
  const msg = it.balance ? `${won(n)} 썼어요 · ${won(it.balance)} 남았어요` : '다 썼어요! 사용 완료로 옮겼어요 🎉';
  const done = spendCtx.done; spendCtx = null;
  if (done) return done(it, msg);
  await reload();
  openDetail(it.id);
  toast(msg);
}
$('#spendSave').onclick = () => spendCommit(toNum($('#spendAmt').value), false);
$('#spendAll').onclick = () => { const it = spendItem(); if (it) spendCommit(it.balance, true); };

/* ───────── 유효기간 연장 ───────── */
function openExtend(it) {
  const base = it.expiry || GB.todayStr();
  $('#extFrom').textContent = fmt(base);
  $('#extDate').value = addDays(base, 90);
  $('#extDate').min = addDays(base, 1);
  $('#extSheet').showModal();
}
$('#extQuick').addEventListener('click', e => {
  const n = +e.target.dataset.add;
  const it = state.items.find(i => i.id === curId);
  if (n) $('#extDate').value = addDays(it.expiry || GB.todayStr(), n);
});
$('#extCancel').onclick = () => $('#extSheet').close();
$('#extSave').onclick = async () => {
  const it = state.items.find(i => i.id === curId);
  const to = $('#extDate').value;
  if (!to || (it.expiry && to <= it.expiry)) return toast('지금 유효기간보다 뒤 날짜를 골라주세요');
  it.extensions = [...(it.extensions || []), { from: it.expiry, to, at: GB.todayStr() }];
  it.expiry = to;
  await saveItem(it);
  $('#extSheet').close();
  await reload();
  openDetail(it.id);
  toast(`${fmt(to)}까지 연장했어요 · D-${GB.daysLeft(to)}`);
  setTimeout(() => { if (confirm('휴대폰 캘린더에도 바뀐 날짜를 넣을까요?')) $('#calSheet').showModal(); }, 400);
};

function showFull(src) {
  const d = document.createElement('div');
  d.className = 'fullimg';
  d.innerHTML = `<img src="${src}" alt=""><button>닫기</button>`;
  d.onclick = () => d.remove();
  document.body.appendChild(d);
}

/* ───────── 추가 / 수정 ───────── */
$('#fab').onclick = () => $('#addSheet').showModal();
$('#addCancel').onclick = () => $('#addSheet').close();
$('#addPhoto').onclick = () => { $('#addSheet').close(); $('#file').click(); };
$('#addManual').onclick = () => { $('#addSheet').close(); openEdit(null); };
// 종이 쿠폰: 카메라로 바로 찍기(찍은 사진은 종이 쿠폰으로 표시)
$('#addCamera').onclick = () => { $('#addSheet').close(); $('#cam').click(); };
$('#cam').addEventListener('change', e => { const fs = [...e.target.files]; fs.forEach(f => (f.__paper = true)); addFiles(fs); e.target.value = ''; });
// 복사한 사진 붙여넣기(휴대폰엔 붙여넣을 칸이 없어서 버튼으로)
if (navigator.clipboard?.read) $('#addPaste').hidden = false;
$('#addPaste').onclick = async () => {
  try {
    const items = await navigator.clipboard.read(), files = [];
    for (const it of items) {
      const t = it.types.find(x => x.startsWith('image/'));
      if (t) { const b = await it.getType(t); files.push(new File([b], `paste-${Date.now()}.${t.split('/')[1] || 'png'}`, { type: t })); }
    }
    if (!files.length) { toast('복사한 사진이 없어요. 사진첩에서 사진을 길게 눌러 복사해 주세요', 3000); return; }
    $('#addSheet').close(); addFiles(files);
  } catch (e) { toast('붙여넣기를 못 했어요. 사진을 다시 복사한 뒤 눌러주세요', 3000); }
};
$('#file').addEventListener('change', e => { addFiles([...e.target.files]); e.target.value = ''; });
document.addEventListener('paste', e => {
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (files.length) addFiles(files);
});

let queue = [], editing = null, ocrToken = 0, catTouched = false;
$('#fCat').innerHTML = CATS.map(([id, name, emoji]) => `<label><input type="radio" name="cat" value="${id}">${emoji} ${name}</label>`).join('');
function setCatRadio(id) { const r = $(`#fCat input[value="${id}"]`); if (r) r.checked = true; }
function autoCat() { if (!catTouched) setCatRadio(guessCat($('#fBrand').value.trim(), $('#fName').value.trim())); }
$('#fCat').addEventListener('change', () => (catTouched = true));
$('#fAmt').addEventListener('change', e => { $('#amtBox').hidden = !e.target.checked; $('#priceRow').hidden = e.target.checked; if (e.target.checked) $('#fFace').focus(); });
// 가격 자동 찾기(로그인한 사람만): 제미나이가 구글 검색으로 공식 정가를 찾음(서버 함수 price). '참고용'으로만 채우고 직접 고칠 수 있음
// priceAuto: 가격 칸 값이 검색으로 채운 그대로인지. 사람이 직접 넣거나 고친 가격만 item.priceManual 로 표시하고,
// 나머지(검색으로 채운 것·예전에 저장된 것)는 사용 화면에 '검색 기반' 안내를 붙임
let priceTouched = false, priceSeq = 0, priceAuto = false;
$('#fPrice').addEventListener('input', () => { priceTouched = true; priceAuto = false; $('#priceNote').textContent = ''; });
const PRICE_HINT = () => ACC.signedIn() ? '(상품명을 넣으면 정가를 찾아봐요)' : '(로그인하면 정가를 자동으로 찾아줘요)';
async function findPrice(force) {
  const brand = $('#fBrand').value.trim(), name = $('#fName').value.trim(), note = $('#priceNote');
  if ($('#fAmt').checked || name.length < 2 || (!force && (priceTouched || $('#fPrice').value))) return;
  if (!ACC.signedIn()) { if (force) toast('가격 찾기는 로그인하면 쓸 수 있어요 · 직접 넣어도 돼요'); return; }
  const seq = ++priceSeq;
  note.textContent = '(정가 찾는 중…)';
  try {
    const { price: p, grounded } = await ACC.price(brand, name);
    if (seq !== priceSeq || (priceTouched && !force)) return;
    if (p) { $('#fPrice').value = p; priceTouched = false; priceAuto = true; note.textContent = grounded ? '(검색으로 찾은 참고 가격 · 다르면 고쳐주세요)' : '(AI가 짐작한 가격 · 꼭 확인하고 고쳐주세요)'; }
    else note.textContent = force ? '(정가를 확실히 못 찾았어요 · 직접 넣어주세요)' : PRICE_HINT();
  } catch (e) {
    if (seq !== priceSeq) return;
    note.textContent = e.kind === 'limit' ? '(오늘 가격 찾기를 다 썼어요 · 직접 넣어주세요)' : '(지금은 가격을 찾을 수 없어요 · 직접 넣어주세요)';
  }
}
$('#fName').addEventListener('change', () => findPrice(false));
$('#fBrand').addEventListener('change', () => { if (!priceTouched) $('#fPrice').value = ''; findPrice(false); });
$('#priceFind').onclick = () => findPrice(true);
$('#fBrand').addEventListener('input', autoCat);
$('#fName').addEventListener('input', autoCat);
function addFiles(files) {
  files = files.filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  queue.push(...files);
  if (!$('#editDlg').open) nextInQueue();
}
function nextInQueue() {
  const f = queue.shift();
  if (f) toStored(f).then(st => openEdit(null, st, f));
}

function openEdit(item, file, original) {
  editing = item ? { ...item } : { id: uid(), createdAt: Date.now(), used: false, image: file || null };
  const isNew = !item;
  if (isNew && original && original.__paper) editing.paper = true;
  $('#editTitle').textContent = isNew ? (queue.length ? `기프티콘 등록 (남은 사진 ${queue.length}장)` : '기프티콘 등록') : '기프티콘 수정';
  $('#fExpiry').value = editing.expiry || '';
  $('#fBrand').value = editing.brand || '';
  $('#fName').value = editing.name || '';
  $('#fCode').value = editing.code || '';
  $('#fMemo').value = editing.memo || '';
  $('#fExt').checked = !!editing.extendable;
  $('#fAmt').checked = !!editing.isAmount;
  $('#fFace').value = editing.face || '';
  $('#fBal').value = editing.isAmount && editing.balance !== editing.face ? editing.balance : '';
  $('#amtBox').hidden = !editing.isAmount;
  $('#fPrice').value = editing.price || ''; priceTouched = !!editing.price; priceAuto = !!editing.price && !editing.priceManual; $('#priceRow').hidden = !!editing.isAmount;
  $('#priceNote').textContent = PRICE_HINT();
  $('#fFolderRow').hidden = !state.folders.length;
  $('#fFolder').innerHTML = '<option value="">넣지 않기 (나만 보기)</option>' + state.folders.map(f => `<option value="${f.code}">📁 ${esc(f.name)}</option>`).join('');
  $('#fFolder').value = isNew ? (state.tab === 'fam' && state.folder ? state.folder : '') : (editing.folder || '');
  catTouched = !!CAT[editing.category];
  setCatRadio(catTouched ? editing.category : guessCat(editing.brand, editing.name));
  $('#editSkip').hidden = !queue.length;
  $('#editSave').textContent = queue.length ? '저장하고 다음' : '저장';
  const img = $('#editImg');
  if (editing.image) { img.src = URL.createObjectURL(editing.image); img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
  const msg = $('#ocrMsg'); msg.className = 'ocr'; msg.textContent = '';
  $('#editDlg').showModal();
  $('#editDlg .body').scrollTop = 0;
  if (isNew && file) runOCR(original || file);
}
function closeEdit() {
  ocrToken++;
  const img = $('#editImg');
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  $('#editDlg').close();
}
$('#editClose').onclick = () => { queue = []; closeEdit(); };
$('#editSkip').onclick = () => { closeEdit(); nextInQueue(); };
$('#quickExp').addEventListener('click', e => {
  const n = +e.target.dataset.add;
  if (n) $('#fExpiry').value = addDays(GB.todayStr(), n);
});
$('#editForm').addEventListener('submit', async e => {
  e.preventDefault();
  Object.assign(editing, {
    expiry: $('#fExpiry').value,
    brand: $('#fBrand').value.trim(),
    name: $('#fName').value.trim(),
    code: $('#fCode').value.replace(/[^\dA-Za-z-]/g, ''),
    memo: $('#fMemo').value.trim(),
    category: ($('#fCat input:checked') || {}).value || 'etc',
    extendable: $('#fExt').checked,
    isAmount: $('#fAmt').checked,
  });
  const pr = toNum($('#fPrice').value);
  if (!editing.isAmount && pr) editing.price = pr; else delete editing.price;
  if (editing.price && !priceAuto) editing.priceManual = true; else delete editing.priceManual;
  delete editing.priceSearch; // v97에서 잠깐 쓰던 표시
  const oldFolder = editing.folder || '';
  const newFolder = state.folders.length ? $('#fFolder').value : oldFolder;
  if (newFolder !== oldFolder) {
    if (oldFolder) FAM.pushDelete(oldFolder, editing.id);
    delete editing.sharedBy; delete editing.imgSynced; delete editing.sharedAt;
    if (newFolder) editing.folder = newFolder; else delete editing.folder;
  }
  if (editing.isAmount) {
    const face = toNum($('#fFace').value);
    if (!face) { $('#fFace').focus(); return toast('금액권의 금액을 넣어주세요'); }
    const balRaw = $('#fBal').value.trim();
    const bal = balRaw === '' ? face : toNum(balRaw);
    if (bal > face) { $('#fBal').focus(); return toast('남은 금액이 처음 금액보다 많아요'); }
    editing.face = face; editing.balance = bal;
  }
  if (!editing.expiry) { $('#fExpiry').focus(); return toast('유효기간을 입력해 주세요'); }
  await saveItem(editing);
  const dl = GB.daysLeft(editing.expiry);
  closeEdit();
  toast(dl < 0 ? '저장했어요 (이미 기간이 지났어요)' : `저장했어요 · ${dl === 0 ? '오늘 마감!' : `D-${dl}`}`);
  await reload();
  if (queue.length) setTimeout(nextInQueue, 250);
  else maybeAskNotify();
});

/* ───────── 사진에서 글자 읽기 (OCR) ───────── */
let workerP = null;
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
}
/* ───────── AI 사진 읽기 (로그인 시) ─────────
   1) 휴대폰에서 바코드 무늬를 직접 해독(zxing) → 바코드 번호는 여기서 얻음(밖으로 안 나감)
   2) 바코드 막대와 바로 아래 번호 줄을 검게 칠한 사진을 서버(read-gifticon → 제미나이)로 보내 브랜드·상품명·유효기간·금액을 받음
   3) 로그인 안 했거나 실패하면 예전처럼 휴대폰 글자 인식(readGifticon)으로 읽음 */
const ZX = 'https://cdn.jsdelivr.net/npm/zxing-wasm@2.2.4/dist';
let zxP = null;
function loadZXing() {
  if (!zxP) zxP = loadScript(`${ZX}/iife/reader/index.js`).then(() => {
    ZXingWASM.prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? `${ZX}/reader/${path}` : prefix + path) } });
    return ZXingWASM;
  }).catch(err => { zxP = null; throw err; });
  return zxP;
}
const AI_W = 900;
// 사진을 AI_W 너비로 줄이고, 바코드를 찾아 번호를 읽은 뒤 그 부분을 가린 JPEG(base64)를 만듦
async function maskPhoto(file) {
  const bmp = await createImageBitmap(file);
  const r = Math.min(1, AI_W / bmp.width, 2400 / bmp.height);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bmp, 0, 0, c.width, c.height);
  const W = c.width, H = c.height;
  const im = x.getImageData(0, 0, W, H), d = im.data;
  let found = [];
  try {
    const zx = await loadZXing();
    found = (await zx.readBarcodes(im, { formats: ['Linear-Codes', 'QRCode', 'DataMatrix', 'PDF417', 'Aztec'], tryHarder: true, maxNumberOfSymbols: 4 })).filter(b => b.isValid && b.text);
  } catch (e) { console.warn('barcode', e); }
  // 한 줄에서 밝음↔어두움이 바뀌는 횟수(바코드 막대 줄은 아주 많음)
  const dark = (px, py) => { const i = (py * W + px) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 < 128; };
  const trans = (py, x0, x1) => { let n = 0, p = dark(x0, py); for (let px = x0 + 1; px < x1; px++) { const q = dark(px, py); if (q !== p) { n++; p = q; } } return n; };
  x.fillStyle = '#000';
  for (const b of found) {
    const P = b.position, xs = [P.topLeft.x, P.topRight.x, P.bottomLeft.x, P.bottomRight.x], ys = [P.topLeft.y, P.topRight.y, P.bottomLeft.y, P.bottomRight.y];
    let x0 = Math.max(0, Math.min(...xs) | 0), x1 = Math.min(W - 1, Math.max(...xs) | 0), y0 = Math.max(0, Math.min(...ys) | 0), y1 = Math.min(H - 1, Math.max(...ys) | 0);
    if (/QR|Matrix|Aztec/i.test(b.format) || y1 - y0 > 40) {
      // 2차원 코드(또는 위치가 넓게 잡힌 경우): 그 네모 + 아래 번호 줄
      const pad = Math.max(8, (x1 - x0) * 0.06);
      x.fillRect(x0 - pad, y0 - pad, x1 - x0 + pad * 2, (y1 - y0) * 1.35 + pad * 2);
    } else if (x1 > x0) {
      // 1차원 바코드: 위치가 한 줄로만 잡혀서, 막대가 이어지는 위아래까지 넓힘
      const y = (y0 + y1) >> 1, need = Math.max(12, trans(y, x0, x1) >> 1);
      let top = y, bot = y;
      while (top > 0 && trans(top - 1, x0, x1) >= need) top--;
      while (bot < H - 1 && trans(bot + 1, x0, x1) >= need) bot++;
      const bh = bot - top;
      x.fillRect(x0 - 12, top - 4, x1 - x0 + 24, bh + 4 + Math.max(30, bh * 0.45));
    }
  }
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
  const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  const code = (found.find(b => !/QR|Matrix|Aztec/i.test(b.format)) || found[0] || {}).text || '';
  return { b64, code: code.replace(/\s/g, '').slice(0, 40) };
}
async function readWithAI(file) {
  const { b64, code } = await maskPhoto(file);
  const j = await ACC.readPhoto(b64);
  let name = j.name || '';
  if (j.brand && name.startsWith(j.brand + ' ')) name = name.slice(j.brand.length + 1);
  return {
    ai: true, left: j.left, paper: j.kind === 'paper',
    brand: (findBrand(j.brand) || [j.brand])[0] || '', name, expiry: j.expiry || '', code,
    face: j.isAmount && j.amount ? j.amount : 0, extendable: !!j.extendable,
  };
}

let ocrProgress = () => {};
// 한국어만 읽음: 'kor+eng'로 같이 읽으면 한글을 영어로 착각해서(팔도)왕뚜껑 → 'EEE') 상품명을 거의 못 읽음.
// 영어 브랜드(CU 등)는 브랜드를 못 찾았을 때만 영어 전용(getEngWorker)으로 한 번 더 읽어서 찾음
let engP = null;
function getEngWorker() {
  if (!engP) engP = getWorker().then(() => Tesseract.createWorker('eng', 1)).catch(err => { engP = null; throw err; });
  return engP;
}
function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      if (!window.Tesseract) await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
      return Tesseract.createWorker('kor', 1, {
        logger: m => { if (m.status === 'recognizing text') ocrProgress(m.progress); },
      });
    })().catch(err => { workerP = null; throw err; });
  }
  return workerP;
}
// 이미지 크기: 저장용은 폭 720px로 선명하게, 글자 인식용은 폭 420px로 가볍게
const STORE_W = 720, OCR_W = 420, OCR_RETRY_W = 1000;
// 저장용: 폭 720px보다 크면 줄여서 JPEG(고화질)로. 작으면 그대로 (키우지 않음)
async function toStored(file) {
  try {
    const bmp = await createImageBitmap(file);
    if (bmp.width <= STORE_W) return file;
    const r = STORE_W / bmp.width;
    const c = document.createElement('canvas');
    c.width = STORE_W; c.height = Math.round(bmp.height * r);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(bmp, 0, 0, c.width, c.height);
    const out = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.92));
    return out && out.size < file.size ? out : file;
  } catch (e) { return file; }
}
async function shrink(file, maxW = OCR_W) {
  // 글자 인식이 잘 되게: 작은 캡처는 키우고, 흑백으로 바꾼 뒤 대비를 올림
  const bmp = await createImageBitmap(file);
  const r = Math.min(maxW / bmp.width, 2.5);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(bmp, 0, 0, c.width, c.height);
  try {
    const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
    const W = c.width, H = c.height, row = new Float32Array(H);
    // 줄마다 어두운 점의 비율(흰 글씨가 섞여도 바탕이 검으면 비율이 높음)
    for (let i = 0; i < d.length; i += 4) { const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = g; if (g < 100) row[(i >> 2) / W | 0]++; }
    // 어두운 띠(검은 바탕에 흰 글씨: 금액권 아래 띠, 다크 모드 캡처 등)는 그 줄들만 밝기 뒤집기
    const dark = new Uint8Array(H), gap = Math.max(4, Math.round(H / 30));
    for (let y = 0; y < H; y++) dark[y] = row[y] / W > 0.45;
    for (let y = 0, last = -1; y < H; y++) if (dark[y]) { if (last >= 0 && y - last <= gap) dark.fill(1, last, y); last = y; }
    for (let i = 0; i < d.length; i += 4) {
      let g = dark[(i >> 2) / W | 0] ? 255 - d[i] : d[i];
      g = Math.max(0, Math.min(255, (g - 128) * 1.35 + 128));
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    x.putImageData(im, 0, 0);
  } catch (e) { /* 그대로 사용 */ }
  return c;
}
// 420px로 빠르게 읽고, 빠진 게 있으면 1000px로 한 번 더 읽어서 빈 칸만 채움
async function readGifticon(file, onRetry) {
  const w = await getWorker();
  // psm 11(흩어진 글자 모드): 금액권 카드처럼 작은 두 줄 옆에 큰 금액이 있는 배치도 줄을 나눠 읽음
  // (tesseract.js 기본은 psm 6 — 다른 모드로 읽은 뒤엔 6으로 되돌림)
  const read = async (width, psm) => {
    if (psm) await w.setParameters({ tessedit_pageseg_mode: psm });
    try { const { data } = await w.recognize(await shrink(file, width)); return parseGifticon(data.text, data.lines); }
    finally { if (psm) await w.setParameters({ tessedit_pageseg_mode: '6' }); }
  };
  let r = await read(OCR_W);
  if (!r.expiry || !r.brand || !r.name || !findBrand(r.brand) || (r.amountHint && !r.face)) {
    if (onRetry) onRetry();
    const r2 = await read(OCR_RETRY_W);
    // 두 번째(더 큰 이미지)가 찾은 브랜드·금액이 더 믿을 만함, 나머지는 처음 값 우선
    const keep = Object.fromEntries(Object.entries(r).filter(([k, v]) => v && !((k === 'brand' && findBrand(r2.brand) && !findBrand(r.brand)) || (k === 'name' && r2.name && !findBrand(r.brand) && (r2.nr || 0) >= (r.nr || 0)))));
    r = { ...r2, ...keep, retried: true };
  }
  // 브랜드를 못 찾았으면 영어 전용으로 읽어서 브랜드만 찾기(CU·GS25 같은 영문 로고·글자)
  if (!r.brand || !findBrand(r.brand)) {
    try {
      const ew = await getEngWorker();
      const { data } = await ew.recognize(await shrink(file, OCR_RETRY_W));
      const re = parseGifticon(data.text, null);
      if (re.brand && findBrand(re.brand)) r.brand = re.brand;
      else {
        // 영어 모드는 CU 로고를 소문자 'cu'로 읽기도 함 → 또렷하게 읽힌 줄만 대문자로 바꿔 다시 찾기
        const up = (data.lines || []).filter(l => l.confidence >= 60).map(l => l.text.toUpperCase()).join('\n');
        const fb = up && findBrand(up);
        if (fb) r.brand = fb[0];
      }
      for (const k of ['expiry', 'code']) if (!r[k] && re[k]) r[k] = re[k];
    } catch (e) { /* 영어 읽기 실패는 무시 */ }
  }
  // 그래도 상품명·금액이 없으면(금액권 카드 등) 흩어진 글자 모드로 한 번 더 읽고 빈 칸만 채움
  if (!r.name || (r.amountHint && !r.face)) {
    const r3 = await read(OCR_W, '11');
    for (const k of Object.keys(r3)) if (!r[k] && r3[k]) r[k] = r3[k];
  }
  delete r.nr;
  return r;
}
async function runOCR(file) {
  const token = ++ocrToken;
  const msg = $('#ocrMsg');
  msg.textContent = '🔎 사진에서 글자 읽는 중… (처음엔 10초쯤 걸려요)';
  ocrProgress = p => { if (token === ocrToken) msg.textContent = `🔎 사진에서 글자 읽는 중… ${Math.round(p * 100)}%`; };
  try {
    let r = null, why = '';
    if (ACC.signedIn() && navigator.onLine !== false) {
      msg.textContent = '✨ 사진을 읽는 중…';
      try { r = await readWithAI(file); }
      catch (e) {
        console.warn('AI 읽기 실패', e);
        why = e.kind === 'limit' ? '오늘 AI 읽기 30장을 다 써서' : '';
        if (token === ocrToken) msg.textContent = '🔎 사진에서 글자 읽는 중…';
      }
    }
    if (token !== ocrToken) return;
    if (!r) r = await readGifticon(file, () => { if (token === ocrToken) msg.textContent = '🔎 조금 더 자세히 읽는 중…'; });
    if (token !== ocrToken) return;
    if (r.paper) editing.paper = true;
    const filled = [];
    if (r.expiry && !$('#fExpiry').value) { $('#fExpiry').value = r.expiry; filled.push('유효기간'); }
    if (r.brand && !$('#fBrand').value) { $('#fBrand').value = r.brand; filled.push('브랜드'); }
    if (r.name && !$('#fName').value) { $('#fName').value = r.name; filled.push('상품명'); }
    if (r.code && !$('#fCode').value) { $('#fCode').value = r.code; filled.push('번호'); }
    if (r.extendable && !$('#fExt').checked) { $('#fExt').checked = true; filled.push('연장 가능'); }
    if (r.face && !$('#fFace').value) {
      $('#fAmt').checked = true; $('#amtBox').hidden = false; $('#fFace').value = r.face; filled.push(`금액 ${won(r.face)}`);
    }
    autoCat();
    findPrice(false);
    msg.className = filled.length ? 'ocr ok' : 'ocr';
    msg.textContent = filled.length
      ? `✨ ${r.ai ? 'AI가 ' : ''}자동으로 채웠어요 (${filled.join('·')}). 맞는지 확인해 주세요.`
      : '글자를 찾지 못했어요. 직접 입력해 주세요.';
    if (!r.expiry) msg.textContent += ' (유효기간은 직접 넣어주세요)';
    if (why) msg.textContent += ` · ${why} 휴대폰 인식으로 읽었어요`;
    else if (r.ai && r.left <= 5) msg.textContent += ` · 오늘 AI 읽기 ${r.left}장 남음`;
    else if (!r.ai && !ACC.signedIn()) msg.textContent += ' · 로그인하면 AI가 더 정확하게 읽어요';
  } catch (err) {
    console.error(err);
    if (token === ocrToken) msg.textContent = '자동 읽기를 못 했어요 (인터넷 연결 확인). 직접 입력해 주세요.';
  }
}

// OCR 결과 글에서 유효기간·브랜드·상품명·바코드 번호 찾기
// raw: 읽은 글 전체, ocrLines: Tesseract 줄 정보(글자 크기·신뢰도) — 있으면 상품명 고를 때 씀
const sp = w => w.split('').join('\\s*');
const LBL_BRAND = new RegExp(`^\\s*(?:${['교환처', '사용처', '사용매장', '사용가능매장', '교환매장', '교환장소', '브랜드', '사용브랜드'].map(sp).join('|')})\\s*[:：]?\\s*`);
const LBL_NAME = new RegExp(`^\\s*(?:${['상품명', '제품명', '교환상품', '상품', '메뉴', '품목'].map(sp).join('|')})\\s*[:：]?\\s*`);
const LBL_ANY = new RegExp(`^\\s*(?:${['교환처', '사용처', '유효기간', '유효기한', '사용기한', '만료일', '주문번호', '쿠폰번호', '상품명', '제품명', '상품', '브랜드', '발행일', '구매일', '수량', '금액', '잔액'].map(sp).join('|')})`);
const NOISE = /유효|기간|기한|만료|교환|사용처|주문|바코드|번호|보낸|받는|발신|수신|일시|구매|결제|안내|유의|주의|문의|고객|약관|환불|취소|연장|선물함|선물하기|선물\s*보관|사용하기|저장하기|공유|더보기|http|www|\.com|카카오톡|kakao|기프티쇼|기프티콘|쿠폰함|\d{1,2}:\d{2}|\d{4}[.\-/]/i;
const cleanVal = v => v.replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[|_{}<>※*•·]/g, ' ').replace(/(전\s*)?매장|일부\s*제외|등$/g, ' ').replace(/\s+/g, ' ').trim();

function parseGifticon(raw, ocrLines) {
  // 한 글자씩 띄어 읽힌 줄(스 타 벅 스)은 붙여주기
  const fix = l => {
    // 이름 오른쪽 멀리 떨어진 로고를 글자로 잘못 읽은 조각(BR→'Bol', 'wt', '=' 등)은 버림
    const seg = l.trim().split(/\s{4,}/);
    // (교환처·유효기간 같은 라벨 줄은 오른쪽 값이 짧아도(CU) 그대로 둠, 그 외엔 3글자 이하 숫자 조각('45'·'[1')도 로고로 봄)
    if (seg.length > 1 && /[가-힣]{2,}/.test(seg[0]) && !LBL_ANY.test(seg[0]) && !/^\s*(?:교환|유효|주문|사용)/.test(seg[0])) l = [seg[0], ...seg.slice(1).filter(x => !((!/\d/.test(x) && x.length <= 5) || /^[가-힣]$/.test(x) || (x.length <= 3 && !/[가-힣]{2}/.test(x))))].join('    ');
    const t = l.trim().replace(/\s+/g, ' ');
    const tok = t.split(' ');
    return tok.length > 2 && tok.filter(x => x.length === 1).length / tok.length > 0.5 ? t.replace(/(?<=[가-힣]) (?=[가-힣])/g, '') : t;
  };
  raw = (raw || '').normalize('NFKC'); // 전각 글자(Ｌ, １) → 보통 글자
  const lines = raw.split('\n').map(fix).filter(Boolean);
  const text = lines.join('\n');
  const flat = text.replace(/\s+/g, '');
  const res = {};

  // 유효기간: 2026.12.31 / 2026-12-31 / 2026년 12월 31일 / 26.12.31
  const re = /(20\d{2}|\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})(?!\d)/g;
  const found = [];
  let m;
  while ((m = re.exec(text))) {
    let y = +m[1]; if (y < 100) y += 2000;
    const mo = +m[2], d = +m[3];
    if (y < 2015 || y > 2045 || mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    const before = text.slice(Math.max(0, m.index - 30), m.index);
    const after = text.slice(re.lastIndex, re.lastIndex + 8);
    found.push({ ymd: `${y}-${GB.pad(mo)}-${GB.pad(d)}`, key: /유효|만료|기한|기간|사용\s*기|까지|~|-\s*$/.test(before) || /까지/.test(after) });
  }
  if (found.length) {
    const pool = found.some(f => f.key) ? found.filter(f => f.key) : found;
    res.expiry = pool.map(f => f.ymd).sort().pop();
  }

  // 라벨 뒤의 값: "교환처 스타벅스" 같은 줄, 또는 라벨만 있고 값은 다음 줄
  const labelVal = rx => {
    for (let i = 0; i < lines.length; i++) {
      if (!rx.test(lines[i])) continue;
      let v = cleanVal(lines[i].replace(rx, ''));
      if (!v && lines[i + 1] && !LBL_ANY.test(lines[i + 1])) v = cleanVal(lines[i + 1]);
      if (v && /[가-힣A-Za-z]{2,}/.test(v) && v.length <= 30) return v;
    }
    return '';
  };

  // 1) 브랜드: 교환처/사용처 라벨 → [브랜드] 상품명 → 글 전체에서 아는 브랜드 찾기
  const lb = labelVal(LBL_BRAND);
  const bracket = lines.map(l => l.match(/^\s*[\[【]\s*([^\]】]{1,16})\s*[\]】]\s*(.{2,})$/)).find(Boolean);
  // 라벨 값이 아는 브랜드가 아니면(교환처 글자를 못 읽어 다음 줄 '유효기간 2027년…'을 가져온 경우 등) 글 전체에서 먼저 찾고, 없을 때만 그대로 씀
  const lbOk = lb && !/\d{3,}|기간|번호|[년월일]\s*$/.test(lb);
  if (lb && findBrand(lb)) res.brand = findBrand(lb)[0];
  else if (bracket) res.brand = (findBrand(bracket[1]) || [cleanVal(bracket[1])])[0];
  else for (const [name, rx] of BRANDS) if (rx.test(text) || rx.test(flat)) { res.brand = name; break; }
  if (!res.brand && lbOk) res.brand = lb;

  // 카카오톡 선물하기 교환권이나 '연장' 안내가 있으면 연장 가능으로 표시
  if (/연장/.test(flat) || /카카오톡선물|kakaotalk|선물하기/i.test(flat)) res.extendable = true;
  // 금액권: '금액권/상품권/잔액' 글자가 있으면 가장 큰 'OO,000원' 또는 'O만원'을 처음 금액으로
  if (/금액권|상품권|기프트카드|잔액|모바일금액/.test(flat)) {
    res.amountHint = true;
    const amts = [];
    for (const m of flat.matchAll(/(\d{1,3}(?:,\d{3})+|\d{4,7})원/g)) amts.push(toNum(m[1]));
    // '원'을 8!·2 등으로 잘못 읽어도 30,000처럼 쉼표 있는 금액은 금액으로 봄
    for (const m of flat.matchAll(/(?<![\d,])(\d{1,3}(?:,\d{3})+)/g)) amts.push(toNum(m[1]));
    for (const m of flat.matchAll(/(\d{1,3})만원/g)) amts.push(+m[1] * 10000);
    const ok = amts.filter(n => n >= 1000 && n <= 1000000);
    if (ok.length) res.face = Math.max(...ok);
  }

  // 바코드/쿠폰 번호: 숫자 10~20자리 (띄어쓰기·하이픈 허용)
  const codes = (text.match(/\d[\d -]{8,26}\d/g) || [])
    .map(c => c.replace(/\D/g, ''))
    .filter(c => c.length >= 10 && c.length <= 20 && !/^01[016789]\d{7,8}$/.test(c)); // 휴대폰 번호 제외
  if (codes.length) res.code = codes.sort((a, b) => b.length - a.length)[0];

  // 2) 상품명: 상품명 라벨 → [브랜드] 뒤 글 → 가장 큰 글씨 줄(두 줄이면 이어 붙임) → 첫 후보 줄
  const brandRx = res.brand && (findBrand(res.brand) || [])[1];
  const onlyBrand = l => {
    const c = l.replace(/\s/g, '');
    return (brandRx && brandRx.test(l) && (c.length <= res.brand.length + 2 || l.replace(brandRx, '').replace(/[^가-힣A-Za-z0-9]/g, '').length < 2)) || (res.brand && c === res.brand.replace(/\s/g, ''));
  };
  // 글자 비율: (ICE)·(L) 같은 괄호 속 옵션은 빼고 계산
  const letterRatio = l => { const t = l.replace(/\([^)]{1,6}\)/g, '').replace(/\s/g, ''); return t ? (t.match(/[가-힣A-Za-z]/g) || []).length / t.length : 0; };
  const good = l => /[가-힣]{2,}|[A-Za-z]{3,}/.test(l) && l.length >= 2 && l.length <= 40 && !NOISE.test(l) && !LBL_ANY.test(l)
    && letterRatio(l) > 0.5 && !onlyBrand(l);
  const stripBrand = n => {
    let t = n.replace(/^\s*[\[【][^\]】]{1,16}[\]】]\s*/, '');
    if (brandRx) {
      const w = t.trim().split(/\s+/);
      if (w.length > 1 && (brandRx.test(w[0]) || w[0] === res.brand)) t = w.slice(1).join(' ');
    }
    return t.replace(/[|_{}<>]/g, '').replace(/\s+/g, ' ').trim() || n.trim();
  };

  // nr: 상품명을 얼마나 확실한 방법으로 찾았는지(라벨 5 > 괄호 4 > 브랜드 아래 3 > 바코드 위 2 > 큰 글씨 1). 두 번 읽은 결과를 합칠 때 씀
  let name = labelVal(LBL_NAME), nr = name ? 5 : 0;
  if (!name && bracket) { name = bracket[2]; nr = 4; }
  if (!name && ocrLines && ocrLines.length) {
    const all = ocrLines.map(l => ({ t: fix((l.text || '').normalize('NFKC')), h: l.bbox.y1 - l.bbox.y0, y0: l.bbox.y0, y1: l.bbox.y1, c: l.confidence }));
    // 그림을 글자로 잘못 읽은 줄(신뢰도 낮음, 한글 없이 짧은 영문)은 버림
    // 한글이 3자 이상이면 휴대폰에서 신뢰도가 좀 낮게 나와도 후보로 둠(그래야 로고 조각 'Lom' 같은 걸 고르지 않음)
    const real = l => { const ko = (l.t.match(/[가-힣]/g) || []).length; return (l.c >= 70 && (ko >= 2 || (l.t.match(/[A-Za-z]/g) || []).length >= 4)) || (l.c >= 40 && ko >= 3 && ko / l.t.replace(/\s/g, '').length >= 0.7); };
    const L = all.filter(l => good(l.t) && real(l));
    // ① 브랜드만 있는 줄 바로 아래 줄 (기프티쇼·카카오톡 모두 '브랜드 → 상품명' 순서)
    const bi = brandRx ? all.findIndex(l => l.c >= 50 && onlyBrand(l.t)) : -1;
    // (브랜드 줄 오른쪽 로고 때문에 줄 높이가 커져 상품명 줄과 살짝 겹칠 수 있음 → 브랜드 줄 가운데보다 아래면 인정)
    const below = bi >= 0 && L.find(l => l.y0 > all[bi].y0 + all[bi].h * 0.4 && l.y0 - all[bi].y1 < all[bi].h * 2.5);
    // ② 가장 큰 글씨 줄
    // ② 바코드 번호 줄 바로 위의 한글 줄(카톡 선물하기·기프티쇼는 '브랜드 → 상품명 → 바코드' 순서). 신뢰도는 낮게 나와도 씀
    const ci = res.code ? all.findIndex(l => l.t.replace(/\D/g, '').includes(res.code.slice(0, 8))) : -1;
    let aboveCode = null;
    if (ci > 0) for (let j = ci - 1; j >= 0 && all[ci].y0 - all[j].y1 < all[ci].h * 8; j--) {
      const t = all[j].t, ko = (t.match(/[가-힣]/g) || []).length;
      if (good(t) && ko >= 2 && ko / t.replace(/[\s()\[\]\d.,+]/g, '').length >= 0.6) { aboveCode = all[j]; break; }
    }
    // ③ 가장 큰 글씨 줄
    const top = below || aboveCode || (L.length ? L.reduce((a, b) => (b.h > a.h * 1.08 ? b : a)) : null);
    if (top) {
      const i = all.indexOf(top), pv0 = all[i - 1], nx0 = all[i + 1];
      const nx = nx0 && L.includes(nx0) ? nx0 : null;
      name = top.t; nr = top === below ? 3 : top === aboveCode ? 2 : 1;
      // 두 줄로 나뉜 긴 상품명 잇기(오른쪽 로고 때문에 줄 높이가 달라 보일 수 있어 높이 차이는 넉넉히 봄)
      const near = (a, b) => b.y0 - a.y1 < Math.max(a.h, b.h) * 0.8 && b.y0 > a.y1 - a.h * 0.3 && b.h > a.h * 0.6 && b.h < a.h * 1.6;
      const pv = top === aboveCode && pv0 && good(pv0.t) && pv0.c >= 40 ? pv0 : null;
      const koR = t => (t.match(/[가-힣]/g) || []).length / Math.max(1, t.replace(/[\s()\[\]\d.,+]/g, '').length);
      if (pv && near(pv, top) && (pv.t.match(/[가-힣]/g) || []).length >= 3 && koR(pv.t) >= 0.6 && (pv.t + top.t).length <= 40) name = pv.t + ' ' + name;
      else if (nx && near(top, nx) && (name + nx.t).length <= 40) name += ' ' + nx.t;
    }
  }
  // 마지막 수단: 한글 있는 줄 먼저, 영문만 있는 줄은 4글자 이상일 때만(로고를 잘못 읽은 'Lom'·'Bol' 같은 조각 제외)
  if (!name) name = lines.find(l => good(l) && /[가-힣]{2,}/.test(l)) || lines.find(l => good(l) && /[A-Za-z]{4,}/.test(l)) || '';
  if (name && !/[가-힣]/.test(name) && (name.match(/[A-Za-z]/g) || []).length < 4) name = '';
  // 굵은 영문을 숫자로 잘못 읽는 흔한 경우 바로잡기: (106)·(06)·([06)·(1CE) → (ICE), (H0T) → (HOT)
  // 사파리처럼 사진을 거칠게 줄이면 I가 빠지거나 [ 로 읽혀서, 괄호 속 2~3글자를 모양으로 봄
  const ICE_RX = /^[1Il|!\[\]]?[0OoCcGgDQ(][6EeFfGg8&3]$/, HOT_RX = /^[HhNn#][0OoDQ][Tt7]$/;
  const fixTag = (m, inner) => { const t = inner.replace(/\s/g, ''); return ICE_RX.test(t) ? '(ICE)' : HOT_RX.test(t) ? '(HOT)' : m; };
  if (name) name = name.replace(/[(\[]\s*([^()가-힣]{2,5}?)\s*\)/g, fixTag)
    .replace(/^\s*[1Il|][0OoCc][6Ee]\)?(?=\s*[가-힣])/, '(ICE)');
  // 스타벅스 사이즈 T를 모음(ㅣ·ㅜ·ㅠ)이나 1로 잘못 읽는 경우: '아메리카노 ㅣ + …' → '아메리카노 T + …'
  if (name) name = name.replace(/(?<=[가-힣] )(?:[ㅣㅜㅠᅵᅮᅲ]{1,2}(?= *(?:\+|$| ))|1(?= +\+))/g, 'T')
    .replace(/(?:^|\s+)\S*[_#*@$%^~]\S*/g, '').trim(); // 로고를 읽은 기호 조각(_차#, **) 버림
  if (name) name = name.replace(/^[^\p{L}\p{N}(\[【]+/u, '').replace(/\s*[ᅮㅜ]$/, ' T').replace(/[\u1100-\u11FF\u3131-\u318E](?![가-힣])/g, m => (m === 'ᅮ' || m === 'ㅜ' ? 'T' : '')).trim();
  // 용량 'ML'을 숫자·ㄴ으로 잘못 읽는 경우: 바나나우유2404L·2404ㄴ·2404 → 240ML
  if (name) name = name.replace(/[\s\\|/_~`'".,:;]+$/, '')
    .replace(/(?<![\d.])(\d{2,4}?)\s*(?:[4Mm1IN\\|/]{1,2}\s*[LlＬㄴ]|[4M1]{1,2}[\\|/]?(?=\s*$)|[LlＬㄴ](?=\s*$|[^A-Za-z]))(?![A-Za-z가-힣\d])/, (m, n) => (+n % 10 === 0 && +n >= 50 && +n <= 2000 ? `${n}ML` : m))
    .replace(/(\d{2,4})\s*(?:m\s*l|M\s*L)\b/i, '$1ML');
  if (name && onlyBrand(name)) name = ''; // 'COMPOSE COFFEE'처럼 브랜드 이름뿐이면 상품명 아님
  if (name) { res.name = stripBrand(name); res.nr = nr; }
  return res;
}

/* ───────── 설정 ───────── */
/* ───────── 공유서랍 ───────── */
let famFilter = 'active';
const inFolder = code => state.items.filter(i => i.folder === code);
// 공유서랍 탭: 공유서랍 목록(state.folder 없음) 또는 공유서랍 하나 보기
async function renderFamily() {
  state.folders = await FAM.list();
  if (state.folder && !folderOf(state.folder)) state.folder = null;
  $('#fdHome').hidden = !!state.folder; $('#fdView').hidden = !state.folder;
  if (state.tab === 'fam') $('#fab').hidden = !state.folder;
  if (!state.folder) {
    setHTML($('#fdList'), state.folders.length ? state.folders.map(f => {
      const its = inFolder(f.code), act = its.filter(i => status(i) === 'active');
      const soon = act.filter(i => GB.daysLeft(i.expiry) !== null && GB.daysLeft(i.expiry) <= 7).length;
      return `<button class="fdcard" data-code="${f.code}"><span class="ic"><img src="heart-patch.webp" alt=""></span>
        <span class="x"><b>${esc(f.name)}</b><small>${(f.members || []).map(m => esc(m.nick)).join(', ')} · ${(f.members || []).length}명${soon ? ` · <b style="display:inline;color:var(--red)">곧 만료 ${soon}</b>` : ''}</small></span>
        <span class="n">${act.length}</span></button>`;
    }).join('') : '<div class="empty" style="padding:20px 12px"><img class="heart" src="heart-patch.webp" alt="" width="132" height="113"><p><b>아직 공유서랍이 없어요</b><br>아래에서 공유서랍을 만들고<br>함께 쓸 사람을 초대해 보세요.</p></div>');
    return;
  }
  const f = folderOf(state.folder), me = await FAM.me();
  $('#fdTitle').textContent = f.name;
  $('#fdSub').textContent = `${(f.members || []).length}명이 같이 써요 · 사용 가능 ${inFolder(f.code).filter(i => status(i) === 'active').length}개`;
  $('#famCodeShow').textContent = FAM.fmtCode(f.code);
  $('#famMembers').innerHTML = (f.members || []).map(m => (m.id === me ? `<span class="me" title="눌러서 내 이름 바꾸기">${esc(m.nick)} (나) ✏️</span>` : `<span>${esc(m.nick)}</span>`)).join('');
  renderFamList();
}
async function renderFamList() {
  if (!state.folder) return;
  const me = await FAM.me();
  const list = inFolder(state.folder).filter(i => famFilter === 'used' ? status(i) !== 'active'
    : famFilter === 'mine' ? (!i.owner || i.owner === me) && status(i) === 'active' : status(i) === 'active')
    .sort((a, b) => (famFilter === 'used' ? (b.expiry || '').localeCompare(a.expiry || '') : (a.expiry || '9999').localeCompare(b.expiry || '9999')));
  setHTML($('#famGrid'), list.map(cardHTML).join(''));
  $('#famEmpty').hidden = list.length > 0;
  setHTML($('#famEmpty'), famFilter === 'active'
    ? '<img class="heart" src="heart-patch.webp" alt="" width="132" height="113"><p><b>아직 이 공유서랍에 기프티콘이 없어요</b></p>'
    : '<p>해당하는 기프티콘이 없어요.</p>');
}
function openFolder(code) {
  state.folder = code; famFilter = 'active';
  document.querySelectorAll('#famSeg button').forEach(x => x.classList.toggle('on', x.dataset.ff === 'active'));
  renderFamily(); window.scrollTo(0, 0);
}
$('#fdList').addEventListener('click', e => { const b = e.target.closest('.fdcard'); if (b) openFolder(b.dataset.code); });
$('#fdBack').onclick = () => { state.folder = null; renderFamily(); };
$('#famSeg').addEventListener('click', e => {
  const b = e.target.closest('[data-ff]'); if (!b) return;
  famFilter = b.dataset.ff;
  document.querySelectorAll('#famSeg button').forEach(x => x.classList.toggle('on', x === b));
  renderFamList();
});
$('#famGrid').addEventListener('click', e => { const b = e.target.closest('.gc'); if (b) openFromGrid('#famGrid', b.dataset.id); });

function famErr(e) {
  toast(e.code === 'invalid_code' ? '초대 코드가 맞지 않아요. 다시 확인해 주세요' : '연결이 안 돼요. 인터넷을 확인하고 다시 해주세요', 3000);
}
// 내 이름은 공유서랍을 만들거나 참여한 뒤에 정함. 그 전에는 지난번 이름(없으면 '새 멤버')으로 임시로 들어감
const tempNick = async () => (await GB.getMeta('nick')) || '새 멤버';
function askNick(code, first) {
  const f = folderOf(code); if (!f) return;
  $('#nickTitle').textContent = `'${f.name}'에서 보일 내 이름`;
  $('#nickInput').value = f.nick && f.nick !== '새 멤버' ? f.nick : '';
  $('#nickLater').textContent = first ? '나중에 할게요' : '닫기';
  $('#nickSheet').dataset.code = code;
  $('#nickSheet').showModal();
  setTimeout(() => $('#nickInput').focus(), 50);
}
$('#nickLater').onclick = () => $('#nickSheet').close();
$('#nickInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('#nickSave').click(); });
$('#nickSave').onclick = async () => {
  const nick = $('#nickInput').value.trim(), code = $('#nickSheet').dataset.code;
  if (!nick) { $('#nickInput').focus(); return toast('이름을 넣어주세요 (예: 엄마, 수은)'); }
  try {
    await FAM.setNick(code, nick);
    await GB.setMeta('nick', nick);
    $('#nickSheet').close();
    state.folders = await FAM.list();
    if (state.folder === code) renderFamily();
    toast(`이제 '${nick}'(으)로 보여요`);
  } catch (e) { famErr(e); }
};
$('#famMembers').addEventListener('click', e => { if (e.target.closest('.me') && state.folder) askNick(state.folder, false); });
$('#famCreate').onclick = async () => {
  const nick = await tempNick();
  const name = $('#famName').value.trim();
  if (!name) { $('#famName').focus(); return toast('공유서랍 이름을 넣어주세요 (예: 우리 가족)'); }
  try {
    const f = await FAM.create(name, nick);
    $('#famName').value = '';
    state.folders = await FAM.list();
    openFolder(f.code);
    toast(`'${name}' 공유서랍을 만들었어요`);
    askNick(f.code, true);
  } catch (e) { famErr(e); }
};
$('#famJoin').onclick = async () => {
  const nick = await tempNick();
  const code = FAM.norm($('#famCode').value);
  if (code.length !== 12) { $('#famCode').focus(); return toast('초대 코드 12자리를 넣어주세요'); }
  try {
    const f = await FAM.join(code, nick);
    $('#famCode').value = '';
    toast(`'${f.name}' 공유서랍에 들어왔어요 💝`);
    await syncNow();
    state.folders = await FAM.list();
    openFolder(f.code);
    askNick(f.code, true);
  } catch (e) { famErr(e); }
};

// 기프티콘 하나를 공유서랍에 넣기·옮기기·빼기 (code 없음 = 빼기)
async function setFolder(it, code) {
  const old = it.folder || '';
  if (old === code) return;
  const me = await FAM.me();
  if (old) FAM.pushDelete(old, it.id);
  delete it.sharedBy; delete it.imgSynced; delete it.sharedAt; delete it.shared;
  if (code) { it.folder = code; await saveItem(it); }
  else if (it.owner && it.owner !== me) { await GB.delItem(it.id); } // 남이 넣은 걸 빼면 내 휴대폰에서도 빠짐
  else { delete it.folder; await GB.putItem(it); ACC.push(it); }
  state.items = await GB.allItems(); render();
}
let folderTarget = null;
function openFolderSheet(it) { // it: 기프티콘 하나, 또는 여러 개(배열: 보관함에서 선택)
  folderTarget = it;
  const many = Array.isArray(it);
  const cur = many ? (new Set(it.map(i => i.folder || '')).size === 1 ? it[0].folder || '' : null) : it.folder || '';
  $('#folderSheet h3').textContent = many ? `💝 ${it.length}개를 어느 공유서랍에 넣을까요?` : '💝 어느 공유서랍에 넣을까요?';
  const opts = [{ code: '', name: '넣지 않기 (나만 보기)' }, ...state.folders];
  $('#folderChoices').innerHTML = opts.map(f => `<label><input type="radio" name="fdc" value="${f.code}" ${cur === f.code ? 'checked' : ''}>
    <span class="t">${f.code ? '💝' : '🔒'}</span><span class="x"><b>${esc(f.name)}</b>${f.code ? `<small>${(f.members || []).map(m => esc(m.nick)).join(', ')}</small>` : ''}</span></label>`).join('');
  $('#folderSheet').showModal();
}
$('#folderCancel').onclick = () => $('#folderSheet').close();
$('#folderSave').onclick = async () => {
  const it = folderTarget; if (!it) return;
  const v = (document.querySelector('#folderChoices input:checked') || {}).value || '';
  if (Array.isArray(it)) { // 여러 개 한꺼번에
    if (!document.querySelector('#folderChoices input:checked')) return toast('넣을 곳을 골라 주세요');
    const me = await FAM.me();
    const others = it.filter(i => !v && i.folder && i.owner && i.owner !== me).length;
    if (others && !confirm(`다른 사람이 넣은 기프티콘 ${others}개는 공유서랍에서 빼면 내 휴대폰에서도 빠져요. 뺄까요?`)) return;
    const changed = it.filter(i => (i.folder || '') !== v);
    for (const x of changed) await setFolder(x, v);
    $('#folderSheet').close(); setSelecting(false);
    toast(!changed.length ? '바뀐 게 없어요' : v ? `${changed.length}개를 ${folderName(v)} 공유서랍에 넣었어요 💝` : `${changed.length}개를 공유서랍에서 뺐어요`);
    return;
  }
  const own = !it.owner || it.owner === (await FAM.me());
  if (!v && it.folder && !own && !confirm('다른 사람이 넣은 기프티콘이에요. 공유서랍에서 빼면 내 휴대폰에서도 빠져요. 뺄까요?')) return;
  const before = it.folder;
  await setFolder(it, v);
  $('#folderSheet').close();
  toast(v ? `${folderName(v)} 공유서랍에 넣었어요 💝` : before ? '공유서랍에서 뺐어요' : '바뀐 게 없어요');
  if (state.items.some(i => i.id === it.id)) openDetail(it.id); else $('#detDlg').close();
};

function openPick() {
  const code = state.folder; if (!code) return;
  $('#pickName').textContent = folderName(code);
  const its = state.items.filter(i => i.folder === code || (status(i) === 'active' && (!i.folder || folderOf(i.folder))))
    .sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
  $('#pickList').innerHTML = its.length ? its.map(it => {
    const u = imgURL(it), dd = ddInfo(it);
    const other = it.folder && it.folder !== code;
    return `<label><input type="checkbox" value="${it.id}" ${it.folder === code ? 'checked' : ''}>
      <span class="t" style="${u ? `background-image:url('${u}')` : ''}">${u ? '' : catEmoji(it)}</span>
      <span class="x"><b>${esc(GB.label(it))}</b><small>${fmt(it.expiry)} · ${dd.txt}${other ? ` · 📁 ${esc(folderName(it.folder))}에 있음` : ''}${it.folder === code && it.sharedBy ? ` · ${esc(it.sharedBy)}` : ''}</small></span></label>`;
  }).join('') : '<p class="hint">넣을 기프티콘이 없어요.</p>';
  $('#pickSheet').showModal();
}
$('#famPick').onclick = openPick;
$('#pickAll').onclick = () => document.querySelectorAll('#pickList input').forEach(b => {
  const it = state.items.find(i => i.id === b.value);
  if (it && status(it) === 'active' && (!it.folder || it.folder === state.folder)) b.checked = true;
});
$('#pickCancel').onclick = () => $('#pickSheet').close();
$('#pickSave').onclick = async () => {
  const code = state.folder;
  let add = 0, del = 0;
  for (const b of [...document.querySelectorAll('#pickList input')]) {
    const it = state.items.find(i => i.id === b.value);
    if (!it) continue;
    if (b.checked && it.folder !== code) { await setFolder(it, code); add++; }
    else if (!b.checked && it.folder === code) { await setFolder(it, ''); del++; }
  }
  $('#pickSheet').close();
  toast(add || del ? [add && `${add}개 넣었어요`, del && `${del}개 뺐어요`].filter(Boolean).join(' · ') : '바뀐 게 없어요');
  renderFamily();
};
$('#famSync').onclick = async () => { const b = $('#famSync'); b.classList.add('spin'); try { await syncNow(false); } finally { b.classList.remove('spin'); } };
$('#famCopy').onclick = async () => {
  const code = FAM.fmtCode(state.folder || '');
  try { await navigator.clipboard.writeText(code); toast('초대 코드를 복사했어요 📋'); }
  catch (e) { // 복사가 막힌 브라우저: 코드를 선택해 두기
    const r = document.createRange(); r.selectNodeContents($('#famCodeShow'));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    toast('코드를 길게 눌러 복사해 주세요');
  }
};
$('#famInvite').onclick = async () => {
  const f = folderOf(state.folder); if (!f) return;
  const url = `${location.origin}${location.pathname}?join=${f.code}`;
  const text = `기프티콘 공유서랍 '${f.name}'에 초대해요 🎁\n초대 코드: ${FAM.fmtCode(f.code)}`;
  try {
    if (navigator.share) await navigator.share({ title: '기프티콘 공유서랍 초대', text, url });
    else { await navigator.clipboard.writeText(`${text}\n${url}`); toast('초대 글을 복사했어요. 카톡에 붙여넣어 보내세요'); }
  } catch (e) { /* 보내기 취소 */ }
};
$('#famLeave').onclick = async () => {
  const f = folderOf(state.folder); if (!f) return;
  if (!confirm(`'${f.name}' 공유서랍에서 나갈까요?\n내가 넣은 기프티콘은 내 보관함에 남아요.`)) return;
  await FAM.leave(f.code);
  state.folder = null;
  toast('공유서랍에서 나왔어요');
  await reload(); renderFamily();
};

// 관리자 계정이면 가입 현황 숫자(서버 admin_stats가 관리자에게만 돌려줌)
async function renderAdmin() {
  const card = $('#adminCard');
  if (!ACC.signedIn()) { card.hidden = true; return; }
  try {
    const d = await ACC.adminStats();
    if (!d) { card.hidden = true; return; }
    const n = v => (+v || 0).toLocaleString('ko-KR');
    $('#adminStats').innerHTML = [['총 가입자', d.total], ['오늘 가입', d.today], ['최근 7일 가입', d.week],
      ['이메일 확인', d.confirmed], ['7일 내 접속', d.active7], [`오늘 AI 읽기`, `${n(d.aiToday)}장`]]
      .map(([k, v]) => `<div><b>${typeof v === 'string' ? v : n(v)}</b><span>${k}</span></div>`).join('');
    card.hidden = false;
    const fb = await ACC.adminFeedback().catch(() => []);
    $('#adminFbN').textContent = fb.length ? `최근 ${fb.length}개` : '';
    $('#adminFb').innerHTML = fb.length ? fb.map(f => `<div class="it"><p>${esc(f.body)}</p><small>${new Date(f.created_at).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}</small></div>`).join('')
      : '<p class="hint">아직 받은 의견이 없어요.</p>';
  } catch (e) { /* 연결 안 되면 그냥 숨긴 채로 */ }
}
/* ───────── 의견 보내기(익명) ───────── */
$('#fbText').addEventListener('input', e => { $('#fbCount').textContent = `${e.target.value.length} / 1000`; });
$('#fbSend').onclick = async () => {
  const t = $('#fbText').value.trim(), btn = $('#fbSend');
  if (!t) { $('#fbText').focus(); return toast('내용을 적어 주세요'); }
  btn.disabled = true; btn.textContent = '보내는 중…';
  try {
    await ACC.sendFeedback(t);
    $('#fbText').value = ''; $('#fbCount').textContent = '0 / 1000';
    toast('보내 주셔서 고마워요 🩷', 2600);
    if (!$('#adminCard').hidden) renderAdmin();
  } catch (e) { toast(e.status === 400 || e.status === 401 ? '보내지 못했어요. 잠시 후 다시 해 주세요' : '인터넷 연결을 확인하고 다시 보내 주세요'); }
  finally { btn.disabled = false; btn.textContent = '보내기'; }
};
function renderSettings() {
  const s = state.settings;
  renderAdmin();
  $$('#setDays input').forEach(i => (i.checked = s.days.includes(+i.value)));
  $('#setHour').value = `${GB.pad(s.hour)}:00`;
  const p = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  $('#notiState').textContent = {
    granted: state.pushOn ? `✅ 알림이 켜져 있어요. 앱을 안 열어도 정한 날 ${s.hour}시에 알려드려요.`
      : ACC.signedIn() ? '✅ 알림이 켜져 있어요. (이 브라우저에서는 앱을 열 때 알려드려요)'
      : '✅ 알림이 켜져 있어요. 앱을 열 때 알려드려요. 로그인하면 앱을 안 열어도 알림이 와요.',
    denied: '🚫 알림이 차단돼 있어요. 휴대폰/브라우저 설정에서 이 사이트 알림을 허용해 주세요.',
    default: '',
    unsupported: '이 브라우저는 웹 알림을 지원하지 않아요. 아이폰은 홈 화면에 추가한 뒤 열어주세요. 캘린더 알람은 어디서나 돼요.',
  }[p];
  $('#notiState').hidden = !$('#notiState').textContent;
  $('#notiOn').hidden = p !== 'default';
  $('#notiTest').hidden = !(p === 'granted' && state.pushOn);
}
$('#setDays').addEventListener('change', async () => {
  state.settings.days = $$('#setDays input').filter(i => i.checked).map(i => +i.value);
  await GB.setMeta('settings', state.settings);
  syncPush(); syncCalSettings();
  toast('알림 시점을 저장했어요', 2500);
});
$('#setHour').addEventListener('change', async e => {
  state.settings.hour = +(e.target.value || '09').split(':')[0];
  await GB.setMeta('settings', state.settings);
  syncPush().then(renderSettings); syncCalSettings();
  toast('알림 시각을 저장했어요');
});
$('#notiOn').onclick = enableNotify;

async function enableNotify() {
  if (typeof Notification === 'undefined') return toast('이 브라우저는 알림을 지원하지 않아요');
  const p = await Notification.requestPermission();
  if (p === 'granted') {
    const reg = await swReg();
    try {
      if (reg && 'periodicSync' in reg) await reg.periodicSync.register('gifticon-check', { minInterval: 12 * 3600 * 1000 });
    } catch (e) { /* 설치 안 한 경우 등 */ }
    await syncPush();
    await GB.checkAndNotify(reg);
    toast(state.pushOn ? '알림을 켰어요 🔔 앱을 안 열어도 알려드릴게요' : '알림을 켰어요 🔔');
  }
  renderSettings();
}
$('#notiTest').onclick = async () => {
  const b = $('#notiTest'); b.disabled = true;
  try {
    if (!(await syncPush())) return toast('이 휴대폰을 알림 받는 곳으로 등록하지 못했어요', 3000);
    const r = await ACC.pushTest();
    toast(r.sent ? '알림을 보냈어요. 앱을 내려두고 기다려 보세요' : '알림을 보내지 못했어요. 잠시 후 다시 해 주세요', 3500);
  } catch (e) { toast('알림을 보내지 못했어요 (인터넷 연결 확인)', 3000); }
  finally { b.disabled = false; }
};

/* 웹 푸시: 로그인하고 알림을 허용하면 이 휴대폰을 서버 알림 받는 곳으로 등록 → 앱을 안 열어도 알림이 옴 */
const b64u = t => { const s = atob((t + '='.repeat((4 - (t.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };
async function syncPush() {
  const off = async () => { state.pushOn = false; await GB.setMeta('pushOn', false); return false; };
  if (!ACC.signedIn() || typeof Notification === 'undefined' || Notification.permission !== 'granted') return off();
  try {
    const reg = await swReg();
    if (!reg || !reg.pushManager) return off();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(ACC.VAPID) }); }
      catch (e) { return off(); }
    }
    await ACC.pushSubscribe(sub, state.settings);
    state.pushOn = true;
    await GB.setMeta('pushOn', true); await GB.setMeta('pushEndpoint', sub.endpoint);
    return true;
  } catch (e) { return state.pushOn = !!(await GB.getMeta('pushOn')); } // 인터넷이 끊긴 경우: 전 상태 유지
}
// 로그아웃·계정 삭제 전: 이 휴대폰으로 더는 알림이 안 오게
async function dropPush() {
  try {
    const ep = await GB.getMeta('pushEndpoint');
    if (ep && ACC.signedIn()) await ACC.pushUnsubscribe(ep);
    const reg = await swReg(); const sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
  } catch (e) { /* */ }
}
async function maybeAskNotify() {
  if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
  if (await GB.getMeta('askedNotify')) return;
  await GB.setMeta('askedNotify', true);
  if (confirm('유효기간이 다가오면 알림을 받을까요?')) enableNotify();
}

/* 백업 */
const blobToData = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
$('#backup').onclick = async () => {
  const items = await Promise.all(state.items.map(async it => ({ ...it, image: it.image ? await blobToData(it.image) : null })));
  const blob = new Blob([JSON.stringify({ app: 'gifticon-box', v: 1, settings: state.settings, items })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `기프티콘_백업_${GB.todayStr()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  toast(`${items.length}개를 백업했어요`);
};
$('#restore').onclick = () => $('#restoreFile').click();
$('#restoreFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'gifticon-box') throw new Error('형식 다름');
    for (const it of data.items) {
      if (it.image) it.image = await (await fetch(it.image)).blob();
      delete it.cloudImg; delete it.cloudAt;
      await GB.putItem(it); await ACC.push(it);
    }
    toast(`${data.items.length}개를 불러왔어요`);
    reload();
  } catch (err) { toast('백업 파일을 읽지 못했어요'); }
});

/* 설치 */
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
$('#installBtn').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#installBtn').hidden = true; };

/* ───────── 시작 ───────── */
let regP = null;
// 새 버전이 깔리면(서비스워커가 바뀌면) 바로 새로 불러와서 고친 내용이 앱을 한 번만 다시 열어도 적용되게
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  let pending = false;
  const go = () => { if (!document.querySelector('dialog[open]') && !document.querySelector('.useview')) location.reload(); else pending = true; };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) go(); });
  document.addEventListener('visibilitychange', () => { if (pending && document.hidden) location.reload(); });
}
// 설정 맨 아래에 지금 쓰는 버전 표시 (휴대폰이 새 버전인지 확인용)
if ('caches' in window) caches.keys().then(k => { const v = k.find(n => /^gifticon-v\d+$/.test(n)); if (v) $('#appVer').textContent = `버전 ${v.replace('gifticon-', '')}`; }).catch(() => {});
function swReg() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  return regP ||= navigator.serviceWorker.register('sw.js')
    .then(() => Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 5000))]))
    .catch(() => null);
}

async function takeShared() {
  if (!('caches' in window)) return;
  const c = await caches.open('gifticon-shared');
  const files = [];
  for (const req of await c.keys()) {
    const r = await c.match(req);
    const b = await r.blob();
    files.push(new File([b], 'shared', { type: b.type || 'image/png' }));
    await c.delete(req);
  }
  history.replaceState(null, '', location.pathname);
  if (files.length) addFiles(files);
}

/* ───────── 계정 (이메일 로그인) ───────── */
let authMode = 'up';
function setAuthMode(m) {
  authMode = m;
  $$('#authSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  $('#authGo').textContent = m === 'up' ? '가입하고 시작하기' : '로그인';
  $('#authPw').autocomplete = m === 'up' ? 'new-password' : 'current-password';
  // 숨겨도 자리는 남겨서, 탭을 바꿔도 로고·입력칸 위치가 그대로 있게
  $('#authForgot').style.visibility = m === 'in' ? '' : 'hidden';
  authMsg('');
}
function authMsg(t, err) { const p = $('#authMsg'); p.textContent = t; p.classList.toggle('err', !!err); }
// 로그인 화면일 땐 브라우저 위쪽 막대 색도 배경 그림(크림색)에 맞춤
const themeColor = c => { const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = c; };
function showAuth(mode) { setAuthMode(mode || 'up'); $('#authView').hidden = false; document.body.style.overflow = 'hidden'; themeColor('#FFF7F4'); }
function hideAuth() { $('#authView').hidden = true; document.body.style.overflow = ''; themeColor('#1A4862'); }
const AUTH_ERR = {
  wrong: '이메일이나 비밀번호가 맞지 않아요', exists: '이미 가입된 이메일이에요. "계정이 있어요"에서 로그인해 주세요',
  confirm: '아직 이메일 확인이 안 됐어요. 받은 메일의 링크를 먼저 눌러 주세요', weak: '비밀번호를 6자 이상으로 정해 주세요',
  rate: '잠시 후에 다시 해 주세요 (요청이 너무 많아요)', bademail: '이메일 주소를 다시 확인해 주세요', net: '인터넷 연결을 확인해 주세요',
};
const authErr = e => AUTH_ERR[e.kind] || `잠시 문제가 생겼어요 (${e.message})`;
$('#authSeg').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) setAuthMode(b.dataset.mode); });
$('#authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const mail = $('#authEmail').value.trim(), pw = $('#authPw').value;
  if (!/^\S+@\S+\.\S+$/.test(mail)) { $('#authEmail').focus(); return authMsg('이메일 주소를 넣어 주세요', true); }
  if (pw.length < 6) { $('#authPw').focus(); return authMsg('비밀번호를 6자 이상 넣어 주세요', true); }
  const btn = $('#authGo'); btn.disabled = true; authMsg(authMode === 'up' ? '계정을 만드는 중…' : '로그인하는 중…');
  try {
    if (authMode === 'up') {
      const r = await ACC.signUp(mail, pw);
      if (!r.signedIn) { authMsg(`${mail}로 확인 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝나요.`); return; }
    } else await ACC.signIn(mail, pw);
    await afterLogin();
  } catch (err) { authMsg(authErr(err), true); }
  finally { btn.disabled = false; }
});
async function afterLogin() {
  await GB.setMeta('accFirst', true); // 이 기기의 기프티콘을 계정으로 올리고, 계정의 기프티콘을 받아옴
  $('#authPw').value = '';
  hideAuth(); renderAccount(); // 설정의 계정 칸은 맞추기를 기다리지 않고 바로 바꿈
  // 계정의 기프티콘을 받아오는 동안 '로그인하는 중…' 알림을 띄워 둠(빈 목록이 보여 놀라지 않게). 끝나면 '로그인 완료'로 바뀜
  toast('로그인하는 중…', 30000);
  try { await ACC.sync(); } catch (e) { /* 아래 syncNow에서 다시 */ }
  await syncNow();
  state.items = await GB.allItems(); render(); renderAccount();
  toast(`${ACC.email()} 계정으로 로그인 완료`);
  await syncPush(); renderSettings();
}
$('#authForgot').onclick = async () => {
  const mail = $('#authEmail').value.trim();
  if (!/^\S+@\S+\.\S+$/.test(mail)) { $('#authEmail').focus(); return authMsg('가입한 이메일을 먼저 넣어 주세요', true); }
  try { await ACC.recover(mail); authMsg(`${mail}로 비밀번호 재설정 메일을 보냈어요.`); } catch (err) { authMsg(authErr(err), true); }
};
$('#authSkip').onclick = async () => { await GB.setMeta('authSkip', true); hideAuth(); showGuestTip(); };
// 로그인 없이 쓰는 사람에게 '로그인하면 AI로 더 정확하게 읽어요' 안내(오늘 하루 보지 않기 가능)
async function showGuestTip() {
  if (ACC.signedIn() || (await GB.getMeta('guestTipHide')) === GB.todayStr()) return;
  $('#guestTip').showModal();
}
$('#guestTipClose').onclick = () => $('#guestTip').close();
$('#guestTipToday').onclick = async () => { await GB.setMeta('guestTipHide', GB.todayStr()); $('#guestTip').close(); };
// 홈 화면에 추가 안내(아이폰/안드로이드)
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (isStandalone()) $('#authInstall').hidden = true;
function setInstOS(os) {
  $$('#instSeg button').forEach(b => b.classList.toggle('on', b.dataset.os === os));
  $$('#installHelp .inst-steps').forEach(o => { o.hidden = o.dataset.os !== os; });
  $('#instNow').hidden = !(os === 'and' && installEvt);
}
const openInstall = () => { setInstOS(/android/i.test(navigator.userAgent) ? 'and' : 'ios'); $('#installHelp').showModal(); };
$('#authInstall').onclick = openInstall;
$('#setInstall').onclick = openInstall;
$('#instSeg').onclick = e => { const b = e.target.closest('button'); if (b) setInstOS(b.dataset.os); };
$('#instNow').onclick = async () => { $('#installHelp').close(); await $('#installBtn').onclick(); };
$('#installClose').onclick = () => $('#installHelp').close();
$('#accLogin').onclick = () => showAuth('up');
$('#accSyncNow').onclick = async () => { const b = $('#accSyncNow'); b.classList.add('spin'); try { await syncNow(false); } finally { b.classList.remove('spin'); } };
$('#accPw').onclick = () => { $('#pwNew').value = ''; $('#pwSheet').showModal(); };
$('#pwCancel').onclick = () => $('#pwSheet').close();
$('#pwSave').onclick = async () => {
  const pw = $('#pwNew').value;
  if (pw.length < 6) { $('#pwNew').focus(); return toast('비밀번호를 6자 이상 넣어 주세요'); }
  try { await ACC.setPassword(pw); $('#pwSheet').close(); toast('비밀번호를 바꿨어요'); } catch (err) { toast(authErr(err), 3000); }
};
$('#accOut').onclick = async () => {
  try { await ACC.sync(); } catch (e) { /* 아래에서 확인 */ }
  const left = Object.keys((await GB.getMeta('accPending')) || {}).length;
  if (!confirm(left ? `아직 계정에 못 올린 변경이 ${left}개 있어요. 지금 로그아웃하면 사라져요. 그래도 로그아웃할까요?` : '로그아웃하면 이 기기에서 기프티콘이 지워지고, 다시 로그인하면 돌아와요. 로그아웃할까요?')) return;
  await dropPush(); await ACC.signOut(); await GB.clearAll(); location.reload();
};
$('#accDel').onclick = async () => {
  if (!confirm('계정을 삭제할까요?\n계정과 서버에 저장된 기프티콘이 모두 지워지고 되돌릴 수 없어요.')) return;
  if (!confirm('정말 삭제할까요? 이 기기의 기프티콘도 함께 지워져요.')) return;
  try {
    for (const f of await FAM.list()) { try { await FAM.leave(f.code); } catch (e) { /* */ } }
    await dropPush(); await ACC.deleteAccount(); await GB.clearAll(); alert('계정을 삭제했어요.'); location.reload();
  } catch (err) { toast(`삭제하지 못했어요: ${authErr(err)}`, 3500); }
};
async function renderAccount() {
  const on = ACC.signedIn();
  $('#accIn').hidden = !on; $('#accOutBox').hidden = on;
  if (!on) return;
  $('#accEmail').textContent = ACC.email();
  const at = await GB.getMeta('accSince');
  $('#accSyncAt').textContent = at ? `마지막 새로고침 ${new Date(at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '아직 새로고침하지 않았어요';
}

/* ───────── 화면 바꿀 때 깜빡임 없애기 ─────────
   프리텐다드는 글자 묶음(92조각)을 그 글자가 처음 화면에 나올 때 받아서, 새 화면·창을 열 때 기본 글꼴로 보였다가 바뀌며 깜빡임.
   첫 화면 글꼴이 준비되면 보여주고, 그다음 남은 글꼴 조각과 그림을 미리 다 불러둠(한 번 받으면 서비스워커 캐시에서 바로 나옴) */
function fontsShown() {
  const show = () => document.documentElement.classList.remove('fl');
  requestAnimationFrame(() => Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 700))]).then(show, show));
}
function warmUp() {
  document.fonts.forEach(f => { if (f.status === 'unloaded') f.load().catch(() => {}); });
  // 그림을 미리 받아 해독까지 해 두고 붙잡아 둠(처음 보일 때도 빈칸 없이 바로 나오게)
  warmUp.imgs = ['star-patch.webp', 'heart-patch.webp', 'logo-mark.png'].map(src => { const i = new Image(); i.src = src; i.decode?.().catch(() => {}); return i; });
}
(async function init() {
  await ACC.load();
  const link = await ACC.fromLink(); // 메일의 확인·재설정 링크로 들어왔을 때
  state.settings = await GB.getSettings();
  await reload();
  fontsShown();
  (window.requestIdleCallback || (f => setTimeout(f, 800)))(warmUp);
  const qs = new URLSearchParams(location.search);
  if (qs.get('shared')) await takeShared();
  if (qs.get('id')) { openDetail(qs.get('id')); history.replaceState(null, '', location.pathname); }
  if (qs.get('join')) { const c = FAM.norm(qs.get('join')); history.replaceState(null, '', location.pathname); state.folder = null; showTab('fam'); if (folderOf(c)) openFolder(c); else { $('#famCode').value = FAM.fmtCode(c); toast('공유서랍에 초대받았어요! 참여를 눌러주세요', 3500); } }
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.open) { reload().then(() => openDetail(e.data.open)); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reload(); });
  setInterval(() => { if (!document.hidden && (state.folders.length || ACC.signedIn())) syncNow(); }, 60000);
  renderAccount();
  state.pushOn = !!(await GB.getMeta('pushOn'));
  syncPush().then(() => { if (state.tab === 'set') renderSettings(); }); // 휴대폰의 받는 주소가 바뀌었을 수 있어서 열 때마다 다시 등록
  if (link && link.error) toast(`링크가 만료됐거나 잘못됐어요. 다시 해 주세요 (${link.error})`, 4000);
  else if (link && link.type === 'recovery') { $('#pwNew').value = ''; $('#pwSheet').showModal(); toast('새 비밀번호를 정해 주세요', 3000); }
  else if (link) afterLogin();
  // 로그인 안 했으면 열 때마다 시작(로그인) 화면부터. '로그인 없이 먼저 써볼게요'를 누르면 그때 로그인 안내 팝업(오늘 하루 보지 않기 전까지)
  else if (!ACC.signedIn()) showAuth('up');
})();
