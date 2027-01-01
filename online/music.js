// The chord engine of Keys Mate (engine/music.py) for the browser. Same steps, same numbers. Pitch class 0 = C; a chord or key is [root, ''|'m'].
export const SR=16000,WIN=8192,HOP=1600,STEP=HOP/SR,LOW=33,HIGH=92,NP=HIGH-LOW+1;const PER=3,NB=(HIGH+30-LOW+1)*PER,mod=(a,n=12)=>((a%n)+n)%n;
const hann=n=>Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1))),W=hann(WIN);
// ---- real FFT magnitudes
const plans={};function plan(n){if(plans[n])return plans[n];const r=new Uint32Array(n),b=Math.log2(n),c=new Float64Array(n/2),s=new Float64Array(n/2);for(let i=0;i<n;i++){let x=i,y=0;for(let k=0;k<b;k++){y=y<<1|x&1;x>>=1}r[i]=y}for(let i=0;i<n/2;i++){c[i]=Math.cos(2*Math.PI*i/n);s[i]=-Math.sin(2*Math.PI*i/n)}return plans[n]={r,c,s}}
export function fft(re,im){const n=re.length,{r,c,s}=plan(n);for(let i=0;i<n;i++){const j=r[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let h=1;h<n;h*=2)for(let i=0,st=n/h/2;i<n;i+=2*h)for(let k=0;k<h;k++){const a=i+k,b=a+h,wr=c[k*st],wi=s[k*st],x=re[b]*wr-im[b]*wi,y=re[b]*wi+im[b]*wr;re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y}}
function mags(x,at,win,w){const re=new Float64Array(win),im=new Float64Array(win);for(let i=0;i<win;i++)re[i]=x[at+i]*w[i];fft(re,im);const m=new Float64Array(win/2+1);for(let i=0;i<m.length;i++)m[i]=Math.hypot(re[i],im[i]);return m}
// ---- narrow bands, notes with overtones
const C=Float64Array.from({length:NB},(_,i)=>LOW-1+i/PER);let bankTune=null,bank=null;
function getBank(tune){if(bankTune===tune)return bank;bank=[];for(const c of C){const k=[],v=[];let t=0;for(let f=1;f<=WIN/2;f++){const m=69+12*Math.log2(f*SR/WIN/440)-tune,b=Math.exp(-.5*((m-c)/.22)**2);t+=b;if(b>1e-9){k.push(f);v.push(b)}}t=Math.max(t,1e-6);bank.push([k,v.map(x=>x/t)])}bankTune=tune;return bank}
const D=[];for(let i=0;i<NP;i++){const d=new Float64Array(NB);for(let h=1;h<9;h++)for(let j=0;j<NB;j++)d[j]+=.72**(h-1)*Math.exp(-.5*((C[j]-(LOW+i)-12*Math.log2(h))/.3)**2);const n=Math.hypot(...d);D.push(d.map(x=>x/n))}
const G=D.map(a=>D.map(b=>a.reduce((s,x,i)=>s+x*b[i],0)));
function solve(P,b){const n=P.length,L=P.map(()=>new Float64Array(n)),y=new Float64Array(n);for(let i=0;i<n;i++){for(let j=0;j<=i;j++){let s=G[P[i]][P[j]];for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];L[i][j]=i===j?Math.sqrt(Math.max(s,1e-14)):s/L[j][j]}let s=b[P[i]];for(let k=0;k<i;k++)s-=L[i][k]*y[k];y[i]=s/L[i][i]}for(let i=n-1;i>=0;i--){let s=y[i];for(let k=i+1;k<n;k++)s-=L[k][i]*y[k];y[i]=s/L[i][i]}return y}
/** Lawson-Hanson: the notes (never negative) that explain the bands best. */
function nnls(s){const b=D.map(d=>{let t=0;for(let i=0;i<NB;i++)t+=d[i]*s[i];return t}),x=new Float64Array(NP);let P=[];
  for(let it=0;it<3*NP;it++){let best=1e-10,j=-1;for(let i=0;i<NP;i++)if(!P.includes(i)){let w=b[i];for(const p of P)w-=G[i][p]*x[p];if(w>best){best=w;j=i}}if(j<0)break;P.push(j);
    for(;;){const z=solve(P,b);if(z.every(v=>v>0)){P.forEach((p,i)=>x[p]=z[i]);break}let a=1;P.forEach((p,i)=>{if(z[i]<=0)a=Math.min(a,x[p]/(x[p]-z[i]||1e-300))});P.forEach((p,i)=>x[p]+=a*(z[i]-x[p]));P=P.filter(p=>{if(x[p]>1e-12)return true;x[p]=0;return false});if(!P.length)break}}return x}
