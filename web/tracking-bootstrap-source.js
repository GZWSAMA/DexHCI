import {loadPackage} from './startup-assets.js';
import {trackingPackage} from './tracking-manifest.js';
// Preserve the classic worker needed by the original MediaPipe importScripts.
const queuedMessages=[];self.onmessage=e=>queuedMessages.push(e);
(async()=>{
 let url;
 try{
  const bytes=await loadPackage(trackingPackage,'识别程序',{onProgress:r=>self.postMessage({type:'progress',phase:'download',message:'正在准备识别程序',resourceLabel:'识别程序',loaded:r.loaded,total:r.total,cacheBytes:r.source==='cache'?r.loaded:0})});
  url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}));await import(url);
  const dispatch=self.onmessage;for(const event of queuedMessages)dispatch(event);queuedMessages.length=0;
 }catch(error){self.postMessage({type:'error',message:String(error.stack||error)});}
 finally{if(url)URL.revokeObjectURL(url);}
})();
