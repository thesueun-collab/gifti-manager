// 열린 선물상자 + 날개 달고 날아가는 쿠폰/하트 픽토그램
const W = 30; // 선 두께 (512 기준)
function wing(side) { // 붙는 곳(0,0)에서 바깥으로 펼쳐지는 깃털 3개짜리 날개
  const d = 'M0 0 C 8 -38, 48 -68, 100 -64 C 96 -48, 86 -38, 70 -34 C 84 -28, 86 -18, 78 -10 C 64 -8, 52 -6, 42 -2 C 48 6, 46 14, 36 18 C 20 18, 8 10, 0 0 Z';
  return `<path d="${d}" transform="scale(${side},1)"/>`;
}
function flyer(kind) {
  if (kind === 'coupon') {
    return `<g>
      <g transform="translate(-56,-6)">${wing(-1)}</g>
      <g transform="translate(56,-6)">${wing(1)}</g>
      <rect x="-56" y="-36" width="112" height="72" rx="14"/>
      <path d="M-14 -18 V18" stroke-dasharray="0.1 18" stroke-width="16"/>
    </g>`;
  }
  return `<g>
    <g transform="translate(-44,-14)">${wing(-1)}</g>
    <g transform="translate(44,-14)">${wing(1)}</g>
    <path d="M0 40 C -28 20, -52 2, -52 -20 C -52 -38, -38 -48, -24 -48 C -12 -48, -4 -42, 0 -32 C 4 -42, 12 -48, 24 -48 C 38 -48, 52 -38, 52 -20 C 52 2, 28 20, 0 40 Z"/>
  </g>`;
}
function logo({ kind = 'coupon', color = '#EB5B34', bg = null, fly = '#EB5B34', size = 512, pad = 0 }) {
  const s = (512 - pad * 2) / 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  ${bg ? `<rect width="512" height="512" fill="${bg}"/>` : ''}
  <g transform="translate(${pad},${pad}) scale(${s}) translate(256 256) scale(0.9) translate(-276 -262)" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${W}">
    <g stroke="${color}">
      <!-- 상자 몸통 (윗면 열림) -->
      <path d="M146 318 V430 Q146 466 182 466 H330 Q366 466 366 430 V318"/>
      <path d="M124 318 H388"/>
      <path d="M256 318 V466"/>
      <!-- 열린 뚜껑: 오른쪽 경첩으로 젖혀짐 -->
      <g transform="rotate(112 392 318)">
        <rect x="216" y="272" width="176" height="46" rx="18"/>
        <path d="M304 272 V318"/>
      </g>
      <!-- 반짝/움직임 선 -->
      <path d="M212 270 L200 254"/>
      <path d="M256 262 V244"/>
    </g>
    <g stroke="${fly}" transform="translate(256,150) rotate(-6)" stroke-width="${W*0.85}">${flyer(kind)}</g>
  </g></svg>`;
}
module.exports = { logo };
if (require.main === module) {
  const { chromium } = require('playwright');
  const cells = [
    ['쿠폰 날개 · 선', logo({ kind: 'coupon' })],
    ['하트 날개 · 선', logo({ kind: 'heart' })],
  ];
  const html = `<body style="margin:0;display:flex;gap:20px;padding:20px;background:#eee">${cells.map(([t, s]) => `<div style="background:#fff;padding:10px">${s.replace('width="512" height="512"', 'width="360" height="360"')}<p style="font:14px sans-serif">${t}</p></div>`).join('')}</body>`;
  (async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 820, height: 440 } }); await p.setContent(html); await p.screenshot({ path: __dirname + '/draft.png' }); await b.close(); })();
}