/** Notes heard at every step, and the loudness. from: the first step to do. */
export function frames(x,tune=0){const B=getBank(tune),n=Math.max(0,Math.floor((x.length-WIN)/HOP)+1),A=[],L=[];
  for(let i=0;i<n;i++){const o=i*HOP;let e=0;for(let k=WIN/4;k<WIN*3/4;k++)e+=x[o+k]**2;e=Math.sqrt(e/(WIN/2));L.push(e);if(e<1e-3){A.push(new Float64Array(NP));continue}
    const m=mags(x,o,WIN,W),s=new Float64Array(NB);let mx=0;for(let j=0;j<NB;j++){const[k,v]=B[j];let t=0;for(let q=0;q<k.length;q++)t+=v[q]*m[k[q]];s[j]=t;if(t>mx)mx=t}for(let j=0;j<NB;j++)s[j]=Math.sqrt(s[j]/(mx+1e-9));
    const K=PER*6,y=new Float64Array(NB);for(let j=0;j<NB;j++){let t=0;for(let q=-K;q<=K;q++)t+=s[Math.min(NB-1,Math.max(0,j+q))];y[j]=Math.max(0,s[j]-t/(2*K+1)*.9)}A.push(nnls(y))}return[A,L]}
/** How far the song is from A = 440, in semitones. */
export function tuning(x){let zr=0,zi=0,w=0,n=0;for(let i=0;i+WIN<=x.length;i+=WIN*2){const m=mags(x,i,WIN,W);let mx=0;for(const v of m)if(v>mx)mx=v;for(let p=1;p<m.length-1;p++){const f0=p*SR/WIN;if(f0<=100||f0>=1500||!(m[p]>m[p-1]&&m[p]>m[p+1]&&m[p]>mx*.1))continue;const l=Math.log(m[p-1]+1e-9),c=Math.log(m[p]+1e-9),r=Math.log(m[p+1]+1e-9),f=(p+.5*(l-r)/(l-2*c+r))*SR/WIN,a=2*Math.PI*(69+12*Math.log2(f/440)),g=m[p]/mx;zr+=Math.cos(a)*g;zi+=Math.sin(a)*g;w+=g;n++}}
  return n<12||Math.hypot(zr,zi)/w<=.25?0:Math.atan2(zi,zr)/2/Math.PI}
