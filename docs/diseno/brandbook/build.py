#!/usr/bin/env python3
"""Arma onza-brandbook.html: una sola página sin dependencias (CSS, JS, fuente, logos y capturas incrustados).
Uso: python3 docs/diseno/brandbook/build.py"""
import base64, re, pathlib, json
R = pathlib.Path(__file__).resolve().parent
ROOT = R.parents[2]
src = (R/'src/index.html').read_text()

def b64(path, mime):
    return f"data:{mime};base64," + base64.b64encode(pathlib.Path(path).read_bytes()).decode()

def css(m):
    t = (R/'src'/m.group(1)).read_text()
    t = t.replace('url("../../../../public/fonts/InterVariable.woff2")', f'url("{b64(ROOT/"public/fonts/InterVariable.woff2","font/woff2")}")')
    return f"<style>\n{t}\n</style>"
src = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, src)

def js(m):
    return f"<script>\n{(R/'src'/m.group(1)).read_text()}\n</script>"
src = re.sub(r'<script src="([^"]+)"></script>', js, src)

def svg(name):
    t = (ROOT/'brand/svg'/name).read_text().strip()
    t = re.sub(r'<title[^>]*>.*?</title>', '', t)
    t = t.replace('fill="#242426"', 'fill="currentColor"')
    t = t.replace(' role="img" aria-labelledby="title"', ' aria-hidden="true" focusable="false"')
    return t
logos = f"<script>window.LOGO_SHOT={json.dumps(svg('onza-shot.svg'))};window.LOGO_WORD={json.dumps(svg('onza-wordmark.svg'))};</script>"
src = src.replace('<!--LOGOS-->', logos)
src = src.replace('<!--LOGO_SHOT-->', svg('onza-shot.svg')).replace('<!--LOGO_WORD-->', svg('onza-wordmark.svg')).replace('<!--LOGO_LOCKUP-->', svg('onza-lockup.svg'))

def img(m):
    f = R/'capturas'/m.group(1)
    if not f.exists():
        return m.group(0)
    return f'src="{b64(f, "image/webp" if f.suffix==".webp" else "image/png")}"'
src = re.sub(r'src="capturas/([^"]+)"', img, src)
out = R/'onza-brandbook.html'
out.write_text(src)
print(out, round(out.stat().st_size/1024), 'KB')
