import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {loadPackage,sha256} from '../web/startup-assets.js';
const bytes=new TextEncoder().encode('A verified startup package'),packed=gzipSync(bytes);
const entry={raw:{url:'raw.bin',bytes:bytes.length,sha256:await sha256(bytes)},packed:{url:'packed.bin',bytes:packed.length,sha256:await sha256(packed)}};
function storage(){const map=new Map();return {map,open:async()=>({match:async k=>map.get(k)?.clone(),put:async(k,r)=>map.set(k,r.clone()),delete:async k=>map.delete(k)})};}
const defaults={baseURL:'https://assets.invalid/sharpa/',idleMs:30,totalMs:500},results=[];
async function check(name,fn){await fn();results.push({name,passed:true});}
await check('verified compressed cache survives revisit without network',async()=>{const cache=storage();let calls=0;const opts={...defaults,cacheStorage:cache,fetchImpl:async()=>{calls++;return new Response(packed);}};assert.deepEqual(await loadPackage(entry,'test',opts),bytes);assert.deepEqual(await loadPackage(entry,'test',opts),bytes);assert.equal(calls,1);});
await check('corrupt cache is rejected and replaced',async()=>{const cache=storage();cache.map.set(defaults.baseURL+'packed.bin',new Response('bad'));let calls=0;assert.deepEqual(await loadPackage(entry,'test',{...defaults,cacheStorage:cache,fetchImpl:async()=>{calls++;return new Response(packed);}}),bytes);assert.equal(calls,1);});
await check('truncated response retries and succeeds',async()=>{let calls=0;assert.deepEqual(await loadPackage(entry,'test',{...defaults,cacheStorage:null,fetchImpl:async()=>new Response(++calls===1?packed.subarray(0,3):packed)}),bytes);assert.equal(calls,2);});
await check('permanent HTTP failure stops at three attempts',async()=>{let calls=0;await assert.rejects(loadPackage(entry,'test',{...defaults,cacheStorage:null,fetchImpl:async()=>{calls++;return new Response('',{status:503});}}),/503/);assert.equal(calls,3);});
await check('stalled request aborts and reports an actionable timeout',async()=>{let calls=0;await assert.rejects(loadPackage(entry,'test',{...defaults,cacheStorage:null,idleMs:8,fetchImpl:async(_,o)=>{calls++;return new Promise((_,reject)=>o.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError'))));}}),/连接超时/);assert.equal(calls,3);});
await check('ongoing data renews the idle timer',async()=>{const got=await loadPackage(entry,'test',{...defaults,compressed:false,cacheStorage:null,idleMs:30,fetchImpl:async(_,o)=>new Response(new ReadableStream({async start(c){let aborted=false;o.signal.addEventListener('abort',()=>{aborted=true;c.error(new DOMException('aborted','AbortError'));});for(const chunk of [bytes.subarray(0,8),bytes.subarray(8,16),bytes.subarray(16)]){await new Promise(r=>setTimeout(r,18));if(aborted)return;c.enqueue(chunk);}c.close();}}))});assert.deepEqual(got,bytes);});
await check('raw fallback uses identical decoded bytes',async()=>{assert.deepEqual(await loadPackage(entry,'test',{...defaults,compressed:false,cacheStorage:null,fetchImpl:async url=>{assert(url.endsWith('/sharpa/raw.bin'));return new Response(bytes);}}),bytes);});
await check('decoded hash is verified independently',async()=>{const wrong={...entry,raw:{...entry.raw,sha256:'0'.repeat(64)}};await assert.rejects(loadPackage(wrong,'test',{...defaults,cacheStorage:null,fetchImpl:async()=>new Response(packed)}),/解压校验未通过/);});
await check('blocked browser cache falls back to the network',async()=>{const got=await loadPackage(entry,'test',{...defaults,cacheTimeoutMs:8,cacheStorage:{open:()=>new Promise(()=>{})},fetchImpl:async()=>new Response(packed)});assert.deepEqual(got,bytes);});
console.log('Startup loader tests passed:',results.length);
