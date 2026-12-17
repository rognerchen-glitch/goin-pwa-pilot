// Cache only known static application assets. Never cache authenticated responses.
const CACHE='goin-isolated-pilot-017-1';
const ASSETS=['./','./index.html','./demo.js?v=017','./manifest.webmanifest','./icon-192.png?v=017','./icon-512.png?v=017','./central-pilot.html','./pilot.css','./pilot.js','./pilot-config.js'];
const URLS=new Set(ASSETS.map(p=>new URL(p,self.location.href).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('goin-isolated-pilot-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!URLS.has(e.request.url))return;e.respondWith(fetch(e.request).catch(()=>caches.open(CACHE).then(c=>c.match(e.request)).then(r=>r||Response.error())));});
