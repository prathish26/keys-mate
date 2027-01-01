// Tamil words on the device itself, for phones and for browsers without a speech service. Runs in the background of the page.
// Model: AI4Bharat IndicConformer (MIT), made small by OpenVoiceOS. tests/phone_model.py is the reference for the sound features.
import{Resampler}from'./engine.js';
const HF='https://huggingface.co/OpenVoiceOS-Model-Exports/ai4bharat-indicconformer-ta-onnx/resolve/10e43940d12106763c3aebe1922b70d37fc0c6fd/',ORT='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/',BOX='keysmate-words',SR=16000,BLANK=256;
// ---- sound features: 80 mel bands every 10 ms, as in NeMo
const N=512,COS=Float64Array.from({length:N/2},(_,i)=>Math.cos(2*Math.PI*i/N)),SIN=Float64Array.from({length:N/2},(_,i)=>-Math.sin(2*Math.PI*i/N)),REV=Uint16Array.from({length:N},(_,i)=>{let r=0;for(let b=0;b<9;b++)r|=(i>>b&1)<<(8-b);return r}),HANN=Float64Array.from({length:N},(_,i)=>i<56||i>455?0:.5-.5*Math.cos(2*Math.PI*(i-56)/399));
function fft(re,im){for(let l=2;l<=N;l*=2){const h=l/2,s=N/l;for(let i=0;i<N;i+=l)for(let j=0;j<h;j++){const c=COS[j*s],d=SIN[j*s],a=i+j,b=a+h,x=re[b]*c-im[b]*d,y=re[b]*d+im[b]*c;re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y}}}
const MEL=(()=>{const L=Math.log(6.4),mel=f=>f<1000?f*3/200:15+Math.log(f/1000)/L*27,hz=m=>m<15?m*200/3:1000*Math.exp((m-15)*L/27),top=mel(SR/2),p=Array.from({length:82},(_,i)=>hz(top*i/81));return Array.from({length:80},(_,i)=>{const[a,b,c]=p.slice(i,i+3),w=[];let from=-1;for(let k=0;k<=N/2;k++){const f=k*SR/N,v=Math.min((f-a)/(b-a),(c-f)/(c-b));if(v>0){if(from<0)from=k;w.push(v*2/(c-a))}}return[Math.max(from,0),w]})})();
export function feats(x){const n=Math.floor(x.length/160)+1,o=new Float32Array(80*n),re=new Float64Array(N),im=new Float64Array(N),pw=new Float64Array(N/2+1),at=i=>i<0||i>=x.length?0:i?x[i]-.97*x[i-1]:x[0];
  for(let t=0;t<n;t++){for(let i=0;i<N;i++){re[REV[i]]=at(t*160-256+i)*HANN[i];im[i]=0}fft(re,im);for(let k=0;k<=N/2;k++)pw[k]=re[k]*re[k]+im[k]*im[k];for(let m=0;m<80;m++){const[f,w]=MEL[m];let s=0;for(let k=0;k<w.length;k++)s+=w[k]*pw[f+k];o[m*n+t]=Math.log(s+2**-24)}}
  for(let m=0;m<80;m++){const r=o.subarray(m*n,m*n+n);let a=0,d=0;for(const v of r)a+=v;a/=n;for(const v of r)d+=(v-a)**2;d=Math.sqrt(d/(n-1))+1e-5;for(let i=0;i<n;i++)r[i]=(r[i]-a)/d}return[o,n]}
// ---- letters to words
const SIGN='[\u0bbe-\u0bcd\u0bd7]';
/** Takes out what the model stutters: doubled letters, signs without a letter, single stray consonants. */
export const tidy=w=>{w=w.replace(new RegExp(`^${SIGN}+`),'').replace(new RegExp(`([\u0b85-\u0b94])${SIGN}+`,'g'),'$1').replace(/([\u0b95-\u0bb9]\u0bcd)\1(?=[\u0b95-\u0bb9]|$)/g,'$1').replace(new RegExp(`(${SIGN})${SIGN}+`,'g'),'$1');return/^[\u0b95-\u0bb9]\u0bcd?$/.test(w)?'':w};
export function words(lp,T,V,t0){const o=[];let last=-1,w=null;for(let t=0;t<T;t++){let k=0,b=-1e9;for(let i=0;i<257;i++)if(lp[t*257+i]>b){b=lp[t*257+i];k=i}if(k!==BLANK&&k!==last&&k){let x=V[k];if(x[0]==='▁'||!w){w=[t,t,''];o.push(w);x=x.replace('▁','')}w[2]+=x}if(k!==BLANK&&w)w[1]=t+1;last=k}
  return o.map(([a,b,x])=>[+(t0+a*.04).toFixed(2),+(t0+b*.04).toFixed(2),tidy(x)]).filter(x=>x[2])}
/** The longest pause between two words, where the sound can be cut without breaking a word. */
export function cut(ws,a,b){let g=-1,c=null;for(let i=0;i+1<ws.length;i++){const m=(ws[i][1]+ws[i+1][0])/2,d=ws[i+1][0]-ws[i][1];if(m>=a&&m<=b&&d>g){g=d;c=[m,i+1]}}return c}
// ---- the model
let sess=null,V=null,ort=null,next=null,speed=0;
async function model(tell,fresh){const box=await caches.open(BOX),u=HF+'model.int8.onnx',h=await box.match(u);if(h)return h.arrayBuffer();if(!fresh)throw Error('GONE');const r=await fetch(u);if(!r.ok)throw Error('the download did not work ('+r.status+')');const all=+r.headers.get('content-length')||137676931,parts=[];let n=0,shown=-1;for(const d=r.body.getReader();;){const{done,value}=await d.read();if(done)break;parts.push(value);n+=value.length;const p=Math.floor(n/all*100);if(p!==shown)tell(shown=p)}
  if(n<all)throw Error('the download stopped early');const b=new Blob(parts);parts.length=0;await box.put(u,new Response(b,{headers:{'content-length':n}})).catch(()=>{});return b.arrayBuffer()}
