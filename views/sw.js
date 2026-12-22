self.addEventListener("install",e=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(clients.claim()));
self.addEventListener("fetch",e=>{if(e.request.url.includes("/api/"))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))});
self.addEventListener("push",e=>{
let d={};try{d=e.data.json()}catch{}
e.waitUntil((async()=>{
const list=await clients.matchAll({type:"window",includeUncontrolled:true});
const visible=list.find(c=>c.visibilityState==="visible"||c.focused);
if(visible&&d.data&&d.data.sound==="sale"){visible.postMessage({type:"ph-sale-sound"});return;}
const silent=!!(visible&&d.data&&(d.data.sound==="sale"||d.data.sound==="test-silent"));
await self.registration.showNotification(d.title||"PH Tracker",{body:d.body||"",icon:d.icon||"/icons/icon-v3.png",badge:d.badge,tag:d.tag,data:d.data,silent});
})());
});
self.addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil(clients.openWindow((e.notification.data&&e.notification.data.url)||"/"))});