// ---- chords and keys
export const CHORDS=['','m'].flatMap(q=>[...Array(12).keys()].map(r=>[r,q]));const IN=CHORDS.map(([r,q])=>[...Array(12).keys()].map(p=>(q?[0,3,7]:[0,4,7]).includes(mod(p-r))?1:0)),cid=c=>c[0]+(c[1]?12:0);
const z=v=>{const m=v.reduce((a,b)=>a+b)/12,s=Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/12);return[v.map(x=>x-m),s]},MAJ=[5,2,3.5,2,4.5,4,2,4.5,2,3.5,1.5,4],MIN=[5,2,3.5,4.5,2,4,2,4.5,3.5,2,3,3],PROF=CHORDS.map(([r,q])=>{const t=q?MIN:MAJ,[v,s]=z([...Array(12).keys()].map(p=>t[mod(p-r)]));return v.map(x=>x/s)});
function family(k){const[r,q]=k,f=Array(24).fill(null),s=q?[[0,1,1],[3,0,.8],[5,1,.9],[7,1,.6],[8,0,.8],[10,0,.9]]:[[0,0,1],[2,1,.6],[4,1,.5],[5,0,1],[7,0,1],[9,1,.8],[10,0,.3]];for(const[a,m,w]of s)f[mod(r+a)+(m?12:0)]=w;if(q)f[mod(r+7)]=.9;return f}
const chroma=(A,lo=LOW,hi=HIGH)=>A.map(a=>{const c=new Float64Array(12);for(let p=Math.max(lo,LOW);p<=Math.min(hi,HIGH);p++)c[p%12]+=a[p-LOW];return c});
export function chromaSum(A,half){const c=new Float64Array(12);A.forEach((a,i)=>{const w=half?Math.exp(-(A.length-1-i)/half):1;for(let p=0;p<NP;p++)c[(p+LOW)%12]+=a[p]*w});return c}
export function isSolo(A){let n=0,t=0;for(const a of A){const s=a.reduce((x,y)=>x+y,0);if(s>1e-3){n++;for(const v of a)if(v/s>.12)t++}}return n<5?null:t/n<1.9}
/** c: 12 pitch weights, dur: seconds of each chord or null. Returns [key, confidence]. */
export function findKey(c,dur){const mx=Math.max(...c);if(c.reduce((a,b)=>a+b)<1e-6)return[null,0];const[v,sd]=z(Array.from(c,x=>Math.sqrt(x/mx))),s=PROF.map(p=>p.reduce((a,x,i)=>a+x*v[i],0)/(sd+1e-9)/12),tot=dur?dur.reduce((a,b)=>a+b,0):0;
  if(tot>4)CHORDS.forEach((k,i)=>{const f=family(k);let g=0;dur.forEach((t,j)=>{if(t)g+=t*(f[j]!=null?.6+.4*f[j]:-.5)});s[i]+=.9*g/tot+.25*dur[i]/tot});const o=s.map((_,i)=>i).sort((a,b)=>s[b]-s[a]);return[CHORDS[o[0]],Math.min(1,Math.max(0,(s[o[0]]-s[o[1]])*4+.2))]}
const smooth=(M,k)=>{const h=(k.length-1)/2;return M.map((_,t)=>{const o=new Float64Array(12);for(let i=0;i<k.length;i++){const r=M[t+i-h];if(r)for(let p=0;p<12;p++)o[p]+=k[i]*r[p]}return o})};
function pct(L,q){const s=[...L].sort((a,b)=>a-b),i=(s.length-1)*q,f=Math.floor(i);return s[f]+(s[Math.min(f+1,s.length-1)]-s[f])*(i-f)}
/** Chord number for every step, -1 = quiet. */
export function chordPath(A,L,key,solo){if(!A.length)return[];let em,stay;
  if(solo){const m=A.map(a=>{const o=new Float64Array(12);let b=0,t=0;a.forEach((v,i)=>{t+=v;if(v>a[b])b=i});if(t>1e-3)o[(b+LOW)%12]=1;return o}),h=hann(25),t=h.reduce((a,b)=>a+b),k=A.length<25?h.slice(Math.floor((25-A.length)/2)).map(v=>v/t):h.map(v=>v/t);const s=smooth(m,hann(25).map(v=>v/t));em=s.map(r=>CHORDS.map(([x],c)=>IN[c].reduce((a,v,p)=>a+v*r[p],0)+.15*r[x]));stay=3.5}
  else{const nm=(M,f)=>M.map(r=>{const x=Math.max(...r)+1e-9;return r.map(v=>f(v/x))}),c=smooth(nm(chroma(A,45),Math.sqrt),[1/3,1/3,1/3]),b=nm(chroma(A,LOW,52),x=>x);em=c.map((r,t)=>{const n=Math.hypot(...r)+1e-9;return CHORDS.map(([x],q)=>3*IN[q].reduce((a,v,p)=>a+v*r[p],0)/Math.sqrt(3)/n+.5*b[t][x])});stay=3.2}
  const f=key?family(key):null;if(f)em=em.map(r=>r.map((v,i)=>f[i]!=null?v:v-.12));const prior=CHORDS.map((_,i)=>f?(f[i]!=null?Math.log(.35+f[i]):-1.6)*.5:0);
  let d=em[0].map((v,i)=>v+prior[i]);const back=[null];for(let t=1;t<em.length;t++){let j=0;for(let i=1;i<24;i++)if(d[i]>d[j])j=i;const bk=new Int8Array(24),n=new Array(24);for(let i=0;i<24;i++){const jump=d[j]-stay+prior[i];if(jump<=d[i]){bk[i]=i;n[i]=d[i]+em[t][i]}else{bk[i]=j;n[i]=jump+em[t][i]}}back.push(bk);d=n}
  let j=d.indexOf(Math.max(...d));const p=[j];for(let t=em.length-1;t>0;t--)p.push(j=back[t][j]);p.reverse();const q=Math.max(1e-3,pct(L,.9)*.04);return p.map((c,i)=>L[i]<q?-1:c)}
