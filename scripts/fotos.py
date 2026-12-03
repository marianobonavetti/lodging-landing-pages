#!/usr/bin/env python3
"""Prepara las fotos originales para la landing: recorta marcas de agua/epígrafes, agranda si son chicas y pasa a WebP.
Uso: python3 scripts/fotos.py <slug> [--recorte-arriba 0] [--recorte-abajo 0] [--ancho-min 750] [--solo a.jpg,b.jpg]
Lee data/prospectos/<slug>/fotos-originales/ y escribe sites/<slug>/img/<nombre>.webp.
Requiere Pillow: pip3 install pillow
"""
import argparse, pathlib
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument('slug'); ap.add_argument('--recorte-arriba', type=int, default=0)
ap.add_argument('--recorte-abajo', type=int, default=0); ap.add_argument('--ancho-min', type=int, default=750)
ap.add_argument('--ancho-max', type=int, default=1600); ap.add_argument('--solo', default='')
ap.add_argument('--calidad', type=int, default=80)
a = ap.parse_args()

src = ROOT / 'data/prospectos' / a.slug / 'fotos-originales'
dst = ROOT / 'sites' / a.slug / 'img'; dst.mkdir(parents=True, exist_ok=True)
solo = set(filter(None, a.solo.split(',')))
n = 0
for f in sorted(src.iterdir()):
    if f.suffix.lower() not in ('.jpg', '.jpeg', '.png', '.webp', '.gif') or (solo and f.name not in solo):
        continue
    im = Image.open(f).convert('RGB')
    w, h = im.size
    im = im.crop((0, a.recorte_arriba, w, h - a.recorte_abajo))
    w, h = im.size
    if w < a.ancho_min:  # fotos de webs viejas: agrandar con suavizado y un poco de nitidez
        k = a.ancho_min / w
        im = im.resize((round(w * k), round(h * k)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    elif w > a.ancho_max:
        k = a.ancho_max / w
        im = im.resize((round(w * k), round(h * k)), Image.LANCZOS)
    out = dst / (f.stem + '.webp')
    im.save(out, 'WEBP', quality=a.calidad, method=6)
    n += 1
    print(f'  {f.name} {w}x{h} -> {out.relative_to(ROOT)} {im.size[0]}x{im.size[1]}')
print(f'✓ {n} fotos en sites/{a.slug}/img/')
