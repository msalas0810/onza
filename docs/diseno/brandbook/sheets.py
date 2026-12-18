#!/usr/bin/env python3
"""Hojas de contacto para criticar: una hoja por pantalla y dispositivo con las tres direcciones lado a lado.
Uso: python3 sheets.py <carpeta con capturas> [theme]"""
import sys, pathlib
from PIL import Image, ImageDraw
d = pathlib.Path(sys.argv[1]); theme = sys.argv[2] if len(sys.argv) > 2 else 'dark'
dirs = ['imprenta', 'consola', 'vaso']
for dev, maxw in [('m390', 520), ('tabV', 700), ('tabH', 900)]:
    for scr in ['menu', 'ticket', 'barra']:
        ims = []
        for x in dirs:
            f = d/f'{x}-{scr}-{dev}-{theme}.png'
            if f.exists():
                im = Image.open(f).convert('RGB'); r = maxw/im.width; ims.append((x, im.resize((maxw, int(im.height*r)))))
        if not ims: continue
        H = max(i.height for _, i in ims)+36; W = maxw*len(ims)+16*(len(ims)+1)
        c = Image.new('RGB', (W, H), (40, 40, 44)); dr = ImageDraw.Draw(c); x0 = 16
        for n, im in ims:
            dr.text((x0, 10), n.upper(), fill=(230, 230, 230)); c.paste(im, (x0, 32)); x0 += maxw+16
        c.save(d/f'hoja-{scr}-{dev}-{theme}.png')
