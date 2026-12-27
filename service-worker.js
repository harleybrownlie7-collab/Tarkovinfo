"use strict";
const CACHE_NAME="tarkovinfo-shell-v14-market-movers-20261227";
const SHELL=["/","/index.html","/favicon.svg","/manifest.webmanifest","/market-movers.html"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",event=>{
 const request=event.request;const url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==self.location.origin)return;
 if(url.pathname.startsWith("/api/")||url.pathname.includes("/functions/"))return;
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).then(response=>{
   if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.put(request,copy)));}
   return response;
  }).catch(()=>caches.match(request).then(cached=>cached||caches.match("/index.html"))));
  return;
 }
 if(["style","script"].includes(request.destination)){
  // Never serve cached application code: always ask Cloudflare for the latest
  // deployed JavaScript and CSS. This prevents stale UI after a release.
  event.respondWith(fetch(new Request(request,{cache:"no-store"})));
  return;
 }
 if(["image","font"].includes(request.destination)){
  event.respondWith(fetch(request).then(response=>{
   if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.put(request,copy)));}
   return response;
  }).catch(()=>caches.match(request)));
 }
});
