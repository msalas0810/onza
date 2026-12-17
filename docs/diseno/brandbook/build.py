#!/usr/bin/env python3
"""Arma onza-brandbook.html: una sola página sin dependencias (CSS, JS, fuente, logos y capturas incrustados).
Uso: python3 docs/diseno/brandbook/build.py"""
import base64, re, pathlib, json
R = pathlib.Path(__file__).resolve().parent
ROOT = R.parents[2]
src = (R/'src/index.html').read_text()

def b64(path, mime):
    return f"data:{mime};base64," + base64.b64encode(pathlib.Path(path).read_bytes()).decode()


def md2html(t):
    import html as H
    def inline(x):
        x = H.escape(x, quote=False)
        x = re.sub(r'`([^`]+)`', r'<code>\1</code>', x)
        x = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', x)
        x = re.sub(r'(?<![\w*])\*([^*]+)\*(?![\w*])', r'<em>\1</em>', x)
        x = re.sub(r'!\[([^\]]*)\]\(([^)]+)\)', r'<img alt="\1" src="\2" loading="lazy">', x)
        x = re.sub(r'\[([^\]]+)\]\((https?://[^)]+)\)', r'<a href="\2" target="_blank" rel="noopener">\1</a>', x)
        return x
    out, lines, i = [], t.split('\n'), 0
    while i < len(lines):
        l = lines[i]
        if not l.strip(): i += 1; continue
        m = re.match(r'(#{1,4}) (.*)', l)
        if m:
            n = len(m.group(1)); out.append(f'<h{n}>{inline(m.group(2))}</h{n}>'); i += 1; continue
        if l.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                rows.append([c.strip() for c in lines[i].strip().strip('|').split('|')]); i += 1
            head, body = rows[0], rows[2:]
            out.append('<div class="tblwrap"><table class="tbl"><thead><tr>' + ''.join(f'<th>{inline(c)}</th>' for c in head) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in body) + '</tbody></table></div>')
            continue
        if re.match(r'\d+\. ', l):
            items = []
            while i < len(lines) and re.match(r'\d+\. ', lines[i]): items.append(re.sub(r'^\d+\. ', '', lines[i])); i += 1
            out.append('<ol>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + '</ol>'); continue
        if l.startswith('- '):
            items = []
            while i < len(lines) and lines[i].startswith('- '): items.append(lines[i][2:]); i += 1
            out.append('<ul>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + '</ul>'); continue
        para = []
        while i < len(lines) and lines[i].strip() and not re.match(r'(#{1,4} |\||- |\d+\. )', lines[i]): para.append(lines[i]); i += 1
        out.append(f'<p>{inline(" ".join(para))}</p>')
    return '\n'.join(out)

def mdpage(m):
    return md2html((R/m.group(1)).read_text())
src = re.sub(r'<!--MD:([\w.]+)-->', mdpage, src)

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
