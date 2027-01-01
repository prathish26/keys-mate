// Chords, scales and hands. Pitch class 0 = C. A chord or key is [root, ''|'m'].
const LET='CDEFGAB',NAT=[0,2,4,5,7,9,11],mod=(a,n=12)=>((a%n)+n)%n;
export const MAJOR=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'],MINOR=['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'];
export const keyName=k=>k?(k[1]?MINOR:MAJOR)[k[0]]+(k[1]?' minor':' major'):'';
const pcOf=n=>mod(NAT[LET.indexOf(n[0])]+(n.match(/#/g)||[]).length-(n.match(/b/g)||[]).length);
const spell=(l,pc)=>{const d=mod(pc-NAT[l]+6)-6;return LET[l]+(d<0?'b'.repeat(-d):'#'.repeat(d))};
export function scale(k){const t=(k[1]?MINOR:MAJOR)[k[0]],l=LET.indexOf(t[0]);return(k[1]?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11]).map((s,i)=>spell(mod(l+i,7),mod(k[0]+s)))}
export function noteName(pc,k){const s=k&&scale(k).find(n=>pcOf(n)===mod(pc));if(s)return s;const flat=k&&scale(k).some(n=>n[1]==='b');return(flat?['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B']:['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'])[mod(pc)]}
export const chordName=(c,k)=>noteName(c[0],k)+c[1];
export const pcs=c=>[c[0],mod(c[0]+(c[1]?3:4)),mod(c[0]+7)];
export function chordNotes(c,k){const r=noteName(c[0],k),l=LET.indexOf(r[0]),p=pcs(c);return[r,spell(mod(l+2,7),p[1]),spell(mod(l+4,7),p[2])]}
export const parseChord=t=>{const m=/^\s*([A-Ga-g])([#b]?)(m?)\s*$/.exec(t);return m?[pcOf(m[1].toUpperCase()+m[2]),m[3]]:null};
const ROM=['I','II','III','IV','V','VI','VII'];
export function family(k){const s=k[1]?[[0,'m',1],[3,''],[5,'m',1],[7,'m',1],[7,'',1],[8,''],[10,'']]:[[0,'',1],[2,'m'],[4,'m'],[5,'',1],[7,'',1],[9,'m']];const deg=k[1]?{0:0,3:2,5:3,7:4,8:5,10:6}:{0:0,2:1,4:2,5:3,7:4,9:5};
  return s.map(([a,q,main])=>({chord:[mod(k[0]+a),q],main:!!main,roman:q?ROM[deg[a]].toLowerCase():ROM[deg[a]],relative:!k[1]&&a===9||!!k[1]&&a===3}))}
export const relative=k=>k[1]?[mod(k[0]+3),'']:[mod(k[0]+9),'m'];
export const move=(c,n)=>c?[mod(c[0]+n),c[1]]:c;
// Left hand: root and its octave. Right hand: the shape of the chord nearest to the last one.
export function hands(c,last){const low=36+c[0],left=[[low,5],[low+12,1]],p=pcs(c),mid=last&&last.length?last.reduce((a,x)=>a+x,0)/last.length:66;let best=null;
  for(let inv=0;inv<3;inv++)for(const o of[48,60,72]){const r=[0,1,2].map(i=>p[(inv+i)%3]);let n=[o+r[0]];for(let i=1;i<3;i++){let x=n[i-1]+mod(r[i]-r[i-1]);n.push(x)}
    if(n[0]<59||n[2]>81)continue;const d=Math.abs(n.reduce((a,x)=>a+x,0)/3-mid);if(!best||d<best.d-1e-6)best={d,n,inv}}
  const f=[[1,3,5],[1,2,5],[1,3,5]][best.inv];return{left,right:best.n.map((x,i)=>[x,f[i]]),shape:['root position','1st inversion','2nd inversion'][best.inv]}}
// Transpose button on the keyboard: play in an easy key while the sound stays in the real key.
export function easy(k){const to=k[1]?9:0,up=mod(k[0]-to);return{play:[to,k[1]],button:up>6?up-12:up}}
const V={'அ':'a','ஆ':'aa','இ':'i','ஈ':'ee','உ':'u','ஊ':'oo','எ':'e','ஏ':'ae','ஐ':'ai','ஒ':'o','ஓ':'o','ஔ':'au'},S={'ா':'aa','ி':'i','ீ':'ee','ு':'u','ூ':'oo','ெ':'e','ே':'ae','ை':'ai','ொ':'o','ோ':'o','ௌ':'au'},C={'க':'k','ங':'ng','ச':'s','ஞ':'nj','ட':'d','ண':'n','த':'th','ந':'n','ப':'p','ம':'m','ய':'y','ர':'r','ல':'l','வ':'v','ழ':'zh','ள':'l','ற':'r','ன':'n','ஜ':'j','ஷ':'sh','ஸ':'s','ஹ':'h'};
export function roman(w){let o='';const a=[...w];for(let i=0;i<a.length;i++){const c=a[i];if(V[c]){o+=V[c];continue}if(!C[c]){o+=c;continue}const n=a[i+1],prev=a[i-1]==='்'?a[i-2]:null;let x=C[c];
  if(c==='க'&&prev!=='க'&&i)x='g';if(c==='ச'&&(prev==='ச'||n==='்'))x='ch';if(c==='ச'&&prev==='ஞ')x='j';if(c==='ஞ'&&n==='்'&&a[i+2]==='ச')x='n';if(c==='ப'&&i&&prev!=='ப'&&n!=='்')x='b';if(c==='ட'&&(prev==='ட'||n==='்'))x='t';if(c==='த'&&prev==='ந')x='dh';if(c==='ங'&&a[i+2]==='க')x='n';if(c==='ற'&&n==='்'&&a[i+2]==='ற')x='t';else if(c==='ற'&&prev==='ற')x='r';if(c==='த'&&n==='்'&&a[i+2]==='த')x='t';
  o+=x;if(n==='்')i++;else if(S[n]){o+=S[n];i++}else o+='a'}return o}
