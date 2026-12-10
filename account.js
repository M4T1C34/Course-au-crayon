// Compte Google (Firebase Auth) : le pilote de chaque joueur est sauvegardé dans joueurs/<uid>.
// Le jeu l'utilise via window.ACCOUNT ; sans Firebase, rien ne change (jeu possible sans compte).
(function(){
  const cfg=window.FIREBASE_CONFIG;
  if(!cfg||!window.firebase||!firebase.auth)return;
  if(!firebase.apps.length)firebase.initializeApp(cfg);
  const au=firebase.auth(),fs=()=>firebase.firestore(),subs=[];
  let user=null,ready=false;
  const pub=()=>user&&!user.isAnonymous?{uid:user.uid,name:user.displayName||'',email:user.email||''}:null;
  const fire=()=>{const u=pub();subs.forEach(f=>{try{f(u)}catch(e){}})};
  const clean=d=>JSON.parse(JSON.stringify(d));
  const recover=async e=>{if(e&&e.code==='auth/credential-already-in-use'&&e.credential){await au.signInWithCredential(e.credential);return true}throw e};
  au.getRedirectResult().catch(e=>recover(e).catch(()=>{}));
  let last='?';const sync=()=>{const k=pub()?pub().uid:'';if(k!==last){last=k;fire()}};
  au.onAuthStateChanged(u=>{user=u;ready=true;sync()});
  window.ACCOUNT={
    user:pub,
    onChange(cb){subs.push(cb);if(ready)cb(pub())},
    async signIn(){
      const p=new firebase.auth.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
      const cu=au.currentUser;
      try{
        if(cu&&cu.isAnonymous){try{await cu.linkWithPopup(p)}catch(e){if(!(await recover(e)))throw e}}
        else await au.signInWithPopup(p);
      }catch(e){
        if(e&&(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment')){
          if(cu&&cu.isAnonymous)await cu.linkWithRedirect(p);else await au.signInWithRedirect(p);return}
        throw e;
      }
      user=au.currentUser;sync();
    },
    async signOut(){await au.signOut();try{await au.signInAnonymously()}catch(e){}},
    async load(){const u=pub();if(!u)return null;const d=await fs().doc('joueurs/'+u.uid).get();return d.exists?(d.data().profile||null):null},
    async save(p){const u=pub();if(!u)return;await fs().doc('joueurs/'+u.uid).set(clean({profile:p,name:p.name,updated:Date.now()}),{mergeFields:['profile','name','updated']})},
    async get(uid){const d=await fs().doc('joueurs/'+uid).get();return d.exists?(d.data().profile||null):null}
  };
})();
