'use strict';
const BASE_URL='https://opencode.ai/inference/openai/v1';
const DEFAULT_MODEL='deepseek-v4.1-flash-free';
const FREE_MODELS=[
 {id:'deepseek-v4.1-flash-free',name:'DeepSeek V4.1 Flash Free',note:'پیش‌فرض؛ رایگان'},
 {id:'big-pickle',name:'Big Pickle',note:'رایگان؛ دسترسی ممکن است تغییر کند'},
 {id:'flint-40b-free',name:'Flint 40B Free',note:'رایگان؛ دسترسی ممکن است تغییر کند'},
 {id:'hy4-flash-free',name:'Hy4 Flash Free',note:'رایگان؛ دسترسی ممکن است تغییر کند'},
 {id:'beam-free',name:'Beam Free',note:'رایگان؛ محدودیت منطقه‌ای دارد'}
];
function createOpenCodeFreeClient(options={}) {
 const fetchImpl=options.fetch||globalThis.fetch,timeoutMs=options.timeoutMs||60000;
 async function request(path,init={},externalSignal) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  const abortFromCaller=()=>controller.abort();
  if(externalSignal?.aborted)controller.abort();
  else externalSignal?.addEventListener('abort',abortFromCaller,{once:true});
  try {
   const response=await fetchImpl(BASE_URL+path,{...init,headers:{'content-type':'application/json',...(init.headers||{})},signal:controller.signal});
   if(!response.ok)throw new Error('opencode_free_http_'+response.status);
   return await response.json();
  } catch(error) {
   if(externalSignal?.aborted)throw new Error('request_aborted');
   if(error.name==='AbortError')throw new Error('opencode_free_timeout');
   if(/^opencode_free_/.test(error.message))throw error;
   throw new Error('opencode_free_network_error');
  } finally {
   clearTimeout(timer);
   externalSignal?.removeEventListener('abort',abortFromCaller);
  }
 }
 return Object.freeze({
  async listModels(){try{const data=await request('/models',{method:'GET'});const live=Array.isArray(data.data)?data.data.map(x=>({id:String(x.id),name:String(x.name||x.id)})):[];return live.length?live:FREE_MODELS;}catch{return FREE_MODELS;}},
  async healthCheck(){const models=await this.listModels();return{ok:true,provider:'opencode-free',models:models.length};},
  async chat(messages,params={}){
   if(!Array.isArray(messages)||!messages.length)throw new TypeError('messages_required');
   const model=String(params.model||DEFAULT_MODEL);
   if(!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,180}$/.test(model))throw new TypeError('opencode_free_model_invalid');
   const data=await request('/chat/completions',{method:'POST',body:JSON.stringify({model,messages,temperature:Number.isFinite(params.temperature)?params.temperature:0.2,max_tokens:Number.isInteger(params.maxTokens)?params.maxTokens:4096})},params.signal);
   const content=data.choices?.[0]?.message?.content;
   if(typeof content!=='string')throw new Error('opencode_free_invalid_response');
   return{provider:'opencode-free',model:data.model||model,text:content};
  }
 });
}
module.exports={BASE_URL,DEFAULT_MODEL,FREE_MODELS,createOpenCodeFreeClient};
