(()=>{'use strict';
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=s=>isFinite(s)&&s>=0?`${s/60|0}:${String(s%60|0).padStart(2,'0')}`:'0:00';
const DEF=[['reception','Recepción'],['entrada','Entrada'],['bienvenida','Bienvenida'],['vals','Vals'],['apertura','Apertura de pista'],['fiesta','Fiesta'],['especiales','Especiales']].map(([id,name])=>({id,name}));
const old=JSON.parse(localStorage.getItem('alisonXVState')||'null');
let S=JSON.parse(localStorage.getItem('axv2')||'null')||{segs:old?.segments?.map(s=>({id:s.id,name:s.name}))||DEF,tracks:old?.tracks||[]},seg=0,db,ft,muted=false,tt;
const save=()=>localStorage.setItem('axv2',JSON.stringify(S));
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),2600)};
const idb=()=>new Promise((r,j)=>{const q=indexedDB.open('AlisonXVDJDB',1);q.onupgradeneeded=()=>q.result.createObjectStore('tracks',{keyPath:'id'});q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
const tx=(m,f)=>new Promise((r,j)=>{const t=db.transaction('tracks',m),q=f(t.objectStore('tracks'));t.oncomplete=()=>r(q.result);t.onerror=()=>j(t.error)});
/* Audio: cada deck = <audio> → EQ 3 bandas → fader → crossfader → master → analizador */
const AC=new(window.AudioContext||window.webkitAudioContext)(),master=AC.createGain(),an=AC.createAnalyser();an.fftSize=256;master.connect(an);an.connect(AC.destination);
const bq=(t,f)=>{const n=AC.createBiquadFilter();n.type=t;n.frequency.value=f;return n};
const D=[0,1].map(i=>{const a=new Audio(),src=AC.createMediaElementSource(a),lo=bq('lowshelf',200),mi=bq('peaking',1000),hi=bq('highshelf',4000),vol=AC.createGain(),xf=AC.createGain();a.preservesPitch=true;
 src.connect(lo);lo.connect(mi);mi.connect(hi);hi.connect(vol);vol.connect(xf);xf.connect(master);return{i,a,lo,mi,hi,vol,xf,t:null,url:null,mixing:0}});
const el=d=>$('#d'+d.i);
$('#decks').innerHTML=D.map(d=>`<div class="deck" id="d${d.i}" style="--c:${d.i?'#d9b26f':'#e58aa8'}"><div class="dh"><b>${'AB'[d.i]}</b><span class="tt">Vacío — carga una pista desde la biblioteca</span><span class="tm">0:00 / 0:00</span></div>
<div class="dm"><div class="platter"><i></i></div><div class="sl">${[['lo','GRAVES',-24,12,0,1],['mi','MEDIOS',-24,12,0,1],['hi','AGUDOS',-24,12,0,1],['tp','TEMPO',-8,8,0,.1],['vol','VOL',0,1,1,.01]].map(([k,n,a,b,v,s])=>`<label>${n}<input type="range" data-k="${k}" min="${a}" max="${b}" value="${v}" step="${s}" aria-label="${n} deck ${'AB'[d.i]}"></label>`).join('')}</div></div>
<input class="seek" data-k="seek" type="range" min="0" max="1000" value="0" aria-label="Posición"><div class="tb"><button class="cue">⏮ CUE</button><button class="pl">▶ PLAY</button><button class="nx">⏭ Sig.</button></div></div>`).join('');
function setX(x){$('#xf').value=x;D[0].xf.gain.value=Math.cos(x*Math.PI/2);D[1].xf.gain.value=Math.sin(x*Math.PI/2)}
function fade(to,s,cb){clearInterval(ft);const x0=+$('#xf').value,t0=performance.now();ft=setInterval(()=>{const p=Math.min(1,(performance.now()-t0)/(s*1000));setX(x0+(to-x0)*p);if(p>=1){clearInterval(ft);cb&&cb()}},50)}
async function load(d,id){const m=S.tracks.find(t=>t.id===id),r=await tx('readonly',s=>s.get(id));if(!r?.blob){toast(`Falta el archivo “${m?.name}”. Vuelve a importarlo.`);return false}
 d.a.pause();if(d.url)URL.revokeObjectURL(d.url);d.url=URL.createObjectURL(r.blob);d.a.src=d.url;d.t=m;d.mixing=0;el(d).querySelector('.tt').textContent=m.name;lib();return true}
async function play(d){await AC.resume();try{await d.a.play()}catch{toast('No se pudo reproducir. Prueba convertir a MP3.')}}
const tog=d=>d.t?(d.a.paused?play(d):d.a.pause()):toast('Carga una pista en el deck '+'AB'[d.i]);
function nextOf(t){const l=S.tracks.filter(x=>x.segmentId===t.segmentId),i=l.findIndex(x=>x.id===t.id);return l.length>1?l[(i+1)%l.length]:null}
async function mix(from,auto){const to=D[1-from.i];if(auto||!to.t){const n=from.t&&nextOf(from.t);if(n&&!await load(to,n.id)){from.mixing=0;return}}
 if(!to.t){toast('No hay otra pista para mezclar');from.mixing=0;return}to.a.paused&&await play(to);fade(to.i,+$('#secs').value,()=>{from.a.pause();from.mixing=0})}
$('#mix').onclick=()=>mix(D[+$('#xf').value<.5?0:1],false);
$('#xf').oninput=e=>{clearInterval(ft);setX(+e.target.value)};
$('#decks').addEventListener('input',e=>{const t=e.target,k=t.dataset.k;if(!k)return;const d=D[+t.closest('.deck').id[1]],v=+t.value;
 if(k==='vol')d.vol.gain.value=v;else if(k==='tp')d.a.playbackRate=1+v/100;else if(k==='seek'){if(d.a.duration)d.a.currentTime=d.a.duration*v/1000}else d[k].gain.value=v});
$('#decks').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=D[+b.closest('.deck').id[1]];
 if(b.classList.contains('pl'))tog(d);else if(b.classList.contains('cue'))d.a.currentTime=0;else if(b.classList.contains('nx')){const n=d.t&&nextOf(d.t);n?load(d,n.id):toast('No hay siguiente pista en este momento')}});
