import {bounded} from './startup-assets.js';
// Validate every small response before it can reach MediaPipe's ZIP/WASM parser.
export const CACHE_NAME='palm-lab-vision-verified-v2';
export async function digest(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
export async function valid(bytes,entry){return bytes.byteLength===entry.bytes&&await digest(bytes)===entry.sha256;}
export async function unpackVerifiedAsset(bytes,entry,encoding){
  const result=encoding?new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(encoding))).arrayBuffer()):bytes;
  if(!await valid(result,entry))throw new Error('解压后资源校验失败，请重新连接');
  return result;
}

export async function loadVerifiedAsset(entry,{baseURL=import.meta.url,onProgress=()=>{},fetchImpl=globalThis.fetch.bind(globalThis),cacheStorage=globalThis.caches,timeoutMs=12000,retries=3,concurrency=2,signal}={}){
  let cache;try{cache=await bounded(cacheStorage?.open(CACHE_NAME),2500,'本机缓存');}catch{} // Storage may be unavailable in private browsing.
  const output=new Uint8Array(entry.bytes),offsets=[];let offset=0,loaded=0,cachedBytes=0,next=0;
  for(const c of entry.chunks){offsets.push(offset);offset+=c.bytes;}
  if(offset!==entry.bytes)throw new Error('资源清单长度不一致');
  const controller=new AbortController(),abort=()=>controller.abort(signal?.reason);
  signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
  onProgress({loaded,total:entry.bytes,cachedBytes,retrying:false});
  async function chunk(i){
    const c=entry.chunks[i],url=new URL(c.url,baseURL).href;
    let bytes,fromCache=false;
    try{const response=await bounded(cache?.match(url),2500,'本机缓存');if(response){const b=new Uint8Array(await bounded(response.arrayBuffer(),2500,'本机缓存'));if(await valid(b,c)){bytes=b;fromCache=true;}else await bounded(cache.delete(url),2500,'本机缓存');}}catch{}
    if(!bytes){
      let lastError;
      for(let attempt=0;attempt<retries;attempt++){
        if(controller.signal.aborted)throw new Error('资源下载已取消');
        const request=new AbortController(),cancel=()=>request.abort();
        controller.signal.addEventListener('abort',cancel,{once:true});
        const timer=setTimeout(cancel,timeoutMs);
        try{
          // Retry with a distinct URL to avoid reusing a partial intermediary cache response.
          const target=new URL(url);if(attempt)target.searchParams.set('retry',Date.now()+'-'+attempt);
          const response=await fetchImpl(target.href,{signal:request.signal,cache:attempt?'reload':'default'});
          if(response.status!==200)throw new Error('HTTP '+response.status);
          const b=new Uint8Array(await response.arrayBuffer());
          if(!await valid(b,c))throw new Error('下载内容不完整或校验不一致');
          bytes=b;try{await bounded(cache?.put(url,new Response(b,{headers:{'Content-Type':'application/octet-stream'}})),2500,'本机缓存');}catch{}
          break;
        }catch(e){lastError=e;onProgress({loaded,total:entry.bytes,cachedBytes,retrying:true,attempt:attempt+1,chunk:i+1,reason:e.message});}
        finally{clearTimeout(timer);controller.signal.removeEventListener('abort',cancel);}
        if(attempt+1<retries&&!controller.signal.aborted)await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));
      }
      if(!bytes)throw new Error('资源下载失败（分块 '+(i+1)+'/'+entry.chunks.length+'）：'+lastError?.message+'。请重试，已校验的分块会保留。');
    }
    if(controller.signal.aborted)throw new Error('资源下载已取消');
    output.set(bytes,offsets[i]);loaded+=bytes.length;if(fromCache)cachedBytes+=bytes.length;
    onProgress({loaded,total:entry.bytes,cachedBytes,retrying:false});
  }
  try{
    const jobs=Array.from({length:Math.min(concurrency,entry.chunks.length)},async()=>{try{while(next<entry.chunks.length){const i=next++;await chunk(i);}}catch(e){controller.abort();throw e;}});
    const results=await Promise.allSettled(jobs);const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;
    if(!await valid(output,entry))throw new Error('资源整体校验失败，请重新连接');
    return output;
  }finally{signal?.removeEventListener('abort',abort);}
}

