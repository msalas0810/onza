(function(){
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const ico=window.ICO,crc=window.CRC;

/* ── modo «solo pantalla» para capturar a tamaño real: #/screen/<dir>/<menu|ticket|barra>?theme=dark ── */
const m=location.hash.match(/^#\/screen\/(\w+)\/(\w+)(?:\?theme=(\w+))?/);
if(m){document.body.classList.add('solo');$('#book').hidden=true;const s=$('#solo');s.hidden=false;
 s.innerHTML=`<div class="dir" data-dir="${m[1]}" data-theme="${m[3]||'dark'}"><div class="screen" data-render="${m[2]}"></div></div>`;renderScreen($('.screen',s));return}

/* ── enrutador por hash: #/pagina[/ancla] ── */
const pages=$$('.page');let catBuilt=false;
function route(){const [,pg='resumen',anchor]=(location.hash.match(/^#\/([\w-]+)(?:\/([\w-]+))?/)||[]);
 const id='p-'+(pages.some(p=>p.id==='p-'+pg)?pg:'resumen');
 pages.forEach(p=>p.hidden=p.id!==id);
 $$('.bk-nav a').forEach(a=>a.setAttribute('aria-current',a.getAttribute('href').startsWith('#/'+id.slice(2))?'page':'false'));
 document.title='Onza · '+$('#'+id).dataset.title+' · Brandbook';
 if(id==='p-direcciones')buildCompare();
 if(id==='p-catalogo'&&!catBuilt){buildCatalog($('#cat'));catBuilt=true}
 if(id==='p-libro')buildBook();
 if(anchor){const t=document.getElementById(anchor);if(t)requestAnimationFrame(()=>t.scrollIntoView({block:'start'}))}else window.scrollTo(0,0)}
window.addEventListener('hashchange',route);

/* ── tema del libro ── */
const book=$('#book'),tb=$('#themeBtn');
tb.addEventListener('click',()=>{const l=book.dataset.theme==='dark';book.dataset.theme=l?'light':'dark';tb.querySelector('b').textContent=l?'claro':'oscuro';tb.setAttribute('aria-pressed',l);$$('[data-follow]').forEach(e=>e.dataset.theme=book.dataset.theme);if($('#p-libro:not([hidden])'))buildBook()});

/* ── comparación: las mismas tres pantallas ── */
let cmpTheme='dark',cmpBuilt=false;
function buildCompare(){
 const dirs=[['imprenta','A · Imprenta'],['consola','B · Consola'],['vaso','C · Vaso']];
 const mk=(scr,dir,kind)=>`<figure class="frame ${kind}"><figcaption>${dir[1]}</figcaption><div class="viewport"><div class="dir" data-dir="${dir[0]}" data-theme="${cmpTheme}"><div class="screen" data-render="${scr}"></div></div></div></figure>`;
 $$('[data-cmp]').forEach(r=>{const k=r.dataset.cmp;const scr=k==='menutab'?'menu':k;const kind=k==='barra'?'tabh':k==='menutab'?'tabv':'phone';r.innerHTML=dirs.map(d=>mk(scr,d,kind)).join('');$$('.screen',r).forEach(renderScreen)});
 /* los botones de las maquetas son ilustrativos */
 $$('.frame a[href="#"]').forEach(a=>a.addEventListener('click',e=>e.preventDefault()));
 $$('.frame .ui-chip').forEach(c=>c.addEventListener('click',()=>{$$('.ui-chip',c.parentNode).forEach(x=>x.setAttribute('aria-pressed',x===c))}))}
$$('[data-cmp-theme]').forEach(b=>b.addEventListener('click',()=>{cmpTheme=b.dataset.cmpTheme;$$('[data-cmp-theme]').forEach(x=>x.setAttribute('aria-pressed',x===b));$$('.frame .dir').forEach(d=>d.dataset.theme=cmpTheme)}));

/* ── catálogo: dirección y tema ── */
$$('[data-cat-dir]').forEach(b=>b.addEventListener('click',()=>{$('#cat').dataset.dir=b.dataset.catDir;$$('[data-cat-dir]').forEach(x=>x.setAttribute('aria-pressed',x===b))}));
$$('[data-cat-theme]').forEach(b=>b.addEventListener('click',()=>{$('#cat').dataset.theme=b.dataset.catTheme;$$('[data-cat-theme]').forEach(x=>x.setAttribute('aria-pressed',x===b))}));

/* ── brandbook: color vivo, contraste, medidor, iconos, servir ── */
const PAL={dark:[['Noche','bg','#130B0D'],['Barra','surface','#1E1215'],['Vaso','raised','#2A1A1E'],['Marfil','text','#F6EFE9'],['Humo','muted','#B7A8A4'],['Línea fuerte','line-strong','#8F6F76'],['Vino','brand','#741F2C'],['Vino claro','brand-text','#E8A5AF'],['Líquido','liquid','#B33A4C'],['Ámbar','warm','#EBC77E'],['Rebose','late','#FF8A99'],['Menta','ok','#8CD3AC']],
 light:[['Marfil','bg','#F6EEE8'],['Barra','surface','#EEE2DB'],['Vaso','raised','#FBF6F2'],['Tinta','text','#1A0D10'],['Humo','muted','#6A5559'],['Línea fuerte','line-strong','#8C6E74'],['Vino','brand','#741F2C'],['Vino texto','brand-text','#741F2C'],['Líquido','liquid','#741F2C'],['Ámbar','warm','#7A5300'],['Rebose','late','#A3283A'],['Menta','ok','#1F6B45']]};
function lum(h){h=h.replace('#','');const [r,g,b]=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
function buildBook(){const th=book.dataset.theme,P=PAL[th],get=k=>P.find(x=>x[1]===k)[2];const bg=get('bg');
 $('#swatches').innerHTML=P.map(([n,k,h])=>`<div class="sw"><div class="chip" style="background:${h};${k==='bg'?'box-shadow:inset 0 0 0 1px var(--line-strong)':''}"></div><b>${n}</b><code>--onza-${k}</code><span class="num">${h}</span><span class="r num">${k==='bg'?'—':ratio(h,bg).toFixed(2)+':1'}</span></div>`).join('');
 const pairs=[['text','bg',4.5],['text','surface',4.5],['text','raised',4.5],['muted','bg',4.5],['muted','surface',4.5],['brand-text','bg',4.5],['brand-text','surface',4.5],['late','bg',4.5],['late','surface',4.5],['warm','bg',4.5],['ok','bg',4.5],['line-strong','bg',3],['line-strong','raised',3],['liquid','bg',3],['liquid','surface',3]];
 $('#contrastTbl').innerHTML=`<thead><tr><th>Par (${th})</th><th>Razón</th><th>Mínimo</th><th>Resultado</th></tr></thead><tbody>${pairs.map(([a,b,mn])=>{const r=ratio(get(a),get(b));return `<tr><td><code>${a}</code> sobre <code>${b}</code></td><td class="num">${r.toFixed(2)}:1</td><td class="num">${mn}:1</td><td>${r>=mn?'<span class="ui-badge" data-tone="ok">Pasa</span>':'<span class="ui-badge" data-tone="late">Falla</span>'}</td></tr>`}).join('')}<tr><td><code>on-brand</code> sobre <code>brand</code></td><td class="num">${ratio('#F6EFE9','#741F2C').toFixed(2)}:1</td><td class="num">4.5:1</td><td><span class="ui-badge" data-tone="ok">Pasa</span></td></tr></tbody>`;
 const ig=$('#iconGrid');if(ig&&!ig.children.length)ig.innerHTML=['compass','receipt','users','game','user','plus','minus','search','bell','check','x','more','clock','scan','back','alert','info','trash','sliders','bag','box'].map(n=>`<div class="ic">${ico(n)}<span>${n}</span></div>`).join('');
 meterLab()}
function meterLab(){const mn=$('#mlMin'),sl=$('#mlSla');if(!mn||mn.dataset.w)return;mn.dataset.w=1;
 const fill=e=>e.style.setProperty('--pct',((e.value-e.min)/(e.max-e.min)*100)+'%');
 const draw=()=>{const age=+mn.value,sla=+sl.value;fill(mn);fill(sl);$('#mlMinOut').textContent=ONZA.mmss(age);$('#mlSlaOut').textContent=sla+' min';
  const band=ONZA.band(age,sla),lvl=ONZA.level(age,sla);const tone={calm:'En calma',warm:'Tibia',late:'Atrasada'}[band];
  $('#mlOut').innerHTML=`<div class="ocards one">${ocardHTML({c:'#74559D',age:band,min:ONZA.mmss(age),lvl,meta:'Entró 11:36 a. m. · Mesa 7',state:'prep',lab:tone,it:[[2,'Mojito','sin azúcar en uno'],[1,'Gin tonic']],sla})}</div>`}
 mn.addEventListener('input',draw);sl.addEventListener('input',draw);draw();
 $('#mlPour').addEventListener('click',()=>{mn.value=0;draw();let t=0;const iv=setInterval(()=>{t+=.5;mn.value=Math.min(t,10);draw();if(t>=10)clearInterval(iv)},120)});
 /* servir pedido */
 const steps=[['Recibido',20,'mute'],['Preparando',50,'warm'],['Listo',78,'ok'],['Entregado',100,'ok']];let k=0;const g=$('#pourGlass'),l=$('#pourLbl');
 $('#pourNext').addEventListener('click',()=>{k=(k+1)%steps.length;const [n,v,t]=steps[k];g.style.setProperty('--lvl',v);g.dataset.tone=t==='ok'?'ok':t==='warm'?'warm':'brand';l.textContent=n;l.dataset.tone=t})}

route();
})();
