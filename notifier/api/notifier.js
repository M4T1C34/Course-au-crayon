// Course au crayon : envoi des notifications push (hébergé sur Vercel, comme pour Quatro).
// Le jeu appelle ce programme juste après une action (demande d'ami, invitation, coup joué…).
// Il relit l'action dans Firestore AVEC le jeton de connexion du joueur : les règles Firestore
// vérifient donc qui il est et ce qu'il a le droit de voir. Il n'a besoin d'aucune clé Firebase,
// seulement des deux clés VAPID (variables d'environnement VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY).
const webpush=require('web-push');
const PROJECT=process.env.FIREBASE_PROJECT||'course-au-crayon';
const SITE=process.env.SITE_URL||'https://m4t1c34.github.io/Course-au-crayon/';
const FS=(process.env.FIRESTORE_URL||'https://firestore.googleapis.com/v1/')+'projects/'+PROJECT+'/databases/(default)/documents/';
const ok=()=>{const p=process.env.VAPID_PUBLIC_KEY,k=process.env.VAPID_PRIVATE_KEY;if(!p||!k)return false;webpush.setVapidDetails(process.env.VAPID_SUBJECT||SITE,p,k);return true};

// valeurs Firestore (format REST) → JavaScript
function val(v){if(!v)return null;if('stringValue' in v)return v.stringValue;if('integerValue' in v)return Number(v.integerValue);if('doubleValue' in v)return v.doubleValue;
  if('booleanValue' in v)return v.booleanValue;if('nullValue' in v)return null;if('mapValue' in v)return obj(v.mapValue.fields);if('arrayValue' in v)return(v.arrayValue.values||[]).map(val);return null}
const obj=f=>{const o={};for(const k in f||{})o[k]=val(f[k]);return o};
function who(token){try{return JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).user_id||''}catch(e){return''}}

async function handle(b){
  const token=String(b.token||''),uid=who(token);if(!uid)return{status:401};
  const H={Authorization:'Bearer '+token};
  const get=async p=>{const r=await fetch(FS+p,{headers:H});if(r.status===401)throw{status:401};if(!r.ok)return null;const d=await r.json();return obj(d.fields)};
  const list=async(p,q)=>{const r=await fetch(FS+p+(q||''),{headers:H});if(r.status===401)throw{status:401};if(!r.ok)return[];const d=await r.json();return(d.documents||[]).map(x=>obj(x.fields))};
  const me=await get('joueurs/'+uid),myName=(me&&me.name)||'Ton ami';
  let sent=0;
  const send=async(to,title,body,link,tag)=>{if(!to||to===uid)return;
    const subs=await list('joueurs/'+to+'/appareils');
    await Promise.all(subs.map(async s=>{if(!s.sub)return;try{await webpush.sendNotification(JSON.parse(s.sub),JSON.stringify({title,body,link,tag}),{TTL:43200,urgency:'high'});sent++}catch(e){}}))};
  const AMIS=SITE+'?amis',seg=s=>/^[A-Za-z0-9_-]{1,64}$/.test(String(s||''));
  const k=b.kind;
  if(k==='ami'&&seg(b.to)){
    const d=await get('joueurs/'+b.to+'/amis/'+uid);if(!d)return{status:404};
    if(d.etat==='recue')await send(b.to,'Demande d\'ami',(d.name||myName)+' veut être ton ami. Touche pour accepter.',AMIS,'ami-'+uid);
    else if(d.etat==='ami')await send(b.to,'Nouvel ami',(d.name||myName)+' a accepté : vous pouvez faire la course !',AMIS,'ami-'+uid);
  }else if(k==='invitation'&&seg(b.to)&&seg(b.id)){
    const d=await get('joueurs/'+b.to+'/invitations/'+b.id);
    if(d&&d.from===uid&&d.etat==='attente')await send(b.to,(d.fromName||myName)+' t\'invite à une course',(d.circuit?'Circuit : '+d.circuit+'. ':'')+'Touche pour accepter ou refuser.',AMIS,'inv-'+b.id);
  }else if(k==='reponse'&&seg(b.to)&&seg(b.id)){
    const d=await get('joueurs/'+b.to+'/envoyees/'+b.id);
    if(d&&d.to===uid&&d.etat==='acceptee')await send(b.to,(d.toName||myName)+' a accepté !','La course commence : à toi de jouer.',SITE+'#'+d.room,'course-'+d.room);
    else if(d&&d.to===uid&&d.etat==='refusee')await send(b.to,(d.toName||myName)+' ne peut pas jouer','Invitation refusée pour cette fois.',AMIS,'inv-'+b.id);
  }else if((k==='course'||k==='message')&&seg(b.room)){
    const st=await get('salons/'+b.room+'/parties/courante');if(!st||!st.uids)return{status:404};
    const s=[0,1].find(i=>st.uids[i]===uid);if(s===undefined)return{status:403};
    const o=1-s,P=st.players||[],N=i=>(P[i]&&P[i].name)||'L\'autre pilote',link=SITE+'#'+b.room;
    if(k==='message'){const m=(await list('salons/'+b.room+'/messages','?orderBy=at%20desc&pageSize=1'))[0];
      if(m&&m.seat===s&&Date.now()-(m.at||0)<120000)await send(st.uids[o],'Message de '+(m.name||N(s)),String(m.text||'').slice(0,140),link,'msg-'+b.room)}
    else{
      const e=b.ev,picks=st.picks||{},solo=st.solo||{},done=i=>!!((solo[i]||P[i]||{}).done);
      if(st.over)await send(st.uids[o],'Arrivée !',st.result||'La course est terminée.',link,'course-'+b.room);
      else if(e==='join')await send(st.uids[o],N(s)+' a pris le volant','La course peut commencer : à toi de jouer !',link,'course-'+b.room);
      else if(e==='start')await send(st.uids[o],'Nouvelle course !',N(s)+' a lancé une course. À toi de jouer !',link,'course-'+b.room);
      else if(st.style==='solo'){if(done(s)&&!done(o))await send(st.uids[o],N(s)+' a fini son parcours','À toi de finir le tien !',link,'course-'+b.room)}
      else if(picks[s]&&!picks[o])await send(st.uids[o],'À toi de jouer !',N(s)+' a choisi son coup et t\'attend.',link,'course-'+b.room);
      else if(!picks[s]&&!picks[o]&&st.round>0)await send(st.uids[o],'Tour '+st.round+' : à toi !',N(s)+' a joué, les deux traits sont révélés.',link,'course-'+b.room);
    }
  }else return{status:400};
  return{status:200,sent};
}

module.exports=async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS'){res.statusCode=204;return res.end()}
  if(!ok()){res.statusCode=503;return res.end(JSON.stringify({error:'clés VAPID manquantes'}))}
  if(req.method==='GET'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({key:process.env.VAPID_PUBLIC_KEY}))}
  let b=req.body;if(typeof b==='string')try{b=JSON.parse(b)}catch(e){b={}}
  let r;try{r=await handle(b||{})}catch(e){r={status:e&&e.status||500}}
  res.statusCode=r.status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(r));
};
module.exports.handle=handle;
