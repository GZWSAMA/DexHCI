import {FilesetResolver,HandLandmarker} from './vendor/mediapipe/vision_bundle.mjs';
import {Kinematics,LandmarkMapper} from './kinematics.js';
import {loadPreparedAsset,unpackVerifiedAsset} from './vision-loader.js?v=20261204-4';
import {preparedURLs} from './vision-prepared.js?v=20261204-4';
import {manifest} from './vision-manifest.js?v=3';
import {loadPackage} from './startup-assets.js';
import {gluePackages} from './tracking-glue-manifest.js';
import {CalibrationSession} from './calibration.js?v=2';
let detector,kin,mapper,q=[],ready=false,backend='CPU',initializing=false,calibratedHand=null,calibrationId=0;
const calibration=new CalibrationSession();
const progress=(phase,message,extra={})=>postMessage({type:'progress',phase,message,...extra});
async function initialize(robot){
  if(initializing||ready)return;initializing=true;
  kin=new Kinematics(robot);mapper=new LandmarkMapper(kin);q=Array(22).fill(0);
  const files=await FilesetResolver.forVisionTasks(new URL('./vendor/mediapipe/wasm',import.meta.url).href);
  const wasmName=files.wasmBinaryPath.includes('nosimd')?'nosimd':'simd';
  let compressed=false;try{new DecompressionStream('gzip');compressed=true;}catch{}
  const entries=compressed?manifest.compressed:manifest.assets;
  const total=entries.model.bytes+entries[wasmName].bytes,counts={model:0,[wasmName]:0},cached={model:0,[wasmName]:0};
  const load=async(name,label)=>{
    const entry=entries[name];
    const bytes=await loadPreparedAsset(entry,{bundleURL:compressed?preparedURLs[name]:undefined,onProgress:r=>{
      counts[name]=r.loaded;cached[name]=r.cachedBytes;
      progress('download',r.retrying?'网络波动，正在续传资源':'正在后台准备'+label,{resourceLabel:'手部模型',loaded:Object.values(counts).reduce((a,b)=>a+b,0),total,cacheBytes:Object.values(cached).reduce((a,b)=>a+b,0),retrying:r.retrying});
    }});
    return unpackVerifiedAsset(bytes,manifest.assets[name],entry.encoding);
  };
  const [model,wasm,glue]=await Promise.all([load('model','手部模型'),load(wasmName,'识别引擎'),loadPackage(gluePackages[wasmName],'识别启动程序')]);
  progress('initialize','资源校验通过，正在启动识别引擎');
  const wasmURL=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}));files.wasmBinaryPath=wasmURL;
  const glueURL=URL.createObjectURL(new Blob([glue],{type:'text/javascript'}));files.wasmLoaderPath=glueURL;
  const create=delegate=>HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetBuffer:model.slice(),delegate},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.6,...(delegate==='GPU'?{canvas:new OffscreenCanvas(640,480)}:{})});
  try{
    let gpu=false;try{const probe=new OffscreenCanvas(1,1),gl=probe.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');gpu=!!ext&&!/swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));gl?.getExtension('WEBGL_lose_context')?.loseContext();}catch{}
    if(gpu){try{detector=await create('GPU');backend='GPU';}catch{progress('initialize','当前加速方式不可用，正在切换兼容模式');detector=await create('CPU');}}
    else detector=await create('CPU');
  }finally{URL.revokeObjectURL(wasmURL);URL.revokeObjectURL(glueURL);}
  ready=true;postMessage({type:'ready',backend});
}
onmessage=async({data:m})=>{
  try{
    if(m.type==='init')await initialize(m.robot);
    else if(m.type==='reset'&&ready){calibration.active=false;calibratedHand=null;mapper=new LandmarkMapper(kin);q=Array(22).fill(0);}
    else if(m.type==='startCalibration'&&ready){calibrationId=m.id;postMessage({type:'calibration',id:calibrationId,...calibration.start(performance.now())});}
    else if(m.type==='cancelCalibration'&&m.id===calibrationId)calibration.active=false;
    else if(m.type==='frame'){
      if(!ready){m.bitmap?.close();return;}
      const start=performance.now();let r;
      try{r=detector.detectForVideo(m.bitmap,m.timestamp);}finally{m.bitmap.close();}
      const detectedAt=performance.now(),points=r.worldLandmarks[0],landmarks=r.landmarks[0],handedness=r.handedness[0]?.[0];
      let result=null,calibrationResult=calibration.update(points,landmarks,handedness,performance.now());
      if(calibrationResult?.status==='success'){
        const candidate=new LandmarkMapper(kin);candidate.handedness=calibrationResult.hand;
        if(!candidate.calibrate(calibrationResult.points)||candidate.targets(calibrationResult.points)?.flat().some(x=>!Number.isFinite(x))){
          calibrationResult={status:'timeout',reason:'本次关键点不够稳定，请重新标定',progress:0};
        }else{mapper=candidate;calibratedHand=calibrationResult.hand;q=Array(22).fill(0);}
      }
      if(calibrationResult){const {points:_,...message}=calibrationResult;postMessage({type:'calibration',id:calibrationId,...message});}
      const wrongHand=!!points&&!!calibratedHand&&handedness?.categoryName!==calibratedHand;
      if(points&&mapper.calibration&&!calibration.active&&!wrongHand){const targets=mapper.targets(points);if(targets){result=kin.solve(targets,q,7);q=result.q;}}
      postMessage({type:'result',session:m.session,calibrationId,landmarks:landmarks||null,world:points||null,handedness:handedness||null,q:result?.q||null,residual:result?.residual||0,ms:performance.now()-start,detectMs:detectedAt-start,solveMs:performance.now()-detectedAt,backend,timestamp:m.timestamp,calibrated:!!mapper.calibration,wrongHand});
    }
  }catch(e){postMessage({type:'error',phase:ready?'tracking':'initialization',message:e.message||String(e)});}
};
