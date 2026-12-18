/* Render de las tres pantallas de comparación a partir de los MISMOS datos. */
(function(){
const P={
plus:'M12 5v14M5 12h14',minus:'M5 12h14',search:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
bell:'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0',check:'M5 12.5l4.5 4.5L19 7.5',
x:'M6 6l12 12M18 6L6 18',more:'M5 12h.01M12 12h.01M19 12h.01',clock:'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
scan:'M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10',
compass:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',receipt:'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6',
users:'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM17 3.3a3.5 3.5 0 0 1 0 6.4M21 19v-1a4 4 0 0 0-3-3.9',
game:'M6 12h4M8 10v4M15 13h.01M18 11h.01M17.3 5H6.7a4 4 0 0 0-4 3.5L2 17a2.5 2.5 0 0 0 4.3 1.7L8 17h8l1.7 1.7A2.5 2.5 0 0 0 22 17l-.7-8.5a4 4 0 0 0-4-3.5z',
user:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',back:'M15 18l-6-6 6-6',
alert:'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
info:'M12 16v-4M12 8h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',trash:'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14',sliders:'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
bag:'M6 7h12l1 13H5zM9 7a3 3 0 0 1 6 0',chev:'M9 6l6 6-6 6',box:'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8'};
const ico=(n,cls='')=>`<svg class="ui-ico ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
window.ICO=ico;
const ONZA=window.ONZA={
 /* nivel 0–100: el objetivo (sla) está al 70 %; pasado el objetivo sube hasta el borde en 4 min */
 level(age,sla){return age<=sla?Math.round(age/sla*70):Math.round(70+Math.min(30,(age-sla)/4*30))},
 band(age,sla){return age>sla?'late':age>=sla/2?'warm':'calm'},
 mmss(age){const t=Math.max(0,Math.round(age*60));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}};
const crc=n=>'₡'+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'\u202F');
window.CRC=crc;
const MENU=[
 {sec:'Cocteles',items:[
  {n:'Margarita',d:'Tequila, limón, sal de la casa',p:4500,l:92,t:'brand'},
  {n:'Gin tonic',d:'Gin, tónica, pepino y limón',p:5000,l:92,t:'brand'},
  {n:'Mojito',d:'Ron, menta, limón y soda',p:5000,l:92,t:'brand'},
  {n:'Spritz de maracuyá',d:'Aperitivo, espumante, maracuyá y soda',p:5500,l:92,t:'brand',out:true}]},
 {sec:'Cervezas',items:[
  {n:'Imperial',d:'Botella 350 ml, bien fría',p:2500,l:92,t:'warm'},
  {n:'Pilsen',d:'Botella 350 ml',p:2500,l:92,t:'warm'}]},
 {sec:'Sin alcohol',items:[
  {n:'Limonada de hierbabuena',d:'Limón, menta, hielo',p:2800,l:92,t:'clear'}]}];
const ORDERS=[
 {c:'#74559D',age:'warm',min:'05:12',lvl:46,meta:'Entró 11:36 a. m. · Mesa 7',state:'new',lab:'Para aceptar',it:[[2,'Mojito','sin azúcar en uno'],[1,'Gin tonic']]},
 {c:'#08C2D6',age:'late',min:'11:48',lvl:100,meta:'Entró 11:29 a. m. · Retiro en barra',state:'prep',lab:'Preparando',it:[[3,'Spritz de maracuyá'],[1,'Limonada de hierbabuena','alergia: nueces']]},
 {c:'#3F1B8A',age:'calm',min:'01:05',lvl:10,meta:'Entró 11:41 a. m. · Mesa 12',state:'new',lab:'Para aceptar',it:[[1,'Margarita'],[2,'Imperial']]},
 {c:'#812AAD',age:'calm',min:'00:00',lvl:70,meta:'Listo 11:40 a. m. · Retiro en barra',state:'ready',lab:'Listo',it:[[2,'Pilsen']]}];
const THUMB=(x)=>`<span class="glass" style="--lvl:${x.l}" data-tone="${x.t}"><i></i></span>`;
function qr(){let s=7,r=()=>(s=(s*16807)%2147483647)/2147483647,N=25,cells='';
 const fin=(x,y)=>x<7&&y<7||x>N-8&&y<7||x<7&&y>N-8;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){let on;
  if(fin(x,y)){const a=x<7?x:x-(N-7),b=y<7?y:y-(N-7);on=a==0||a==6||b==0||b==6||(a>=2&&a<=4&&b>=2&&b<=4)}
  else on=r()>.52;
  if(on)cells+=`M${x} ${y}h1v1h-1z`}
 return `<svg viewBox="-1 -1 27 27" role="img" aria-label="QR de ejemplo, no válido"><path d="${cells}" fill="#0D0D0E"/></svg>`}
function top(right){return `<header class="sc-top"><span class="sc-logo"><span class="shot">${window.LOGO_SHOT}</span>${window.LOGO_WORD}</span>${right||''}</header>`}
function nav(cur){const t=[['compass','Explorar'],['receipt','Pedidos'],['users','Amigos'],['game','Juego'],['user','Cuenta']];
 return `<nav class="sc-nav" aria-label="Principal">${t.map(([i,l])=>`<a href="#" ${l===cur?'aria-current="page"':''}>${ico(i)}${l}</a>`).join('')}</nav>`}
function menu(){
 return `${top(`<button class="ui-btn icon" data-variant="quiet" data-size="sm" aria-label="Estoy acá">${ico('compass')}</button>`)}
 <div class="sc-body">
  <div><p class="eyebrow">La Ronda · Terraza y jardín</p><h1 class="sc-title">Menú<span class="dot">.</span></h1></div>
  <p class="sc-sub"><span class="ui-badge" data-tone="ok">Abierto</span><span>Retiro: barra principal</span></p>
  <div class="ui-search"><span class="sr">Buscar en el menú</span>${ico('search')}<input class="ui-input" placeholder="Buscar en el menú" aria-label="Buscar en el menú"></div>
  <div class="chips"><button class="ui-chip" aria-pressed="true">Todo</button><button class="ui-chip" aria-pressed="false">Cocteles</button><button class="ui-chip" aria-pressed="false">Cervezas</button><button class="ui-chip" aria-pressed="false">Sin alcohol</button></div>
  <div class="menu-cols">${MENU.map((s,si)=>`<section class="menu-sec"><h2 class="eyebrow">${s.sec}</h2><ul class="menu-list">${s.items.map((x,i)=>`<li class="menu-row" data-out="${!!x.out}">
    <span class="mr-thumb">${THUMB(x)}${String(MENU.slice(0,si).reduce((a,x)=>a+x.items.length,0)+i+1).padStart(2,'0')}</span>
    <div class="mr-main"><h3>${x.n}</h3></div><p class="mr-desc">${x.d}</p>
    <div class="mr-side"><span class="mr-price num">${crc(x.p)}</span>${x.out?'<span class="mr-out">Agotado</span>':`<button class="ui-btn add" aria-label="Agregar ${x.n}">${ico('plus')}</button>`}</div></li>`).join('')}</ul></section>`).join('')}</div>
 </div>
 <div class="sc-dock"><div class="dk-total"><b class="num">${crc(12500)}</b><span>3 productos</span></div><button class="ui-btn" data-variant="brand" data-size="lg">Ver pedido</button></div>
 ${nav('Explorar')}`}
function ticket(){
 return `${top(`<button class="ui-btn icon" data-variant="quiet" data-size="sm" aria-label="Más">${ico('more')}</button>`)}
 <div class="sc-body"><div class="tk-head"><p class="eyebrow">La Ronda · Pedido</p><h1 class="tk-code">#812AAD<span class="dot">.</span></h1></div>
 <div class="tk-cols">
  <section class="tk-state" aria-label="Estado del pedido"><p class="eyebrow">Estado</p><h2>Listo: pasá por la barra</h2><p>Mostrá el QR o decile el código al equipo cuando llegués.</p>
   <ol class="tk-steps">${['Recibido','Preparando','Listo','Entregado'].map((s,i)=>`<li ${i<3?'data-done':''}>${s}</li>`).join('')}</ol>
   <div class="tk-glass"><span class="glass" data-big data-tone="ok" style="--lvl:78"><i></i></span><ol>${['Recibido','Preparando','Listo','Entregado'].map((s,i)=>`<li ${i<3?'data-done':''}>${s}</li>`).join('')}</ol></div>
   <button class="ui-btn" data-variant="secondary">Cambiar punto de entrega</button></section>
  <div class="paper-wrap"><section class="paper" aria-label="Tu ticket"><p class="eyebrow">Ticket de retiro</p><div class="qr">${qr()}</div>
   <div class="code4" aria-label="Código 4 8 2 7"><span>4</span><span>8</span><span>2</span><span>7</span></div>
   <div class="lines"><div class="ln"><b>2× Mojito</b><span>${crc(10000)}</span></div><div class="ln"><b>1× Gin tonic</b><span>${crc(5000)}</span></div><div class="ln total"><b>Total</b><span>${crc(15000)}</span></div></div>
   <small>QR de ejemplo para la maqueta, no es válido. Identifica la entrega; no contiene datos personales ni autoriza pagos.</small></section></div>
 </div></div>${nav('Pedidos')}`}
function card(o){
 const on=Math.min(10,Math.round(o.lvl/7));const sla=o.sla||8;
 const act=o.state==='new'?`<button class="ui-btn" data-variant="secondary" data-act="reject" data-id="${o.id||''}">Rechazar</button><button class="ui-btn" data-variant="primary" data-act="accept" data-id="${o.id||''}">Aceptar</button>`:o.state==='prep'?`<button class="ui-btn" data-variant="brand" data-act="ready" data-id="${o.id||''}">Marcar listo</button>`:o.state==='ready'?`<button class="ui-btn" data-variant="primary" data-act="deliver" data-id="${o.id||''}">Entregar</button>`:'';
 return `<article class="ocard" data-age="${o.age}" data-state="${o.state}" data-id="${o.id||''}" style="--lvl:${o.lvl}">
  <div class="oc-gauge" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${o.lvl}" aria-label="Lleva ${o.min} de ${sla} minutos"><span class="glass" style="--lvl:${o.lvl}"><i></i></span><span class="target"></span>${Array.from({length:10},(_,i)=>`<i class="${i<on?'on':''}"></i>`).join('')}</div>
  <div class="oc-head"><div><span class="oc-code">${o.c}</span><p class="oc-meta">${o.meta}</p>${o.age==='late'&&o.state!=='ready'?'<span class="oc-stamp">Atrasada</span>':''}${o.state==='cancelled'?'<span class="ui-badge" data-tone="late">Cancelada</span>':''}</div>
  <div class="oc-time"><b>${o.min}</b><small>${o.lab}</small></div></div>
  <ul class="oc-items">${o.it.map(([q,n,note])=>`<li><span class="q">${q}×</span><span>${n}${note?`<em>${note}</em>`:''}</span></li>`).join('')}</ul>
  ${act?`<div class="oc-foot">${act}</div>`:''}</article>`}
window.ocardHTML=card;
function barra(){
 return `${top(`<span class="ui-badge" data-tone="ok">Recibiendo pedidos</span>`)}
 <div class="sc-body"><div class="br-head"><div><p class="eyebrow">Barra principal · espera más larga 12 min</p><h1 class="sc-title">Barra<span class="dot">.</span></h1></div>
  <div class="br-tools"><button class="ui-btn" data-variant="secondary" data-size="sm">${ico('box')}Agotados</button><button class="ui-btn" data-variant="secondary" data-size="sm">${ico('sliders')}Ajustes</button></div></div>
  <div class="ui-seg" role="tablist"><button role="tab" aria-selected="true">Nuevos <span class="ui-count">2</span></button><button role="tab" aria-selected="false">Preparando <span class="ui-count">1</span></button><button role="tab" aria-selected="false">Listos 1</button></div>
  <div class="br-grid">${ORDERS.map(card).join('')}</div></div>
 <div class="sc-dock" style="bottom:12px"><div class="dk-total"><b>Validar retiro</b><span>Escaneá el QR o escribí el código</span></div><button class="ui-btn" data-variant="primary" data-size="lg">${ico('scan')}Validar</button></div>`}
window.SCREENS={menu,ticket,barra};
window.renderScreen=(el)=>{el.innerHTML=SCREENS[el.dataset.render]()};
})();
