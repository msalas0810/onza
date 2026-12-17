(function(){
const h=location.hash;const m=h.match(/^#\/screen\/(\w+)\/(\w+)(?:\?theme=(\w+))?/);
if(m){document.body.classList.add('solo');const s=document.getElementById('solo');s.hidden=false;
 s.innerHTML=`<div class="dir" data-dir="${m[1]}" data-theme="${m[3]||'dark'}"><div class="screen" data-render="${m[2]}"></div></div>`;
 renderScreen(s.querySelector('.screen'));}
})();
