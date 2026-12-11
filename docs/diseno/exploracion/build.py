#!/usr/bin/env python3
"""Arma las tres direcciones artísticas (A Carta, B Comanda, C Señal) como HTML autocontenido y las fotografía.

Uso: python3 docs/diseno/exploracion/build.py   (necesita Chromium: PLAYWRIGHT_CHROMIUM o /opt/pw-browsers/chromium)
Escribe a-carta.html, b-comanda.html, c-senal.html y el tablero direcciones.png junto a este archivo.
Las tres muestran las mismas pantallas: menú de un bar, pedido listo y cola de bartender, con el logo, el wordmark y la
tipografía reales del repo (nada de maquetas con imágenes externas).
"""
import base64, os, subprocess, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
b64 = lambda p: base64.b64encode(open(os.path.join(ROOT, p), "rb").read()).decode()
FONT = b64("public/fonts/InterVariable.woff2")
SHOT = b64("brand/svg/onza-shot.svg")
WORD = b64("brand/svg/onza-wordmark.svg")

COMMON = f"""
@font-face{{font-family:'InterVariable';src:url(data:font/woff2;base64,{FONT}) format('woff2');font-weight:100 900}}
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{background:#2a2a2d}}
body{{font-family:'InterVariable',system-ui,sans-serif;font-optical-sizing:auto;-webkit-font-smoothing:antialiased;
  font-feature-settings:'tnum','ss01','cv11';display:flex;gap:28px;padding:28px;width:max-content}}
.phone{{width:390px;height:844px;overflow:hidden;position:relative;flex:none;border-radius:34px;display:flex;flex-direction:column}}
.mask-shot{{display:inline-block;width:22px;height:25px;background:var(--mark);-webkit-mask:url(data:image/svg+xml;base64,{SHOT}) center/contain no-repeat;mask:url(data:image/svg+xml;base64,{SHOT}) center/contain no-repeat}}
.mask-word{{display:inline-block;width:78px;height:21px;background:currentColor;-webkit-mask:url(data:image/svg+xml;base64,{WORD}) center/contain no-repeat;mask:url(data:image/svg+xml;base64,{WORD}) center/contain no-repeat}}
.logo{{display:flex;align-items:center;gap:7px}}
.logo i.dot{{width:6px;height:6px;border-radius:50%;background:var(--mark);margin-left:-3px;align-self:flex-end;margin-bottom:5px}}
.qr{{display:grid;aspect-ratio:1;image-rendering:pixelated}}
.qr b{{display:block}}
.nav{{height:68px;display:flex;justify-content:space-around;align-items:center;font-size:11px;font-weight:500;flex:none}}
.nav span{{display:flex;flex-direction:column;align-items:center;gap:4px}}
.nav svg{{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.6}}
.num{{font-variant-numeric:tabular-nums slashed-zero}}
"""

QRJS = """
<script>
function prng(s){return function(){s^=s<<13;s^=s>>>17;s^=s<<5;return((s>>>0)%1000)/1000}}
document.querySelectorAll('.qr').forEach(function(el){
  var n=25,r=prng(+el.dataset.seed||7),fg=el.dataset.fg||'#000',bg=el.dataset.bg||'#fff';
  el.style.gridTemplateColumns='repeat('+n+',1fr)';el.style.background=bg;
  function finder(x,y){return(x<7&&y<7)||(x>=n-7&&y<7)||(x<7&&y>=n-7)}
  function fpix(x,y){var a=x<7?x:(x>=n-7?x-(n-7):x),b=y<7?y:(y>=n-7?y-(n-7):y);
    return a==0||a==6||b==0||b==6||(a>=2&&a<=4&&b>=2&&b<=4)}
  for(var y=0;y<n;y++)for(var x=0;x<n;x++){
    var on=finder(x,y)?fpix(x,y):((x<8&&y<8)||(x>=n-8&&y<8)||(x<8&&y>=n-8)?false:r()>.5);
    var b=document.createElement('b');b.style.background=on?fg:'transparent';el.appendChild(b)}
})
</script>
"""

NAV = """<div class="nav"><span><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15 9l-2 5-5 2 2-5z"/></svg>Explorar</span><span><svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>Pedidos</span><span><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 010 6M21 20c0-3-2-5-4-5"/></svg>Amigos</span><span><svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="11" rx="4"/><path d="M8 10v5M5.5 12.5h5"/></svg>Juego</span><span><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>Cuenta</span></div>"""
HEADER = lambda extra="": f"""<div class="logo"><span class="mask-shot"></span><span class="mask-word"></span><i class="dot"></i></div>"""

def page(css, body):
    return f"<!doctype html><meta charset=utf-8><title>Onza · exploración</title><style>{COMMON}{css}</style>{body}{QRJS}"

