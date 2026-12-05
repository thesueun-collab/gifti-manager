const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, 'node_modules/pretendard/dist/web/static/woff2');
const f = w => fs.readFileSync(path.join(NM, `Pretendard-${w}.woff2`)).toString('base64');
const P = [{ tag:'E', name:'올리브 + 핑크', mood:'차분한 올리브 위에 핑크 리본 · 꽃다발 선물 같은 느낌',
   c1:['올리브','#7A8450'], c2:['핑크','#F9CDD5'],
   band:'#7A8450', bandText:'#F9CDD5', bg:'#FDF4F6', surface:'#FFFFFF', line:'#F1DCE1', text:'#3A4025', sub:'#646A50', soft:'#F9CDD5',
   red:'#D23B4B', amber:'#FFB224', amberText:'#3A4025', ok:'#5E6838', chipBg:'#5E6838', chipText:'#FFFFFF', btn:'#5E6838', btnText:'#FFFFFF', fab:'#F9CDD5', fabText:'#3A4025',
   sw:[['바탕','#FDF4F6'],['글자','#3A4025'],['버튼용 올리브','#5E6838'],['마감','#D23B4B']],
   note:['올리브 글자를 핑크 위에 작게 쓰면 흐려요(대비 2.8). 작은 글자·버튼은 진한 올리브 #5E6838로 바꿨어요.','핑크 썸네일 위의 빨간 D-2가 살짝 덜 튀어요.'] },
 { tag:'F', name:'버터 옐로 + 스틸 블루', mood:'맑은 하늘색과 버터 노랑 · 밝고 산뜻한 느낌',
   c1:['버터 옐로','#FFEDA2'], c2:['스틸 블루','#4282AA'],
   band:'#4282AA', bandText:'#FFEDA2', bg:'#FFFBEB', surface:'#FFFFFF', line:'#F1E6BC', text:'#1F3A4F', sub:'#55687A', soft:'#FFEDA2',
   red:'#D63B3B', amber:'#C2590A', amberText:'#FFFFFF', ok:'#2E7D5B', chipBg:'#2F6A8F', chipText:'#FFFFFF', btn:'#2F6A8F', btnText:'#FFFFFF', fab:'#FFEDA2', fabText:'#1F3A4F',
   sw:[['바탕','#FFFBEB'],['글자','#1F3A4F'],['버튼용 블루','#2F6A8F'],['마감','#D63B3B']],
   note:['블루 글자를 노랑 위에 작게 쓰면 흐려요(대비 3.6). 작은 글자·버튼은 진한 블루 #2F6A8F로 바꿨어요.','노랑 썸네일 위에선 주황 D-5가 묻혀서, D-5는 진한 주황 #C2590A로 바꿨어요.'] },
{ tag:'G', name:'딥 틸 + 페일 라임', mood:'깊은 바다색에 연한 라임 · 차분하면서 또렷한 느낌',
   c1:['딥 틸','#1A4862'], c2:['페일 라임','#D7DFA3'],
   band:'#1A4862', bandText:'#D7DFA3', bg:'#F8FAEC', surface:'#FFFFFF', line:'#E3E8C4', text:'#1A4862', sub:'#56636B', soft:'#D7DFA3',
   red:'#D63B3B', amber:'#C2590A', amberText:'#FFFFFF', ok:'#1A4862', chipBg:'#1A4862', chipText:'#D7DFA3', btn:'#1A4862', btnText:'#FFFFFF', fab:'#D7DFA3', fabText:'#1A4862',
   sw:[['바탕','#F8FAEC'],['글자·버튼','#1A4862'],['라임','#D7DFA3'],['마감','#D63B3B']],
   note:['두 색 대비가 7.0으로 아주 높아서 원래 색 그대로 글자·버튼에 써도 잘 보여요. 손볼 게 거의 없어요.','라임 썸네일 위에선 밝은 주황 D-5가 묻혀서, D-5만 진한 주황 #C2590A로 바꿨어요.','강조색(틸)이 마감 빨강·주황과 계열이 완전히 달라서 D-day가 잘 보여요.'] },
{ tag:'H', name:'딥 퍼플 + 허니 옐로', mood:'보라 선물 상자에 노란 리본 · 특별한 날 같은 느낌',
   c1:['딥 퍼플','#562F7E'], c2:['허니 옐로','#FBE197'],
   band:'#562F7E', bandText:'#FBE197', bg:'#FFFBEE', surface:'#FFFFFF', line:'#F1E6C4', text:'#3B2157', sub:'#665C70', soft:'#FBE197',
   red:'#D63B3B', amber:'#C2590A', amberText:'#FFFFFF', ok:'#562F7E', chipBg:'#562F7E', chipText:'#FBE197', btn:'#562F7E', btnText:'#FFFFFF', fab:'#FBE197', fabText:'#562F7E',
   sw:[['바탕','#FFFBEE'],['글자·버튼','#562F7E'],['허니 옐로','#FBE197'],['마감','#D63B3B']],
   note:['두 색 대비가 7.8로 아주 높아서 원래 색 그대로 글자·버튼에 써도 잘 보여요.','노랑 썸네일 위에선 밝은 주황 D-5가 묻혀서, D-5만 진한 주황 #C2590A로 바꿨어요.','보라는 빨강·주황과 계열이 달라서 D-day가 잘 보여요. 다만 빨강과 보라가 붙으면 살짝 무거워 보일 수 있어요.'] }];
