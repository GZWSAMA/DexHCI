import fs from 'node:fs';
import assert from 'node:assert/strict';
import {assessHand,CalibrationSession} from '../web/calibration.js';
import {loadVerifiedAsset,digest,unpackVerifiedAsset} from '../web/vision-loader.js';
import {gzipSync} from 'node:zlib';
const open=JSON.parse(fs.readFileSync(new URL('./fixtures/open.json',import.meta.url)));
const closed=JSON.parse(fs.readFileSync(new URL('./fixtures/thumb.json',import.meta.url)));
const w=open.worldLandmarks[0],im=open.landmarks[0],hand=open.handedness[0][0],results=[];
async function test(name,fn){await fn();results.push({name,passed:true});}
await test('reject absent, cropped, curled and degenerate hands; accept the real open-hand fixture',()=>{
 assert(assessHand(w,im,hand).ok);assert.equal(assessHand(null,null,null).code,'no_hand');
 assert.equal(assessHand(closed.worldLandmarks[0],closed.landmarks[0],closed.handedness[0][0]).code,'curled');
 assert.equal(assessHand(w,im.map((p,i)=>i===0?{...p,x:-.1}:p),hand).code,'cropped');
 assert.equal(assessHand(w.map(()=>({x:0,y:0,z:0})),im,hand).code,'degenerate');
});
await test('missing first frame does not consume calibration; requires stable multiple frames and time',()=>{
 const s=new CalibrationSession();s.start(0);assert.equal(s.update(null,null,null,100).status,'collecting');
 let r;for(let i=0;i<6;i++){r=s.update(w,im,hand,200+i*250);if(i<5)assert.notEqual(r.status,'success');}
 assert.equal(r.status,'success');assert.equal(r.hand,'Right');assert(r.points.every(p=>Object.values(p).every(Number.isFinite)));
});
await test('movement and hand changes reset progress; timeout is bounded; retry succeeds',()=>{
 const s=new CalibrationSession();s.start(0);s.update(w,im,hand,100);s.update(w,im,hand,400);
 const moved=im.map(p=>({...p,x:p.x-.10}));assert.equal(s.update(w,moved,hand,700).samples,1);
 assert.equal(s.update(w,moved,{...hand,categoryName:'Left'},1000).samples,1);
 assert.equal(s.update(w,im,hand,25000).status,'timeout');s.start(26000);
 let r;for(let i=0;i<6;i++)r=s.update(w,im,hand,26000+i*250);assert.equal(r.status,'success');
});
const data=Uint8Array.from({length:25},(_,i)=>i),pieces=[data.slice(0,10),data.slice(10,20),data.slice(20)];
const entry={bytes:data.length,sha256:await digest(data),chunks:await Promise.all(pieces.map(async(b,i)=>({url:'https://test.invalid/'+i,bytes:b.length,sha256:await digest(b)})))};
const saved=new Map(),cache={match:async url=>saved.get(url)?.clone(),put:async(url,response)=>saved.set(url,response.clone()),delete:async url=>saved.delete(url)},storage={open:async()=>cache};
await test('HTTP 200 truncated and HTML responses rejected and retried; valid chunks cached',async()=>{
 const attempts=new Map();let inFlight=0,max=0;const events=[];
 const fetchImpl=async url=>{inFlight++;max=Math.max(max,inFlight);await new Promise(r=>setTimeout(r,5));inFlight--;
  const i=+new URL(url).pathname.slice(1),n=attempts.get(i)||0;attempts.set(i,n+1);
  return new Response(i===0&&n===0?pieces[i].slice(0,2):i===1&&n===0?'<html>gateway error</html>':pieces[i]);};
 const value=await loadVerifiedAsset(entry,{fetchImpl,cacheStorage:storage,onProgress:e=>events.push(e)});
 assert.deepEqual(value,data);assert(max<=2);assert.equal(attempts.get(0),2);assert.equal(attempts.get(1),2);assert(events.some(e=>e.retrying));
 const cached=await loadVerifiedAsset(entry,{fetchImpl:async()=>{throw Error('must not use network');},cacheStorage:storage});assert.deepEqual(cached,data);
});
await test('corrupt cache entry is evicted and only that chunk downloaded again',async()=>{
 saved.set(entry.chunks[0].url,new Response('corrupt'));let calls=0;
 const value=await loadVerifiedAsset(entry,{cacheStorage:storage,fetchImpl:async url=>{calls++;return new Response(pieces[+new URL(url).pathname.slice(1)]);}});
 assert.deepEqual(value,data);assert.equal(calls,1);
});
await test('permanently bad bytes and stalled downloads fail with bounded retries',async()=>{
 const single={bytes:10,sha256:entry.chunks[0].sha256,chunks:[entry.chunks[0]]};let calls=0;
 await assert.rejects(loadVerifiedAsset(single,{cacheStorage:null,retries:2,fetchImpl:async()=>{calls++;return new Response('wrong');}}),/下载失败/);assert.equal(calls,2);
 await assert.rejects(loadVerifiedAsset(single,{cacheStorage:null,retries:1,timeoutMs:20,fetchImpl:async(_,o)=>new Promise((_,reject)=>o.signal.addEventListener('abort',()=>reject(Error('timeout'))))}),/下载失败/);
});
await test('compressed model decodes to the exact original bytes; mismatched decoded digest rejected',async()=>{
 const original=new Uint8Array(fs.readFileSync(new URL('../web/assets/hand_landmarker.task',import.meta.url)));
 const entry={bytes:original.length,sha256:await digest(original)},compressed=new Uint8Array(gzipSync(original));
 assert.deepEqual(await unpackVerifiedAsset(compressed,entry,'gzip'),original);
 await assert.rejects(unpackVerifiedAsset(compressed,{...entry,sha256:'0'.repeat(64)},'gzip'),/解压后资源校验失败/);
 assert.deepEqual(await unpackVerifiedAsset(original,entry),original);
});
console.log(JSON.stringify(results));
