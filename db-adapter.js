// Branche le jeu sur Firebase (Firestore) en imitant l'interface "db" utilisée par le jeu.
// Chaque course a son propre salon. Le salon est gardé sur l'appareil : l'adresse du jeu reste toujours la même.
// (Un ancien lien avec #code, ou une notification, ouvre encore le bon salon, puis l'adresse est nettoyée.)
(function(){
  const cfg=window.FIREBASE_CONFIG;
  const AB='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  window.newRoomCode=()=>{let s='';try{for(const x of crypto.getRandomValues(new Uint8Array(5)))s+=AB[x%32]}catch(e){for(let i=0;i<5;i++)s+=AB[Math.floor(Math.random()*32)]}return s};
  let room=(location.hash||'').replace('#','').replace(/[^a-zA-Z0-9-]/g,'');
  let saved=null;try{saved=localStorage.getItem('cac-room')}catch(e){}
  if(room){window.ROOM_FROM_LINK=true;if(room!==saved){try{localStorage.setItem('cac-seat','')}catch(e){}}}
  if(!room)room=saved||window.newRoomCode();
  try{localStorage.setItem('cac-room',room)}catch(e){}
  if(location.hash){try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}}
  window.ROOM=room;
  const base='salons/'+room+'/';
  // Firestore refuse les valeurs « undefined » : on les retire avant d'écrire
  const clean=d=>JSON.parse(JSON.stringify(d));
  const err=e=>({code:e&&e.code==='permission-denied'?'invalid_argument':'unavailable',message:e&&e.message||''});
  let ready=null;
  function boot(){
    if(ready)return ready;
    ready=new Promise(res=>{
      if(!cfg||!window.firebase){res(null);return}
      try{
        if(!firebase.apps.length)firebase.initializeApp(cfg);
        const fs=firebase.firestore(),au=firebase.auth();
        // on garde la session déjà ouverte (compte Google), sinon connexion anonyme
        const un=au.onAuthStateChanged(u=>{un();if(u)res(api(fs));else au.signInAnonymously().then(()=>res(api(fs))).catch(()=>res(null))});
      }catch(e){res(null)}
    });
    return ready;
  }
  function api(fs){
    return{
      doc(path){const ref=fs.doc(base+path);return{
        set:d=>ref.set(clean(d)).catch(e=>{throw err(e)}),
        update:d=>ref.set(clean(d),{merge:true}).catch(e=>{throw err(e)}),
        onSnapshot:(next,fail)=>ref.onSnapshot(s=>next({exists:s.exists,data:()=>s.data(),metadata:{fromCache:s.metadata.fromCache,hasPendingWrites:s.metadata.hasPendingWrites}}),e=>fail&&fail(err(e)))
      }},
      collection(path){const col=fs.collection(base+path);return{
        add:d=>col.add(clean(d)).catch(e=>{throw err(e)}),
        orderBy:(f,dir)=>({limit:n=>({onSnapshot:(next,fail)=>col.orderBy(f,dir).limit(n).onSnapshot(q=>next({docs:q.docs.map(d=>({data:()=>d.data()}))}),e=>fail&&fail(err(e)))})})
      }}
    };
  }
  window.claude={use:async name=>name==='db'?boot():null};
})();
