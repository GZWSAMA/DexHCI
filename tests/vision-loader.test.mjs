import assert from 'node:assert/strict';
import fs from 'node:fs';
const {loadPreparedAsset,digest}=await import(process.env.VISION_LOADER||'../web/vision-loader.js');
const bytes=new Uint8Array([1,2,3,4,5,6]),chunks=[bytes.slice(0,3),bytes.slice(3)];
const entry={bytes:6,sha256:await digest(bytes),chunks:await Promise.all(chunks.map(async(b,i)=>({url:'https://assets.invalid/chunk'+i,bytes:3,sha256:await digest(b)})))};
const bundleURL='https://assets.invalid/prepared';
function storage(){const map=new Map();return {map,open:async()=>({match:async k=>map.get(k)?.clone(),put:async(k,r)=>map.set(k,r.clone()),delete:async k=>map.delete(k)})};}
const results=[];async function test(name,fn){await fn();results.push({name,passed:true});}
await test('one verified request then zero network on the next visit',async()=>{const c=storage();let calls=0;const fetchImpl=async()=>{calls++;return new Response(bytes)};assert.deepEqual(await loadPreparedAsset(entry,{bundleURL,cacheStorage:c,fetchImpl}),bytes);assert.deepEqual(await loadPreparedAsset(entry,{bundleURL,cacheStorage:c,fetchImpl}),bytes);assert.equal(calls,1);});
await test('partial old chunk cache is continued, not discarded',async()=>{const c=storage();c.map.set(entry.chunks[0].url,new Response(chunks[0]));const urls=[];const got=await loadPreparedAsset(entry,{bundleURL,cacheStorage:c,fetchImpl:async u=>{urls.push(u);return new Response(chunks[1]);}});assert.deepEqual(got,bytes);assert.deepEqual(urls,[entry.chunks[1].url]);});
await test('truncated bundle falls back to independently verified chunks',async()=>{const urls=[];const got=await loadPreparedAsset(entry,{bundleURL,cacheStorage:null,fetchImpl:async u=>{urls.push(u);return new Response(u===bundleURL?bytes.slice(0,2):chunks[u.endsWith('0')?0:1]);}});assert.deepEqual(got,bytes);assert.equal(urls.length,3);});
await test('corrupt whole cache cannot bypass content verification',async()=>{const c=storage();c.map.set(bundleURL,new Response(new Uint8Array(6)));let calls=0;assert.deepEqual(await loadPreparedAsset(entry,{bundleURL,cacheStorage:c,fetchImpl:async()=>{calls++;return new Response(bytes);}}),bytes);assert.equal(calls,1);});
await test('download resumes through chunks when bundle transport stalls',async()=>{const got=await loadPreparedAsset(entry,{bundleURL,cacheStorage:null,timeoutMs:15,fetchImpl:async(u,o)=>u===bundleURL?new Promise((_,reject)=>o.signal.addEventListener('abort',()=>reject(new Error('timeout')))):new Response(chunks[u.endsWith('0')?0:1])});assert.deepEqual(got,bytes);});
await test('private browsing without writable cache still loads',async()=>{const got=await loadPreparedAsset(entry,{bundleURL,cacheStorage:{open:async()=>{throw Error('denied')}},fetchImpl:async()=>new Response(bytes)});assert.deepEqual(got,bytes);});
await test('slow continuous transfer keeps its progress beyond the idle timeout',async()=>{let calls=0;const got=await loadPreparedAsset(entry,{bundleURL,cacheStorage:null,timeoutMs:35,fetchImpl:async(u,o)=>{calls++;assert.equal(u,bundleURL);return new Response(new ReadableStream({async start(controller){let failed=false;o.signal.addEventListener('abort',()=>{failed=true;controller.error(Error('timeout'));});for(const byte of bytes){await new Promise(r=>setTimeout(r,20));if(failed)return;controller.enqueue(new Uint8Array([byte]));}controller.close();}}));}});assert.deepEqual(got,bytes);assert.equal(calls,1);});
await test('verified prefix survives interrupted large download and only missing chunk is fetched',async()=>{
 const c=storage(),urls=[];
 const fetchImpl=async u=>{urls.push(u);if(u!==bundleURL)return new Response(chunks[u.endsWith('0')?0:1]);let sent=false;return new Response(new ReadableStream({pull(controller){if(!sent){sent=true;controller.enqueue(chunks[0]);}else controller.error(Error('connection interrupted'));}}));};
 assert.deepEqual(await loadPreparedAsset(entry,{bundleURL,cacheStorage:c,fetchImpl}),bytes);
 assert.deepEqual(urls,[bundleURL,entry.chunks[1].url]);assert(c.map.has(entry.chunks[0].url));
});
await test('page cancellation keeps checked chunks for the next visit',async()=>{
 const c=storage(),cancel=new AbortController();
 await assert.rejects(loadPreparedAsset(entry,{bundleURL,cacheStorage:c,signal:cancel.signal,fetchImpl:async()=>new Response(new ReadableStream({start(controller){controller.enqueue(chunks[0]);setTimeout(()=>{cancel.abort();controller.error(Error('page closed'));},20);}}))}));
 assert(c.map.has(entry.chunks[0].url));const urls=[];
 assert.deepEqual(await loadPreparedAsset(entry,{bundleURL,cacheStorage:c,fetchImpl:async u=>{urls.push(u);return new Response(chunks[1]);}}),bytes);
 assert.deepEqual(urls,[entry.chunks[1].url]);
});
await test('slow but progressing preparation is not cancelled at the old 150 second deadline',async()=>{
 const {CameraController}=await import('../web/camera-controller.js');const now=performance.now(),failures=[];
 const controller={state:{phase:'idle',preparation:'loading'},prepareStarted:now-200000,prepareActivity:now-500,renderClock(){},engineFailure:m=>failures.push(m)};
 CameraController.prototype.watch.call(controller);assert.deepEqual(failures,[]);
 controller.prepareActivity=now-50000;CameraController.prototype.watch.call(controller);assert.equal(failures.length,1);
});
console.log(JSON.stringify(results,null,2));
