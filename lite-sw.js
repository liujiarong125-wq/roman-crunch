const prefix='roman-crunch-lite-',cacheName=prefix+'5844c4794cd1';
const page=new URL('lite.html',self.location.href).href;
const images=new Set(['title','blossom','stadium','city','vertical','thumb'].map(n=>new URL('lite-'+n+'.webp',page).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 // Reuse the actual first visit. Don't prefetch the other orientation, gallery or music.
 const first=!self.registration.active;
 const response=await fetch(page,{cache:first?'force-cache':'reload'});
 if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('Page unavailable');
 await cache.put(page,response);
 // Keep already loaded artwork, without sending any extra requests over the network.
 await Promise.allSettled([...images].map(async url=>{
  const asset=await fetch(url,{cache:'only-if-cached',mode:'same-origin'});
  if(asset.status===200)await cache.put(url,asset)
 }));
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k);
 await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
 const req=e.request,url=new URL(req.url);url.search='';
 if(req.method!=='GET'||req.headers.has('range')||(url.href!==page&&!images.has(url.href)))return;
 e.respondWith((async()=>{
  const cache=await caches.open(cacheName).catch(()=>null);
  const hit=await cache?.match(url.href);
  if(hit)return hit;
  const response=await fetch(req);
  if(cache&&response.status===200)await cache.put(url.href,response.clone()).catch(()=>{});
  return response
 })())
});

