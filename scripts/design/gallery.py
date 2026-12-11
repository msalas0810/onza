#!/usr/bin/env python3
"""Galería antes/después: `docs/diseno/galeria/index.html`, estática y legible en móvil y escritorio.

Uso: python3 scripts/design/gallery.py <carpeta-png-antes> <carpeta-png-despues> [--out docs/diseno/galeria]

Convierte los PNG de `capture.mjs` a WebP (900 px de ancho máximo) en `antes/` y `despues/`, empareja cada escena por
(id, dispositivo, tema) —el número de orden se ignora— y escribe un solo HTML sin dependencias. Las escenas que existen en un
solo lado se muestran igual, con «sin captura» en el otro.
"""
import argparse
import html
import json
import os
import re
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("antes")
parser.add_argument("despues")
parser.add_argument("--out", default="docs/diseno/galeria")
parser.add_argument("--width", type=int, default=900)
parser.add_argument("--quality", type=int, default=74)
args = parser.parse_args()

NAME = re.compile(r"^(\d+)-(.+)__(m390|m320|ipad|ipadL|desk)-(dark|light)\.png$")
GROUPS = [
    ("acceso", "Acceso", ["acceso", "registro", "onboarding", "equipo-acceso", "panel-acceso", "no-existe"]),
    ("cliente", "Cliente", ["explorar", "local", "producto", "carrito", "checkout", "picnic", "pedido", "retiro", "cuenta"]),
    ("social", "Social", ["actividad", "amigos", "juego", "avatar", "tienda", "ranking", "bares", "historias"]),
    ("barra", "Barra", ["equipo-locales", "cola"]),
    ("admin", "Administración del local", ["admin", "panel-"]),
    ("mega", "Mega Admin", ["mega"]),
]
DEVICES = {"m390": "iPhone 390", "m320": "Móvil 320", "ipad": "iPad vertical", "ipadL": "iPad horizontal", "desk": "Escritorio"}


def scan(folder):
    found = {}
    for name in sorted(os.listdir(folder)):
        m = NAME.match(name)
        if m:
            found[(m.group(2), m.group(3), m.group(4))] = os.path.join(folder, name)
    return found


