// Chords and scale while the song goes on (engine/live.py), and for whole recordings. Runs in the background of the page.
import*as M from'./music.js';
/** Changes any sound speed to 16000 a second, piece by piece. */
export class Resampler{constructor(r){this.k=r/M.SR;this.h=Math.ceil(16*Math.max(1,this.k));this.b=new Float32Array(this.h);this.t=this.h;this.tab={}}
  taps(f){const q=Math.round(f*256)/256;return this.tab[q]||=(()=>{const c=Math.min(1,1/this.k)*.94,a=[];let s=0;for(let i=-this.h+1;i<=this.h;i++){const x=i-q,w=Math.abs(x)<this.h?.5+.5*Math.cos(Math.PI*x/this.h):0,v=(x?Math.sin(Math.PI*c*x)/(Math.PI*x):c)*w;a.push(v);s+=v}return a.map(v=>v/s)})()}
  push(x){const b=new Float32Array(this.b.length+x.length);b.set(this.b);b.set(x,this.b.length);const out=[];while(Math.floor(this.t)+this.h<b.length){const i=Math.floor(this.t),c=this.taps(this.t-i);let s=0;for(let j=0;j<c.length;j++)s+=c[j]*b[i-this.h+1+j];out.push(s);this.t+=this.k}const cut=Math.max(0,Math.floor(this.t)-this.h);this.b=b.slice(cut);this.t-=cut;return Float32Array.from(out)}}
const KEEP=60*M.SR,OFF=M.WIN/2/M.SR,r2=x=>+x.toFixed(2);
export class Live{
  constructor(rate,mode,locked){this.rs=new Resampler(rate);this.mode=mode;this.locked=locked;this.pcm=new Float32Array(KEEP*2);this.len=0;this.first=0;this.A=[];this.L=[];this.tune=0;this.n=0;this.key=null;this.chords=[];this.tempo=null;this.solo=false}
  add(x){const y=this.rs.push(x);if(this.len+y.length>this.pcm.length){const c=this.len-KEEP;this.pcm.copyWithin(0,c,this.len);this.len-=c;this.first+=c}this.pcm.set(y,this.len);this.len+=y.length}
  since(s){return this.pcm.subarray(Math.max(0,s-this.first),this.len)}
  step(){const now=(this.first+this.len)/M.SR,[a,l]=M.frames(this.since(this.A.length*M.HOP),this.tune);if(!a.length)return null;this.A.push(...a);this.L.push(...l);this.n++;const N=this.A.length;if(N<8)return null;
    if(this.n%8===4){const y=this.since(Math.max(0,this.first+this.len-20*M.SR)),t=M.tuning(y);if(Math.abs(t-this.tune)>.12){if(now<30){this.tune=t;[this.A,this.L]=M.frames(this.since(0),t)}}else this.tune=t;if(now>12)this.tempo=M.tempo(y)||this.tempo}
    this.solo=this.mode==='voice'||this.mode==='auto'&&!!M.isSolo(this.A.slice(-80));const lo=Math.max(0,this.A.length-200),t0=lo*M.STEP+OFF,sp=M.spans(M.chordPath(this.A.slice(lo),this.L.slice(lo),this.key,this.solo),t0,this.solo?.8:.4),keep=this.chords.filter(c=>c[1]<=t0+1);
    this.chords=keep.concat(sp.filter(s=>!keep.length||s[0]>=keep.at(-1)[1]-.11).map(([a,b,c])=>[r2(a),r2(b),...M.CHORDS[c]]));let conf=0;
    if(this.locked){this.key=this.locked;conf=1}else if(this.A.length>30){const[k,c]=M.findKey(M.chromaSum(this.A,450),this.solo?null:M.durations(this.chords.map(c=>[c[0],c[1],c[2]+(c[3]?12:0)])));conf=c;if(k&&(!this.key||k===this.key||c>.45))this.key=k}
    const cur=this.chords.filter(c=>c[1]>now-1.5).at(-1);return{now:r2(now),chord:cur?cur.slice(2):null,key:this.key,sure:r2(conf),solo:this.solo,tempo:this.tempo,chords:this.chords.slice(-14),first:Math.max(0,this.chords.length-14),level:this.L.at(-1)}}}
if(typeof postMessage==='function'&&typeof document==='undefined'){let live=null,timer=null;const tick=()=>{const m=live?.step();if(m)postMessage({music:m})};
  onmessage=e=>{const m=e.data;if(m.pcm)return live?.add(m.pcm);if(m.begin){live=new Live(m.begin.rate,m.begin.mode,m.begin.locked);clearInterval(timer);timer=setInterval(tick,350)}if(m.stop){clearInterval(timer);tick();postMessage({done:live?{chords:live.chords,key:live.key,tempo:live.tempo,solo:live.solo,length:(live.first+live.len)/M.SR}:null})}
    if('lock'in m&&live){live.locked=m.lock;if(m.lock)live.key=m.lock}if(m.mode&&live)live.mode=m.mode;if(m.file){try{postMessage({file:M.analyse(m.file,m.solo,p=>postMessage({progress:p}))})}catch(x){postMessage({file:null,error:String(x.message)})}}}}