/* Lógica periódica (sigue funcionando con la pestaña en segundo plano) */
setInterval(()=>D.forEach(d=>{const a=d.a,e=el(d);e.querySelector('.tm').textContent=fmt(a.currentTime)+' / '+fmt(a.duration);const s=e.querySelector('.seek');if(a.duration&&document.activeElement!==s)s.value=a.currentTime/a.duration*1000;
 e.classList.toggle('on',!a.paused);e.querySelector('.pl').textContent=a.paused?'▶ PLAY':'Ⅱ PAUSA';
 if($('#auto').checked&&!a.paused&&a.duration&&!d.mixing&&a.duration-a.currentTime<=+$('#secs').value+.5){d.mixing=1;mix(d,true)}}),250);
/* Silencio de emergencia */
$('#mute').onclick=()=>{muted=!muted;master.gain.setTargetAtTime(muted?0:1,AC.currentTime,.25);$('#mute').classList.toggle('on',muted);$('#mute').textContent=muted?'🔇 SONIDO OFF — tocar para volver':'■ SILENCIO'};
/* Pads con sonidos sintetizados (sin archivos) */
function fx(n){const t=AC.currentTime,g=AC.createGain();g.connect(master);AC.resume();const osc=(ty,f)=>{const o=AC.createOscillator();o.type=ty;o.frequency.setValueAtTime(f,t);o.connect(g);return o};
 if(n==0){[415,523,622].forEach(f=>{const o=osc('sawtooth',f);o.start(t);o.stop(t+1.2)});g.gain.setValueAtTime(.18,t);g.gain.setValueAtTime(.18,t+.9);g.gain.linearRampToValueAtTime(0,t+1.1)}
 if(n==1){const o=osc('sawtooth',500);o.frequency.linearRampToValueAtTime(1300,t+.6);o.frequency.linearRampToValueAtTime(500,t+1.2);o.frequency.linearRampToValueAtTime(1300,t+1.8);g.gain.setValueAtTime(.15,t);g.gain.linearRampToValueAtTime(0,t+2);o.start(t);o.stop(t+2)}
 if(n==2){const o=osc('sawtooth',120);o.frequency.exponentialRampToValueAtTime(2400,t+3);g.gain.setValueAtTime(.01,t);g.gain.linearRampToValueAtTime(.2,t+3);g.gain.linearRampToValueAtTime(0,t+3.1);o.start(t);o.stop(t+3.2)}
 if(n==3){const b=AC.createBuffer(1,AC.sampleRate*3,AC.sampleRate),c=b.getChannelData(0);for(let i=0;i<c.length;i++)c[i]=(Math.random()*2-1)*(Math.random()<.02?1:.15)*(1-i/c.length);const s=AC.createBufferSource(),f=bq('bandpass',2500);s.buffer=b;s.connect(f);f.connect(g);g.gain.value=.6;s.start(t)}
}
$('#pads').onclick=e=>{const b=e.target.closest('button');if(b)fx([...$('#pads').children].indexOf(b))};
/* Biblioteca */
function lib(){$('#tabs').innerHTML=S.segs.map((s,i)=>`<button data-i="${i}" class="${i==seg?'on':''}">${esc(s.name)} <small>${S.tracks.filter(t=>t.segmentId===s.id).length}</small></button>`).join('');
 const l=S.tracks.filter(t=>t.segmentId===S.segs[seg].id);$('#list').innerHTML=l.length?l.map(t=>`<div class="tr ${D[0].t?.id===t.id?'la':D[1].t?.id===t.id?'lb':''}" data-id="${t.id}"><span>${esc(t.name)}</span><small>${fmt(t.duration)}</small><button data-a="0">A</button><button data-a="1">B</button><button data-a="x" aria-label="Quitar">×</button></div>`).join(''):'<p><small>Sin pistas en este momento. Pulsa “Agregar música”.</small></p>'}
