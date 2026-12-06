export const STARTUP_CACHE='palm-startup-verified-v1';
export const phase=(title,detail='')=>globalThis.__startup?.update(title,detail);
export async function sha256(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
const valid=async(bytes,entry)=>bytes.byteLength===entry.bytes&&await sha256(bytes)===entry.sha256;
export function bounded(promise,ms,label){let timer;return Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(new Error(label+'超时，请重试')),ms))]).finally(()=>clearTimeout(timer));}

export async function loadPackage(entry,label,{baseURL=new URL('./',location.href),cacheStorage=globalThis.caches,fetchImpl=globalThis.fetch.bind(globalThis),idleMs=12000,totalMs=90000,cacheTimeoutMs=2500,retries=3,onProgress=()=>{},update=phase,compressed=typeof DecompressionStream!=='undefined'}={}){
 const file=compressed?entry.packed:entry.raw,url=new URL(file.url,baseURL).href;
 let cache,bytes;
 update('正在检查本机资源',label);
 try{cache=await bounded(cacheStorage?.open(STARTUP_CACHE),cacheTimeoutMs,'本机缓存');const hit=await bounded(cache?.match(url),cacheTimeoutMs,'本机缓存');if(hit){const b=new Uint8Array(await bounded(hit.arrayBuffer(),cacheTimeoutMs,'本机缓存'));if(await valid(b,file)){bytes=b;update('正在读取本机缓存',label);onProgress({source:'cache',loaded:b.length,total:b.length});}else await bounded(cache.delete(url),cacheTimeoutMs,'本机缓存');}}catch{}
 for(let attempt=0;!bytes&&attempt<retries;attempt++){
  const controller=new AbortController();let idle=setTimeout(()=>controller.abort(),idleMs);
  const total=setTimeout(()=>controller.abort(),totalMs),renew=()=>{clearTimeout(idle);idle=setTimeout(()=>controller.abort(),idleMs);};
  try{
   const target=new URL(url);if(attempt)target.searchParams.set('retry',Date.now()+'-'+attempt);
   update('正在下载'+label,attempt?'连接重试 '+attempt+' / '+(retries-1):'0 / '+(file.bytes/1e6).toFixed(1)+' MB');
   const response=await fetchImpl(target.href,{signal:controller.signal,cache:attempt?'reload':'default'});
   if(response.status!==200)throw new Error('HTTP '+response.status);renew();
   const buffer=new Uint8Array(file.bytes),reader=response.body?.getReader();let offset=0;
   if(reader){try{while(true){const {done,value}=await reader.read();if(done)break;renew();if(offset+value.length>file.bytes)throw new Error('资源长度不一致');buffer.set(value,offset);offset+=value.length;update('正在下载'+label,(offset/1e6).toFixed(1)+' / '+(file.bytes/1e6).toFixed(1)+' MB · '+Math.floor(offset/file.bytes*100)+'%');onProgress({source:'network',loaded:offset,total:file.bytes,attempt});}}catch(e){await reader.cancel().catch(()=>{});throw e;}}
   else{const b=new Uint8Array(await response.arrayBuffer());if(b.length!==file.bytes)throw new Error('资源长度不一致');buffer.set(b);offset=b.length;}
   if(offset!==file.bytes||!await valid(buffer,file))throw new Error('资源校验未通过');
   bytes=buffer;try{await bounded(cache?.put(url,new Response(bytes,{headers:{'Content-Type':'application/octet-stream'}})),cacheTimeoutMs,'本机缓存');}catch{}
  }catch(e){if(attempt===retries-1)throw new Error(label+'加载未完成：'+(e.name==='AbortError'?'连接超时':e.message)+'。请点击重新加载。');}
  finally{clearTimeout(idle);clearTimeout(total);}
 }
 update('正在读取'+label,'资源校验通过');
 const decoded=compressed?new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()):bytes;
 if(!await valid(decoded,entry.raw))throw new Error(label+'解压校验未通过');
 return decoded;
}
