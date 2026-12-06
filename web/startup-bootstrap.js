import {loadPackage,bounded} from './startup-assets.js';
import {applicationPackage,enginePackage} from './startup-manifest.js';
import {scenePackage} from './scene-manifest.js';
const overlay=document.getElementById('loading'),title=overlay.querySelector('b'),detail=overlay.querySelector('small'),spinner=overlay.querySelector('.spinner');
const retry=document.createElement('button');retry.id='retryStartupBtn';retry.className='startup-retry';retry.textContent='重新加载';retry.hidden=true;retry.onclick=()=>location.reload();overlay.append(retry);
let warning;
globalThis.__startup={phase:'boot',failed:false,update(message,extra=''){
 if(this.failed)return;this.phase=message;title.textContent=message;detail.textContent=extra;clearTimeout(warning);
 warning=setTimeout(()=>{detail.textContent='加载时间较长，可以重试';retry.hidden=false;},15000);
},fail(error){this.failed=true;this.phase='error';clearTimeout(warning);spinner.hidden=true;title.textContent='加载未完成';detail.textContent=String(error?.message||error);retry.hidden=false;overlay.style.display='flex';console.error(error);},complete(){clearTimeout(warning);this.phase='ready';overlay.style.display='none';}};
globalThis.__startup.update('正在准备场景','正在检查本机资源');
(async()=>{
 const urls=[];
 try{
  const packages=[enginePackage,applicationPackage,scenePackage],counts=packages.map(()=>({loaded:0,source:'checking'})),started=performance.now();
  const total=packages.reduce((sum,p)=>sum+(typeof DecompressionStream!=='undefined'?p.packed.bytes:p.raw.bytes),0);
  const [engineBytes,bytes,sceneBytes]=await Promise.all(packages.map((p,i)=>loadPackage(p,['图形与物理引擎','界面程序','手部场景'][i],{update:()=>{},onProgress:r=>{
   counts[i]=r;const loaded=counts.reduce((s,c)=>s+c.loaded,0),network=counts.reduce((s,c)=>s+(c.source==='network'?c.loaded:0),0),seconds=Math.max(.1,(performance.now()-started)/1000);
   globalThis.__startup.update(network?'正在下载场景资源':'正在读取本机缓存',(loaded/1e6).toFixed(1)+' / '+(total/1e6).toFixed(1)+' MB'+(network?' · '+Math.round(network/seconds/1024)+' KB/s':''));
  }})));
  globalThis.__palmSceneBytes=sceneBytes;
  const engineURL=URL.createObjectURL(new Blob([engineBytes],{type:'text/javascript'}));urls.push(engineURL);
  globalThis.__palmLibraries=await bounded(import(engineURL),30000,'引擎启动');
  globalThis.__startup.update('正在启动场景','初始化本机物理引擎');
  const url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}));urls.push(url);
  const app=await bounded(import(url),30000,'界面启动');
  await app.ready;globalThis.__startup.complete();
 }catch(e){globalThis.__startup.fail(e);}
 finally{for(const url of urls)URL.revokeObjectURL(url);delete globalThis.__palmLibraries;delete globalThis.__palmSceneBytes;}
})();
