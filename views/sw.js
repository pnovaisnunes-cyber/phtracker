self.addEventListener("install",e=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(clients.claim()));
self.addEventListener("fetch",e=>{if(e.request.url.includes("/api/"))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))});
self.addEventListener("push",e=>{
let d={};try{d=e.data.json()}catch{}
e.waitUntil((async()=>{
await self.registration.showNotification(d.title||"PH Tracker",{body:d.body||"",icon:d.icon||"/icons/icon-v3.png",badge:d.badge,tag:d.tag,data:d.data});
})());
});
self.addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil((async()=>{const list=await clients.matchAll({type:"window",includeUncontrolled:true});const url=(e.notification.data&&e.notification.data.url)||"/";if(list.length){await list[0].focus();if(list[0].navigate)list[0].navigate(url);}else await clients.openWindow(url);})())});
