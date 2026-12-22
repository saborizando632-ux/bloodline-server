const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const FILE=path.join(__dirname,'Blood_Line_v89.html'),P=new Map();
const web=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html;charset=utf-8'});if(!fs.existsSync(FILE))return r.end('Servidor Blood Line no ar');r.end(fs.readFileSync(FILE,'utf8').replace('<head>','<head><script>window.BL_WS=1</script>'))});
const out=(id,o)=>{const p=P.get(id);if(p&&p.ws.readyState===1)p.ws.send(JSON.stringify(o))};
function drop(id){const p=P.get(id);if(!p)return;clearTimeout(p.timer);P.delete(id);for(const o of p.links){P.get(o)?.links.delete(id);out(o,{c:'x',from:id})}}
// validação: devolve false para descartar a mensagem
function valid(p,to,m){
  const host=p.id.startsWith('bloodline13-')&&!p.id.startsWith('bloodline13-j'),now=Date.now();
  if(['room','map','no','bye'].includes(m.t)){
    if(!host)return false;
    if(m.t==='map'||(m.t==='room'&&p.phase!==m.st+(m.R?.n??''))){p.phase=m.st+(m.R?.n??'');for(const i of [p.id,...p.links]){const x=P.get(i);if(x)x.pos=null}}
    return true}
  if(!m.to||m.t!=='hit')m.id=p.id;
  if(m.t==='s'){
    if(![m.x,m.y,m.z].every(Number.isFinite))return false;
    const a=p.pos;
    if(a&&a.r&&m.r&&a.at!==now&&Math.hypot(m.x-a.x,m.z-a.z)>12*(now-a.at)/1000+2)return false;
    if(!a||a.at!==now)p.pos={x:m.x,z:m.z,r:m.r,at:now};}
  if(m.t==='hit'){
    const t=P.get(m.to||to);m.id=p.id;
    p.budget=Math.min(600,(p.budget??600)+(now-(p.last??now))*.6);p.last=now;
    m.d=Math.min(200,Math.max(0,+m.d||0));
    if(!t||!p.pos?.r||m.d>p.budget||(t.pos&&Math.hypot(t.pos.x-p.pos.x,t.pos.z-p.pos.z)>130))return false;
    p.budget-=m.d}
  return true}
new WebSocketServer({server:web,maxPayload:65536}).on('connection',ws=>{
  let me=null;
  ws.on('message',raw=>{let d;try{d=JSON.parse(raw)}catch{return}
    if(d.c==='ping')return ws.send(JSON.stringify({c:'pong',ts:d.ts}));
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
  ws.on('close',()=>{if(me&&me.ws===ws&&P.get(me.id)===me)me.timer=setTimeout(()=>drop(me.id),15000)})});
web.listen(process.env.PORT||8080,()=>console.log('Blood Line no ar, porta '+(process.env.PORT||8080)));
