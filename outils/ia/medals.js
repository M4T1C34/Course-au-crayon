// Calcule les médailles de chaque circuit : honneur (meilleur parcours) puis or/argent/bronze (pilotes à vitesse limitée)
// usage : node medals.js [id...]  → écrit medals.json
const {run,G}=require('./solve.js');const fs=require('fs');
const A=process.argv.slice(2).filter((a,i,L)=>a!=='--html'&&L[i-1]!=='--html'),ids=A.length?A:Object.keys(G.CIRCUITS);
const out=fs.existsSync(__dirname+'/medals.json')?JSON.parse(fs.readFileSync(__dirname+'/medals.json')):{};
const CAPS=[];for(let n=3;n<=50;n++)CAPS.push(Math.sqrt(n));
const T={o:1.12,a:1.3,b:1.55};
for(const id of ids){let t=Date.now();
  const h=run(id,0,2000);if(!h||h.bad){console.log(id,'honneur introuvable',h);continue}
  const res=[];for(const cap of CAPS){const r=run(id,cap,1500);if(r&&!r.bad)res.push(Object.assign({cap},r));if(r&&!r.bad&&r.sc<h.sc*1.05)break}
  const m={h:{sc:+h.sc.toFixed(2),path:h.path}};const used=new Set();
  for(const k of['o','a','b']){const tg=h.sc*T[k];let bst=null;
    for(const r of res){if(used.has(r.cap))continue;if(r.sc<=h.sc+.5)continue;if(k!=='o'&&r.sc<m[k==='a'?'o':'a'].sc+Math.max(1.5,h.sc*.08))continue;
      if(!bst||Math.abs(r.sc-tg)<Math.abs(bst.sc-tg))bst=r}
    if(!bst){console.log(id,k,'aucun');continue}used.add(bst.cap);m[k]={sc:+bst.sc.toFixed(2),path:bst.path,cap:bst.cap}}
  out[id]=m;console.log(id,'h',m.h.sc,'o',m.o&&m.o.sc,m.o&&m.o.cap,'a',m.a&&m.a.sc,m.a&&m.a.cap,'b',m.b&&m.b.sc,m.b&&m.b.cap,'|',res.map(r=>r.cap.toFixed(2)+':'+r.sc.toFixed(2)).join(' '),(Date.now()-t)+'ms');
  fs.writeFileSync(__dirname+'/medals.json',JSON.stringify(out))}
