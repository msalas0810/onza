/* Catálogo interactivo: botones, campos, sliders, overlays y comandas, todos operables. */
(function(){
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const ico=window.ICO,crc=window.CRC;
const state={sla:8,speed:30,sound:false,vol:60,orders:[],now:0,seq:1,done:0,tab:'new'};
window.CATSTATE=state;

/* ── sonido (WebAudio) ── */
let ac;function beep(){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();const g=ac.createGain();g.gain.value=state.vol/100*0.25;g.connect(ac.destination);[0,.18].forEach(t=>{const o=ac.createOscillator();o.type='sine';o.frequency.value=t?1046:784;o.connect(g);o.start(ac.currentTime+t);o.stop(ac.currentTime+t+.14)})}catch(e){}}

const MENU_ITEMS=[['Margarita',4500],['Gin tonic',5000],['Mojito',5000],['Spritz de maracuyá',5500],['Imperial',2500],['Pilsen',2500],['Limonada de hierbabuena',2800]];

/* ── plantillas ── */
const btnStates=['Reposo','Hover','Presionado','Foco','Deshabilitado','Cargando'];
const variants=[['primary','Primario'],['brand','Vino (cierra la tarea)'],['secondary','Secundario'],['quiet','Silencioso'],['danger','Peligro']];
function btnMatrix(){
 const cls=['','is-hover','is-pressed','is-focus','',''];
 return `<div class="tblwrap"><table class="tbl matrix"><thead><tr><th>Variante</th>${btnStates.map(s=>`<th>${s}</th>`).join('')}</tr></thead><tbody>${variants.map(([v,n])=>`<tr><th scope="row">${n}</th>${btnStates.map((s,i)=>`<td><button class="ui-btn ${cls[i]}" data-variant="${v}" ${i===4?'disabled':''} ${i===5?'aria-busy="true"':''} tabindex="-1" type="button">${i===5?'<span class="spin"></span>Enviando':'Pedir'}</button></td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
function sectionButtons(){return `<section id="botones" class="cs"><h2>Botones</h2>
 <p class="muted">Cinco variantes, tres tamaños. <b>Una pantalla, un vino.</b> Las columnas muestran el estado forzado; abajo, uno de verdad.</p>
 ${btnMatrix()}
 <div class="grid2"><div class="card"><h3>Tamaños</h3><div class="row-wrap"><button class="ui-btn" data-size="sm">Pequeño 44</button><button class="ui-btn">Estándar 48</button><button class="ui-btn" data-size="lg">Barra 56</button><button class="ui-btn icon" aria-label="Más opciones">${ico('more')}</button><button class="ui-btn add" aria-label="Agregar">${ico('plus')}</button></div><div style="margin-top:12px"><button class="ui-btn" data-variant="brand" data-block data-size="lg">Ver pedido · ${crc(12500)}</button></div></div>
 <div class="card"><h3>Probalo: pedir</h3><p class="muted">Cargando → éxito → vuelve a empezar. El botón bloquea doble toque.</p>
  <button class="ui-btn" id="pedirBtn" data-variant="brand" data-block data-size="lg">Pedir · ${crc(15000)}</button><p class="ui-help" id="pedirMsg" role="status" style="margin-top:8px">Todavía no enviaste nada.</p>
  <label class="ui-switch"><span>Deshabilitar el botón</span><input type="checkbox" id="pedirDis"></label></div></div>
 <div class="card"><h3>«+» que se vuelve cantidad</h3><div class="addrow"><span><b>Mojito</b> <span class="muted">${crc(5000)}</span></span><span id="addSlot"><button class="ui-btn add" id="addBtn" aria-label="Agregar Mojito">${ico('plus')}</button></span></div></div></section>`}

function sectionFields(){return `<section id="campos" class="cs"><h2>Campos</h2>
 <div class="grid3 fields">
  <div class="ui-field"><label for="f1">Reposo</label><input id="f1" class="ui-input" placeholder="Nombre en el pedido"><span class="ui-help">Ayuda: cómo te llama el equipo.</span></div>
  <div class="ui-field"><label for="f2">Con valor</label><input id="f2" class="ui-input" value="Marcela"></div>
  <div class="ui-field"><label for="f3">Foco</label><input id="f3" class="ui-input is-focus" value="Marcela" style="border-color:var(--focus);box-shadow:0 0 0 3px color-mix(in srgb,var(--focus) 45%,transparent)"></div>
  <div class="ui-field"><label for="f4">Error</label><input id="f4" class="ui-input" aria-invalid="true" aria-describedby="f4e" value="48"><span id="f4e" class="ui-error">${ico('alert')}El código tiene 4 cifras.</span></div>
  <div class="ui-field"><label for="f5">Correcto</label><input id="f5" class="ui-input" data-ok value="4827"><span class="ui-okmsg">${ico('check')}Código válido.</span></div>
  <div class="ui-field"><label for="f6">Deshabilitado</label><input id="f6" class="ui-input" disabled value="Barra principal"></div>
 </div>
 <div class="grid2"><div class="card"><h3>Código de retiro (4 cifras)</h3><p class="muted">Se mueve solo y valida al completar. Prueba <b>4827</b> y otro número.</p>
   <div class="ui-otp" id="otp" role="group" aria-label="Código de retiro de 4 cifras">${[0,1,2,3].map(i=>`<input inputmode="numeric" maxlength="1" aria-label="Cifra ${i+1}" autocomplete="off">`).join('')}</div>
   <p id="otpMsg" class="ui-help" role="status" style="margin-top:8px">Escribí las 4 cifras.</p></div>
  <div class="card"><h3>Búsqueda en el menú</h3><div class="ui-search"><span class="sr" id="qLbl">Buscar</span>${ico('search')}<input id="q" class="ui-input" placeholder="Buscar en el menú" aria-labelledby="qLbl"></div><ul id="qRes" class="plain"></ul></div></div>
 <div class="grid2"><div class="card"><div class="ui-field"><label for="nota">Nota para la barra</label><textarea id="nota" class="ui-textarea" maxlength="120" placeholder="Sin azúcar, alergia a nueces…"></textarea><span class="ui-help" id="notaN">0 / 120</span></div>
  <div class="ui-field" style="margin-top:12px"><label for="pto">Punto de entrega</label><select id="pto" class="ui-select"><option>Barra principal</option><option>Mesa 7 · Jardín</option><option>Terraza · Mesa 2</option></select></div></div>
  <div class="card"><h3>Selección</h3>
   <label class="ui-check"><input type="checkbox" checked><span>Sin hielo</span></label><label class="ui-check"><input type="checkbox"><span>Doble</span></label><label class="ui-check"><input type="checkbox" disabled><span>Agotado (deshabilitado)</span></label>
   <div role="radiogroup" aria-label="Entrega"><label class="ui-check"><input type="radio" name="ent" checked><span>Retiro en barra</span></label><label class="ui-check"><input type="radio" name="ent"><span>A mi mesa</span></label></div>
   <label class="ui-switch"><span>Avisarme cuando esté listo</span><input type="checkbox" checked></label></div></div>
 <div class="grid2"><div class="card"><h3>Cantidad</h3><div class="row-wrap"><div class="ui-stepper" id="stp"><button type="button" aria-label="Quitar uno" data-d="-1">${ico('minus')}</button><output aria-live="polite">1</output><button type="button" aria-label="Agregar uno" data-d="1">${ico('plus')}</button></div><span class="ui-help">de 1 a 6 · en el 6 el «+» se deshabilita</span></div></div>
  <div class="card"><h3>Chips y pestañas</h3><div class="row-wrap" id="chips"><button class="ui-chip" aria-pressed="true">Todo</button><button class="ui-chip" aria-pressed="false">Cocteles</button><button class="ui-chip" aria-pressed="false">Cervezas</button><button class="ui-chip" disabled>Agotado</button></div>
   <div class="ui-seg" role="tablist" id="seg" style="margin-top:12px" aria-label="Estado"><button role="tab" aria-selected="true">Nuevos <span class="ui-count">2</span></button><button role="tab" aria-selected="false" tabindex="-1">Preparando <span class="ui-count">1</span></button><button role="tab" aria-selected="false" tabindex="-1">Listos 1</button></div><p class="ui-help">Flechas ← → cambian de pestaña.</p></div></div></section>`}

function rng(id,label,min,max,step,val,fmt,extra=''){return `<div class="ui-range"><header><label for="${id}">${label}</label><output id="${id}O" class="num">${fmt(val)}</output></header><input id="${id}" class="rng" type="range" min="${min}" max="${max}" step="${step}" value="${val}" ${extra}></div>`}
function sectionSliders(){return `<section id="sliders" class="cs"><h2>Sliders</h2>
 <p class="muted">Arrastre, teclado (←/→, Inicio/Fin, Re Pág/Av Pág) y toque. El asa mide 28–36 px con área de toque de 44.</p>
 <div class="grid2">
  <div class="card">${rng('sHielo','Hielo',0,3,1,2,v=>['Sin hielo','Poco','Normal','Mucho'][v])}<div class="ui-ticks"><span>Sin</span><span>Poco</span><span>Normal</span><span>Mucho</span></div></div>
  <div class="card">${rng('sPres','Presupuesto máximo',0,15000,500,5000,v=>crc(v))}<ul id="presRes" class="plain"></ul></div>
  <div class="card">${rng('sVol','Volumen del aviso de comanda nueva',0,100,5,60,v=>v+' %')}<button class="ui-btn" data-variant="secondary" data-size="sm" id="beepBtn" style="margin-top:8px">${ico('bell')}Probar sonido</button></div>
  <div class="card"><div class="ui-range"><header><label id="dualL">Rango de precio</label><output id="dualO" class="num">${crc(2000)} – ${crc(8000)}</output></header><div class="ui-dual" id="dual" style="--a:13%;--b:53%" role="group" aria-labelledby="dualL"><span class="band"></span><input class="rng" type="range" min="0" max="15000" step="500" value="2000" aria-label="Precio mínimo"><input class="rng" type="range" min="0" max="15000" step="500" value="8000" aria-label="Precio máximo"></div></div></div>
  <div class="card">${rng('sSla','Objetivo de preparación de la barra',4,15,1,8,v=>v+' min')}<div class="sla-demo"><span class="glass" id="slaGlass" data-big style="--lvl:70"><i></i></span><p class="muted" id="slaTxt">Una comanda de 8:00 llega a la línea. Más allá, rebasa. <b>Este valor también gobierna el tablero de comandas de abajo.</b></p></div></div>
  <div class="card"><div class="ui-range"><header><label for="sDis">Deshabilitado</label><output class="num">30 %</output></header><input id="sDis" class="rng" type="range" value="30" disabled style="--pct:30%"></div></div>
 </div></section>`}

function sectionOverlays(){return `<section id="overlays" class="cs"><h2>Overlays</h2>
 <p class="muted">Diálogos nativos (<code>&lt;dialog&gt;</code>): el foco queda atrapado, Esc cierra y el foco vuelve al botón que los abrió.</p>
 <div class="card"><div class="row-wrap">
  <button class="ui-btn" data-variant="secondary" data-open="dlgConfirm">Modal de confirmación</button>
  <button class="ui-btn" data-variant="secondary" data-open="dlgSheet">Hoja de producto</button>
  <button class="ui-btn" data-variant="secondary" data-open="dlgDrawer">Cajón del carrito</button>
  <span style="position:relative;display:inline-block"><button class="ui-btn" data-variant="secondary" id="popBtn" aria-haspopup="menu" aria-expanded="false">${ico('more')}Menú de fila</button>
   <div class="ui-pop" id="pop" role="menu" hidden style="top:calc(100% + 6px);left:0"><button role="menuitem">${ico('sliders')}Editar</button><button role="menuitem">${ico('box')}Marcar agotado</button><button role="menuitem">${ico('receipt')}Duplicar</button><button role="menuitem" data-danger data-open="dlgConfirm">${ico('trash')}Eliminar</button></div></span>
  <span class="ui-tip"><button class="ui-btn icon" data-variant="secondary" aria-describedby="tip1" aria-label="Ayuda">${ico('info')}</button><span role="tooltip" id="tip1">El objetivo es el tiempo que prometés</span></span>
  <button class="ui-btn" data-variant="secondary" id="snackBtn">Aviso breve</button>
 </div></div>
 <h3>Avisos que se quedan</h3><p class="muted">Lo crítico vive en la pantalla; el aviso breve solo confirma lo que no importa si se pierde.</p>
 <div class="grid2"><div class="ui-notice" data-tone="ok" role="status">${ico('check')}<div><b>Recibiendo pedidos</b>La barra está abierta.</div></div>
  <div class="ui-notice" data-tone="warm" role="status">${ico('clock')}<div><b>La barra va con 12 minutos de espera</b>Avisale a quien espera.</div></div>
  <div class="ui-notice" data-tone="late" role="alert">${ico('alert')}<div><b>Sin conexión</b>Reintentando. Los pedidos nuevos no van a sonar.<br><button class="ui-btn" data-size="sm" data-variant="secondary" style="margin-top:8px">Reintentar ahora</button></div></div>
  <div class="ui-notice" data-tone="brand">${ico('info')}<div><b>Entrega en Mesa 7 · Jardín</b>¿No estás ahí? Cambiala hasta que llegue.</div></div></div>
 <div id="snackHost" class="snack-host" aria-live="polite"></div>
 <dialog class="ui-modal" id="dlgConfirm" aria-labelledby="dcT"><div class="m-body"><h2 id="dcT">¿Cancelar el pedido #812AAD?</h2><p>La barra deja de prepararlo. Esta acción no se puede deshacer desde aquí.</p></div><form method="dialog" class="m-foot"><button class="ui-btn" data-variant="secondary" value="no">No, mantenerlo</button><button class="ui-btn" data-variant="danger-solid" value="si">Sí, cancelar</button></form></dialog>
 <dialog class="ui-modal ui-sheet" id="dlgSheet" aria-labelledby="dsT"><div class="grab"></div><div class="m-body"><p class="eyebrow">Cocteles</p><h2 id="dsT">Margarita</h2><p>Tequila, limón, sal de la casa.</p>
  <div class="ui-field"><span class="ui-label">Tamaño</span><div class="row-wrap" id="sheetSize" role="radiogroup" aria-label="Tamaño"><button class="ui-chip" role="radio" aria-checked="true" aria-pressed="true" data-add="0">Normal</button><button class="ui-chip" role="radio" aria-checked="false" aria-pressed="false" data-add="1500">Doble +${crc(1500)}</button></div></div>
  ${rng('shHielo','Hielo',0,3,1,2,v=>['Sin hielo','Poco','Normal','Mucho'][v])}
  <div class="ui-field"><label for="shN">Nota</label><input id="shN" class="ui-input" placeholder="Sin sal en el borde"></div>
  <div class="row-between"><span class="ui-label">Cantidad</span><div class="ui-stepper" id="shQty"><button type="button" aria-label="Quitar uno" data-d="-1">${ico('minus')}</button><output aria-live="polite">1</output><button type="button" aria-label="Agregar uno" data-d="1">${ico('plus')}</button></div></div></div>
  <form method="dialog" class="m-foot"><button class="ui-btn" data-variant="quiet" value="x">Cerrar</button><button class="ui-btn" data-variant="brand" id="shCta" value="ok" data-size="lg">Agregar · ${crc(4500)}</button></form></dialog>
 <dialog class="ui-modal ui-drawer" id="dlgDrawer" aria-labelledby="ddT"><div class="m-body"><h2 id="ddT">Tu pedido</h2><div class="paper-lite">${[['2× Mojito',10000],['1× Gin tonic',5000]].map(([n,p])=>`<div class="ln"><b>${n}</b><span class="num">${crc(p)}</span></div>`).join('')}<div class="ln total"><b>Total</b><span class="num">${crc(15000)}</span></div></div><div class="ui-notice" data-tone="brand">${ico('info')}<div>Retiro en barra principal. Pagos en modo prueba.</div></div></div><form method="dialog" class="m-foot"><button class="ui-btn" data-variant="quiet" value="x">Seguir viendo</button><button class="ui-btn" data-variant="brand" value="ok" data-size="lg">Pedir · ${crc(15000)}</button></form></dialog></section>`}

function sectionOrders(){return `<section id="comandas" class="cs"><h2>Comandas</h2>
 <p class="muted">La pieza más importante de la barra. Primero los estados sueltos; abajo, un tablero que funciona.</p>
 <h3>Estados</h3><div class="ocards" id="ocStatic"></div>
 <h3>Tablero vivo</h3>
 <div class="board-ctl card"><div class="row-wrap"><span class="eyebrow">Velocidad del reloj</span>${[[1,'Real ×1'],[30,'×30'],[120,'×120']].map(([v,l])=>`<button class="ui-chip" data-speed="${v}" aria-pressed="${v===30}">${l}</button>`).join('')}
  <button class="ui-btn" data-size="sm" data-variant="secondary" id="bNew">+ Llega una comanda</button><button class="ui-btn" data-size="sm" data-variant="secondary" id="bPeak">Hora pico (+15)</button><button class="ui-btn" data-size="sm" data-variant="quiet" id="bClear">Vaciar</button>
  <label class="ui-switch" style="min-height:44px;gap:10px"><span>Sonido</span><input type="checkbox" id="bSound"></label></div>
  <p class="ui-help">El objetivo de preparación es el slider de arriba: <b id="bSla">8 min</b>. Entregadas hoy: <b id="bDone" class="num">0</b>.</p></div>
 <div class="ui-seg" role="tablist" id="bTabs" aria-label="Estado de las comandas"></div>
 <div class="board" id="board" aria-live="polite"></div>
 <dialog class="ui-modal" id="dlgReject" aria-labelledby="drT"><div class="m-body"><h2 id="drT">¿Rechazar la comanda?</h2><p id="drP">Se avisa a la persona. No se prepara.</p></div><form method="dialog" class="m-foot"><button class="ui-btn" data-variant="secondary" value="no">Volver</button><button class="ui-btn" data-variant="danger-solid" value="si">Rechazar</button></form></dialog></section>`}

function sectionOthers(){return `<section id="otros" class="cs"><h2>Estados y piezas sueltas</h2>
 <div class="grid3"><div class="card"><h3>Estado (punto + texto)</h3><div class="stack"><span class="ui-badge" data-tone="ok">Abierto</span><span class="ui-badge" data-tone="warm">Cierra en 20 min</span><span class="ui-badge" data-tone="late">Atrasada</span><span class="ui-badge" data-tone="mute">Cerrado</span></div></div>
 <div class="card"><h3>Vacío</h3><div class="empty"><span class="glass" style="--lvl:0;--w:56px"><i></i></span><b>Todavía no hay comandas</b><span class="muted">Cuando entre una, suena.</span></div></div>
 <div class="card"><h3>Error con salida</h3><div class="empty"><span style="color:var(--late)">${ico('alert')}</span><b>No pudimos cargar el menú</b><span class="muted">Revisá la conexión y probá de nuevo.</span><button class="ui-btn" data-size="sm">Probar de nuevo</button></div></div></div></section>`}

/* ── comandas: estados estáticos y tablero ── */
function mkOrder(o,sla){const age=o.age;return {id:o.id||'',c:o.c,age:ONZA.band(age,sla),min:ONZA.mmss(age),lvl:o.state==='ready'?70:ONZA.level(age,sla),meta:o.meta,state:o.state,lab:o.lab,it:o.it,sla}}
function staticCards(){const sla=8;const S=[
 {c:'#3F1B8A',age:1.1,state:'new',lab:'Para aceptar',meta:'Entró 11:41 a. m. · Mesa 12',it:[[1,'Margarita'],[2,'Imperial']]},
 {c:'#74559D',age:5.2,state:'prep',lab:'Preparando',meta:'Entró 11:36 a. m. · Mesa 7',it:[[2,'Mojito','sin azúcar en uno'],[1,'Gin tonic']]},
 {c:'#08C2D6',age:11.8,state:'prep',lab:'Preparando',meta:'Entró 11:29 a. m. · Retiro en barra',it:[[3,'Spritz de maracuyá']]},
 {c:'#812AAD',age:6,state:'ready',lab:'Listo',meta:'Listo 11:40 a. m. · Retiro en barra',it:[[2,'Pilsen']]},
 {c:'#A1B2C3',age:3,state:'cancelled',lab:'Cancelada',meta:'Cancelada por el cliente',it:[[1,'Mojito']]},
 {c:'#E4F5D1',age:4.4,state:'prep',lab:'Preparando',meta:'Entró 11:37 a. m. · Terraza · Mesa 2',it:[[12,'Limonada de hierbabuena con hielo frappé y azúcar morena','alergia: nueces · sin gluten · sin lácteos'],[1,'Gin tonic de pepino y pimienta rosada','sin pimienta']]}];
 return S.map(o=>window.ocardHTML(mkOrder(o,sla))).join('')}
const NAMES=['Margarita','Gin tonic','Mojito','Spritz de maracuyá','Imperial','Pilsen','Limonada de hierbabuena'];
const NOTES=[null,null,null,'sin azúcar','alergia: nueces','poco hielo'];
function rnd(a){return a[Math.floor(Math.random()*a.length)]}
function hex(){return '#'+[...Array(6)].map(()=>'0123456789ABCDEF'[Math.floor(Math.random()*16)]).join('')}
function newOrder(ageMin=0){const n=1+Math.floor(Math.random()*3);const it=[];for(let i=0;i<n;i++)it.push([1+Math.floor(Math.random()*3),rnd(NAMES),rnd(NOTES)||undefined]);
 const o={id:'o'+state.seq++,code:hex(),start:state.now-ageMin,state:'new',readyAt:null,place:rnd(['Mesa 7','Mesa 12','Retiro en barra','Terraza · Mesa 2']),it};state.orders.push(o);return o}
const ageOf=o=>(o.readyAt??state.now)-o.start;
function boardRender(){
 const sla=state.sla;const cnt={new:0,prep:0,ready:0};state.orders.forEach(o=>cnt[o.state]++);
 const tabs=$('#bTabs');if(tabs){tabs.innerHTML=[['new','Nuevos'],['prep','Preparando'],['ready','Listos']].map(([k,l])=>`<button role="tab" aria-selected="${state.tab===k}" data-tab="${k}" ${state.tab===k?'':'tabindex="-1"'}>${l} <span class="ui-count" ${k==='ready'?'style="background:var(--ok);color:var(--bg)"':''}>${cnt[k]}</span></button>`).join('')}
 const list=state.orders.filter(o=>o.state===state.tab).sort((a,b)=>a.start-b.start);
 const b=$('#board');if(!b)return;
 b.innerHTML=list.length?list.map(o=>{const age=ageOf(o);const lab=o.state==='new'?'Para aceptar':o.state==='prep'?'Preparando':'Listo';
   return window.ocardHTML({id:o.id,c:o.code,age:ONZA.band(age,sla),min:ONZA.mmss(age),lvl:o.state==='ready'?70:ONZA.level(age,sla),meta:`${o.place} · hace ${Math.floor(age)} min`,state:o.state,lab,it:o.it,sla})}).join(''):
  `<div class="empty card" style="grid-column:1/-1"><span class="glass" style="--lvl:0;--w:56px"><i></i></span><b>${state.tab==='new'?'Nada por aceptar':state.tab==='prep'?'Nada en preparación':'Nada listo para entregar'}</b><span class="muted">${state.tab==='new'?'Cuando entre una comanda, suena.':'Aparece aquí cuando pasa de estado.'}</span></div>`;
 const bd=$('#bDone');if(bd)bd.textContent=state.done;const bs=$('#bSla');if(bs)bs.textContent=sla+' min'}
function boardTick(){const sla=state.sla;$$('#board .ocard').forEach(c=>{const o=state.orders.find(x=>x.id===c.dataset.id);if(!o)return;const age=ageOf(o);const lvl=o.state==='ready'?70:ONZA.level(age,sla);const band=ONZA.band(age,sla);c.dataset.age=band;c.style.setProperty('--lvl',lvl);$('.oc-time b',c).textContent=ONZA.mmss(age);const m=$('.oc-meta',c);if(m)m.textContent=`${o.place} · hace ${Math.floor(age)} min`;const g=$('.oc-gauge',c);g.setAttribute('aria-valuenow',lvl);g.setAttribute('aria-label',`Lleva ${ONZA.mmss(age)} de ${sla} minutos`);$('.glass',g).style.setProperty('--lvl',lvl);const on=Math.min(10,Math.round(lvl/7));$$('.oc-gauge>i',c).forEach((x,i)=>x.classList.toggle('on',i<on));let st=$('.oc-stamp',c);const late=band==='late'&&o.state!=='ready';if(late&&!st){st=document.createElement('span');st.className='oc-stamp';st.textContent='Atrasada';$('.oc-head>div',c).appendChild(st)}else if(!late&&st)st.remove()})}
let timer;function tick(){state.now+=state.speed/3600;boardTick()}
function startTimer(){clearInterval(timer);timer=setInterval(tick,1000)}

/* ── montaje y eventos ── */
window.buildCatalog=function(root){
 root.innerHTML=sectionButtons()+sectionFields()+sectionSliders()+sectionOverlays()+sectionOrders()+sectionOthers();
 $('#ocStatic',root).innerHTML=staticCards();
 /* botón pedir */
 const pb=$('#pedirBtn',root),pm=$('#pedirMsg',root),pd=$('#pedirDis',root);
 pb.addEventListener('click',()=>{pb.setAttribute('aria-busy','true');pb.disabled=true;pb.innerHTML='<span class="spin"></span>Enviando…';pm.textContent='Enviando el pedido…';
  setTimeout(()=>{pb.removeAttribute('aria-busy');pb.innerHTML=ico('check')+'Pedido enviado';pm.textContent='Listo: el pedido llegó a la barra (simulado).';setTimeout(()=>{pb.disabled=pd.checked;pb.innerHTML='Pedir · '+crc(15000);pm.textContent='Todavía no enviaste nada.'},1800)},1400)});
 pd.addEventListener('change',()=>{pb.disabled=pd.checked});
 /* + → stepper */
 const slot=$('#addSlot',root);let q=0;const draw=()=>{slot.innerHTML=q===0?`<button class="ui-btn add" id="addBtn" aria-label="Agregar Mojito">${ico('plus')}</button>`:`<div class="ui-stepper"><button type="button" aria-label="Quitar uno" data-d="-1">${ico('minus')}</button><output aria-live="polite">${q}</output><button type="button" aria-label="Agregar uno" data-d="1">${ico('plus')}</button></div>`;const f=$('button',slot);if(q>0&&f)$('button[data-d="1"]',slot).focus()};
 slot.addEventListener('click',e=>{const bt=e.target.closest('button');if(!bt)return;q=bt.dataset.d?Math.max(0,Math.min(6,q+ +bt.dataset.d)):1;draw()});
 /* OTP */
 const otp=$$('#otp input',root),om=$('#otpMsg',root);
 otp.forEach((el,i)=>{el.addEventListener('focus',()=>el.select());el.addEventListener('input',()=>{el.value=el.value.replace(/\D/g,'');if(el.value&&otp[i+1])otp[i+1].focus();const v=otp.map(x=>x.value).join('');
   otp.forEach(x=>x.removeAttribute('aria-invalid'));
   if(v.length===4){if(v==='4827'){om.className='ui-okmsg';om.innerHTML=ico('check')+'Código válido. Pasá a retirar.'}else{om.className='ui-error';om.innerHTML=ico('alert')+'Ese código no coincide. Revisalo con el equipo.';otp.forEach(x=>x.setAttribute('aria-invalid','true'))}}else{om.className='ui-help';om.textContent='Escribí las 4 cifras.'}});
  el.addEventListener('keydown',e=>{if(e.key==='Backspace'&&!el.value&&otp[i-1])otp[i-1].focus()})});
 /* búsqueda */
 const q1=$('#q',root),qr=$('#qRes',root);const doq=()=>{const t=q1.value.trim().toLowerCase();const r=MENU_ITEMS.filter(([n])=>n.toLowerCase().includes(t));qr.innerHTML=r.length?r.map(([n,p])=>`<li><span>${n}</span><span class="num">${crc(p)}</span></li>`).join(''):`<li class="muted">Sin resultados para «${q1.value}». Probá con otra palabra.</li>`};q1.addEventListener('input',doq);doq();
 $('#nota',root).addEventListener('input',e=>{$('#notaN',root).textContent=e.target.value.length+' / 120'});
 /* steppers */
 function stepper(el,min,max,cb){const o=$('output',el);el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const v=Math.max(min,Math.min(max,+o.textContent+ +b.dataset.d));o.textContent=v;$$('button',el).forEach(x=>x.disabled=(+x.dataset.d<0&&v<=min)||(+x.dataset.d>0&&v>=max));cb&&cb(v)});$$('button',el).forEach(x=>x.disabled=+x.dataset.d<0&&+o.textContent<=min)}
 stepper($('#stp',root),1,6);
 /* chips */
 $('#chips',root).addEventListener('click',e=>{const c=e.target.closest('.ui-chip');if(!c||c.disabled)return;$$('.ui-chip',c.parentNode).forEach(x=>x.setAttribute('aria-pressed',x===c))});
 /* tabs con flechas */
 function tabs(el){el.addEventListener('click',e=>{const t=e.target.closest('[role=tab]');if(t)sel(t)});el.addEventListener('keydown',e=>{const ts=$$('[role=tab]',el);const i=ts.indexOf(document.activeElement);if(i<0)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const n=ts[(i+(e.key==='ArrowRight'?1:-1)+ts.length)%ts.length];sel(n);n.focus()}});function sel(t){$$('[role=tab]',el).forEach(x=>{x.setAttribute('aria-selected',x===t);x.tabIndex=x===t?0:-1});if(el.id==='bTabs'){state.tab=t.dataset.tab;boardRender()}}}
 tabs($('#seg',root));tabs($('#bTabs',root));
 /* sliders */
 const fill=el=>el.style.setProperty('--pct',((el.value-el.min)/(el.max-el.min)*100)+'%');
 $$('.rng',root).forEach(el=>{fill(el);el.addEventListener('input',()=>fill(el))});
 const bind=(id,fmt,cb)=>{const el=$('#'+id,root);if(!el)return;const o=$('#'+id+'O',root);const f=()=>{o.textContent=fmt(+el.value);cb&&cb(+el.value)};el.addEventListener('input',f);f()};
 bind('sHielo',v=>['Sin hielo','Poco','Normal','Mucho'][v]);bind('shHielo',v=>['Sin hielo','Poco','Normal','Mucho'][v]);
 bind('sPres',v=>crc(v),v=>{$('#presRes',root).innerHTML=MENU_ITEMS.filter(([,p])=>p<=v).map(([n,p])=>`<li><span>${n}</span><span class="num">${crc(p)}</span></li>`).join('')||'<li class="muted">Nada alcanza todavía.</li>'});
 bind('sVol',v=>v+' %',v=>{state.vol=v});$('#beepBtn',root).addEventListener('click',beep);
 bind('sSla',v=>v+' min',v=>{state.sla=v;$('#slaTxt',root).innerHTML=`Una comanda de ${v}:00 llega a la línea. Más allá, rebasa. <b>Este valor también gobierna el tablero de comandas de abajo.</b>`;boardRender()});
 /* dual */
 const dual=$('#dual',root),[d1,d2]=$$('input',dual),dO=$('#dualO',root);const dd=()=>{let a=+d1.value,b=+d2.value;if(a>b){[a,b]=[b,a]}dual.style.setProperty('--a',a/150+'%');dual.style.setProperty('--b',b/150+'%');dO.textContent=crc(a)+' – '+crc(b);d1.style.setProperty('--pct','0%');d2.style.setProperty('--pct','0%')};[d1,d2].forEach(x=>x.addEventListener('input',dd));dd();
 /* overlays */
 $$('[data-open]',root).forEach(b=>b.addEventListener('click',()=>{const d=$('#'+b.dataset.open,root);pop.hidden=true;popBtn.setAttribute('aria-expanded','false');d.showModal()}));
 $$('dialog',root).forEach(d=>d.addEventListener('click',e=>{if(e.target===d)d.close()}));
 const popBtn=$('#popBtn',root),pop=$('#pop',root);
 popBtn.addEventListener('click',()=>{pop.hidden=!pop.hidden;popBtn.setAttribute('aria-expanded',!pop.hidden);if(!pop.hidden)$('button',pop).focus()});
 pop.addEventListener('keydown',e=>{const it=$$('button',pop),i=it.indexOf(document.activeElement);if(e.key==='ArrowDown'){e.preventDefault();it[(i+1)%it.length].focus()}if(e.key==='ArrowUp'){e.preventDefault();it[(i-1+it.length)%it.length].focus()}if(e.key==='Escape'){pop.hidden=true;popBtn.setAttribute('aria-expanded','false');popBtn.focus()}});
 document.addEventListener('click',e=>{if(!pop.hidden&&!pop.contains(e.target)&&e.target!==popBtn&&!popBtn.contains(e.target)){pop.hidden=true;popBtn.setAttribute('aria-expanded','false')}});
 /* hoja de producto */
 let add=0,qty=1;const cta=$('#shCta',root);const upd=()=>{cta.textContent='Agregar · '+crc((4500+add)*qty)};
 $('#sheetSize',root).addEventListener('click',e=>{const c=e.target.closest('.ui-chip');if(!c)return;e.preventDefault();$$('.ui-chip',c.parentNode).forEach(x=>{x.setAttribute('aria-pressed',x===c);x.setAttribute('aria-checked',x===c)});add=+c.dataset.add;upd()});
 stepper($('#shQty',root),1,6,v=>{qty=v;upd()});
 /* snackbar */
 let st;$('#snackBtn',root).addEventListener('click',()=>{const h=$('#snackHost',root);h.innerHTML=`<div class="ui-snack" role="status"><span>Mojito agregado al pedido</span><button type="button">Deshacer</button></div>`;clearTimeout(st);$('button',h).addEventListener('click',()=>{h.innerHTML='<div class="ui-snack" role="status"><span>Quitado</span></div>';st=setTimeout(()=>h.innerHTML='',2000)});st=setTimeout(()=>h.innerHTML='',5000)});
 /* tablero */
 $$('[data-speed]',root).forEach(b=>b.addEventListener('click',()=>{state.speed=+b.dataset.speed;$$('[data-speed]',root).forEach(x=>x.setAttribute('aria-pressed',x===b))}));
 $('#bSound',root).addEventListener('change',e=>state.sound=e.target.checked);
 $('#bNew',root).addEventListener('click',()=>{newOrder(0);if(state.sound)beep();state.tab='new';boardRender()});
 $('#bPeak',root).addEventListener('click',()=>{for(let i=0;i<15;i++)newOrder(Math.random()*13);boardRender()});
 $('#bClear',root).addEventListener('click',()=>{state.orders=[];boardRender()});
 let pend=null;const dr=$('#dlgReject',root);
 $('#board',root).addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const o=state.orders.find(x=>x.id===b.dataset.id);if(!o)return;const a=b.dataset.act;
  if(a==='accept'){o.state='prep';state.tab='prep'}else if(a==='ready'){o.state='ready';o.readyAt=state.now;state.tab='ready'}else if(a==='deliver'){state.orders=state.orders.filter(x=>x!==o);state.done++}
  else if(a==='reject'){pend=o;$('#drP',root).textContent='Se avisa a la persona y la comanda '+o.code+' no se prepara.';dr.showModal();return}
  boardRender()});
 dr.addEventListener('close',()=>{if(dr.returnValue==='si'&&pend){state.orders=state.orders.filter(x=>x!==pend);boardRender()}pend=null;dr.returnValue=''});
 /* semilla */
 if(!state.orders.length){[[1,'new'],[0.4,'new'],[5.2,'prep'],[11.5,'prep'],[6,'ready']].forEach(([a,s])=>{const o=newOrder(a);o.state=s;if(s==='ready')o.readyAt=state.now})}
 boardRender();startTimer();
};
})();
