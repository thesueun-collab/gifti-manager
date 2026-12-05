from PIL import Image, ImageDraw, ImageFilter, ImageChops
import numpy as np
src = Image.open(__import__('sys').argv[1] if len(__import__('sys').argv) > 1 else '../design/logo-original.png').convert('RGB')
R = np.asarray(src)[:, :, 0].astype(float)
# 바깥 흰 배경 찾기 (모서리에서 채우기) → 살짝 넓혀서 테두리 번짐까지 제외
m = Image.fromarray(((R > 128) * 255).astype('uint8')).copy()
ImageDraw.floodfill(m, (0, 0), 128)
outer = Image.fromarray(((np.asarray(m) == 128) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(15))
a = np.clip((R - 40) / (250 - 40), 0, 1)
a[np.asarray(outer) > 0] = 0
alpha = Image.fromarray((a * 255).astype('uint8'))
bb = alpha.point(lambda v: 255 if v > 128 else 0).getbbox()
print('figure bbox', bb)
fig = alpha.crop(bb)

TEAL, LIME = (0x1A, 0x48, 0x62), (0xD7, 0xDF, 0xA3)
def make(size, bg, fg, frac=0.64, rounded=False):
    S = 1024
    canvas = Image.new('RGBA', (S, S), bg + (255,))
    fw, fh = fig.size
    k = frac * S / max(fw, fh)
    f = fig.resize((round(fw * k), round(fh * k)), Image.LANCZOS)
    layer = Image.new('RGBA', f.size, fg + (255,)); layer.putalpha(f)
    canvas.alpha_composite(layer, ((S - f.width) // 2, (S - f.height) // 2))
    if rounded:
        mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, S - 1, S - 1), radius=230, fill=255)
        canvas.putalpha(mask)
    return canvas.resize((size, size), Image.LANCZOS)
# 앱 아이콘 (가득 찬 사각형: 휴대폰이 모서리를 깎음, maskable 안전 영역 안에 들어가게 64%)
make(512, TEAL, LIME).convert('RGB').save('icon-512.png', optimize=True)
make(192, TEAL, LIME).convert('RGB').save('icon-192.png', optimize=True)
make(180, TEAL, LIME, frac=0.68).convert('RGB').save('apple-touch-icon.png', optimize=True)
make(64, TEAL, LIME, frac=0.8, rounded=True).save('favicon-64.png', optimize=True)
# 머리말용: 투명 바탕 라임 그림
fw, fh = fig.size; k = 128 / max(fw, fh)
f = fig.resize((round(fw * k), round(fh * k)), Image.LANCZOS)
lay = Image.new('RGBA', f.size, LIME + (255,)); lay.putalpha(f); lay.save('logo-mark.png', optimize=True)
# 미리보기: 원본 / 새 아이콘(둥근 모서리) / 반대 색 / 작은 크기들
prev = Image.new('RGB', (1500, 620), (248, 250, 236))
d = ImageDraw.Draw(prev)
prev.paste(src.resize((400, 400)), (40, 60))
prev.paste(make(400, TEAL, LIME, rounded=True), (520, 60), make(400, TEAL, LIME, rounded=True))
prev.paste(make(400, LIME, TEAL, rounded=True), (1000, 60), make(400, LIME, TEAL, rounded=True))
x = 520
for s in (120, 60, 40):
    ic = make(s, TEAL, LIME, rounded=True); prev.paste(ic, (x, 500), ic); x += s + 30
prev.save('preview.png')
