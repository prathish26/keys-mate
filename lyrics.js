// Lines up typed words with the song, using the (partly wrong) words that were heard. Times come from the letters that sound alike.
import{sound}from'./words.js';
export const clean=t=>t.split('\n').map(l=>l.replace(/\[[^\]]*\]|\([^)]*\)|^\s*\d+[.)]\s*/g,' ').replace(/[,.;:!?"“”|/]+/g,' ').trim().split(/\s+/).filter(Boolean)).filter(l=>l.length);
export function align(text,heard,from,to){const L=clean(text),W=L.flat();if(!W.length)return[];const A=[],B=[];
  for(const[a,b,w]of heard.flat()){const s=sound(w);[...s].forEach((c,i)=>A.push([c,a+(b-a)*i/s.length]))}W.forEach((w,i)=>{const s=sound(w)||w;[...s].forEach((c,j)=>B.push([c,i,j/s.length]))});
  // best path: same sound +2, other sound -1, left out -0.7
  const n=A.length,m=B.length,w=m+1,S=new Float32Array((n+1)*w),G=.7;for(let i=1;i<=n;i++)S[i*w]=0;for(let j=1;j<=m;j++)S[j]=-G*j*.2;for(let i=1;i<=n;i++)for(let j=1;j<=m;j++)S[i*w+j]=Math.max(S[(i-1)*w+j-1]+(A[i-1][0]===B[j-1][0]?2:-1),S[(i-1)*w+j]-G,S[i*w+j-1]-G);
  const hit=W.map(()=>[]);let i=n,j=m;while(i>0&&j>0){const s=S[i*w+j],e=A[i-1][0]===B[j-1][0];if(Math.abs(s-S[(i-1)*w+j-1]-(e?2:-1))<1e-3){if(e)hit[B[j-1][1]].push(A[i-1][1]);i--;j--}else if(Math.abs(s-S[(i-1)*w+j]+G)<1e-3)i--;else j--}
  const len=W.map(x=>Math.max(1,sound(x).length)),t=W.map((x,k)=>hit[k].length>=Math.max(2,len[k]*.5)?Math.min(...hit[k]):null);
  // words that were not heard stand between their neighbours, longer words take longer; a new line takes a breath
  const gap=[];let q=0;L.forEach((l,r)=>l.forEach((_,c)=>{gap[q]=q?len[q-1]+(c?0:4):0;q++}));const known=t.map((x,k)=>x==null?-1:k).filter(k=>k>=0);const sum=(a,b)=>{let s=0;for(let k=a+1;k<=b;k++)s+=gap[k];return s};
  const pts=[...known];if(!pts.length){t[0]=from;const all=sum(0,W.length-1)+len.at(-1);for(let k=1;k<W.length;k++)t[k]=from+(to-from)*sum(0,k)/all}else{const r=.11;for(let k=pts[0]-1;k>=0;k--)t[k]=Math.max(0,t[k+1]-gap[k+1]*Math.min(r,t[pts[0]]/Math.max(1,sum(0,pts[0]))));for(let p=0;p+1<pts.length;p++){const[a,b]=[pts[p],pts[p+1]],g=sum(a,b);for(let k=a+1;k<b;k++)t[k]=t[a]+(t[b]-t[a])*sum(a,k)/g}const z=pts.at(-1),rest=sum(z,W.length-1)||1,sp=Math.min(.16,Math.max(.02,(to-t[z])/rest));for(let k=z+1;k<W.length;k++)t[k]=t[k-1]+gap[k]*sp}
  for(let k=1;k<t.length;k++)t[k]=Math.max(t[k],t[k-1]+.05);let k=0;return L.map(l=>l.map(x=>{const a=t[k],b=Math.min(t[k+1]??a+.8,a+.9);k++;return[+a.toFixed(2),+b.toFixed(2),x]}))}
