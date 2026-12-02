'use strict';
const DEFAULT_BASE_URL='http://127.0.0.1:11434';
const DEFAULT_TIMEOUT_MS=120000;
function normalizeBaseUrl(value=DEFAULT_BASE_URL){
 const url=new URL(String(value).trim());
 if(url.protocol!=='http:'&&url.protocol!=='https:')throw new Error('ollama_url_invalid');
 if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw new Error('ollama_only_localhost_allowed');
 if(url.username||url.password||url.search||url.hash)throw new Error('ollama_url_invalid');
 return url.toString().replace(/\/$/,'');
}
function createOllamaClient(config={},options={}){
 const baseUrl=normalizeBaseUrl(config.baseUrl||DEFAULT_BASE_URL),fetchImpl=options.fetch||globalThis.fetch;
 const timeoutMs=options.timeoutMs||DEFAULT_TIMEOUT_MS;
 if(typeof fetchImpl!=='function')throw new Error('fetch_not_available');
 async function request(path,init={},externalSignal){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  const abortFromCaller=()=>controller.abort();
  if(externalSignal?.aborted)controller.abort();
  else externalSignal?.addEventListener('abort',abortFromCaller,{once:true});
  try{
   const response=await fetchImpl(baseUrl+path,{...init,signal:controller.signal});
   if(!response.ok)throw new Error('ollama_http_'+response.status);
   return await response.json();
  }catch(error){
   if(externalSignal?.aborted)throw new Error('request_aborted');
   if(error.name==='AbortError')throw new Error('ollama_timeout');
   if(/^ollama_/.test(error.message))throw error;
   throw new Error('ollama_unavailable');
  }finally{
   clearTimeout(timer);
   externalSignal?.removeEventListener('abort',abortFromCaller);
  }
 }
 return Object.freeze({baseUrl,
  async healthCheck(){const data=await request('/api/tags');return{ok:true,models:Array.isArray(data.models)?data.models.length:0};},
  async listModels(){const data=await request('/api/tags');return Array.isArray(data.models)?data.models.map(m=>({id:m.name,size:m.size,modified:m.modified_at})):[];},
  async chat(messages,params={}){
   if(!Array.isArray(messages)||!messages.length)throw new TypeError('messages_required');
   const data=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({model:params.model||config.model||'',messages,stream:false,options:params.options||{}})},params.signal);
   if(typeof data.message?.content!=='string')throw new Error('ollama_invalid_response');
   return{provider:'ollama',model:data.model||params.model,text:data.message.content};
  }
 });
}
module.exports={DEFAULT_BASE_URL,normalizeBaseUrl,createOllamaClient};
