// Service worker : installation sur l'écran d'accueil et notifications push (envoyées par le petit programme « notifier »).
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',()=>{});
self.addEventListener('push',e=>{
  let d={};try{d=e.data?e.data.json():{}}catch(x){d={body:e.data&&e.data.text()}}
  const home=self.registration.scope;
  e.waitUntil((async()=>{
    // jeu ouvert et visible : il affiche déjà l'alerte lui-même
    const L=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    if(L.some(c=>c.visibilityState==='visible'&&c.focused)){L.forEach(c=>c.postMessage({push:d}));if(!/iP(hone|ad|od)/.test(self.navigator.userAgent))return}
    return self.registration.showNotification(d.title||'Course au crayon',{body:d.body||'',icon:home+'icon-192.png',badge:home+'icon-192.png',tag:d.tag,renotify:!!d.tag,data:{url:d.link||home}});
  })());
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url=new URL((e.notification.data&&e.notification.data.url)||self.registration.scope,self.registration.scope).href;
  e.waitUntil((async()=>{
    const L=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const c of L){if(c.url.startsWith(self.registration.scope)&&'focus' in c){await c.navigate(url).catch(()=>{});return c.focus()}}
    return self.clients.openWindow(url);
  })());
});
