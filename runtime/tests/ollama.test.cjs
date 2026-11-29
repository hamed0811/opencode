'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {normalizeBaseUrl,createOllamaClient}=require('../providers/ollama.cjs');
test('Ollama client only allows loopback URLs',()=>{assert.equal(normalizeBaseUrl('http://localhost:11434'),'http://localhost:11434');assert.throws(()=>normalizeBaseUrl('https://remote.example'),/ollama_only_localhost_allowed/);});
test('Ollama list and chat use API endpoints',async()=>{const calls=[];const fake=async(url,init)=>{calls.push(url);return{ok:true,json:async()=>url.endsWith('/api/tags')?{models:[{name:'qwen'}]}:{model:'qwen',message:{content:'ok'}}};};const c=createOllamaClient({baseUrl:'http://127.0.0.1:11434'}, {fetch:fake});assert.equal((await c.listModels())[0].id,'qwen');assert.equal((await c.chat([{role:'user',content:'hi'}],{model:'qwen'})).text,'ok');assert.equal(calls.length,2);});