async function load(fresh,one){if(sess)return;ort=await import(ORT+'ort.wasm.min.mjs');ort.env.wasm.wasmPaths=ORT;const cores=navigator.hardwareConcurrency||2;// Safari's engine hung with several cores in our test, and its single core is fast
  const apple=/iPhone|iPad|Macintosh.*Version\//.test(navigator.userAgent);ort.env.wasm.numThreads=self.crossOriginIsolated&&!apple&&!one?Math.max(1,Math.min(4,cores>4?4:cores-1)):1;
  const box=await caches.open(BOX),vu=HF+'vocab.txt';let v=await box.match(vu);if(!v){v=await fetch(vu);if(!v.ok)throw Error('the download did not work');await box.put(vu,v.clone()).catch(()=>{})}V=(await v.text()).trim().split('\n').map(l=>l.replace(/ \d+\s*$/,''));
  const m=await model(p=>postMessage({loading:p}),fresh);postMessage({loading:100});sess=await ort.InferenceSession.create(new Uint8Array(m),{executionProviders:['wasm'],graphOptimizationLevel:'all'});await run(new Float32Array(SR),0)}
async function run(x,t0){const t=performance.now(),[f,n]=feats(x),r=await sess.run({audio_signal:new ort.Tensor('float32',f,[1,80,n]),length:new ort.Tensor('int64',BigInt64Array.of(BigInt(n)),[1])}),o=r.logprobs||Object.values(r)[0],w=words(o.data,o.dims[1],V,t0);speed=(performance.now()-t)/1000/(x.length/SR);return w}
const loud=x=>{let s=0;for(const v of x)s+=v*v;return Math.sqrt(s/x.length)>.0015};
// ---- live: the newest seconds are read again and again; what lies before a pause is final
class Live{constructor(rate,at){this.rs=new Resampler(rate);this.b=new Float32Array(40*SR);this.n=0;this.base=at||0;this.seen=0;this.on=true}
  add(x){const y=this.rs.push(x);if(this.n+y.length>this.b.length)this.drop(Math.ceil((this.n+y.length-this.b.length)/SR)+2);this.b.set(y,this.n);this.n+=y.length}
  drop(s){const k=Math.min(this.n,Math.round(s*SR));this.b.copyWithin(0,k,this.n);this.n-=k;this.base+=k/SR;this.seen=Math.max(0,this.seen-k)}
  loop(){return this.idle=this.work()}async work(){while(this.on){const fresh=(this.n-this.seen)/SR;if(fresh<Math.max(1,1.2*speed*4)){await new Promise(r=>setTimeout(r,120));continue}await this.pass(false).catch(e=>{this.on=false;postMessage({fail:String(e.message||e)})})}}
  async pass(end){if(!end&&this.n>20*SR){this.drop(this.n/SR-8);postMessage({slow:true})}const n=Math.min(this.n,14*SR),x=this.b.slice(0,n),t0=this.base,d=n/SR;this.seen=n;if(n<SR*.5)return;if(!loud(x)){if(d>3||end)this.drop(d-.5);return postMessage({heard:{lines:[],partial:[]},speed})}
    const ws=await run(x,t0);let done=[],rest=ws;if(end){done=ws;rest=[];this.drop(d)}else if(d>10){const c=cut(ws,t0+4,t0+d-1.5)||[t0+d-1,ws.filter(w=>w[1]<t0+d-1).length];done=ws.slice(0,c[1]);rest=ws.slice(c[1]);this.drop(Math.max(0,c[0]-this.base))}postMessage({heard:{lines:done,partial:rest},speed,threads:ort.env.wasm.numThreads})}
  async finish(){await this.idle;while(this.n>SR*.5){const b=this.base;await this.pass(true).catch(()=>{});if(this.base===b)break}}}
async function file(x){const o=[];let a=0;while(a<x.length-SR/2){const n=Math.min(10*SR,x.length-a),p=x.subarray(a,a+n),t0=a/SR;let to=a+n;if(loud(p)){let ws=await run(p,t0);if(a+n<x.length){const c=cut(ws,t0+5,t0+9.3);if(c){ws=ws.slice(0,c[1]);to=Math.round(c[0]*SR)}}o.push(...ws)}a=Math.max(to,a+SR);postMessage({read:a/x.length})}return o}
let job=Promise.resolve();
if(typeof postMessage==='function'&&typeof document==='undefined')onmessage=e=>{const m=e.data;if(m.pcm)return next?.add(m.pcm);if(m.begin)m.live=next=new Live(m.begin.rate,m.begin.at);if(m.stop){m.live=next;next=null;if(m.live)m.live.on=false}job=job.then(async()=>{try{
  if(m.load){await load(true,m.one);postMessage({ready:true,threads:ort.env.wasm.numThreads})}
  if(m.begin){await load(false,m.one);postMessage({started:true});m.live.loop()}
  if(m.stop){if(m.live)await m.live.finish();postMessage({stopped:true})}
  if(m.file){await load(false,m.one);postMessage({started:true});postMessage({words:await file(m.file)})}}catch(x){postMessage({fail:String(x.message||x)})}})};