/** [[start, end, chord number]], with very short flickers joined to the one before. */
export function spans(path,t0=0,least=.4){const out=[];path.forEach((c,i)=>{const l=out.at(-1);if(l&&l[2]===c)l[1]=i+1;else out.push([i,i+1,c])});const k=[];for(const s of out){const l=k.at(-1);if(l&&((s[1]-s[0])*STEP<least||s[2]===l[2]))l[1]=s[1];else k.push(s)}return k.filter(s=>s[2]>=0).map(([a,b,c])=>[t0+a*STEP,t0+b*STEP,c])}
export const durations=sp=>{const d=Array(24).fill(0);for(const[a,b,c]of sp)d[c]+=b-a;return d};
/** Beats a minute, or null when the beat is not clear. */
export function tempo(x){const h=320,n=Math.floor((x.length-1024)/h);if(n<400)return null;const w=hann(1024);let prev=null;const o=[];for(let i=0;i<n;i++){const m=mags(x,i*h,1024,w).map(v=>Math.log1p(50*v));if(prev){let s=0;for(let k=0;k<m.length;k++)if(m[k]>prev[k])s+=m[k]-prev[k];o.push(s)}prev=m}
  const N=o.length,y=o.map((v,i)=>{let s=0;for(let k=-25;k<=25;k++)s+=o[i+k]||0;return Math.max(0,v-s/51)}),mean=y.reduce((a,b)=>a+b)/N;const F=2**Math.ceil(Math.log2(2*N)),re=new Float64Array(F),im=new Float64Array(F);y.forEach((v,i)=>re[i]=v-mean);fft(re,im);for(let i=0;i<F;i++){re[i]=re[i]**2+im[i]**2;im[i]=0}fft(re,im);const z0=re[0]+1e-9,ac=t=>{if(t>=N-1)return re[N-1]/z0;const i=Math.floor(t);return(re[i]+(re[i+1]-re[i])*(t-i))/z0};
  let best=-1,b=0;for(let bpm=50;bpm<161;bpm+=.5){const lag=60*SR/h/bpm,v=(ac(lag)+ac(2*lag)/Math.SQRT2+ac(4*lag)/2)*Math.exp(-.5*(Math.log2(bpm/84)/.55)**2);if(v>best){best=v;b=bpm}}return best>.28?Math.round(b):null}
/** A whole recording. */
export function analyse(x,solo=null,step=()=>{}){const tune=tuning(x),A=[],L=[],P=600;for(let i=0;;i+=P){const part=x.subarray(i*HOP,Math.min(x.length,(i+P-1)*HOP+WIN));const[a,l]=frames(part,tune);A.push(...a);L.push(...l);step(Math.min(1,(i+P)*HOP/x.length));if((i+P)*HOP+WIN>x.length)break}
  if(solo==null)solo=!!isSolo(A);const c=chromaSum(A);let[key]=findKey(c,null),sp;for(let k=0;k<2;k++){sp=spans(chordPath(A,L,key,solo),WIN/2/SR,solo?.8:.4);[key]=findKey(c,solo?null:durations(sp))}return{key,solo,chords:sp.map(([a,b,c])=>[+a.toFixed(2),+b.toFixed(2),...CHORDS[c]]),tempo:tempo(x),tuning:tune}}