# ───────────────────────── A · Carta ─────────────────────────
A_CSS = """
:root{--mark:#741F2C}
.phone{background:#F4F1ED;color:#0D0D0E}
.top{display:flex;justify-content:space-between;align-items:center;padding:16px 22px 10px;color:#0D0D0E}
.av{width:34px;height:34px;border-radius:50%;border:1.5px solid #0D0D0E;display:grid;place-items:center;font-size:12px;font-weight:600}
.k{font-size:11px;letter-spacing:.16em;text-transform:uppercase;font-weight:600;color:#5F5A54}
h1{font-size:54px;line-height:.98;letter-spacing:-.045em;font-weight:600}
h1 .p{color:#741F2C}
.rule{border:0;border-top:1.5px solid #0D0D0E}
.hair{border:0;border-top:1px solid #0D0D0E26}
.scroll{flex:1;overflow:hidden;padding:0 22px}
.cats{display:flex;gap:20px;font-size:14px;font-weight:600;margin:18px 0 6px}
.cats span{padding-bottom:6px;color:#5F5A54}.cats .on{color:#0D0D0E;border-bottom:2px solid #741F2C}
.cat{margin:20px 0 4px;display:flex;align-items:baseline;gap:10px}.cat h2{font-size:12px;letter-spacing:.16em;text-transform:uppercase;font-weight:700}.cat hr{flex:1}
.item{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:11px 0}
.item .n{display:flex;align-items:baseline;gap:8px;font-size:18px;font-weight:600;letter-spacing:-.015em}
.item .n u{flex:1;border-bottom:1.5px dotted #0D0D0E66;text-decoration:none;transform:translateY(-4px)}
.item .d{font-size:13.5px;color:#5F5A54;line-height:1.35;grid-column:1}
.item .pr{font-size:18px;font-weight:600}
.add{grid-row:1/3;grid-column:2;align-self:center;width:30px;height:30px;border-radius:50%;border:1.5px solid #0D0D0E;display:grid;place-items:center;font-size:20px;line-height:1;margin-left:6px}
.item .n{grid-column:1}
.item{grid-template-columns:1fr auto auto}
.item .pr{grid-column:2;grid-row:1}
.item .d{grid-column:1/3}
.add{grid-column:3;grid-row:1/3}
.bar{height:68px;flex:none;border-top:1.5px solid #0D0D0E;background:#F4F1ED;display:flex;align-items:center;justify-content:space-between;padding:0 22px;font-weight:600;font-size:15px}
.bar b{background:#0D0D0E;color:#F4F1ED;padding:12px 18px;border-radius:999px;font-size:15px}
.big{font-size:150px;line-height:.85;letter-spacing:-.06em;font-weight:600}
.step{display:flex;gap:14px;padding:11px 0;font-size:15px;align-items:center}
.step i{width:22px;height:22px;border-radius:50%;border:1.5px solid #0D0D0E;display:grid;place-items:center;font-style:normal;font-size:11px;font-weight:700;flex:none}
.step.done i{background:#0D0D0E;color:#F4F1ED}.step.now i{background:#741F2C;border-color:#741F2C;color:#fff}
.step.todo{color:#5F5A54}.step.todo i{border-color:#0D0D0E55;color:#0D0D0E55}
.q{display:grid;grid-template-columns:62px 1fr auto;gap:2px 10px;padding:12px 0;align-items:center}
.q .no{font-size:30px;font-weight:600;letter-spacing:-.04em;grid-row:1/3}
.q .it{font-size:14.5px;font-weight:500;line-height:1.3}
.q .m{font-size:12px;color:#5F5A54}
.q .t{font-size:22px;font-weight:600;grid-row:1/3;text-align:right}
.q .t small{display:block;font-size:11px;color:#5F5A54;font-weight:500}
.q .ag{grid-column:2/4;height:3px;background:#0D0D0E14;position:relative;margin-top:6px}
.q .ag s{position:absolute;inset:0 auto 0 0;background:#0D0D0E}
.q.late .t{color:#741F2C}.q.late .ag s{background:#741F2C}
.btn{display:inline-block;border:1.5px solid #0D0D0E;border-radius:999px;padding:7px 14px;font-size:13px;font-weight:600}
"""
def a_menu():
    items=[("Spritz","Aperitivo, espumante y soda.","5.000"),("Mojito","Ron, menta, limón y soda.","5.000"),("Negroni","Gin, vermut rosso y bitter.","5.500"),("Gin tonic","Gin y agua tónica.","5.000")]
    rows="".join(f'<div class="item"><div class="n">{n}<u></u></div><div class="pr num">{p}</div><div class="d">{d}</div><div class="add">+</div></div><hr class="hair">' for n,d,p in items)
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">MS</div></div><div class="scroll">
<div class="k" style="margin-top:6px">Terraza y jardín · Abierto</div><h1 style="margin-top:6px">Picnic<span class="p">.</span></h1>
<div class="cats"><span class="on">Cocteles</span><span>Cervezas</span><span>Sin alcohol</span></div><hr class="rule">
<div class="cat"><h2>Cocteles</h2><hr class="hair" style="flex:1"></div>{rows}
<div class="cat"><h2>Cervezas</h2><hr class="hair" style="flex:1"></div>
<div class="item"><div class="n">Cerveza<u></u></div><div class="pr num">2.500</div><div class="d">Botella individual.</div><div class="add">+</div></div></div>
<div class="bar"><span>2 tragos · <span class="num">₡10.000</span></span><b>Ver pedido</b></div>{NAV}</div>"""
def a_ready():
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">MS</div></div><div class="scroll">
<div class="k" style="margin-top:8px">Pedido · Picnic</div>
<div class="big num" style="margin-top:8px">334<span style="color:#741F2C">.</span></div>
<h1 style="font-size:30px;line-height:1.08;margin-top:16px;letter-spacing:-.03em">Listo. Retiralo en la Barra principal.</h1>
<div style="display:flex;gap:16px;align-items:center;margin:22px 0 16px"><div class="qr" data-seed="334" data-fg="#0D0D0E" data-bg="transparent" style="width:128px;border:1.5px solid #0D0D0E;padding:8px"></div><div style="font-size:13.5px;line-height:1.4;color:#5F5A54">Mostrá este código en la barra. Lo escanean y te lo entregan.<br><br><b class="num" style="color:#0D0D0E;font-size:17px;letter-spacing:.06em">AB12 CD34</b></div></div>
<hr class="rule">
<div class="step done"><i>✓</i>Recibido</div><div class="step done"><i>✓</i>Preparando</div><div class="step now"><i>3</i><b>Listo para retirar</b></div><div class="step todo"><i>4</i>Entregado</div>
<hr class="hair"><div style="display:flex;justify-content:space-between;padding:12px 0;font-size:15px"><span>2 Spritz · 1 Mojito</span><b class="num">₡15.000</b></div></div>{NAV}</div>"""
def a_queue():
    rows=[("334","2 Spritz · Mojito","Mesa 7","38","min",True,100),("335","Negroni","Barra","31","min",True,86),("336","3 Cerveza","Mesa 2","24","min",False,66),("337","Gin tonic · Limonada","VIP 1","16","min",False,44),("338","2 Mojito","Mesa 9","9","min",False,25),("339","Spritz","Barra","4","min",False,11),("340","Margarita ×2","Mesa 4","2","min",False,6)]
    r="".join(f'<div class="q {"late" if l else ""}"><div class="no num">{a}</div><div class="it">{b}<div class="m">{c}</div></div><div class="t num">{d}<small>{e}</small></div><div class="ag"><s style="right:{100-w}%"></s></div></div><hr class="hair">' for a,b,c,d,e,l,w in rows)
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">JM</div></div><div class="scroll">
<div class="k" style="margin-top:6px">Barra · Picnic</div><h1 style="font-size:40px;margin-top:4px">15 en cola<span class="p">.</span></h1>
<div style="display:flex;gap:18px;font-size:14px;font-weight:600;margin:14px 0 8px"><span style="border-bottom:2px solid #741F2C;padding-bottom:6px">Preparar <b class="num">6</b></span><span style="color:#5F5A54">Nuevos <b class="num">6</b></span><span style="color:#5F5A54">Listos <b class="num">3</b></span></div><hr class="rule">{r}</div>
<div class="bar"><span class="btn">Validar retiro</span><span class="btn" style="background:#0D0D0E;color:#F4F1ED">Aceptar 335</span></div>{NAV}</div>"""

# ───────────────────────── B · Comanda ─────────────────────────
B_CSS = """
:root{--mark:#B33A4C;--paper:#F4F1ED;--ink:#0D0D0E;--wine:#741F2C}
.phone{background:#0D0D0E;color:#F4F1ED}
.top{display:flex;justify-content:space-between;align-items:center;padding:16px 18px 12px}
.av{width:34px;height:34px;border-radius:50%;background:#202023;display:grid;place-items:center;font-size:12px;font-weight:600}
.scroll{flex:1;overflow:hidden;padding:0 14px}
.k{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:600;color:#A8A29B}
.tk{background:var(--paper);color:var(--ink);position:relative;padding:18px 22px 30px;
  -webkit-mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/14px 100%;mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/14px 100%}
.perf{height:0;border:0;border-top:2px dashed #0D0D0E55;margin:12px -22px;position:relative}
.perf:before,.perf:after{content:"";position:absolute;top:-9px;width:16px;height:16px;border-radius:50%;background:#0D0D0E}
.perf:before{left:-8px}.perf:after{right:-8px}
.cap{display:flex;justify-content:center;gap:10px;font-size:11px;letter-spacing:.2em;text-transform:uppercase;font-weight:700;margin:8px 0;color:#0D0D0E}
.cap:before,.cap:after{content:"";flex:1;border-top:1.5px solid #0D0D0E;align-self:center}
.ln{display:flex;align-items:baseline;gap:8px;padding:7px 0;font-size:16.5px;font-weight:600;letter-spacing:-.01em}
.ln .no{font-size:12px;color:#0D0D0E80;width:20px}
.ln u{flex:1;border-bottom:2px dotted #0D0D0E55;text-decoration:none;transform:translateY(-3px)}
.ln small{display:block;font-weight:400;font-size:12.5px;color:#5F5A54;letter-spacing:0}
.ln .a{width:28px;height:28px;border-radius:50%;background:var(--wine);color:#F4F1ED;display:grid;place-items:center;font-size:19px;font-weight:500;flex:none;align-self:center;margin-left:4px}
.dock{margin:10px 14px 12px;background:#741F2C;color:#F4F1ED;border-radius:14px;padding:14px 18px;display:flex;justify-content:space-between;font-weight:600}
.stamp{position:absolute;right:16px;top:70px;transform:rotate(-9deg);border:3px solid #741F2C;color:#741F2C;border-radius:8px;padding:2px 12px;font-size:30px;font-weight:800;letter-spacing:.06em}
.hug{font-size:96px;line-height:.9;font-weight:700;letter-spacing:-.05em}
.qr{margin:10px auto}
.st{display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase}
.st span{opacity:.35}.st .on{opacity:1;color:#741F2C}
.q{background:var(--paper);color:var(--ink);border-radius:6px;margin-bottom:9px;display:grid;grid-template-columns:auto 1fr auto;position:relative;overflow:hidden}
.q .lv{grid-column:1/4;height:7px;background:#0D0D0E14;position:relative}
.q .lv s{position:absolute;inset:0 auto 0 0;background:#0D0D0E}
.q.late .lv s{background:var(--wine)}
.q .no{font-size:33px;font-weight:700;letter-spacing:-.04em;padding:8px 12px 8px 14px;border-right:2px dashed #0D0D0E44;display:flex;align-items:center}
.q .it{padding:9px 12px;font-size:14.5px;font-weight:600;line-height:1.3}
.q .it small{display:block;font-weight:500;font-size:12px;color:#5F5A54}
.q .t{padding:9px 14px;text-align:right;font-size:26px;font-weight:700;letter-spacing:-.03em;line-height:1}
.q.late .t{color:var(--wine)}
.q .t small{display:block;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;font-weight:700;color:#5F5A54;margin-top:3px}
.pill{display:flex;gap:8px;margin:6px 0 12px}
.pill b{flex:1;background:#18181A;border-radius:10px;padding:9px 12px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#A8A29B;font-weight:600}
.pill b em{display:block;font-style:normal;font-size:26px;color:#F4F1ED;letter-spacing:-.03em;margin-top:2px;font-weight:700}
.pill b.on{background:#741F2C;color:#F4D8DC}.pill b.on em{color:#fff}
.act{display:flex;gap:10px;padding:10px 14px 12px}
.act span{flex:1;text-align:center;border-radius:12px;padding:15px;font-weight:700;font-size:15px;background:#202023}
.act span.pri{background:#741F2C}
"""
def b_menu():
    items=[("Spritz","Aperitivo, espumante y soda.","5.000"),("Mojito","Ron, menta, limón y soda.","5.000"),("Negroni","Gin, vermut rosso y bitter.","5.500"),("Gin tonic","Gin y agua tónica.","5.000")]
    rows="".join(f'<div class="ln"><span class="no num">{i+1:02d}</span><div style="display:flex;align-items:baseline;gap:8px;flex:1">{n}<u></u></div><span class="num">{p}</span><span class="a">+</span></div><div style="margin:-6px 0 2px 28px;font-size:12.5px;color:#5F5A54;font-weight:400">{d}</div>' for i,(n,d,p) in enumerate(items))
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">MS</div></div><div class="scroll">
<div class="tk"><div style="display:flex;justify-content:space-between;align-items:flex-end"><div><div class="k" style="color:#5F5A54">Carta · Terraza y jardín</div><div style="font-size:42px;font-weight:700;letter-spacing:-.045em;line-height:1;margin-top:4px">Picnic<span style="color:#741F2C">.</span></div></div><div class="k" style="text-align:right;color:#1F6B45">● Abierto<br><span style="color:#5F5A54">hasta 2:00 a.m.</span></div></div>
<div class="perf"></div><div class="cap">Cocteles</div>{rows}<div class="perf"></div><div class="cap">Cervezas</div>
<div class="ln"><span class="no num">05</span><div style="display:flex;align-items:baseline;gap:8px;flex:1">Cerveza<u></u></div><span class="num">2.500</span><span class="a">+</span></div></div></div>
<div class="dock"><span>2 tragos</span><span class="num">Ver pedido · ₡10.000</span></div>{NAV}</div>"""
def b_ready():
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">MS</div></div><div class="scroll">
<div class="tk" style="padding-top:20px"><div class="stamp">LISTO</div>
<div class="k" style="color:#5F5A54">Pedido · Picnic</div><div class="hug num" style="margin-top:2px">#334</div>
<div style="font-size:19px;font-weight:600;letter-spacing:-.02em;margin-top:8px;line-height:1.2">Retiralo en la<br><b style="color:#741F2C">Barra principal</b></div>
<div class="perf"></div><div class="qr" data-seed="334" data-fg="#0D0D0E" data-bg="transparent" style="width:150px"></div>
<div style="text-align:center;font-weight:700;letter-spacing:.14em;font-size:15px" class="num">AB12 CD34 EF56</div>
<div class="perf"></div><div class="ln" style="padding:3px 0"><div style="display:flex;gap:8px;flex:1;font-size:14.5px">2 Spritz<u></u></div><span class="num" style="font-size:14.5px">10.000</span></div><div class="ln" style="padding:3px 0"><div style="display:flex;gap:8px;flex:1;font-size:14.5px">1 Mojito<u></u></div><span class="num" style="font-size:14.5px">5.000</span></div>
<div class="perf" style="margin-bottom:10px"></div><div class="st"><span>Recibido</span><span>Preparando</span><span class="on">● Listo</span><span>Entregado</span></div></div></div>{NAV}</div>"""
def b_queue():
    rows=[("334","2 Spritz · Mojito","Mesa 7","38",True,100),("335","Negroni","Barra","31",True,86),("336","3 Cerveza","Mesa 2","24",False,66),("337","Gin tonic · Limonada","VIP 1","16",False,44),("338","2 Mojito","Mesa 9","9",False,25)]
    r="".join(f'<div class="q {"late" if l else ""}"><div class="lv"><s style="right:{100-w}%"></s></div><div class="no num">{a}</div><div class="it">{b}<small>{c}</small></div><div class="t num">{d}<small>min</small></div></div>' for a,b,c,d,l,w in rows)
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">JM</div></div><div class="scroll">
<div class="pill"><b>Nuevos<em class="num">6</em></b><b class="on">Preparando<em class="num">6</em></b><b>Listos<em class="num">3</em></b></div>{r}</div>
<div class="act"><span>Validar retiro</span><span class="pri">Marcar listo · 334</span></div>{NAV}</div>"""

# ───────────────────────── B′ · Comanda refinada (elegida)
B2_CSS = '''
.phone{background:#0D0D0E;color:#F4F1ED}
.top{display:flex;justify-content:space-between;align-items:center;padding:16px 18px 12px}
.av{width:34px;height:34px;border-radius:50%;background:#202023;display:grid;place-items:center;font-size:12px;font-weight:600}
.scroll{flex:1;overflow:hidden;padding:0 18px}
.k{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:600;color:#A8A29B}
h1{font-size:56px;line-height:.95;letter-spacing:-.045em;font-weight:600}
h1 .p{color:#B33A4C}
.live{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:600;color:#8CD3AC}
.live i{width:7px;height:7px;border-radius:50%;background:#8CD3AC}
.cats{display:flex;gap:8px;margin:16px 0 4px}
.cats span{padding:9px 15px;border-radius:999px;border:1px solid #2C2B2D;font-size:14px;font-weight:600;color:#A8A29B}
.cats .on{background:#F4F1ED;color:#0D0D0E;border-color:#F4F1ED}
.cap{display:flex;align-items:center;gap:10px;font-size:11px;letter-spacing:.2em;text-transform:uppercase;font-weight:700;margin:20px 0 2px;color:#A8A29B}
.cap:after{content:"";flex:1;border-top:2px dashed #2C2B2D}
.ln{display:grid;grid-template-columns:1fr auto auto;gap:1px 10px;padding:12px 0;align-items:center;border-bottom:1px solid #202023}
.ln .n{display:flex;align-items:baseline;gap:8px;font-size:18px;font-weight:600;letter-spacing:-.015em}
.ln .n u{flex:1;border-bottom:2px dotted #4a4745;text-decoration:none;transform:translateY(-4px)}
.ln .pr{font-size:18px;font-weight:600}
.ln .d{grid-column:1/3;font-size:13.5px;color:#A8A29B}
.ln .a{grid-column:3;grid-row:1/3;width:36px;height:36px;border-radius:50%;border:1.5px solid #77716B;display:grid;place-items:center;font-size:21px}
.strip{margin:8px 14px 10px;background:#741F2C;color:#F4F1ED;border-radius:12px;padding:14px 18px;display:flex;justify-content:space-between;font-weight:600;position:relative}
.strip:before,.strip:after{content:"";position:absolute;top:50%;width:14px;height:14px;margin-top:-7px;border-radius:50%;background:#0D0D0E}
.strip:before{left:-7px}.strip:after{right:-7px}
.tick{background:#F4F1ED;color:#0D0D0E;position:relative;padding:22px 22px 34px;
  -webkit-mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/14px 100%;mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/14px 100%}
.perf{height:0;border:0;border-top:2px dashed #0D0D0E55;margin:14px -22px;position:relative}
.perf:before,.perf:after{content:"";position:absolute;top:-9px;width:16px;height:16px;border-radius:50%;background:#0D0D0E}
.perf:before{left:-8px}.perf:after{right:-8px}
.hug{font-size:104px;line-height:.9;font-weight:700;letter-spacing:-.055em}
.st{display:flex;justify-content:space-between;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.st span{opacity:.35}.st .on{opacity:1;color:#741F2C}
.lnp{display:flex;align-items:baseline;gap:8px;font-size:15px;font-weight:600;padding:3px 0}.lnp u{flex:1;border-bottom:2px dotted #0D0D0E55;text-decoration:none;transform:translateY(-3px)}
.pill{display:flex;gap:0;margin:2px 0 12px;border-bottom:1px solid #2C2B2D}
.pill b{flex:1;padding:6px 2px 10px;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#A8A29B;font-weight:600}
.pill b em{display:block;font-style:normal;font-size:30px;color:#F4F1ED;letter-spacing:-.04em;margin-top:2px;font-weight:600}
.pill b.on{box-shadow:inset 0 -3px 0 #B33A4C;color:#F4F1ED}
.q{background:#18181A;border-radius:10px;margin-bottom:8px;display:grid;grid-template-columns:8px auto 1fr auto;position:relative;overflow:hidden;min-height:74px}
.q .band{background:#4a4745}.q.l1 .band{background:#77716B}.q.l2 .band{background:#EBC77E}.q.l3 .band{background:#B33A4C}
.q .no{font-size:36px;font-weight:600;letter-spacing:-.05em;padding:0 12px 0 14px;display:flex;align-items:center;border-right:2px dashed #2C2B2D}
.q .it{padding:10px 12px;font-size:15px;font-weight:600;line-height:1.3;display:flex;flex-direction:column;justify-content:center}
.q .it small{font-weight:500;font-size:12.5px;color:#A8A29B}
.q .t{padding:8px 16px 8px 8px;text-align:right;font-size:40px;font-weight:600;letter-spacing:-.05em;line-height:1;display:flex;flex-direction:column;justify-content:center}
.q .t small{font-size:10.5px;letter-spacing:.14em;color:#A8A29B;font-weight:700;margin-top:2px}
.q.l3{background:#2A1619}.q.l3 .t{color:#FFA8B3}.q.l2 .t{color:#EBC77E}
.act{display:flex;gap:10px;padding:10px 14px 12px}
.act span{flex:1;text-align:center;border-radius:12px;padding:16px;font-weight:700;font-size:15px;background:#202023}
.act span.pri{background:#F4F1ED;color:#0D0D0E}
'''

def b2_menu():
    items=[("Spritz","Aperitivo, espumante y soda.","5.000"),("Mojito","Ron, menta, limón y soda.","5.000"),("Negroni","Gin, vermut rosso y bitter.","5.500"),("Gin tonic","Gin y agua tónica.","5.000")]
    rows="".join(f'<div class="ln"><div class="n">{n}<u></u></div><div class="pr num">{p}</div><div class="a">+</div><div class="d">{d}</div></div>' for n,d,p in items)
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">MS</div></div><div class="scroll">
<div class="live"><i></i>Abierto · hasta 2:00 a.m.</div><h1 style="margin-top:6px">Picnic<span class="p">.</span></h1><div class="k" style="margin-top:6px">Terraza y jardín</div>
<div class="cats"><span class="on">Cocteles</span><span>Cervezas</span><span>Sin alcohol</span></div>
<div class="cap">Cocteles</div>{rows}<div class="cap">Cervezas</div>
<div class="ln"><div class="n">Cerveza<u></u></div><div class="pr num">2.500</div><div class="a">+</div><div class="d">Botella individual.</div></div></div>
<div class="strip"><span>2 tragos</span><span class="num">Ver pedido · ₡10.000</span></div>{NAV}</div>"""
def b2_ready():
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">MS</div></div><div class="scroll">
<div class="tick" style="margin-top:4px"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div><div class="k" style="color:#5F5A54">Pedido · Picnic</div><div class="hug num" style="margin-top:4px">334<span style="color:#741F2C">.</span></div></div><div style="text-align:right;margin-top:8px"><div style="display:inline-flex;align-items:center;gap:7px;background:#741F2C;color:#F4F1ED;font-weight:700;font-size:13px;letter-spacing:.08em;text-transform:uppercase;padding:7px 12px;border-radius:999px"><i style="width:7px;height:7px;border-radius:50%;background:#F4F1ED"></i>Listo</div></div></div>
<div style="font-size:21px;font-weight:600;letter-spacing:-.025em;margin-top:10px;line-height:1.2">Retiralo en la <b style="color:#741F2C">Barra principal</b></div>
<div class="perf"></div><div class="qr" data-seed="334" data-fg="#0D0D0E" data-bg="transparent" style="width:158px;margin:4px auto"></div>
<div style="text-align:center;font-weight:700;letter-spacing:.14em;font-size:15px;margin-top:10px" class="num">AB12 CD34 EF56</div>
<div class="perf"></div><div class="lnp">2 Spritz<u></u><span class="num">10.000</span></div><div class="lnp">1 Mojito<u></u><span class="num">5.000</span></div><div class="lnp" style="font-size:17px;margin-top:4px;font-weight:700">Total<u></u><span class="num">₡15.000</span></div>
<div class="perf"></div><div class="st"><span>Recibido</span><span>Preparando</span><span class="on">● Listo</span><span>Entregado</span></div></div></div>{NAV}</div>"""
def b2_queue():
    rows=[("334","2 Spritz · Mojito","Mesa 7","38",3),("335","Negroni","Barra","31",3),("336","3 Cerveza","Mesa 2","24",2),("337","Gin tonic · Limonada","VIP 1","16",1),("338","2 Mojito","Mesa 9","9",1),("339","Spritz","Barra","4",0),("340","Margarita ×2","Mesa 4","2",0)]
    r="".join(f'<div class="q l{l}"><div class="band"></div><div class="no num">{a}</div><div class="it">{b}<small>{c}</small></div><div class="t num">{d}<small>MIN</small></div></div>' for a,b,c,d,l in rows)
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">JM</div></div><div class="scroll">
<div class="pill"><b>Nuevos<em class="num">6</em></b><b class="on">Preparar<em class="num">6</em></b><b>Listos<em class="num">3</em></b></div>{r}</div>
<div class="act"><span>Validar retiro</span><span class="pri">Listo · 334</span></div>{NAV}</div>"""

# ───────────────────────── C · Señal ─────────────────────────
C_CSS = """
:root{--mark:#B33A4C}
.phone{background:#0D0D0E;color:#F4F1ED}
.top{display:flex;justify-content:space-between;align-items:center;padding:16px 18px 12px}
.av{width:34px;height:34px;border-radius:8px;background:#F4F1ED;color:#0D0D0E;display:grid;place-items:center;font-size:12px;font-weight:800}
.scroll{flex:1;overflow:hidden}
.sign{background:#F4F1ED;color:#0D0D0E;padding:16px 18px 14px}
.sign small{font-size:11px;letter-spacing:.18em;text-transform:uppercase;font-weight:800;opacity:.6}
.sign h1{font-size:62px;line-height:.9;letter-spacing:-.055em;font-weight:800;text-transform:uppercase;margin-top:4px}
.tabs{display:flex}.tabs span{flex:1;padding:12px 4px;text-align:center;font-size:12px;letter-spacing:.12em;text-transform:uppercase;font-weight:800;background:#18181A;color:#A8A29B;border-right:2px solid #0D0D0E}
.tabs .on{background:#741F2C;color:#fff}
.cat{padding:14px 18px 6px;font-size:11px;letter-spacing:.2em;text-transform:uppercase;font-weight:800;color:#B33A4C}
.row{display:grid;grid-template-columns:1fr auto;gap:0 14px;padding:14px 18px;border-top:2px solid #18181A;align-items:center}
.row b{font-size:25px;font-weight:800;letter-spacing:-.035em;text-transform:uppercase;line-height:1}
.row span.d{grid-column:1;font-size:13px;color:#A8A29B;margin-top:5px}
.row .p{font-size:30px;font-weight:800;letter-spacing:-.04em;grid-row:1/3;grid-column:2}
.row .p small{font-size:14px;color:#A8A29B;font-weight:600;margin-right:2px}
.dock{background:#741F2C;display:flex;justify-content:space-between;align-items:center;padding:16px 18px;font-weight:800;font-size:17px;text-transform:uppercase;letter-spacing:-.01em}
.dock em{font-style:normal;background:#F4F1ED;color:#0D0D0E;padding:6px 10px}
.phone.red{background:#741F2C}
.phone.red .top .av{background:#0D0D0E;color:#F4F1ED}
.glow{padding:6px 18px 0}
.lbl{font-size:12px;letter-spacing:.2em;text-transform:uppercase;font-weight:800;color:#F4D8DC}
.huge{font-size:206px;line-height:.82;letter-spacing:-.08em;font-weight:800;color:#F4F1ED;margin:4px 0 0 -6px}
.say{font-size:56px;line-height:.9;font-weight:800;letter-spacing:-.05em;text-transform:uppercase;margin-top:12px}
.where{display:flex;align-items:center;gap:12px;background:#F4F1ED;color:#0D0D0E;padding:14px 16px;margin-top:20px;font-size:21px;font-weight:800;text-transform:uppercase;letter-spacing:-.025em}
.where svg{width:34px;height:34px;stroke:#741F2C;fill:none;stroke-width:3}
.qrbox{background:#F4F1ED;padding:12px;width:176px;margin-top:14px}
.board{display:flex}.board b{flex:1;padding:10px 12px 8px;background:#18181A;font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:800;color:#A8A29B;border-right:2px solid #0D0D0E}
.board b em{display:block;font-style:normal;font-size:44px;line-height:1;letter-spacing:-.05em;color:#F4F1ED;margin-top:2px}
.board b.on{background:#F4F1ED;color:#0D0D0E}.board b.on em{color:#0D0D0E}
.o{display:grid;grid-template-columns:96px 1fr auto;border-top:2px solid #0D0D0E;background:#18181A;position:relative;min-height:70px}
.o .no{font-size:38px;font-weight:800;letter-spacing:-.06em;display:flex;align-items:center;justify-content:center;background:#202023}
.o .it{padding:10px 12px;font-size:14px;font-weight:700;line-height:1.25;text-transform:uppercase;letter-spacing:-.01em}
.o .it small{display:block;font-size:11.5px;color:#A8A29B;letter-spacing:.06em;margin-top:2px}
.o .t{padding:8px 14px;font-size:42px;line-height:1;font-weight:800;letter-spacing:-.06em;display:flex;flex-direction:column;justify-content:center;text-align:right}
.o .t small{font-size:10px;letter-spacing:.16em;color:#A8A29B;font-weight:800}
.o.l3 .no{background:#741F2C}.o.l3 .t{color:#F4F1ED;background:#741F2C}.o.l3 .t small{color:#F4D8DC}
.o.l2 .no{background:#5a4b1f;color:#EBC77E}.o.l2 .t{color:#EBC77E}
.act{display:flex}
.act span{flex:1;text-align:center;padding:18px;font-weight:800;font-size:16px;text-transform:uppercase;letter-spacing:-.01em;background:#202023}
.act span.pri{background:#F4F1ED;color:#0D0D0E}
"""
def c_menu():
    items=[("Spritz","Aperitivo, espumante y soda.","5.000"),("Mojito","Ron, menta, limón y soda.","5.000"),("Negroni","Gin, vermut rosso y bitter.","5.500"),("Gin tonic","Gin y agua tónica.","5.000")]
    rows="".join(f'<div class="row"><b>{n}</b><span class="d">{d}</span><div class="p num"><small>₡</small>{p}</div></div>' for n,d,p in items)
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">MS</div></div><div class="scroll">
<div class="sign"><small>Terraza y jardín · Abierto ahora</small><h1>Picnic<span style="color:#741F2C">.</span></h1></div>
<div class="tabs"><span class="on">Cocteles</span><span>Cervezas</span><span>Sin alcohol</span></div>
<div class="cat">Cocteles</div>{rows}<div class="cat" style="padding-top:18px">Cervezas</div><div class="row"><b>Cerveza</b><span class="d">Botella individual.</span><div class="p num"><small>₡</small>2.500</div></div></div>
<div class="dock"><span>2 tragos</span><em class="num">Ver pedido ₡10.000</em></div>{NAV}</div>"""
def c_ready():
    return f"""<div class="phone red"><div class="top">{HEADER()}<div class="av">MS</div></div><div class="scroll"><div class="glow">
<div class="lbl">Pedido · Picnic</div><div class="huge num">334</div><div class="say">Listo para retirar</div>
<div class="where"><svg viewBox="0 0 24 24"><path d="M4 12h16M14 6l6 6-6 6"/></svg>Barra principal</div>
<div class="qrbox"><div class="qr" data-seed="334" data-fg="#0D0D0E" data-bg="transparent"></div></div>
<div class="lbl num" style="margin-top:10px;font-size:15px;letter-spacing:.12em;color:#F4F1ED">AB12 CD34 EF56</div></div></div>{NAV}</div>"""
def c_queue():
    rows=[("334","2 Spritz · Mojito","Mesa 7","38",3),("335","Negroni","Barra","31",3),("336","3 Cerveza","Mesa 2","24",2),("337","Gin tonic · Limonada","VIP 1","16",1),("338","2 Mojito","Mesa 9","9",1),("339","Spritz","Barra","4",1)]
    r="".join(f'<div class="o l{l}"><div class="no num">{a}</div><div class="it">{b}<small>{c}</small></div><div class="t num">{d}<small>MIN</small></div></div>' for a,b,c,d,l in rows)
    return f"""<div class="phone"><div class="top">{HEADER()}<div class="av">JM</div></div><div class="scroll">
<div class="board"><b>Nuevos<em class="num">6</em></b><b class="on">Preparar<em class="num">6</em></b><b>Listos<em class="num">3</em></b></div>{r}</div>
<div class="act"><span>Validar retiro</span><span class="pri">Listo · 334</span></div>{NAV}</div>"""

dirs=[("a-carta",A_CSS,[a_menu,a_ready,a_queue],"A · Carta (papel, filete, hueco entre línea y precio)"),("b-comanda",B_CSS,[b_menu,b_ready,b_queue],"B · Comanda (la tira de papel de la barra)"),("c-senal",C_CSS,[c_menu,c_ready,c_queue],"C · Señal (señalética nocturna de bloques planos)"),("d-comanda-refinada","@@B2@@",[b2_menu,b2_ready,b2_queue],"ELEGIDA · B refinada: noche en negro, papel solo donde se escanea")]
for name,css,frames,_ in dirs:
    css = B2_CSS if css=="@@B2@@" else css
    open(os.path.join(HERE,f"{name}.html"),"w").write(page(css,"".join(f() for f in frames)))

chromium=os.environ.get("PLAYWRIGHT_CHROMIUM","/opt/pw-browsers/chromium")
shots=[]
for name,_,_,label in dirs:
    out=os.path.join(HERE,f"_{name}.png")
    subprocess.run([chromium,"--headless","--no-sandbox","--disable-gpu","--hide-scrollbars","--force-device-scale-factor=1","--window-size=1296,900",f"--screenshot={out}",f"file://{os.path.join(HERE,name+'.html')}"],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    shots.append((label,Image.open(out).convert("RGB")))
W=max(i.width for _,i in shots); H=sum(i.height for _,i in shots)+60*len(shots)
board=Image.new("RGB",(W,H),(20,20,22)); d=ImageDraw.Draw(board)
try: f=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",26)
except OSError: f=ImageFont.load_default()
y=0
for label,img in shots:
    d.text((28,y+16),label,fill=(240,236,230),font=f); y+=60
    board.paste(img,(0,y)); y+=img.height
board.save(os.path.join(HERE,"direcciones.png")); print("direcciones.png",board.size)
for name,_,_,_ in dirs: os.remove(os.path.join(HERE,f"_{name}.png"))