def convert(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    image = Image.open(src).convert("RGB")
    if image.width > args.width:
        image = image.resize((args.width, max(1, int(image.height * args.width / image.width))), Image.LANCZOS)
    image.save(dst, "WEBP", quality=args.quality, method=6)
    return image.size


def group_of(scene):
    for key, _, prefixes in GROUPS:
        if any(scene == p or scene.startswith(p) for p in prefixes):
            return key
    return "cliente"


before, after = scan(args.antes), scan(args.despues)
keys = set(before) | set(after)
order = {}
for source in (before, after):
    for k, path in source.items():
        order.setdefault(k[0], int(os.path.basename(path).split("-")[0]))

scenes = []
for scene, device, theme in sorted(keys, key=lambda k: (order[k[0]], k[1], k[2])):
    k = (scene, device, theme)
    entry = {"id": scene, "device": device, "theme": theme, "group": group_of(scene)}
    for side, source in (("antes", before), ("despues", after)):
        if k in source:
            rel = f"{side}/{scene}__{device}-{theme}.webp"
            w, h = convert(source[k], os.path.join(args.out, rel))
            entry[side] = {"src": rel, "w": w, "h": h}
    scenes.append(entry)

data = json.dumps(scenes, ensure_ascii=False)
groups = json.dumps([[k, label] for k, label, _ in GROUPS], ensure_ascii=False)
devices = json.dumps(DEVICES, ensure_ascii=False)

PAGE = """<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Onza · antes y después</title>
<style>
:root{color-scheme:dark light;--bg:#0D0D0E;--surface:#1E1E21;--text:#F4F1ED;--muted:#A8A29B;--line:#2C2C2F;--dot:#B33A4C;--paper:#F4F1ED;--ink:#0D0D0E}
@media(prefers-color-scheme:light){:root{--bg:#F4F1ED;--surface:#EAE6E0;--text:#0D0D0E;--muted:#5F5A54;--line:#DCD6CE;--dot:#741F2C}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:400 16px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;font-feature-settings:"cv11"}
header,main{max-width:1280px;margin:0 auto;padding:24px 16px}
h1{margin:0;font-size:clamp(2.25rem,9vw,3.5rem);line-height:.95;letter-spacing:-.045em;font-weight:600}
h1::after{content:".";color:var(--dot)}
.lede{margin:12px 0 0;max-width:46rem;color:var(--muted)}
.bar{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:8px 16px;padding:12px 16px;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);border-bottom:2px dashed var(--line)}
.bar fieldset{display:flex;flex-wrap:wrap;gap:4px;margin:0;padding:0;border:0}
.bar legend{float:left;margin-right:8px;padding:0;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);line-height:44px}
.bar label{display:inline-flex}
.bar input{position:absolute;opacity:0;pointer-events:none}
.bar span{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:999px;border:1.5px solid var(--line);font-weight:600;font-size:14px;cursor:pointer}
.bar input:checked+span{background:var(--text);color:var(--bg);border-color:var(--text)}
.bar input:focus-visible+span{outline:3px solid var(--dot);outline-offset:2px}
section.group{margin:32px 0 8px}
h2{margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.scene{margin:24px 0 40px}
.scene h3{margin:0 0 8px;font-size:1.125rem;letter-spacing:-.02em}
.scene h3 small{color:var(--muted);font-weight:500;font-size:.8125rem;letter-spacing:0}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}
figure{margin:0;display:grid;gap:6px}
figcaption{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
figure.after figcaption::before{content:"";display:inline-block;width:8px;height:8px;margin-right:6px;border-radius:50%;background:var(--dot)}
img{display:block;width:100%;height:auto;border-radius:10px;border:1px solid var(--line);background:var(--surface)}
.none{display:grid;place-items:center;min-height:160px;border:2px dashed var(--line);border-radius:10px;color:var(--muted);font-size:14px}
.pair[data-wide="1"]{grid-template-columns:1fr}
@media(max-width:640px){.pair{grid-template-columns:1fr}}
.empty{color:var(--muted)}
</style></head><body>
<header>
<h1>Onza, antes y después</h1>
<p class="lede">Las mismas pantallas, la misma noche sembrada, por rol y dispositivo. A la izquierda cómo estaba; a la derecha la dirección «Comanda». Elegí dispositivo y tema arriba.</p>
</header>
<nav class="bar" aria-label="Filtros">
<fieldset><legend>Dispositivo</legend><span id="devices" style="display:contents"></span></fieldset>
<fieldset><legend>Tema</legend>
<label><input type="radio" name="theme" value="dark" checked><span>Oscuro</span></label>
<label><input type="radio" name="theme" value="light"><span>Claro</span></label></fieldset>
</nav>
<main id="out"><p class="empty">Cargando…</p></main>
<script>
const SCENES=__DATA__,GROUPS=__GROUPS__,DEVICES=__DEVICES__;
const state={device:new URLSearchParams(location.search).get("d")||"m390",theme:new URLSearchParams(location.search).get("t")||"dark"};
const present=[...new Set(SCENES.map(s=>s.device))].filter(d=>DEVICES[d]);
document.getElementById("devices").innerHTML=present.map(d=>`<label><input type="radio" name="device" value="${d}" ${d===state.device?"checked":""}><span>${DEVICES[d]}</span></label>`).join("");
document.querySelector(`input[name=theme][value=${state.theme}]`)?.click();
const esc=s=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fig=(side,label,s)=>s?`<figure class="${side}"><figcaption>${label}</figcaption><img loading="lazy" decoding="async" src="${s.src}" width="${s.w}" height="${s.h}" alt="${label}"></figure>`:`<figure class="${side}"><figcaption>${label}</figcaption><div class="none">sin captura</div></figure>`;
function render(){
  const list=SCENES.filter(s=>s.device===state.device&&s.theme===state.theme);
  const wide=["desk","ipadL"].includes(state.device)?1:0;
  const out=GROUPS.map(([key,label])=>{
    const items=list.filter(s=>s.group===key);
    if(!items.length)return"";
    return `<section class="group"><h2>${esc(label)}</h2>`+items.map(s=>`<article class="scene"><h3>${esc(s.id.replace(/-/g," "))} <small>${esc(DEVICES[s.device])} · ${s.theme==="dark"?"oscuro":"claro"}</small></h3><div class="pair" data-wide="${wide}">${fig("before","Antes",s.antes)}${fig("after","Después",s.despues)}</div></article>`).join("")+`</section>`;
  }).join("");
  document.getElementById("out").innerHTML=out||'<p class="empty">No hay capturas para esta combinación.</p>';
  const q=new URLSearchParams({d:state.device,t:state.theme});history.replaceState(null,"","?"+q);
}
document.querySelector(".bar").addEventListener("change",e=>{if(e.target.name==="device")state.device=e.target.value;if(e.target.name==="theme")state.theme=e.target.value;render()});
render();
</script></body></html>
"""

os.makedirs(args.out, exist_ok=True)
with open(os.path.join(args.out, "index.html"), "w", encoding="utf-8") as f:
    f.write(PAGE.replace("__DATA__", data).replace("__GROUPS__", groups).replace("__DEVICES__", devices))
size = sum(os.path.getsize(os.path.join(root, n)) for root, _, names in os.walk(args.out) for n in names)
print(f"{len(scenes)} escenas · {size / 1e6:.1f} MB en {args.out}")
