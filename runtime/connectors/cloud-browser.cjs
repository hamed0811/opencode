'use strict';
function normalizeWorkerUrl(input){
 const u=new URL(String(input||'').trim());
 if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw new Error('browser_worker_https_required');
 if(u.username||u.password||u.search||u.hash)throw new Error('browser_worker_url_invalid');
 return u.toString().replace(/\/$/,'');
}
function createCloudBrowserClient(config={},options={}){
 const baseUrl=normalizeWorkerUrl(config.baseUrl),token=String(config.token||''),fetchImpl=options.fetch||globalThis.fetch,timeoutMs=options.timeoutMs||15000;
 async function call(path,body){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeoutMs);
  try{const res=await fetchImpl(baseUrl+path,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:ctrl.signal,redirect:'error'});
   if(!res.ok)throw new Error('browser_worker_http_'+res.status);return await res.json();
  }catch(e){if(/^browser_worker_/.test(e.message))throw e;if(e.name==='AbortError')throw new Error('browser_worker_timeout');throw new Error('browser_worker_unavailable');}finally{clearTimeout(timer);}
 }
 return Object.freeze({baseUrl,health:()=>call('/health'),capabilities:()=>call('/capabilities'),requestAction:payload=>call('/actions',payload)});
}
module.exports={normalizeWorkerUrl,createCloudBrowserClient};