$('#tabs').onclick=e=>{const b=e.target.closest('button');if(b){seg=+b.dataset.i;lib()}};
$('#list').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const id=b.closest('.tr').dataset.id,a=b.dataset.a;
 if(a==='x'){const t=S.tracks.find(x=>x.id===id);if(!confirm(`¿Quitar “${t.name}” de la biblioteca? El archivo original no se borra.`))return;await tx('readwrite',s=>s.delete(id));S.tracks=S.tracks.filter(x=>x.id!==id);D.forEach(d=>d.t?.id===id&&(d.a.pause(),d.t=null,el(d).querySelector('.tt').textContent='Vacío'));save();lib()}
 else{const d=D[+a];if(!d.a.paused&&!confirm(`El deck ${'AB'[d.i]} está sonando. ¿Cambiar la pista?`))return;await load(d,id)}};
const probe=f=>new Promise(r=>{const u=URL.createObjectURL(f),a=new Audio(),e=()=>{URL.revokeObjectURL(u);r(isFinite(a.duration)?a.duration:0)};a.preload='metadata';a.onloadedmetadata=e;a.onerror=e;setTimeout(e,3000);a.src=u});
$('#imp').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{let n=0;for(const f of e.target.files){if(!/^audio\//.test(f.type)&&!/\.(mp3|m4a|mp4|aac|wav|ogg|opus|flac)$/i.test(f.name))continue;if(S.tracks.some(t=>t.originalName===f.name&&t.size===f.size))continue;
 const m={id:'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:f.name.replace(/\.[^.]+$/,''),originalName:f.name,size:f.size,type:f.type,duration:await probe(f),segmentId:S.segs[seg].id,addedAt:Date.now()};
 try{await tx('readwrite',s=>s.put({...m,blob:f}));S.tracks.push(m);n++}catch{toast('Sin espacio para '+f.name)}}e.target.value='';save();lib();toast(n?`${n} pista(s) agregadas`:'No se agregaron pistas nuevas')};
document.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)&&document.activeElement.type!=='range')return;const k=e.key.toLowerCase();
 if(k==='q')tog(D[0]);else if(k==='p')tog(D[1]);else if(k==='m')$('#mute').click();else if(e.key==='ArrowLeft'){e.preventDefault();setX(Math.max(0,+$('#xf').value-.05))}else if(e.key==='ArrowRight'){e.preventDefault();setX(Math.min(1,+$('#xf').value+.05))}});
document.addEventListener('pointerdown',()=>AC.resume(),{once:true});
/* Espectro */
const cv=$('#spec'),cx=cv.getContext('2d'),buf=new Uint8Array(an.frequencyBinCount);
(function draw(){an.getByteFrequencyData(buf);cx.clearRect(0,0,cv.width,cv.height);const w=cv.width/buf.length;buf.forEach((v,i)=>{const h=v/255*cv.height;cx.fillStyle=`hsl(${340-i*.9},70%,65%)`;cx.fillRect(i*w,cv.height-h,w-1,h)});requestAnimationFrame(draw)})();
(async()=>{try{db=await idb()}catch{alert('Este navegador no permitió abrir la biblioteca local. Usa Chrome o Edge actualizado.');return}
 navigator.storage?.persist?.();const ids=new Set(await tx('readonly',s=>s.getAllKeys()).catch(()=>[]));S.tracks.forEach(t=>t.missing=!ids.has(t.id));setX(0);lib();
 if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{})})();
})();
