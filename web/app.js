import * as T from './theory.js';import{align}from'./lyrics.js';
const small=matchMedia('(max-width:900px)'),$=i=>document.getElementById(i),E=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e},code=new URLSearchParams(location.search).get('code');
let ws,S={},songs=[],song=null,lines=[],partial=[],chords=[],key=null,locked=null,on=false,live={chord:null},clock=null,playing=false,pick=null,last=null,shown='',lineEls=[],nowLine=-1,hold=0,prefs={zoom:1,rom:false,shift:0,easy:false,...JSON.parse(localStorage.getItem('keysmate')||'{}')};
const send=(d,o={})=>ws?.readyState===1&&ws.send(JSON.stringify({do:d,...o})),t=()=>performance.now()/1000;
const keyNow=()=>locked||song?.key||key,sh=()=>{const k=keyNow();return prefs.easy&&k?-T.easy(k).button:prefs.shift},dk=()=>T.move(keyNow(),sh()),dc=c=>T.move(c,sh());
const pos=()=>clock?clock.pos+(clock.run?t()-clock.at:0):null;
function tip(x,b,f){const e=$('tip');e.firstChild.textContent=x;const k=e.lastChild;k.hidden=!b;k.textContent=b||'';k.onclick=()=>{e.style.display='none';f()};e.style.display='flex';clearTimeout(tip.t);tip.t=setTimeout(()=>e.style.display='none',b?15000:4500)}
function go(){ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/ws${code?'?code='+encodeURIComponent(code):''}`);ws.onmessage=e=>msg(JSON.parse(e.data));ws.onclose=()=>{$('status').textContent='Keys Mate is not running. Start it again.';$('status').className='bad';on=false;setTimeout(go,1500)}}
function msg(m){
  if(m.settings){S=m.settings;settings(m)}if(m.songs){songs=m.songs;list()}if(m.devices)$('device').replaceChildren(...[['','Default microphone'],...m.devices.map(d=>[d.id,d.name])].map(([v,x])=>{const o=E('option',x);o.value=v;o.selected=String(S.device??'')===String(v);return o}));
  if(m.fresh&&!song){lines=[];partial=[];chords=[];key=null;clock=null;draw()}
  if(m.status){on=!!m.status.on;$('status').textContent=m.status.text;$('status').className=m.status.ok?'':'bad';$('mic').textContent=on?'Stop':'Listen';$('mic').className=on?'main rec':'main';buttons()}
  if(m.song){open(m.song)}if(m.saved&&song&&!song.id)song.id=m.saved;
  if(m.words&&!song){lines=lines.slice(0,m.words.from).concat(m.words.lines);partial=m.words.partial;draw()}
  if(m.music){live=m.music;if(live.key)key=live.key;if(!song){chords=chords.slice(0,live.first).concat(live.chords);clock={pos:live.now,at:t(),run:on};attach()}side();}
  if(m.place&&song&&!playing){clock={pos:m.place.pos,at:t(),run:true}}
  if(m.guess&&!song)tip(`This sounds like “${m.guess.title}”.`,'Open it',()=>send('open',{id:m.guess.id}));
  if(m.import){if(m.import.done){$('upt').textContent='';$('up').disabled=false;tip('The chord sheet is ready.','Open it',()=>{$('dsongs').close();send('open',{id:m.import.done})})}else{$('upt').textContent=m.import.text||m.import.error;if(m.import.error)$('up').disabled=false}}
  if(m.addresses)S.addr=m.addresses;if(m.error)tip('That did not work: '+m.error);if(m.addresses||m.settings)net();
  tick()}
function open(s){song=s;lines=s.lines;partial=[];chords=s.chords;key=s.key;locked=null;playing=false;clock={pos:0,at:t(),run:false};$('dsongs').close();draw();side();buttons();if(!on)$('status').textContent='Press Play along, or Listen to follow the singing'}
function close(){send('close');song=null;lines=[];chords=[];partial=[];clock=null;playing=false;key=null;draw();side();buttons()}
function buttons(){$('name').textContent=song?song.title:'';$('play').hidden=!song;$('play').textContent=playing?'Pause':'Play along';$('edit').hidden=$('lyr').hidden=!song;$('keep').hidden=!!song||!lines.length&&!chords.length}
// ---- sheet
function word(x,i,j){const w=E('div',null,'w'),c=E('div',null,'c'),b=E('div',prefs.rom?T.roman(x[2]):x[2]);w.append(c,b);w._c=c;w._t=x[0];w.onclick=e=>{if(editing()){editWord(i,j,e.target._ch)}else if(song&&!e.target._ch){clock={pos:x[0]-.1,at:t(),run:playing};tick()}};return w}
const editing=()=>$('edit').getAttribute('aria-pressed')==='true';
function draw(){const sh=$('sheet');sh.classList.toggle('edit',editing());lineEls=[];nowLine=-1;shown='';
  if(!lines.length&&!partial.length&&!chords.length){const e=E('div',null);e.id='empty';e.append(E('b','Ready for a song'),E('p','Press Listen and sing or play near the microphone. The scale and the chords appear within a few seconds, and the words about two seconds after they are sung.'),E('p','Save the song, and next time Keys Mate knows the chords before they come. For the best chord sheet, open Songs and add a recording.'));sh.replaceChildren(e);return buttons()}
  const all=[...lines,...partial],els=[];const intro=E('div',null,'ln');intro.append(word([0,0,''],-1,0));els.push(intro);
  all.forEach((l,i)=>{const d=E('div',null,'ln'+(i>=lines.length?' part':''));d.lang=song?.lang||S.lang;l.forEach((x,j)=>d.append(word(x,i,j)));d._t=l[0][0];els.push(d)});intro._t=-1;lineEls=els;sh.replaceChildren(...els);attach();buttons()}
function attach(){if(!lineEls.length){if(chords.length)draw();return}const ws=lineEls.flatMap(l=>[...l.children]).filter(w=>!w._extra);lineEls.forEach(l=>l.querySelectorAll('.w').forEach(w=>{if(w._extra)w.remove();else w._c.replaceChildren()}));
  const st=ws.map(w=>w._t-.25);st[0]=-1;
  chords.forEach((c,n)=>{let i=0;while(i+1<ws.length&&st[i+1]<=c[0])i++;const s=E('span',T.chordName(dc(c.slice(2)),dk()));s._ch=c;s._n=n;s.onclick=e=>{if(!editing()){e.stopPropagation();hold=t()+3;current(c.slice(2))}};ws[i]._c.append(s)});
  // every line starts with the chord that is still sounding
  lineEls.forEach(l=>{const w=l.children[0];if(l._t>=0&&w&&!w._c.children.length){const c=chords.findLast(c=>c[0]<=w._t+.25&&c[1]>w._t);if(c){const s=E('span',T.chordName(dc(c.slice(2)),dk()));s._ch=c;w._c.append(s)}}});
  lineEls[0].hidden=!ws[0]._c.children.length}
// ---- chord now
function tick(){const p=pos();let c=null,n=null;
  if(song&&p!=null&&(playing||clock.run)){const i=chords.findLastIndex(c=>c[0]<=p+.05);c=i>=0?chords[i]:null;n=chords[i+1];if(p>(song.length||1e9)){playing=false;clock.run=false;buttons()}}
  else if(!song){const k=live.chord&&on?live.chord:null;if(k){c=[0,0,...k]}}
  else if(song){c=(on&&live.chord)?[0,0,...live.chord]:chords.findLast(c=>c[0]<=(p||0)+.05)||chords[0];if(!on&&c)n=chords[chords.indexOf(c)+1]}
  if(t()>hold)current(c?c.slice(2):null);
  $('nextc').replaceChildren(...(n?['Next ',E('b',T.chordName(dc(n.slice(2)),dk())),p!=null&&clock.run&&n[0]-p<9?` in ${Math.max(0,Math.ceil(n[0]-p))} s`:'']:[]));
  document.querySelectorAll('.c span.on').forEach(s=>{if(s._ch!==c)s.classList.remove('on')});if(c&&p!=null)document.querySelectorAll('.c span').forEach(s=>{if(s._ch===c)s.classList.add('on')});
  let l=-1;if(p!=null)lineEls.forEach((e,i)=>{if(!e.hidden&&e._t-.4<=p)l=i});if(!song&&lineEls.length&&on)l=lineEls.length-1;
  if(l!==nowLine&&l>=0){lineEls[nowLine]?.classList.remove('now');const e=lineEls[l];e.classList.add('now');nowLine=l;if(!editing())$('sheet').scrollTo({top:e.offsetTop-$('sheet').clientHeight*.3})}}
function current(c){const k=dk(),d=c&&dc(c),id=JSON.stringify([d,k]);if(id===shown)return;shown=id;
  $('big').textContent=d?T.chordName(d,k):'–';$('notes').textContent=d?T.chordNotes(d,k).join(' – '):'';
  const h=d?T.hands(d,last):null;if(h)last=h.right.map(x=>x[0]);$('shape').textContent=h?h.shape:'chord';board(h,k);
  document.querySelectorAll('#fam button').forEach(b=>{const o=!!d&&b._c[0]===d[0]&&b._c[1]===d[1];b.classList.toggle('on',o);if(o&&small.matches){const s=document.querySelector('aside');s.scrollTo({left:b.getBoundingClientRect().left-s.getBoundingClientRect().left+s.scrollLeft-s.clientWidth/2,behavior:'smooth'})}})}
// ---- keyboard: C2 to C6
const WH=[0,2,4,5,7,9,11],NS='http://www.w3.org/2000/svg',el=(n,a,x)=>{const e=document.createElementNS(NS,n);for(const i in a)e.setAttribute(i,a[i]);if(x!=null)e.textContent=x;return e},tall=matchMedia('(max-width:600px) and (orientation:portrait)');let lastBoard=[null,null];
function board(h,k){lastBoard=[h,k];const m={};if(h){h.left.forEach(([p,f])=>m[p]=['left',f]);h.right.forEach(([p,f])=>m[p]=['right',f])}if(tall.matches){const hand=n=>Object.fromEntries(Object.entries(m).filter(x=>x[1][0]===n));keys($('kb'),36,59,hand('left'),k,136);keys($('kb2'),59,84,hand('right'),k,136)}else keys($('kb'),36,84,m,k)}
function keys(s,lo,hi,m,k,Z=180){const W=40,whites=[],blacks=[];let x=0;for(let p=lo;p<=hi;p++){const a=m[p],w=WH.includes(p%12),X=w?x:x-14;if(w)x+=W;else if(p===lo)continue;const H=w?Z:Math.round(Z*.62),B=w?W:28,g=[el('path',{d:`M${X+1} 0h${B-2}v${H-7}q0 6-6 6h${14-B}q-6 0-6-6z`,fill:a?`var(--${a[0]})`:w?'#fffdfa':'#1d1012'})];if(!w&&!a)g.push(el('path',{d:`M${X+5} 0h${B-10}v${H-16}h${10-B}z`,fill:'#3a2629'}));
    if(a)g.push(el('text',{x:X+B/2,y:H-(w?36:32),'text-anchor':'middle','font-size':w?21:16,'font-weight':700,fill:'#fff'},T.noteName(p,k)),el('text',{x:X+B/2,y:H-14,'text-anchor':'middle','font-size':w?19:15,fill:'#fff'},a[1]));else if(w&&p%12===0)g.push(el('text',{x:X+B/2,y:H-14,'text-anchor':'middle','font-size':15,fill:'#8b7a7c'},'C'));(w?whites:blacks).push(...g)}
  s.setAttribute('viewBox',`0 0 ${x} ${Z}`);s.replaceChildren(...whites,el('rect',{x:0,y:0,width:x,height:5,fill:'#4a0508',opacity:.55}),...blacks)}
tall.onchange=()=>board(...lastBoard);
function side(){const k=dk(),K=keyNow(),id=JSON.stringify([k,K,song?.suggested,live.solo,live.tempo,prefs]);if(id===side.id)return;side.id=id;
  const sug=song?song.suggested:live.solo,tp=song?song.tempo:live.tempo;$('kl').textContent='Scale'+(tp?`, ${tp} beats a minute`:'');$('key').textContent=T.keyName(k)||'–';$('scale').textContent=k?T.scale(k).join('  '):'';
  $('fam').replaceChildren(...(k?T.family(k):[]).map(f=>{const b=E('button');b.className=f.main?'main1':'';b._c=f.chord;b.append(E('b',T.chordName(f.chord,k)),E('i',f.roman),E('span',T.chordNotes(f.chord,k).join(' ')));b.onclick=()=>{hold=t()+4;current(T.move(f.chord,-sh()))};return b}));
  const e=K&&T.easy(K);$('easyt').textContent=(prefs.easy&&e?`Play in ${T.keyName(e.play)} and set TRANSPOSE on your keyboard to ${e.button>0?'+':''}${e.button}. It will sound in ${T.keyName(K)}. `:'')+(sug&&K?'Only singing is heard, so these chords are suggestions.':'');$('shift').disabled=prefs.easy;shown='';attach()}
// ---- songs, settings, editing
function list(){$('list').replaceChildren(...(songs.length?songs.map(s=>{const d=E('div',null,'song'),o=E('button',s.title+(s.key?', '+T.keyName(s.key):'')),x=E('button','Delete');o.onclick=()=>send('open',{id:s.id});x.onclick=()=>{if(x.textContent==='Delete'){x.textContent='Really delete?';setTimeout(()=>x.textContent='Delete',3000)}else{send('delete',{id:s.id});if(song?.id===s.id)close()}};d.append(o,x);return d}):[E('p','No songs yet.','hint')]));if(song){const b=E('button','Close this song and listen to a new one');b.onclick=()=>{close();$('dsongs').close()};$('list').append(b)}}
function settings(){$('lang').value=S.lang;$('mode').value=S.mode;$('net').checked=S.network}
function net(){const a=(S.addr||[]).map(x=>`http://${x}:${location.port}/?code=${S.code}`);$('netp').textContent=S.network?'Restart Keys Mate, then open this on the tablet (same Wi-Fi): '+(a.join('  or  ')||'no network found')+'. The microphone of this computer is used.':'The sound is still taken from this computer; the tablet only shows the page.'}
function editWord(i,j,ch){const x=i>=0?lines[i][j]:null;if(!x&&!ch)return;const at=ch||chords.find(c=>c[0]>=x[0]-.25&&c[0]<(lines[i][j+1]?.[0]??x[1]+1)-.25);pick={x,ch:at,c:at?at.slice(2):null};$('cht').textContent=x?'Word and chord':'Chord';$('wl').hidden=!x;$('word').value=x?x[2]:'';$('typed').value=at?T.chordName(dc(at.slice(2)),dk()):'';$('chdel').hidden=!at;const k=dk();$('picks').replaceChildren(...(k?T.family(k):[]).map(f=>{const b=E('button',T.chordName(f.chord,k));b.onclick=()=>$('typed').value=b.textContent;return b}));$('dch').showModal()}
function store(){chords.sort((a,b)=>a[0]-b[0]);for(let i=0;i<chords.length-1;i++)chords[i][1]=chords[i+1][0];song.chords=chords;song.lines=lines;send('save',{song});draw();side();tick();$('dch').close()}
$('chok').onclick=()=>{const v=$('typed').value.trim(),c=v?T.parseChord(v):null;if(v&&!c)return tip('Type a chord like G, Am or Bb.');if(c){const r=T.move(c,-sh());if(pick.ch){pick.ch[2]=r[0];pick.ch[3]=r[1]}else chords.push([pick.x[0],pick.x[1]+1,...r])}if(pick.x&&$('word').value.trim())pick.x[2]=$('word').value.trim();store()};
$('lyr').onclick=()=>{$('lyrt').value=lines.map(l=>l.map(w=>w[2]).join(' ')).join('\n');$('dlyr').showModal()};$('lyrok').onclick=()=>{const t=$('lyrt').value;if(!t.trim())return tip('Paste the words first.');song.raw||=lines;const n=align(t,song.raw,chords[0]?.[0]||0,song.length||chords.at(-1)?.[1]||60);if(!n.length)return tip('Paste the words first.');lines=n;$('dlyr').close();store();tip('The words are on the music. Press Play along to check them.')};
$('chdel').onclick=()=>{chords=chords.filter(c=>c!==pick.ch);store()};
$('mic').onclick=()=>{if(on)send('listen',{on:false});else{playing=false;if(clock)clock.run=false;send('listen',{on:true})}};$('play').onclick=()=>{if(playing){clock={pos:pos(),at:t(),run:false};playing=false}else{if(on)send('listen',{on:false});let p=pos()||0;if(p>=(song.length||1e9)-1)p=0;clock={pos:p,at:t(),run:true};playing=true}$('status').textContent=playing?'Playing along at the speed of the recording':'Paused';buttons();tick()};
$('keep').onclick=()=>{const n=prompt('Name of the song',(lines[0]||[]).slice(0,4).map(w=>w[2]).join(' '));if(n!=null){if(on)send('listen',{on:false});send('keep',{title:n})}};$('edit').onclick=()=>{$('edit').setAttribute('aria-pressed',!editing());$('sheet').classList.toggle('edit',editing());if(editing())tip('Press a word to change it or its chord.')};
$('songs').onclick=()=>{list();$('dsongs').showModal()};$('set').onclick=()=>$('dset').showModal();document.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
for(const i of['lang','mode'])$(i).onchange=e=>send('set',{values:{[i]:e.target.value}});$('device').onchange=e=>send('set',{values:{device:e.target.value===''?null:+e.target.value}});$('net').onchange=e=>send('set',{values:{network:e.target.checked}});
$('up').onclick=async()=>{const f=$('file').files[0];if(!f)return $('upt').textContent='Choose a recording first.';const d=new FormData();d.append('file',f);$('up').disabled=true;$('upt').textContent='Sending…';try{const r=await(await fetch('/upload'+(code?'?code='+encodeURIComponent(code):''),{method:'POST',body:d})).json();if(r.error)throw Error(r.error)}catch(e){$('upt').textContent=String(e.message);$('up').disabled=false}};
const pr=()=>{localStorage.setItem('keysmate',JSON.stringify(prefs));document.body.style.setProperty('--z',prefs.zoom);side();draw();tick()};
$('lock').replaceChildren(...[['','Found by listening'],...['','m'].flatMap(q=>[...Array(12).keys()].map(r=>[r+','+q,T.keyName([r,q])]))].map(([v,x])=>{const o=E('option',x);o.value=v;return o}));$('lock').onchange=e=>{const v=e.target.value.split(',');const k=e.target.value?[+v[0],v[1]]:null;if(song){if(k){song.key=k;send('save',{song})}}else{locked=k;send('lock',{key:k})}side();tick()};
$('shift').replaceChildren(...[...Array(12).keys()].map(i=>i-5).map(n=>{const o=E('option',n?`${n>0?'+':''}${n} half steps`:'No change');o.value=n;return o}));$('shift').value=prefs.shift;$('shift').onchange=e=>{prefs.shift=+e.target.value;pr()};$('easy').checked=prefs.easy;$('easy').onchange=e=>{prefs.easy=e.target.checked;pr()};$('zoom').value=prefs.zoom;$('zoom').oninput=e=>{prefs.zoom=+e.target.value;pr()};$('rom').checked=prefs.rom;$('rom').onchange=e=>{prefs.rom=e.target.checked;pr()};
const place=()=>{(small.matches?$('dset'):document.querySelector('aside')).append($('opts'));$('oh').hidden=!small.matches};small.onchange=place;place();
document.body.style.setProperty('--z',prefs.zoom);board(null,null);draw();go();setInterval(tick,100);window.__k={open,send,get song(){return song},pos};
