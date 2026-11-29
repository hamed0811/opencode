'use strict';
const http=require('node:http');
const os=require('node:os');
const crypto=require('node:crypto');
const {CHARACTERS,DEFAULT_AGENT_CHARACTERS,normalizeCharacterMap}=require('./agent-characters.cjs');
function isPrivateAddress(value=''){
 const ip=String(value).replace(/^::ffff:/,'').split('%')[0];
 return ip==='127.0.0.1'||ip==='::1'||/^10\./.test(ip)||/^192\.168\./.test(ip)||/^172\.(1[6-9]|2[0-9]|3[01])\./.test(ip)||/^fc[0-9a-f]{2}:/i.test(ip)||/^fd[0-9a-f]{2}:/i.test(ip)||/^fe80:/i.test(ip);
}
function getLanAddresses(){
 const out=[];
 for(const rows of Object.values(os.networkInterfaces()))for(const row of rows||[])if(row.family==='IPv4'&&!row.internal&&isPrivateAddress(row.address))out.push(row.address);
 return [...new Set(out)];
}
function createCompanionServer(options={}){
 const store=options.workspaceStore,runTask=options.runTask,resumeTask=options.resumeTask||runTask,isBusy=options.isBusy||(()=>false),saveProfile=options.saveProfile||(async()=>{});
 if(!store||typeof runTask!=='function')throw new TypeError('companion_dependencies_required');
 let server=null,pairCode='',pairExpiresAt=0,failedPairs=0,lockedUntil=0;
 const devices=new Map();
 let profile=normalizeCharacterMap(options.initialProfile||DEFAULT_AGENT_CHARACTERS);
 const maxBody=64*1024;
 function json(res,status,data){const body=JSON.stringify(data);res.writeHead(status,{'content-type':'application/json; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(body);}
 async function readBody(req){let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>maxBody)throw Object.assign(new Error('body_too_large'),{status:413});}try{return raw?JSON.parse(raw):{};}catch{throw Object.assign(new Error('invalid_json'),{status:400});}}
 function auth(req){const header=String(req.headers.authorization||'');const token=header.startsWith('Bearer ')?header.slice(7):'';if(token.length<32)return null;const hash=crypto.createHash('sha256').update(token).digest('hex');for(const [id,device] of devices){if(device.expiresAt<=Date.now()){devices.delete(id);continue;}if(crypto.timingSafeEqual(Buffer.from(hash),Buffer.from(device.hash)))return{id,device};}return null;}
 async function route(req,res){
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method==='GET'&&url.pathname==='/v1/health')return json(res,200,{ok:true,service:'Council Room Companion',pairing:!!pairCode&&Date.now()<pairExpiresAt});
  if(req.method==='POST'&&url.pathname==='/v1/pair'){
   if(Date.now()<lockedUntil)return json(res,429,{error:'pairing_temporarily_locked'});
   const body=await readBody(req),candidate=String(body.code||'').replace(/\D/g,'');
   if(!pairCode||Date.now()>pairExpiresAt||candidate!==pairCode){failedPairs++;if(failedPairs>=8){lockedUntil=Date.now()+60000;failedPairs=0;}return json(res,401,{error:'pairing_code_invalid_or_expired'});}
   pairCode='';pairExpiresAt=0;failedPairs=0;
   const token=crypto.randomBytes(32).toString('base64url'),id=crypto.randomUUID();
   devices.set(id,{hash:crypto.createHash('sha256').update(token).digest('hex'),createdAt:Date.now(),expiresAt:Date.now()+30*24*60*60*1000,name:String(body.deviceName||'Mobile').slice(0,40)});
   return json(res,200,{token,deviceId:id,expiresInSeconds:60*60*24*30});
  }
  const session=auth(req);if(!session)return json(res,401,{error:'device_not_paired'});
  if(req.method==='GET'&&url.pathname==='/v1/projects')return json(res,200,{projects:await store.listProjects()});
  if(req.method==='GET'&&url.pathname==='/v1/runs'){const projectId=String(url.searchParams.get('projectId')||'default');return json(res,200,{runs:await store.listRuns(projectId,50)});}
  if(req.method==='GET'&&url.pathname==='/v1/events'){const projectId=String(url.searchParams.get('projectId')||'default'),runId=String(url.searchParams.get('runId')||'');return json(res,200,{events:await store.listEvents(projectId,{runId,limit:500})});}
  if(req.method==='GET'&&url.pathname==='/v1/memory'){const projectId=String(url.searchParams.get('projectId')||'default');return json(res,200,{memory:await store.getMemory(projectId)});}
  if(req.method==='GET'&&url.pathname==='/v1/characters')return json(res,200,{characters:CHARACTERS,profile});
  if(req.method==='PUT'&&url.pathname==='/v1/profile'){const body=await readBody(req);profile={...profile,...normalizeCharacterMap(body.characters)};await saveProfile(profile);return json(res,200,{profile});}
  if(req.method==='POST'&&url.pathname.startsWith('/v1/runs/')&&url.pathname.endsWith('/resume')){
   if(isBusy())return json(res,409,{error:'run_already_active'});
   const runId=decodeURIComponent(url.pathname.slice('/v1/runs/'.length,-'/resume'.length));
   const body=await readBody(req),projectId=String(body.projectId||'default'),prior=await store.getRun(projectId,runId);
   if(!prior)return json(res,404,{error:'run_not_found'});
   if(prior.status==='completed')return json(res,409,{error:'run_already_completed'});
   Promise.resolve().then(()=>resumeTask({runId,projectId,provider:'opencode-free'})).catch(()=>{});
   return json(res,202,{accepted:true,message:'resume_queued'});
  }
  if(req.method==='POST'&&url.pathname==='/v1/messages'){
   const body=await readBody(req),text=String(body.text||'').trim(),projectId=String(body.projectId||'default');
   if(!text||text.length>12000)return json(res,400,{error:'message_length_invalid'});if(isBusy())return json(res,409,{error:'run_already_active'});
   const projects=await store.listProjects();if(!projects.some(item=>item.id===projectId))return json(res,404,{error:'project_not_found'});
   Promise.resolve().then(()=>runTask({task:text,projectId,provider:'opencode-free'})).catch(()=>{});
   return json(res,202,{accepted:true,message:'task_queued'});
  }
  if(req.method==='GET'&&url.pathname==='/v1/devices')return json(res,200,{devices:[...devices].map(([id,d])=>({id,name:d.name,createdAt:d.createdAt,current:id===session.id}))});
  if(req.method==='DELETE'&&url.pathname.startsWith('/v1/devices/')){const id=decodeURIComponent(url.pathname.slice('/v1/devices/'.length));if(id!==session.id)return json(res,403,{error:'device_revocation_not_allowed'});devices.delete(id);return json(res,200,{revoked:true});}
  return json(res,404,{error:'route_not_found'});
 }
 const httpServer=http.createServer((req,res)=>{if(!isPrivateAddress(req.socket.remoteAddress||''))return json(res,403,{error:'private_network_only'});route(req,res).catch(error=>json(res,error.status||500,{error:error.message||'companion_internal_error'}));});
 return Object.freeze({
  async start(){pairCode=String(crypto.randomInt(100000,1000000));pairExpiresAt=Date.now()+5*60*1000;if(server?.listening)return this.info();server=httpServer;await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'0.0.0.0',resolve);});return this.info();},
  info(){return{port:server?.address()?.port||0,addresses:getLanAddresses(),pairCode,pairExpiresAt,expiresInSeconds:Math.max(0,Math.floor((pairExpiresAt-Date.now())/1000))};},
  setProfile(value){profile={...profile,...normalizeCharacterMap(value)};return profile;},
  async stop(){pairCode='';pairExpiresAt=0;devices.clear();if(server?.listening)await new Promise(resolve=>server.close(resolve));server=null;},
  get listening(){return Boolean(server?.listening);}
 });
}
module.exports={createCompanionServer,isPrivateAddress,getLanAddresses};
