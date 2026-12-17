// Amis, invitations à une course et notifications push (site seulement, avec un compte Google).
// Le jeu l'utilise via window.FRIENDS ; sans Firebase ou sans compte, il n'apparaît pas.
// Firestore :
//   joueurs/<moi>/amis/<lui>          {etat:'recue'|'envoyee'|'ami', name, col, at}
//   joueurs/<lui>/invitations/<id>    {from, fromName, room, circuit, style, etat:'attente'|'acceptee'|'refusee'|'annulee', at}
//   joueurs/<moi>/envoyees/<id>       {to, toName, room, circuit, style, etat, at}   (copie chez celui qui invite)
//   joueurs/<moi>/appareils/<id>      {sub, at, ua}                                  (abonnement push de chaque téléphone)
(function(){
  const cfg=window.FIREBASE_CONFIG;
  if(!cfg||!window.firebase||!firebase.firestore||!window.ACCOUNT)return;
  if(!firebase.apps.length)firebase.initializeApp(cfg);
  const fs=()=>firebase.firestore(),doc=p=>fs().doc(p),col=p=>fs().collection(p);
  const SITE=location.origin+location.pathname;
  const clean=d=>JSON.parse(JSON.stringify(d));
  // code ami : 6 caractères tirés de l'identifiant du compte (toujours le même pour un compte)
  const ALPH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function fnv(s,h){for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h}
  function codeOf(uid){let a=fnv(uid,2166136261),b=fnv(uid+'#',2166136261^0x9e3779b9),s='';
    for(let i=0;i<6;i++){const v=i<3?a:b;s+=ALPH[(v>>>((i%3)*10))&31]}return s}
  const normCode=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/O/g,'0').replace(/I/g,'1').slice(0,6);
  const tokId=t=>fnv(t,2166136261).toString(36)+fnv(t,0x811c9dc5^0x5bd1e995).toString(36);

  let user=null,unsub=[],state={on:false,code:'',friends:[],invites:[],sent:[]};const subs=[],msgSubs=[];
  const emit=()=>subs.forEach(f=>{try{f(state)}catch(e){}});
  const set=(k,v)=>{state=Object.assign({},state,{[k]:v});emit()};
  const rows=q=>q.docs.map(d=>Object.assign({id:d.id},d.data()));
  function watch(u){
    unsub.forEach(f=>{try{f()}catch(e){}});unsub=[];user=u;
    state={on:!!u,code:u?codeOf(u.uid):'',friends:[],invites:[],sent:[]};emit();
    if(!u)return;
    // la course en cours est celle du compte (même course sur tous ses appareils) ; le code ami y mène aussi
    // un lien ou une notification qui ouvre une autre course la rend courante pour le compte
    const me=doc('joueurs/'+u.uid);
    me.get().then(d=>{const r=d.exists&&d.data().room||'';
      if(r&&r!==window.ROOM&&!window.ROOM_FROM_LINK){let again=false;try{again=sessionStorage.getItem('cac-sync')===r;sessionStorage.setItem('cac-sync',r);localStorage.setItem('cac-room',r);localStorage.setItem('cac-seat','')}catch(e){}
        if(!again){location.reload();return}}
      me.set({code:state.code,room:window.ROOM||''},{merge:true}).catch(()=>{})}).catch(()=>me.set({code:state.code},{merge:true}).catch(()=>{}));
    const base='joueurs/'+u.uid+'/',err=()=>{};
    unsub.push(col(base+'amis').onSnapshot(q=>set('friends',rows(q).map(r=>Object.assign(r,{uid:r.id})).sort((a,b)=>(a.name||'').localeCompare(b.name||''))),err));
    unsub.push(col(base+'invitations').orderBy('at','desc').limit(20).onSnapshot(q=>set('invites',rows(q)),err));
    unsub.push(col(base+'envoyees').orderBy('at','desc').limit(20).onSnapshot(q=>set('sent',rows(q)),err));
    if(pushOn())registerPush(false).catch(()=>{});
  }
  window.ACCOUNT.onChange(u=>watch(u));
  const need=()=>{if(!user)throw{code:'no-account'};return user};

  // ---------- notifications push (push web standard, envoyées par le programme « notifier » sur Vercel) ----------
  const NOTIF=window.NOTIFIER_URL||'';
  const isIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const canPush=()=>!!NOTIF&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
  const pushOn=()=>{try{return localStorage.getItem('cac-push')==='on'}catch(e){return false}};
  if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{const d=e.data&&e.data.push;if(d)msgSubs.forEach(f=>{try{f(d)}catch(x){}})});
  let keyP=null;const vapid=()=>keyP||(keyP=fetch(NOTIF).then(r=>r.json()).then(j=>j.key));
  const b64=s=>{const p='='.repeat((4-s.length%4)%4),r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0))};
  async function registerPush(ask){
    const u=need();if(!canPush())throw{code:isIOS&&!standalone()?'ios-install':'unsupported'};
    if(ask&&Notification.permission==='default'){const r=await Notification.requestPermission();if(r!=='granted')throw{code:'denied'}}
    if(Notification.permission!=='granted')throw{code:'denied'};
    const reg=await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;
    const sub=(await reg.pushManager.getSubscription())||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(await vapid())});
    const j=JSON.stringify(sub);
    await doc('joueurs/'+u.uid+'/appareils/'+tokId(sub.endpoint)).set({sub:j,at:Date.now(),ua:navigator.userAgent.slice(0,120)});
    try{localStorage.setItem('cac-push','on')}catch(e){}
    return true}
  // prévient l'autre joueur juste après une action (le programme relit l'action dans Firestore)
  async function ping(kind,p){if(!NOTIF||!user)return;try{const c=firebase.auth().currentUser;if(!c||c.isAnonymous)return;
    const token=await c.getIdToken();await fetch(NOTIF,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({token,kind},p)),keepalive:true})}catch(e){}}

  window.FRIENDS={
    onChange(cb){subs.push(cb);cb(state)},
    onMessage(cb){msgSubs.push(cb)},
    ping,
    state:()=>state,
    link:()=>state.code?SITE+'?ami='+state.code:'',
    normCode,
    // changer la course en cours du compte (avant de recharger la page sur un autre salon)
    setRoom(room){return user?doc('joueurs/'+user.uid).set({room},{merge:true}).catch(()=>{}):Promise.resolve()},
    // trouver un pilote par son code ami (aussi sans compte Google) : son prénom et sa course en cours
    async who(code){const c=normCode(code);if(c.length!==6)throw{code:'bad-code'};
      const q=await col('joueurs').where('code','==',c).limit(1).get();if(q.empty)throw{code:'unknown'};
      const d=q.docs[0],p=d.data().profile||{};return{uid:d.id,name:d.data().name||p.name||'ton ami',room:d.data().room||''}},
    // ajouter un ami avec son code (s'il m'avait déjà demandé, on devient amis tout de suite)
    async add(code,myName,myCol){
      const u=need(),c=normCode(code);if(c.length!==6)throw{code:'bad-code'};
      if(c===codeOf(u.uid))throw{code:'self'};
      const q=await col('joueurs').where('code','==',c).limit(1).get();if(q.empty)throw{code:'unknown'};
      const d=q.docs[0],o=d.id,p=d.data().profile||{},name=d.data().name||p.name||'Pilote',oc=p.look&&p.look.col||'';
      const mine=state.friends.find(f=>f.uid===o);
      if(mine&&mine.etat==='ami')return{name,etat:'ami'};
      const etat=mine&&mine.etat==='recue'?'ami':'envoyee',at=Date.now();
      await doc('joueurs/'+o+'/amis/'+u.uid).set(clean({etat:etat==='ami'?'ami':'recue',name:myName,col:myCol,at}));
      await doc('joueurs/'+u.uid+'/amis/'+o).set(clean({etat,name,col:oc,at}));
      ping('ami',{to:o});return{name,etat}},
    async accept(o,myName,myCol){const u=need(),at=Date.now();
      await doc('joueurs/'+o+'/amis/'+u.uid).set(clean({etat:'ami',name:myName,col:myCol,at}),{merge:true});
      await doc('joueurs/'+u.uid+'/amis/'+o).set({etat:'ami',at},{merge:true});ping('ami',{to:o})},
    async remove(o){const u=need();
      await doc('joueurs/'+u.uid+'/amis/'+o).delete();try{await doc('joueurs/'+o+'/amis/'+u.uid).delete()}catch(e){}},
    // inviter un ami dans le salon d'une course
    async invite(o,toName,race,myName){const u=need(),id=Math.random().toString(36).slice(2,10)+Date.now().toString(36),at=Date.now();
      const r={room:race.room,circuit:race.circuit||'',style:race.style||'',at,etat:'attente'};
      await doc('joueurs/'+o+'/invitations/'+id).set(clean(Object.assign({from:u.uid,fromName:myName},r)));
      await doc('joueurs/'+u.uid+'/envoyees/'+id).set(clean(Object.assign({to:o,toName},r)));
      ping('invitation',{to:o,id});return id},
    async answer(inv,ok){const u=need(),etat=ok?'acceptee':'refusee',at=Date.now();
      await doc('joueurs/'+u.uid+'/invitations/'+inv.id).set({etat,rep:at},{merge:true});
      try{await doc('joueurs/'+inv.from+'/envoyees/'+inv.id).set({etat,rep:at},{merge:true});ping('reponse',{to:inv.from,id:inv.id})}catch(e){}},
    async cancel(s){const u=need();
      await doc('joueurs/'+u.uid+'/envoyees/'+s.id).delete();
      try{await doc('joueurs/'+s.to+'/invitations/'+s.id).set({etat:'annulee'},{merge:true})}catch(e){}},
    async dismiss(inv){const u=need();await doc('joueurs/'+u.uid+'/invitations/'+inv.id).delete()},
    push:{
      // 'on' | 'off' | 'denied' | 'ios-install' (iPhone : d'abord ajouter le jeu à l'écran d'accueil) | 'unsupported'
      async state(){if(!NOTIF)return'unsupported';if(isIOS&&!standalone())return'ios-install';if(!canPush())return'unsupported';
        if(Notification.permission==='denied')return'denied';return pushOn()&&Notification.permission==='granted'?'on':'off'},
      enable:()=>registerPush(true),
      async disable(){const u=need();try{localStorage.setItem('cac-push','off')}catch(e){}
        const reg=await navigator.serviceWorker.getRegistration('sw.js'),sub=reg&&await reg.pushManager.getSubscription();
        if(sub){await doc('joueurs/'+u.uid+'/appareils/'+tokId(sub.endpoint)).delete().catch(()=>{});await sub.unsubscribe().catch(()=>{})}}
    }
  };
})();