const card = (p, br, nm, pill, pbg, ptx, dim) => `<div class="c" style="background:${p.surface};border-color:${p.line};${dim?'opacity:.5':''}"><div class="th" style="background:${dim?p.line:p.soft}"><span class="pill" style="background:${pbg};color:${ptx}">${pill}</span></div><div class="cb"><small style="color:${p.sub}">${br}</small><b>${nm}</b></div></div>`;
const col = p => `<div class="col">
 <div class="hd"><span class="tag">${p.tag}</span><h2>${p.name}</h2><p>${p.mood}</p></div>
 <div class="duo"><div style="background:${p.c1[1]};color:${p.c2[1]}"><b>${p.c1[0]}</b><code>${p.c1[1]}</code></div><div style="background:${p.c2[1]};color:${p.c1[1]}"><b>${p.c2[0]}</b><code>${p.c2[1]}</code></div></div>
 <p class="lab">앱에 쓸 때 더한 색</p>
 <div class="strip">${p.sw.map(([l,h])=>`<div class="sw"><div class="chip" style="background:${h}"></div><span>${l}</span><code>${h}</code></div>`).join('')}</div>
 <div class="phone" style="background:${p.bg};color:${p.text};border-color:${p.line}">
  <div class="band" style="background:${p.band};color:${p.bandText}"><b>내 기프티콘 보관함</b><small>유효기간, 이제 놓치지 마세요</small></div>
  <div class="in">
  <div class="tiles"><div style="background:${p.surface};border-color:${p.line}"><b>6</b><small style="color:${p.sub}">사용 가능</small></div><div style="background:${p.surface};border-color:${p.line}"><b style="color:${p.red}">2</b><small style="color:${p.sub}">7일 안에 만료</small></div></div>
  <div class="chips"><span style="background:${p.chipBg};color:${p.chipText};font-weight:700">사용 가능</span><span style="background:${p.surface};border:1px solid ${p.line}">곧 만료</span><span style="background:${p.surface};border:1px solid ${p.line}">카페</span></div>
  <div class="grid">${card(p,'GS25','바나나맛 우유','D-2',p.red,'#fff')}${card(p,'메가커피','아이스 아메리카노','D-5',p.amber,p.amberText)}${card(p,'배스킨라빈스','파인트','D-20',p.ok,'#fff')}${card(p,'CGV','2D 관람권','사용완료','#8C8A86','#fff',1)}</div>
  <div class="bot"><span class="btn" style="background:${p.btn};color:${p.btnText}">사용 완료</span><span class="fab" style="background:${p.fab};color:${p.fabText};box-shadow:0 0 0 1px ${p.line}">+</span></div>
  </div>
 </div>
 <ul>${p.note.map(n=>`<li>${n}</li>`).join('')}</ul></div>`;
