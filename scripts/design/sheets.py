#!/usr/bin/env python3
"""Hojas de contacto de las capturas de `capture.mjs`.

Uso: python3 scripts/design/sheets.py <carpeta> [--device m390] [--theme dark] [--cols 8] [--rows 2] [--thumb 230]

Junta las capturas de un dispositivo y un tema en hojas con nombre bajo cada miniatura, para mirar muchas pantallas a la
vez: dónde parece que cambiamos de app, qué se siente genérico, qué cuesta entender. Escribe `_hoja-<dispositivo>-<tema>-N.jpg`.
"""
import argparse
import os
import re
from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser()
parser.add_argument("folder")
parser.add_argument("--device", default="m390")
parser.add_argument("--theme", default="dark")
parser.add_argument("--cols", type=int, default=8)
parser.add_argument("--rows", type=int, default=2)
parser.add_argument("--thumb", type=int, default=230, help="ancho de cada miniatura en px")
parser.add_argument("--max-h", type=int, default=0, help="alto máximo de cada miniatura (0 = proporcional a 2,2 veces el ancho)")
parser.add_argument("--match", default="", help="solo ids que contengan este texto")
args = parser.parse_args()

pattern = re.compile(rf"^(\d+)-(.+)__{re.escape(args.device)}-{re.escape(args.theme)}\.png$")
items = []
for name in sorted(os.listdir(args.folder)):
    m = pattern.match(name)
    if m and args.match in m.group(2):
        items.append((m.group(2), os.path.join(args.folder, name)))
if not items:
    raise SystemExit("No hay capturas para ese dispositivo y tema.")

try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
except OSError:
    font = ImageFont.load_default()

thumb_w = args.thumb
thumb_h = args.max_h or int(thumb_w * 2.2)
label_h = 22
gap = 10
per_page = args.cols * args.rows
pages = [items[i : i + per_page] for i in range(0, len(items), per_page)]
bg = (24, 24, 26) if args.theme == "dark" else (222, 218, 212)
fg = (240, 236, 230) if args.theme == "dark" else (20, 20, 22)

for index, page in enumerate(pages, 1):
    rows = (len(page) + args.cols - 1) // args.cols
    sheet = Image.new("RGB", (args.cols * (thumb_w + gap) + gap, rows * (thumb_h + label_h + gap) + gap), bg)
    draw = ImageDraw.Draw(sheet)
    for n, (label, path) in enumerate(page):
        col, row = n % args.cols, n // args.cols
        x = gap + col * (thumb_w + gap)
        y = gap + row * (thumb_h + label_h + gap)
        image = Image.open(path).convert("RGB")
        scale = thumb_w / image.width
        image = image.resize((thumb_w, max(1, int(image.height * scale))), Image.LANCZOS)
        if image.height > thumb_h:
            image = image.crop((0, 0, thumb_w, thumb_h))
        sheet.paste(image, (x, y + label_h))
        draw.text((x, y + 3), label[: thumb_w // 7], fill=fg, font=font)
    out = os.path.join(args.folder, f"_hoja-{args.device}-{args.theme}-{index}.jpg")
    sheet.save(out, quality=88)
    print(out, sheet.size)
