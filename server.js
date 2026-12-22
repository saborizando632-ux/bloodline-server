const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const FILE=path.join(__dirname,'Blood_Line_v92.html'),P=new Map();
const web=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html;charset=utf-8'});if(!fs.existsSync(FILE))return r.end('Servidor Blood Line no ar');r.end(fs.readFileSync(FILE,'utf8').replace('<head>','<head><script>window.BL_WS=1</script>'))});
const out=(id,o)=>{const p=P.get(id);if(p&&p.ws.readyState===1)p.ws.send(JSON.stringify(o))};
function drop(id){const p=P.get(id);if(!p)return;clearTimeout(p.timer);P.delete(id);for(const o of p.links){P.get(o)?.links.delete(id);out(o,{c:'x',from:id})}}
// matchmaking: fila por modo e mapa, times por pontuação, abandono e volta à partida
const Q=new Map(),ACT=new Map(),BAN=new Map(),SIZE=Math.max(2,+process.env.MM_SIZE||10);
const say=(ws,o)=>ws.readyState===1&&ws.send(JSON.stringify(o));
function end(m,uid){if(uid===m.host)m.void=true;for(const [u,x] of ACT)if(x===m&&(m.void||u===uid)){clearTimeout(m.timers[u]);ACT.delete(u)}}
function mm(ws,d){const uid=String(d.uid??ws.uid).slice(0,14);
  if(d.a==='find'){ws.uid=uid;const m=ACT.get(uid);
    if(m){clearTimeout(m.timers[uid]);m.ws[uid]=ws;if(d.live)return;if(uid!==m.host)return say(ws,{c:'match',...m.info,host:false});end(m,uid)}
    const left=BAN.get(uid)-Date.now();if(left>0)return say(ws,{c:'ban',s:Math.ceil(left/1000)});
    Q.set(uid,{uid,ws,key:d.mode+'|'+d.map,mode:d.mode,map:d.map,mmr:+d.mmr||1000});
    const g=[...Q.values()].filter(p=>p.key===d.mode+'|'+d.map).slice(0,SIZE);
    if(g.length<SIZE)return g.forEach(p=>say(p.ws,{c:'q',n:g.length,size:SIZE}));
    const teams={};[...g].sort((a,b)=>b.mmr-a.mmr).forEach((p,i)=>teams[p.uid]=[0,1,1,0][i%4]);
    const info={code:Math.random().toString(36).slice(2,7).toUpperCase().padEnd(5,'X'),mode:d.mode,map:d.map,n:SIZE,teams},n={info,host:g[0].uid,timers:{},ws:{}};
    g.forEach((p,i)=>{Q.delete(p.uid);ACT.set(p.uid,n);n.ws[p.uid]=p.ws;say(p.ws,{c:'match',...info,host:!i})});return}
  if(d.a==='cancel')Q.delete(ws.uid);
  const m=ACT.get(ws.uid);if(!m)return;
  if(d.a==='quit'){BAN.set(ws.uid,Date.now()+300000);end(m,ws.uid)}
  if(d.a==='done'){clearTimeout(m.timers[ws.uid]);ACT.delete(ws.uid)}}
function gone(ws){const u=ws.uid;if(Q.get(u)?.ws===ws)Q.delete(u);const m=ACT.get(u);
  if(m&&m.ws[u]===ws)m.timers[u]=setTimeout(()=>{if(!m.void)BAN.set(u,Date.now()+300000);end(m,u)},60000)}
// validação: devolve false para descartar a mensagem
function valid(p,to,m){
  const host=p.id.startsWith('bloodline13-')&&!p.id.startsWith('bloodline13-j'),now=Date.now();
  if(['room','map','no','bye'].includes(m.t)){
    if(!host)return false;
    if(m.t==='map'||(m.t==='room'&&p.phase!==m.st+(m.R?.n??''))){p.phase=m.st+(m.R?.n??'');for(const i of [p.id,...p.links]){const x=P.get(i);if(x)x.pos=null}}
    return true}
  if(host&&m.id&&m.id!==p.id&&p.links.has(m.id))return true;
  m.id=p.id;
  if(m.t==='s'){
    if(![m.x,m.y,m.z].every(Number.isFinite))return false;
    const a=p.pos;
    if(a&&a.r&&m.r&&a.at!==now&&Math.hypot(m.x-a.x,m.z-a.z)>12*(now-a.at)/1000+2)return false;
    if(!a||a.at!==now)p.pos={x:m.x,z:m.z,r:m.r,at:now};}
  if(m.t==='hit'){
    const t=P.get(m.to||to);
    p.budget=Math.min(600,(p.budget??600)+(now-(p.last??now))*.6);p.last=now;
    m.d=Math.min(200,Math.max(0,+m.d||0));
    if(!t||!p.pos?.r||m.d>p.budget||(t.pos&&Math.hypot(t.pos.x-p.pos.x,t.pos.z-p.pos.z)>130))return false;
    p.budget-=m.d}
  return true}
new WebSocketServer({server:web,maxPayload:65536}).on('connection',ws=>{
  let me=null;
  ws.on('message',raw=>{let d;try{d=JSON.parse(raw)}catch{return}
    if(d.c==='ping')return ws.send(JSON.stringify({c:'pong',ts:d.ts}));
    if(d.c==='mm')return mm(ws,d);
    if(d.c==='hi'){const old=P.get(d.id);
      if(typeof d.id!=='string'||(old&&old.key!==d.key))return ws.send(JSON.stringify({c:'err',type:'unavailable-id'}));
      if(old){clearTimeout(old.timer);old.ws=ws;me=old}else{me={id:d.id,key:d.key,ws,links:new Set()};P.set(d.id,me)}
      return out(me.id,{c:'hi'})}
    if(!me||P.get(me.id)!==me)return;
    const t=P.get(d.to);
    if(d.c==='bye')return drop(me.id);
    if(d.c==='con'){if(!t)return out(me.id,{c:'err',type:'peer-unavailable'});me.links.add(t.id);t.links.add(me.id);out(t.id,{c:'in',from:me.id,meta:d.meta});return out(me.id,{c:'ok',from:t.id})}
    if(!me.links.has(d.to))return;
    if(d.c==='x'){me.links.delete(d.to);t?.links.delete(me.id);return out(d.to,{c:'x',from:me.id})}
    if(d.c==='d'&&d.m&&valid(me,d.to,d.m))out(d.to,{c:'d',from:me.id,m:d.m})});
  ws.on('close',()=>{gone(ws);if(me&&me.ws===ws&&P.get(me.id)===me)me.timer=setTimeout(()=>drop(me.id),15000)})});
web.listen(process.env.PORT||8080,()=>console.log('Blood Line no ar, porta '+(process.env.PORT||8080)));
