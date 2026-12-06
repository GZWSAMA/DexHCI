import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sha=b=>createHash('sha256').update(b).digest('hex');
let assets=0,modules=0,packages=0,links=0;
for(const [file,kind] of [['validation/assets.json','assets'],['validation/original-modules.json','modules']]){
  const manifest=JSON.parse(await fs.readFile(path.join(root,file),'utf8'));
  for(const [name,hash] of Object.entries(manifest.files)){
    assert.equal(sha(await fs.readFile(path.join(root,name))),hash,'Source hash mismatch: '+name);
    if(kind==='assets')assets++;else modules++;
  }
}
async function checkRecords(value){
  if(!value||typeof value!=='object')return;
  if(value.url&&value.sha256){const b=await fs.readFile(path.join(root,'dist',value.url));assert.equal(b.length,value.bytes,value.url+' size');assert.equal(sha(b),value.sha256,value.url+' hash');packages++;}
  for(const v of Object.values(value))if(v&&typeof v==='object')await checkRecords(v);
}
await checkRecords(JSON.parse(await fs.readFile(path.join(root,'dist/build-manifest.json'),'utf8')));
const {manifest}=await import(new URL('../dist/vision-manifest.js',import.meta.url));await checkRecords(manifest);
for(const collection of [manifest.assets,manifest.compressed])for(const record of Object.values(collection)){
  const bytes=Buffer.concat(await Promise.all(record.chunks.map(c=>fs.readFile(path.join(root,'dist',c.url)))));
  assert.equal(bytes.length,record.bytes);assert.equal(sha(bytes),record.sha256);
}
async function walk(dir){let out=[];for(const entry of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isDirectory())out.push(...await walk(p));else out.push(p);}return out;}
const docs=[...(await fs.readdir(root)).filter(n=>n.endsWith('.md')).map(n=>path.join(root,n)),...(await walk(path.join(root,'docs'))).filter(n=>n.endsWith('.md'))];
const html=(await fs.readdir(path.join(root,'dist'))).filter(n=>n.endsWith('.html')).map(n=>path.join(root,'dist',n));
for(const file of [...docs,...html]){
  const text=await fs.readFile(file,'utf8');
  const targets=[...text.matchAll(/(?:src|href)="([^"]+)"/g),...text.matchAll(/\]\(([^\s)]+)\)/g)].map(m=>m[1]);
  for(const target of targets){if(/^(?:[a-z]+:|#|\/\/)/i.test(target))continue;const relative=decodeURIComponent(target.split(/[?#]/)[0]);if(!relative)continue;await fs.access(path.resolve(path.dirname(file),relative));links++;}
}
const lock=JSON.parse(await fs.readFile(path.join(root,'package-lock.json'),'utf8'));
for(const pkg of Object.values(lock.packages))if(pkg.resolved){const url=new URL(pkg.resolved);assert(!url.username&&!url.password,'Credentials in lockfile URL');}
console.log(`PASS ${modules} inherited modules, ${assets} source assets, ${packages} built packages/chunks, ${links} local links; lockfile URLs contain no credentials.`);
