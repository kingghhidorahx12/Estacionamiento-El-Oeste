/* ES5 bootstrap: keep a useful recovery screen even if a browser cannot parse the app. */
(function () {
 'use strict';
 if (!Object.hasOwn) Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};
 if (!Object.fromEntries) Object.fromEntries=function(entries){var out={};Array.from(entries).forEach(function(e){out[e[0]]=e[1];});return out;};
 if (!Array.prototype.at) Object.defineProperty(Array.prototype,'at',{value:function(i){i=Number(i)||0;return this[i<0?this.length+i:i];}});
 if (!Array.prototype.flatMap) Object.defineProperty(Array.prototype,'flatMap',{value:function(fn,ctx){var out=[];for(var i=0;i<this.length;i++){if(!(i in this))continue;var value=fn.call(ctx,this[i],i,this);if(Array.isArray(value)){for(var j=0;j<value.length;j++)if(j in value)out.push(value[j]);}else out.push(value);}return out;}});
 if (!String.prototype.replaceAll) Object.defineProperty(String.prototype,'replaceAll',{value:function(a,b){return this.split(a).join(b);}});
 if (!window.structuredClone) window.structuredClone=function(v){return JSON.parse(JSON.stringify(v));};
 if (window.Blob&&!Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer=function(){var blob=this;return new Promise(function(resolve,reject){var reader=new FileReader();reader.onload=function(){resolve(reader.result);};reader.onerror=reject;reader.readAsArrayBuffer(blob);});};
 if(window.crypto&&!crypto.randomUUID)crypto.randomUUID=function(){var b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;var hex=Array.prototype.map.call(b,function(n){return ('0'+n.toString(16)).slice(-2);}).join('');return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);};
 if(window.AbortSignal&&!AbortSignal.timeout)AbortSignal.timeout=function(ms){var controller=new AbortController();setTimeout(function(){controller.abort();},ms);return controller.signal;};
 window.oesteDeviceInfo=function(){var chrome=navigator.userAgent.match(/(?:Chrome|CriOS)\/([0-9.]+)/),android=navigator.userAgent.match(/Android ([0-9.]+)/);return {browserVersion:chrome?chrome[1]:'Otro navegador',android:android?android[1]:null,installed:!!(window.matchMedia&&matchMedia('(display-mode: standalone)').matches),secure:window.isSecureContext,worker:typeof Worker!=='undefined',wasm:typeof WebAssembly!=='undefined',camera:!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia),storage:(function(){try{var k='oeste-device-check';localStorage.setItem(k,'1');localStorage.removeItem(k);return true;}catch(e){return false;}})()};};

 // Chrome <105 ignores :has(); use hidden-attribute observation instead.
 var bootIssue='';
 window.addEventListener('error',function(event){
  var element=event&&event.target;
  if(element&&element.tagName==='SCRIPT'){
   bootIssue='Un archivo JavaScript no pudo descargarse.';
  }else if(event&&typeof event.message==='string'){
   bootIssue=/SyntaxError|Unexpected token|Unexpected identifier|Invalid or unexpected token/i.test(event.message)
    ?'Este navegador no comprende una instrucción de JavaScript.'
    :'La aplicación se interrumpió durante el inicio.';
  }
 },true);
 function revealReady(){
  var login=document.getElementById('login'),shell=document.getElementById('shell'),loading=document.getElementById('cloud-loading');
  if(loading&&((login&&!login.hidden)||(shell&&!shell.hidden))){
   loading.hidden=true;loading.style.display='none';return true;
  }
  return false;
 }
 function watchBoot(){
  if(revealReady())return;
  if(typeof MutationObserver==='function'){
   var observer=new MutationObserver(function(){if(revealReady())observer.disconnect();});
   var login=document.getElementById('login'),shell=document.getElementById('shell');
   if(login)observer.observe(login,{attributes:true,attributeFilter:['hidden']});
   if(shell)observer.observe(shell,{attributes:true,attributeFilter:['hidden']});
  }else{
   var checks=0,poll=setInterval(function(){if(revealReady()||++checks>50)clearInterval(poll);},300);
  }
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watchBoot);
 else watchBoot();
 setTimeout(function(){
  if(revealReady())return;
  var loading=document.getElementById('cloud-loading');
  if(!loading||loading.hidden||getComputedStyle(loading).display==='none')return;
  var match=navigator.userAgent.match(/(?:Chrome|CriOS)\/([0-9.]+)/),android=navigator.userAgent.match(/Android ([0-9.]+)/);
  var version=match?match[1]:'no identificada',system=android?'Android '+android[1]:'Sistema no identificado';
  var box=document.createElement('section');box.className='panel';
  var title=document.createElement('h2');title.textContent='No se pudo iniciar El Oeste';
  var message=document.createElement('p');
  message.textContent='El navegador no logró abrir el acceso. Puedes actualizar Chrome o volver a cargar la aplicación.';
  var details=document.createElement('p');details.className='fine';
  details.textContent='Chrome '+version+' · '+system+(bootIssue?' · '+bootIssue:' · No se confirmó el inicio.');
  var safety=document.createElement('p');safety.className='fine';
  safety.textContent='Los movimientos y los cobros confirmados permanecen en el servidor. No repitas un cobro sin consultarlo.';
  var retry=document.createElement('a');retry.className='primary';retry.href='/?recargar='+Date.now();retry.textContent='Reintentar carga';
  var update=document.createElement('a');update.className='secondary';update.href='https://play.google.com/store/apps/details?id=com.android.chrome';update.textContent='Actualizar Chrome';
  update.rel='noopener noreferrer';update.target='_blank';
  box.appendChild(title);box.appendChild(message);box.appendChild(details);box.appendChild(safety);box.appendChild(retry);box.appendChild(update);
  while(loading.firstChild)loading.removeChild(loading.firstChild);
  loading.appendChild(box);
 },15000);
})();
