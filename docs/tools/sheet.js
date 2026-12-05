const { logo } = require('./logo');
const { chromium } = require('playwright');
const fs = require('fs');
const F = require('path').join(__dirname, 'node_modules/pretendard/dist/web/static/woff2/') + '/';
const ff = n => fs.readFileSync(F + n).toString('base64');
const icon = (o) => `<div class="ic" style="background:${o.bg}">${logo({ ...o, bg: null, size: 200, pad: 64 })}</div>`;
const row = kind => `
  <div class="row">
    <div class="big">${logo({ kind, size: 300 })}<span>선 픽토그램</span></div>
    <div class="col">${icon({ kind, bg: '#1A4862', color: '#D7DFA3', fly: '#FFFFFF' })}<span>G 딥 틸 + 라임</span></div>
    <div class="col">${icon({ kind, bg: '#562F7E', color: '#FBE197', fly: '#FFFFFF' })}<span>H 퍼플 + 옐로</span></div>
    <div class="col">${icon({ kind, bg: '#EB5B34', color: '#FFFFFF', fly: '#FFFFFF' })}<span>코랄 (참고 사진 색)</span></div>
    <div class="col small">
      <div style="display:flex;gap:10px;align-items:flex-end">
        <div class="ic s" style="background:#1A4862;width:60px;height:60px">${logo({ kind, color: '#D7DFA3', fly: '#fff', size: 60, pad: 64 })}</div>
        <div class="ic s" style="background:#562F7E;width:40px;height:40px;border-radius:10px">${logo({ kind, color: '#FBE197', fly: '#fff', size: 40, pad: 64 })}</div>
        ${logo({ kind, size: 24 })}
      </div><span>작게 볼 때 (홈 화면·탭)</span></div>
  </div>`;
const html = `<!doctype html><meta charset=utf-8><style>
@font-face{font-family:P;font-weight:400;src:url(data:font/woff2;base64,${ff('Pretendard-Regular.woff2')})}
@font-face{font-family:P;font-weight:800;src:url(data:font/woff2;base64,${ff('Pretendard-ExtraBold.woff2')})}
body{margin:0;padding:32px;background:#F2F1EC;font-family:P;color:#1B1D24;width:1236px;letter-spacing:-0.01em}
h1{margin:0 0 4px;font-size:28px;font-weight:800}p.l{margin:0 0 20px;color:#555}
h2{margin:24px 0 10px;font-size:20px;font-weight:800}
.row{display:flex;gap:24px;align-items:flex-end;background:#fff;border-radius:20px;padding:24px}
.big,.col{display:flex;flex-direction:column;align-items:center;gap:10px}
span{font-size:13px;color:#555}
.ic{width:200px;height:200px;border-radius:46px;overflow:hidden;display:grid;place-items:center}
.ic.s{border-radius:14px}
</style><h1>앱 로고 · 열린 선물상자에서 날아가는 기프티콘</h1><p class=l>뚜껑이 열리고, 안에 있던 것이 양쪽 날개를 달고 날아가요</p>
<h2>1안 · 날개 달린 쿠폰 (기프티콘이 날아감)</h2>${row('coupon')}
<h2>2안 · 날개 달린 하트 (선물의 마음이 날아감)</h2>${row('heart')}`;
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1300, height: 800 }, deviceScaleFactor: 2 }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: __dirname + '/logo-sheet.png', fullPage: true }); await b.close();
  for (const k of ['coupon', 'heart']) fs.writeFileSync(__dirname + `/logo-${k}.svg`, logo({ kind: k }));
})();
