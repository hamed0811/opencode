'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {normalizeWorkerUrl,createCloudBrowserClient}=require('../connectors/cloud-browser.cjs');
test('Browser Worker accepts HTTPS or localhost and rejects unsafe URL',()=>{assert.equal(normalizeWorkerUrl('https://worker.example'),'https://worker.example');assert.throws(()=>normalizeWorkerUrl('http://worker.example'),/browser_worker_https_required/);});
test('Worker connection health/capability endpoints are fetched with bearer token',async()=>{let calls=[];const fetch=async(url,init)=>{calls.push({url,headers:init.headers});return{ok:true,json:async()=>url.endsWith('/health')?{ok:true}:{actions:[]}};};const client=createCloudBrowserClient({baseUrl:'https://worker.example',token:'fake'}, {fetch});await client.health();await client.capabilities();assert.equal(calls.length,2);assert.equal(calls[0].headers.authorization,'Bearer fake');});