// Prefer two prebuilt downloads over dozens of small round trips. Old verified
// chunk caches and the bounded chunk-retry path remain usable as a fallback.
export async function loadPreparedAsset(entry,{bundleURL,...options}={}){
  if(!bundleURL)return loadVerifiedAsset(entry,options);
  const {baseURL=import.meta.url,onProgress=()=>{},fetchImpl=globalThis.fetch.bind(globalThis),cacheStorage=globalThis.caches,signal,timeoutMs=15000}=options;
  const url=new URL(bundleURL,baseURL).href;let cache;
  try{cache=await bounded(cacheStorage?.open(CACHE_NAME),2500,'本机缓存');}catch{}
  try{
    const hit=await bounded(cache?.match(url),2500,'本机缓存');
    if(hit){const bytes=new Uint8Array(await bounded(hit.arrayBuffer(),2500,'本机缓存'));if(await valid(bytes,entry)){onProgress({loaded:bytes.length,total:entry.bytes,cachedBytes:bytes.length,retrying:false});return bytes;}await bounded(cache.delete(url),2500,'本机缓存');}
  }catch{}
  // Continue a partial previous visit instead of throwing its downloaded bytes away.
  let hasChunks=false;
  try{for(const c of entry.chunks){if(await bounded(cache?.match(new URL(c.url,baseURL).href),2500,'本机缓存')){hasChunks=true;break;}}}catch{}
  if(hasChunks){const bytes=await loadVerifiedAsset(entry,{...options,concurrency:4});try{await bounded(cache?.put(url,new Response(bytes)),2500,'本机缓存');}catch{}return bytes;}
  const request=new AbortController(),abort=()=>request.abort(signal?.reason);
  signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
  let timer=setTimeout(abort,timeoutMs);
  const renew=()=>{clearTimeout(timer);timer=setTimeout(abort,timeoutMs);};
  try{
    onProgress({loaded:0,total:entry.bytes,cachedBytes:0,retrying:false});
    const response=await fetchImpl(url,{signal:request.signal});
    if(response.status!==200)throw new Error('HTTP '+response.status);
    renew();
    const reader=response.body?.getReader();let bytes;
    if(reader){
      bytes=new Uint8Array(entry.bytes);let offset=0,checkpoint=0,chunkIndex=0;
      const checkpointProgress=async()=>{while(chunkIndex<entry.chunks.length&&offset>=checkpoint+entry.chunks[chunkIndex].bytes){
        const chunk=entry.chunks[chunkIndex],end=checkpoint+chunk.bytes,piece=bytes.slice(checkpoint,end);
        if(!await valid(piece,chunk))throw new Error('资源分块校验失败');
        try{await bounded(cache?.put(new URL(chunk.url,baseURL).href,new Response(piece)),2500,'本机缓存');}catch{}
        checkpoint=end;chunkIndex++;
      }};
      try{while(true){const {done,value}=await reader.read();if(done)break;renew();if(offset+value.length>entry.bytes)throw new Error('资源长度不一致');bytes.set(value,offset);offset+=value.length;onProgress({loaded:offset,total:entry.bytes,cachedBytes:0,retrying:false});await checkpointProgress();renew();}if(offset!==entry.bytes)throw new Error('下载内容不完整');}
      catch(e){await reader.cancel().catch(()=>{});throw e;}
    }else bytes=new Uint8Array(await response.arrayBuffer());
    if(!await valid(bytes,entry))throw new Error('资源校验不一致');
    try{await bounded(cache?.put(url,new Response(bytes,{headers:{'Content-Type':'application/octet-stream'}})),2500,'本机缓存');}catch{}
    onProgress({loaded:bytes.length,total:entry.bytes,cachedBytes:0,retrying:false});return bytes;
  }catch(e){
    if(signal?.aborted)throw new Error('资源下载已取消');
    // A truncated gateway response never reaches the model parser.
    onProgress({loaded:0,total:entry.bytes,cachedBytes:0,retrying:true,reason:e.message});
    return await loadVerifiedAsset(entry,{...options,timeoutMs:12000,concurrency:4});
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
