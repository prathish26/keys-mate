// Keeps the program, so the page opens fast and saved songs and chords work without internet.
const C='keysmate-df5b5414ef';self.addEventListener('install',e=>{skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('keysmate-')&&x!==C&&x!=='keysmate-keep'&&x!=='keysmate-words').map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),own=u.origin===location.origin&&u.href.startsWith(registration.scope),py=u.host==='cdn.jsdelivr.net';if(e.request.method!=='GET'||!own&&!py)return;
  const keep=py||/\.gz$/.test(u.pathname),name=keep?'keysmate-keep':C;
  // these two headers let the speech model use several processor cores
  const wrap=r=>{if(!own||!r||r.type==='opaqueredirect')return r;const h=new Headers(r.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');h.set('Cross-Origin-Resource-Policy','same-origin');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h})};
  e.respondWith(caches.open(name).then(async c=>{const key=own?u.origin+u.pathname:e.request;if(keep){const h=await c.match(key);if(h)return h}
    try{const r=await fetch(e.request,own&&!keep?{cache:'no-cache'}:{});if(r.ok)c.put(key,r.clone());return r}catch(x){const h=await c.match(key);if(h)return h;throw x}}).then(wrap))});
