// Pilotes IA : meilleur parcours trouvé (honneur) et pilotes à vitesse limitée (or, argent, bronze).
// Recherche en faisceau sur une grille fine de la piste (prudente : 3,5 cm du bord), puis vérification avec les vraies règles du jeu.
const fs=require('fs');const s=fs.readFileSync(process.argv.includes('--html')?process.argv[process.argv.indexOf('--html')+1]:__dirname+'/../course-au-crayon.html','utf8');
const code=s.slice(s.indexOf('const CIRCUITS'),s.indexOf('// ---------- état'));
const G=new Function('document',code+';return{CIRCUITS,newGame,candidates,stepPlayer,proj,clone,inHaz,movesOf}')({});
const R=.05,RAS={};
function raster(id){if(RAS[id])return RAS[id];const c=G.CIRCUITS[id],nx=Math.ceil(c.W/R),ny=Math.ceil(c.H/R),S=new Float32Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const q=G.proj(c,(i+.5)*R,(j+.5)*R);S[j*nx+i]=q.m< -0.037?q.s:-1}
  return RAS[id]={nx,ny,S}}
function ftrace(c,Rs,p,tx,ty){const n=Math.ceil(Math.hypot(tx-p.x,ty-p.y)/0.1)+1;let cp=p.cp,fin=false,finT=1,prev=null;
  for(let k=0;k<=n;k++){const x=p.x+(tx-p.x)*k/n,y=p.y+(ty-p.y)*k/n,i=Math.floor(x/R),j=Math.floor(y/R);
    if(i<0||j<0||i>=Rs.nx||j>=Rs.ny)return null;const sv=Rs.S[j*Rs.nx+i];if(sv<0)return null;
    if(k===0){prev=sv;continue}
    const f=sv/c.L;if(cp===0&&f>.3&&f<.45)cp=1;if(cp===1&&f>.6&&f<.75)cp=2;if(cp===2&&!fin&&prev/c.L>.8&&f<.2){fin=true;finT=k/n}prev=sv}
  return{cp,fin,finT}}
function step(c,p,dx,dy){ // copie des règles de stepPlayer pour un coup réussi
  if(p.oil&&(dx||dy))return null;const tx=p.x+p.vx+dx,ty=p.y+p.vy+dy;if(tx===p.x&&ty===p.y)return null;
  const r=ftrace(c,raster(c.id),p,tx,ty);if(!r)return null;
  const q={x:tx,y:ty,vx:tx-p.x,vy:ty-p.y,cp:r.cp,oil:false,done:r.fin,finT:r.finT,n:p.n+1,prev:p,mv:dx+','+dy};
  if(!q.done&&G.inHaz(c,tx,ty,'huile'))q.oil=true;
  if(!q.done&&G.inHaz(c,tx,ty,'sable')){q.vx=Math.trunc(q.vx/2);q.vy=Math.trunc(q.vy/2)}
  return q}
function run(id,cap,B){
  const c=G.CIRCUITS[id];c.id=id;raster(id);const st0=G.newGame(id,['A','B'],'',null,{ghost:true,style:'solo'}),p0=st0.players[0];
  const prog=q=>{const i=Math.floor(q.x/R),j=Math.floor(q.y/R),sv=RAS[id].S[j*RAS[id].nx+i];let f=sv/c.L;if(q.cp===0&&f>.75)f-=1;if(q.cp===2&&f<.25)f+=1;return f};
  let beam=[{x:p0.x,y:p0.y,vx:0,vy:0,cp:0,oil:false,n:0,prev:null}],best=null;const seen=new Set();
  for(let d=1;d<400&&beam.length;d++){const nxt=[];
    for(const p of beam)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(cap&&Math.hypot(p.vx+dx,p.vy+dy)>cap+1e-9)continue;
      const q=step(c,p,dx,dy);if(!q)continue;
      if(q.done){const sc=d-1+q.finT;if(!best||sc<best.sc-1e-9)best={sc,q};continue}
      const key=q.x+','+q.y+','+q.vx+','+q.vy+','+q.cp+(q.oil?'o':'');if(seen.has(key))continue;seen.add(key);q.pr=prog(q);nxt.push(q)}
    if(best)break;nxt.sort((a,b)=>b.pr-a.pr);beam=nxt.slice(0,B)}
  if(!best)return null;
  const mv=[];for(let q=best.q;q.prev;q=q.prev)mv.unshift(q.mv);
  // vérification avec les vraies règles
  let st=G.clone(st0);for(const m of mv){const s2=G.clone(st);const notes=[];G.stepPlayer(st,s2,0,m,notes);if(s2.players[0].crashes)return{bad:true};st=s2}
  const p=st.players[0];if(!p.done)return{bad:true};
  return{sc:G.movesOf(p)-1+p.finT,path:p.path,moves:mv.length}}
module.exports={run,G};
if(require.main===module){const id=process.argv[2]||'boucle',B=+process.argv[3]||2000;let t=Date.now();
  const h=run(id,0,B);console.log(id,'honneur',h&&h.sc&&h.sc.toFixed(2),h&&h.bad,(Date.now()-t)+'ms')}