const html = `<!doctype html><meta charset=utf-8><style>
@font-face{font-family:K;font-weight:400;src:url(data:font/woff2;base64,${f('Regular')})}
@font-face{font-family:K;font-weight:600;src:url(data:font/woff2;base64,${f('SemiBold')})}
@font-face{font-family:K;font-weight:700;src:url(data:font/woff2;base64,${f('Bold')})}
@font-face{font-family:K;font-weight:800 900;src:url(data:font/woff2;base64,${f('ExtraBold')})}
*{box-sizing:border-box}body{margin:0;font-family:K;background:#ECEAE4;color:#1B1D24;padding:28px;width:1840px;letter-spacing:-0.01em}
h1{margin:0 0 4px;font-size:26px}.lead{margin:0 0 20px;color:#555;font-size:14px}
.row{display:grid;grid-template-columns:repeat(4,1fr);gap:20px}
.col{background:#fff;border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px}
.tag{display:inline-block;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:#ECEAE4}
h2{margin:6px 0 2px;font-size:20px}.hd p{margin:0;color:#666;font-size:13px}
.duo{display:grid;grid-template-columns:1fr 1fr;border-radius:14px;overflow:hidden}.duo div{height:88px;padding:12px;display:flex;flex-direction:column;justify-content:flex-end}
.duo b{font-size:16px}.duo code{font-size:12px}
.lab{margin:0;font-size:12px;font-weight:700;color:#666}
.strip{display:flex;gap:6px}.sw{flex:1;display:flex;flex-direction:column;gap:3px;font-size:11px}
.sw .chip{height:40px;border-radius:10px;border:1px solid #0001}.sw span{font-weight:700}.sw code{color:#666;font-size:10px}
.phone{border:1px solid;border-radius:26px;overflow:hidden}
.band{padding:16px 14px 14px;display:flex;flex-direction:column}.band b{font-size:18px;font-weight:800;letter-spacing:-0.02em}.band small{font-size:11px;opacity:.9}
.in{padding:12px;display:flex;flex-direction:column;gap:10px}
.tiles{display:grid;grid-template-columns:1fr 1fr;gap:6px}.tiles div{border:1px solid;border-radius:12px;padding:6px 10px;display:flex;flex-direction:column}
.tiles b{font-size:20px}.tiles small{font-size:11px}
.chips{display:flex;gap:5px}.chips span{border-radius:999px;padding:4px 11px;font-size:12px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}.c{border:1px solid;border-radius:14px;overflow:hidden}
.th{height:60px;padding:6px}.pill{font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px}
.cb{padding:5px 8px 7px;display:flex;flex-direction:column}.cb small{font-size:10px}.cb b{font-size:12px}
.bot{display:flex;gap:8px;align-items:center}.btn{flex:1;text-align:center;border-radius:12px;padding:10px;font-weight:700;font-size:14px}
.fab{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-size:24px}
ul{margin:0;padding-left:18px;font-size:12.5px;color:#444;line-height:1.55}
</style><h1>보내주신 색 조합 4가지 · 프리텐다드 적용</h1><p class=lead>위: 원래 두 색 · 가운데: 앱에 쓰려고 더한 색 · 아래: 보관함 화면 (글꼴: Pretendard)</p><div class=row>${P.map(col).join('')}</div>`;
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1896,height:900},deviceScaleFactor:2});
await pg.setContent(html);await pg.evaluate(()=>document.fonts.ready);await pg.screenshot({path:__dirname+'/palettes-pretendard.png',fullPage:true});await b.close();})();
