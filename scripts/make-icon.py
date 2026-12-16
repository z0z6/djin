#!/usr/bin/env python3
"""Ikona Djina z okładki: twarz dżina (src/shell/assets/okladka.jpg) w zaokrąglonym kwadracie ze złotą ramką.
Użycie: python3 scripts/make-icon.py  →  build/icon.png i src/shell/assets/icon.png (512×512)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
src = Image.open(ROOT / 'src/shell/assets/okladka.jpg').convert('RGB')
W, H = src.size
# kadr: turban i twarz dżina (lewa część okładki)
side = int(H * 0.46)
cx = int(W * 0.28)
box = (max(0, cx - side // 2), 0, max(0, cx - side // 2) + side, side)
face = src.crop(box).resize((512, 512), Image.LANCZOS)
mask = Image.new('L', (512, 512), 0)
ImageDraw.Draw(mask).rounded_rectangle((16, 16, 496, 496), radius=108, fill=255)
out = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
out.paste(face, (0, 0), mask)
ring = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
d = ImageDraw.Draw(ring)
d.rounded_rectangle((20, 20, 492, 492), radius=104, outline=(242, 193, 78, 255), width=8)
glow = ring.filter(ImageFilter.GaussianBlur(6))
out = Image.alpha_composite(Image.alpha_composite(out, glow), ring)
for p in ('build/icon.png', 'src/shell/assets/icon.png'):
    out.save(ROOT / p)
    print(p)
