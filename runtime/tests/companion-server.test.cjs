'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createCompanionServer,isPrivateAddress}=require('../../desktop/companion-server.cjs');
const {createCompanionServer: createDesktopCompanionServer}=require('../../desktop/companion-server.cjs');
test('companion server only accepts private and loopback addresses',()=>{assert.equal(isPrivateAddress('127.0.0.1'),true);assert.equal(isPrivateAddress('::ffff:192.168.1.5'),true);assert.equal(isPrivateAddress('8.8.8.8'),false);});
test('mobile pairing issues token and protects project/task APIs',async(t)=>{
 const tasks=[],resumed=[],saved=[];
 const store={listProjects:async()=>[{id:'default',name:'Default'}],listRuns:async()=>[{id:'r1'}],listEvents:async()=>[],getMemory:async()=>'',getRun:async(_project,id)=>id==='r1'?{id,status:'paused'}:null};
 const server=createCompanionServer({workspaceStore:store,runTask:async payload=>{tasks.push(payload);},resumeTask:async payload=>{resumed.push(payload);},saveProfile:async value=>saved.push(value)});
 const info=await server.start();t.after(()=>server.stop());
 const base='http://127.0.0.1:'+info.port;
 const health=await fetch(base+'/v1/health');assert.equal(health.status,200);
 const denied=await fetch(base+'/v1/projects');assert.equal(denied.status,401);
 const pair=await fetch(base+'/v1/pair',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:info.pairCode})});
 assert.equal(pair.status,200);const credentials=await pair.json();assert.ok(credentials.token);
 const headers={authorization:'Bearer '+credentials.token,'content-type':'application/json'};
 const projects=await fetch(base+'/v1/projects',{headers});assert.equal(projects.status,200);
 const reused=await fetch(base+'/v1/pair',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:info.pairCode})});assert.equal(reused.status,401);
 const profile=await fetch(base+'/v1/profile',{method:'PUT',headers,body:JSON.stringify({characters:{architect:'dragon',unknown:'nope'}})});assert.equal(profile.status,200);assert.equal(saved.length,1);
 const task=await fetch(base+'/v1/messages',{method:'POST',headers,body:JSON.stringify({projectId:'default',text:'test task'})});assert.equal(task.status,202);
 const resume=await fetch(base+'/v1/runs/r1/resume',{method:'POST',headers,body:JSON.stringify({projectId:'default'})});assert.equal(resume.status,202);await new Promise(resolve=>setImmediate(resolve));assert.equal(tasks.length,1);assert.equal(tasks[0].provider,'opencode-free');assert.equal(resumed.length,1);assert.equal(resumed[0].runId,'r1');assert.equal(resumed[0].provider,undefined);const revoke=await fetch(base+'/v1/devices/'+credentials.deviceId,{method:'DELETE',headers});assert.equal(revoke.status,200);const afterRevoke=await fetch(base+'/v1/projects',{headers});assert.equal(afterRevoke.status,401);
});

test('desktop companion server loads the shared character module',()=>{const server=createDesktopCompanionServer({workspaceStore:{listProjects:async()=>[],listRuns:async()=>[],listEvents:async()=>[],getMemory:async()=>'',getRun:async()=>null},runTask:async()=>{}});assert.equal(server.listening,false);});
