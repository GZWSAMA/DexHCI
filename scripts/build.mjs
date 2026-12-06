// Reproducible static build. No downloads, historical reports, or machine paths.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import * as esbuild from 'esbuild';
import {vendor} from './vendor.mjs';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),source=path.join(root,'web'),web=path.join(root,'dist');
await vendor();await fs.rm(web,{recursive:true,force:true});await fs.mkdir(web,{recursive:true});
for(const entry of await fs.readdir(source,{withFileTypes:true}))if(entry.name!=='vendor')await fs.cp(path.join(source,entry.name),path.join(web,entry.name),{recursive:true});
// Raw modules support the image fixture/debug route; the production app loads
// independently cached engine/application/scene/worker bundles.
await fs.cp(path.join(source,'vendor/mediapipe'),path.join(web,'vendor/mediapipe'),{recursive:true});
for(const name of ['three.module.js','three.core.js']){await fs.mkdir(path.join(web,'vendor/three'),{recursive:true});await fs.copyFile(path.join(source,'vendor/three',name),path.join(web,'vendor/three',name));}
const sha=b=>createHash('sha256').update(b).digest('hex');
async function write(name,bytes){await fs.mkdir(path.dirname(path.join(web,name)),{recursive:true});await fs.writeFile(path.join(web,name),bytes);}
async function packageBytes(bytes){const packed=gzipSync(bytes,{level:9});const record={};for(const [key,b] of [['raw',bytes],['packed',packed]]){const hash=sha(b),url='assets/startup-ready/'+hash+'.bin';await write(url,b);record[key]={url,bytes:b.length,sha256:hash};}return record;}
async function split(bytes){const hash=sha(bytes),chunks=[];for(let start=0,i=0;start<bytes.length;start+=262144,i++){const b=bytes.subarray(start,start+262144),url=`assets/vision-v2/${hash.slice(0,16)}/${String(i).padStart(3,'0')}.bin`;await write(url,b);chunks.push({url,bytes:b.length,sha256:sha(b)});}return {bytes:bytes.length,sha256:hash,chunks};}
const manifest={version:'dexhci-vision-v1',chunkBytes:262144,assets:{},compressed:{}},preparedURLs={};
for(const [name,file] of Object.entries({model:'assets/hand_landmarker.task',simd:'vendor/mediapipe/wasm/vision_wasm_internal.wasm',nosimd:'vendor/mediapipe/wasm/vision_wasm_nosimd_internal.wasm'})){
 const bytes=await fs.readFile(path.join(web,file)),packed=gzipSync(bytes,{level:9});manifest.assets[name]=await split(bytes);manifest.compressed[name]={...await split(packed),encoding:'gzip'};preparedURLs[name]='assets/vision-ready/'+sha(packed)+'.bin';await write(preparedURLs[name],packed);
}
await write('vision-manifest.js','export const manifest='+JSON.stringify(manifest)+';\n');await write('vision-prepared.js','export const preparedURLs='+JSON.stringify(preparedURLs)+';\n');
const robot=JSON.parse(await fs.readFile(path.join(web,'assets/robot.json'),'utf8'));
const sceneNames=[...new Set(['assets/robot.json','assets/hand-colliders-v8.json',...robot.links.flatMap(l=>(l.visuals||[]).map(v=>v.mesh.startsWith('/')?v.mesh.slice(1):'assets/'+v.mesh))])],entries=[],parts=[];let offset=0;
for(const name of sceneNames){const b=await fs.readFile(path.join(web,name));entries.push({path:name,offset,bytes:b.length,sha256:sha(b)});parts.push(b);offset+=b.length;}
const header=Buffer.from(JSON.stringify(entries)),length=Buffer.alloc(4);length.writeUInt32LE(header.length);const scenePackage=await packageBytes(Buffer.concat([length,header,...parts]));await write('scene-manifest.js','export const scenePackage='+JSON.stringify(scenePackage)+';\n');
const symbols=new Set();for(const name of (await fs.readdir(source)).filter(n=>n.endsWith('.js')))for(const m of (await fs.readFile(path.join(source,name),'utf8')).matchAll(/\bT\.([A-Za-z_]\w*)/g))symbols.add(m[1]);const names=[...symbols].sort();
const common={bundle:true,write:false,format:'esm',target:'es2022',minify:false,legalComments:'inline',alias:{three:path.join(source,'vendor/three/three.module.js'),'three/addons':path.join(source,'vendor/three/jsm')}};
const engine=await esbuild.build({...common,stdin:{contents:`import * as T from './vendor/three/three.module.js';import RAPIER from './vendor/rapier/rapier.mjs';import {OrbitControls} from 'three/addons/controls/OrbitControls.js';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';export const THREE={${names.map(n=>n+':T.'+n).join(',')}};export {RAPIER,OrbitControls,GLTFLoader};`,resolveDir:source,sourcefile:'dexhci-engine.js'}});
const enginePackage=await packageBytes(engine.outputFiles[0].contents);
const libraries={name:'cached-engine',setup(build){build.onResolve({filter:/^(three(?:\/.*)?|\.\/vendor\/(?:three\/three\.module\.js|rapier\/rapier\.mjs))$/},args=>{const kind=args.path==='three'||args.path.endsWith('three.module.js')?'THREE':args.path.endsWith('OrbitControls.js')?'OrbitControls':args.path.endsWith('GLTFLoader.js')?'GLTFLoader':args.path.endsWith('rapier.mjs')?'RAPIER':null;if(!kind)throw Error('Unmapped engine import '+args.path);return {path:kind,namespace:'cached-engine'};});build.onLoad({filter:/.*/,namespace:'cached-engine'},args=>({contents:args.path==='THREE'?names.map(n=>`export const ${n}=globalThis.__palmLibraries.THREE.${n};`).join('\n'):args.path==='RAPIER'?'export default globalThis.__palmLibraries.RAPIER;':`export const ${args.path}=globalThis.__palmLibraries.${args.path};`,loader:'js'}));}};
// Only generated-manifest imports come from dist. Original source files and
// their relative module imports remain untouched.
const generated={name:'generated-manifests',setup(build){build.onResolve({filter:/\.\/(?:scene-manifest|vision-manifest|vision-prepared|tracking-glue-manifest|tracking-manifest|startup-manifest)\.js(?:\?.*)?$/},args=>({path:path.join(web,path.basename(args.path.split('?')[0]))}));}};
const app=await esbuild.build({...common,alias:undefined,entryPoints:[path.join(source,'app.js')],plugins:[libraries,generated],define:{'import.meta.url':'__palmAppURL'},banner:{js:"const __palmAppURL=new URL('app.js',location.href).href;"}});
const applicationPackage=await packageBytes(app.outputFiles[0].contents);await write('startup-manifest.js','export const enginePackage='+JSON.stringify(enginePackage)+';\nexport const applicationPackage='+JSON.stringify(applicationPackage)+';\n');
const gluePackages={};for(const name of ['simd','nosimd'])gluePackages[name]=await packageBytes(await fs.readFile(path.join(web,'vendor/mediapipe/wasm',name==='simd'?'vision_wasm_internal.js':'vision_wasm_nosimd_internal.js')));await write('tracking-glue-manifest.js','export const gluePackages='+JSON.stringify(gluePackages)+';\n');
const tracking=await esbuild.build({...common,entryPoints:[path.join(source,'tracking-worker.js')],plugins:[generated],define:{'import.meta.url':'__trackingAppURL'},banner:{js:"const __trackingAppURL=new URL('tracking-worker.js',self.location.href).href;"}});const trackingPackage=await packageBytes(tracking.outputFiles[0].contents);await write('tracking-manifest.js','export const trackingPackage='+JSON.stringify(trackingPackage)+';\n');
const bootstrap=async name=>(await esbuild.build({entryPoints:[path.join(source,name)],plugins:[generated],bundle:true,write:false,format:'iife',target:'es2022',legalComments:'inline'})).outputFiles[0].text;
await write('tracking-bootstrap.js',await bootstrap('tracking-bootstrap-source.js'));
const code=(await bootstrap('startup-bootstrap.js')).replace(/<\/script/gi,'<\\/script');const html=(await fs.readFile(path.join(source,'index.html'),'utf8')).replace('<!-- DEXHCI_BOOTSTRAP -->',`<script>addEventListener('DOMContentLoaded',()=>{\n${code}\n},{once:true});</script>`);await write('index.html',html);
await write('.nojekyll','');await write('build-manifest.json',JSON.stringify({version:'1.0.0',enginePackage,applicationPackage,scenePackage,trackingPackage,gluePackages,sceneInputs:entries},null,2));
console.log('DexHCI built → dist/');console.log({engineKB:Math.round(enginePackage.packed.bytes/1024),appKB:Math.round(applicationPackage.packed.bytes/1024),sceneKB:Math.round(scenePackage.packed.bytes/1024),workerKB:Math.round(trackingPackage.packed.bytes/1024)});
