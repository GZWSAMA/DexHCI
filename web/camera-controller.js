const $=id=>document.getElementById(id);
const activePhases=new Set(['permission','download','initialize','ready','calibrating','calibrated','calibration_timeout']);
export class CameraController{
  constructor({robot,onPose,onHold,onLandmarks,onStatus,onCameraMode}){
    Object.assign(this,{robot,onPose,onHold,onLandmarks,onStatus,onCameraMode});
    this.state={phase:'idle',progress:0,samples:0,calibrated:false,elapsed:0,preparation:'idle',prepareProgress:0};this.generation=0;this.calibrationId=0;this.busy=false;
    $('calibrateBtn').onclick=()=>this.beginCalibration();
    $('closeCameraBtn').onclick=()=>{this.stop();this.onStatus('摄像头已关闭，可重新连接');};
    $('retryCameraBtn').onclick=()=>this.start();
    this.timer=setInterval(()=>this.watch(),250);
    this.setPhase('idle','准备连接摄像头','模型就绪后，张开单手并点击开始标定');
  }
  setPhase(phase,title,message,progress=0){
    if(this.state.phase!==phase)this.phaseStarted=performance.now();
    Object.assign(this.state,{phase,title,message,progress});this.lastActivity=performance.now();
    const visible=phase!=='idle';$('cameraSetup').hidden=!visible;$('cameraSetup').dataset.phase=phase;
    $('setupTitle').textContent=title;$('setupMessage').textContent=message;
    $('setupProgress').value=Math.max(0,Math.min(1,progress));$('setupProgress').hidden=['ready','calibrated','error','calibration_timeout'].includes(phase);
    $('setupProgress').classList.toggle('indeterminate',['permission','initialize'].includes(phase));
    if(['permission','initialize'].includes(phase))$('setupProgress').removeAttribute('value');
    $('setupPercent').textContent=['download','calibrating'].includes(phase)?Math.floor(progress*100)+'%':phase==='calibrated'?'✓':'';
    $('closeCameraBtn').hidden=!activePhases.has(phase);
    $('retryCameraBtn').hidden=phase!=='error';
    $('calibrateBtn').disabled=!['ready','calibrated','calibration_timeout'].includes(phase);
    $('calibrateBtn').textContent=phase==='calibrating'?'正在标定…':this.state.calibrated||phase==='calibration_timeout'?'重新标定':'开始标定';
    $('cameraBtn').disabled=['permission','download','initialize'].includes(phase);
    $('cameraBtn').textContent=phase==='error'?'↻ 重新连接':phase==='idle'?'▣ 开启摄像头':'▣ 摄像头已开启';
    const stage=['permission','download','initialize'].includes(phase)?0:['ready','calibrating','calibration_timeout'].includes(phase)?1:phase==='calibrated'?2:-1;
    document.querySelectorAll('#setupSteps span').forEach((s,i)=>{s.classList.toggle('current',i===stage);s.classList.toggle('done',i<stage);});
    this.renderClock();
  }
  renderClock(){
    const elapsed=Math.max(0,Math.floor((performance.now()-(this.phaseStarted||performance.now()))/1000));this.state.elapsed=elapsed;
    let text='';
    if(this.state.phase==='permission')text='已等待 '+elapsed+' 秒 · 请允许浏览器使用摄像头';
    if(this.state.phase==='download')text='已用 '+elapsed+' 秒 · '+(this.state.loaded/1e6||0).toFixed(1)+' / '+(this.state.total/1e6||17.4).toFixed(1)+' MB';
    if(this.state.phase==='initialize')text='已用 '+elapsed+' 秒 · 正在本机启动识别引擎';
    if(this.state.phase==='calibrating')text='已用 '+elapsed+' / 25 秒 · 稳定样本 '+Math.min(this.state.samples,6)+' / 6 · 至少保持 1.2 秒';
    if(this.state.phase==='ready')text='此时还未标定，不会自动绑定第一帧手型';
    if(this.state.phase==='calibrated')text='已绑定'+(this.state.hand==='Left'?'左手':'右手')+' · 换手或调整初始手型时可重新标定';
    if(this.state.phase==='calibration_timeout')text='已停止本次采集，点击重新标定即可再试';
    $('setupElapsed').textContent=text;
  }
  renderWarmup(){
    const label=$('preloadStatus');if(!label)return;
    const phase=this.state.preparation;
    label.dataset.state=phase;
    label.textContent=phase==='ready'?'✓ 识别已就绪 · 开启即用':phase==='error'?'资源准备暂未完成 · 开启时重试':phase==='initializing'?'资源已就绪 · 正在本机启动识别':this.resourceMessage();
  }
  resourceMessage(){
    return this.state.resourceStage==='network'?'正在下载'+(this.state.resourceLabel||'识别资源')+' '+Math.floor(this.state.prepareProgress*100)+'%':this.state.resourceStage==='cache'?'正在读取本机缓存':'正在检查本机资源';
  }
  warmup(){
    if(this.workerReady)return Promise.resolve();
    if(this.preparing)return this.preparing;
    this.prepareStarted=performance.now();this.prepareActivity=this.prepareStarted;this.state.preparation='loading';this.state.prepareProgress=0;this.state.resourceStage='checking';this.state.cacheBytes=0;this.renderWarmup();
    this.preparing=new Promise((resolve,reject)=>{this.prepareResolve=resolve;this.prepareReject=reject;});
    // Warmup needs neither camera permission nor image frames.
    const waiting=this.preparing;
    try{
      const worker=new Worker(new URL('./tracking-bootstrap.js?v=20261205-15',import.meta.url));this.worker=worker;
      worker.onmessage=event=>{if(this.worker===worker)this.receive(event.data);};
      worker.onerror=event=>{if(this.worker===worker)this.engineFailure(event.message||'识别线程启动失败');};
      worker.postMessage({type:'init',robot:this.robot});
    }catch(e){this.engineFailure(e.message);}
    return waiting;
  }
  engineFailure(message){
    const reject=this.prepareReject;this.prepareReject=this.prepareResolve=null;
    this.worker?.terminate();this.worker=null;this.workerReady=false;this.preparing=null;
    this.state.preparation='error';this.state.prepareError=message;this.renderWarmup();reject?.(new Error(message));
    if(this.stream||this.state.phase==='permission')this.fail('识别资源或引擎启动失败',message);
  }
  teardown(){
    this.generation++;this.calibrationId++;this.busy=false;
    this.worker?.postMessage({type:'reset'});
    this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;
    $('cameraVideo').srcObject=null;$('cameraVideo').style.display='none';$('cameraEmpty').style.display='flex';
    this.onLandmarks(null);this.state.calibrated=false;this.onHold();
  }
  stop(){this.teardown();this.setPhase('idle','摄像头已关闭','相机已停止，识别引擎留待下次使用');$('cameraEmptyTitle').textContent='摄像头已关闭';$('cameraEmptySub').textContent='相机与画面识别已停止';$('cameraHint').textContent='识别资源会在后台准备；开启摄像头后完成标定即可控制。';}
  fail(title,detail=''){
    this.teardown();this.setPhase('error',title,'点击重新连接；已经准备的资源会直接复用');
    $('cameraErrorDetails').hidden=!detail;$('cameraErrorText').textContent=detail;
    $('cameraEmptyTitle').textContent='连接未完成';$('cameraEmptySub').textContent='请查看下方原因并重试';this.onStatus(title,true);
  }
  showReady(){
    this.setPhase('ready','准备完成 · 请开始标定','将完整的单手放入画面，伸直四指，拇指自然展开');
    $('cameraHint').textContent='识别已就绪。点击「开始标定」，看到绿色成功提示再控制模型。';this.onStatus('识别已就绪 · 请点击开始标定');
  }
  async start(){
    if(this.stream||['permission','download','initialize'].includes(this.state.phase))return;
    this.teardown();const gen=this.generation;
    this.onCameraMode();$('cameraErrorDetails').hidden=true;this.started=performance.now();this.phaseStarted=this.started;
    this.setPhase('permission','连接摄像头','请在浏览器弹窗允许摄像头访问');this.onStatus('正在连接摄像头');
    if(!isSecureContext||!navigator.mediaDevices?.getUserMedia){this.fail('摄像头需要HTTPS连接','请通过本站的 HTTPS 地址连接摄像头');return;}
    const prepared=this.warmup();prepared.catch(()=>{});
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:'user'},audio:false});
      if(gen!==this.generation){stream.getTracks().forEach(t=>t.stop());return;}
      this.stream=stream;const video=$('cameraVideo');video.srcObject=stream;await video.play();
      if(gen!==this.generation)return;
      video.style.display='block';$('cameraEmpty').style.display='none';this.lastVideoTime=-1;
      stream.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{if(gen===this.generation)this.fail('摄像头连接已中断','设备已断开或摄像头权限被撤销');}));
      if(!this.workerReady){
        const initializing=this.state.preparation==='initializing';
        this.setPhase(initializing?'initialize':'download','识别正在后台准备',initializing?'资源已就绪，正在本机启动识别':this.resourceMessage(),this.state.prepareProgress);
      }
      await prepared;if(gen!==this.generation)return;this.showReady();
    }catch(e){
      if(gen!==this.generation)return;
      const labels={NotAllowedError:'未获得摄像头权限，请在地址栏允许',NotFoundError:'未找到摄像头，请检查设备连接',NotReadableError:'摄像头不可用，可能被其它程序占用'};
      this.fail(labels[e.name]||'摄像头连接失败',e.message);
    }
  }
  beginCalibration(){
    if(!this.workerReady||!['ready','calibrated','calibration_timeout'].includes(this.state.phase))return;
    this.calibrationId++;this.state.samples=0;this.onHold();
    this.setPhase('calibrating','2 / 正在标定','请张开单手、掌面朝向镜头，保持稳定');this.onStatus('标定中 · 请按右侧提示摆手');
    this.worker.postMessage({type:'startCalibration',id:this.calibrationId});
  }
  async sendFrame(timestamp){
    const video=$('cameraVideo');if(!this.workerReady||this.busy||video.readyState<2||video.currentTime===this.lastVideoTime)return;
    const gen=this.generation,worker=this.worker;this.lastVideoTime=video.currentTime;this.busy=true;this.frameStarted=performance.now();
    try{const bitmap=await createImageBitmap(video);if(gen!==this.generation||worker!==this.worker){bitmap.close();return;}worker.postMessage({type:'frame',session:gen,bitmap,timestamp},[bitmap]);}
    catch(e){if(gen===this.generation)this.fail('摄像头画面读取失败',e.message);}
  }
  receive(r){
    if(r.type==='progress'){
      this.prepareActivity=performance.now();
      const downloading=r.phase==='download';
      this.state.preparation=downloading?'loading':'initializing';
      if(downloading){Object.assign(this.state,{loaded:r.loaded,total:r.total,resourceLabel:r.resourceLabel,cacheBytes:r.cacheBytes||0,prepareProgress:r.loaded/r.total,resourceStage:r.loaded>(r.cacheBytes||0)?'network':r.cacheBytes>0?'cache':'checking'});}
      else this.prepareInitializeStarted=performance.now();
      this.renderWarmup();
      if(this.stream&&this.state.phase!=='permission'){
        this.setPhase(downloading?'download':'initialize',downloading?'识别正在后台准备':'正在启动识别',downloading?this.resourceMessage():r.message,this.state.prepareProgress);this.onStatus(downloading?this.resourceMessage():r.message);
      }
      return;
    }
    if(r.type==='ready'){
      this.workerReady=true;this.state.backend=r.backend;this.state.preparation='ready';this.state.prepareProgress=1;this.renderWarmup();
      this.prepareResolve?.();this.prepareResolve=this.prepareReject=null;
      return;
    }
    if(r.type==='error'){this.engineFailure(r.message);return;}
    if(r.type==='calibration'){
      if(r.id!==this.calibrationId||this.state.phase!=='calibrating')return;
      this.state.samples=r.samples||0;
      if(r.status==='success'){
        Object.assign(this.state,{calibrated:true,hand:r.hand});this.setPhase('calibrated','✓ 标定成功','现在可以分别弯曲各个手指，观察对应关节响应',1);
        this.onStatus('标定成功 · 已开始实时控制');$('cameraHint').textContent='标定完成。手部离开画面时保持最后目标；重新入镜即可继续。';
      }else if(r.status==='timeout')this.calibrationTimeout(r.reason);
      else this.setPhase('calibrating','2 / 正在标定',r.reason,r.progress);
      return;
    }
    if(r.type==='result'){
      if(r.session!==this.generation||!this.stream)return;
      this.busy=false;window.__lastTracking=r;this.onLandmarks(r.landmarks);
      if(this.state.phase==='calibrated'){
        if(r.q){this.onPose(r);this.onStatus('手部跟踪中 · 22关节实时映射');}
        else this.onStatus(r.wrongHand?'当前手与标定不符 · 请换回或重新标定':'手部暂时离开 · 保持最后姿态',true);
      }
    }
  }
  calibrationTimeout(reason='25秒内未采集到稳定手型，请调整后重试'){
    this.worker?.postMessage({type:'cancelCalibration',id:this.calibrationId});
    this.setPhase('calibration_timeout','本次标定未完成',reason);this.onStatus('标定未完成 · 请查看提示后重试',true);
  }
  watch(){
    this.renderClock();const now=performance.now(),phase=this.state.phase;
    if(phase==='permission'&&now-this.phaseStarted>25000)this.fail('等待相机权限超时','请确认浏览器权限弹窗，允许后点击重新连接');
    else if(this.state.preparation==='loading'&&now-(this.prepareActivity||this.prepareStarted)>45000)this.engineFailure('识别下载长时间没有进展，开启摄像头可续传');
    else if(this.state.preparation==='initializing'&&now-this.prepareInitializeStarted>35000)this.engineFailure('识别引擎启动超时，请重试');
    else if(phase==='calibrating'&&now-this.phaseStarted>25000)this.calibrationTimeout();
    else if(this.busy&&now-this.frameStarted>20000)this.fail('单帧识别长时间未响应','可尝试关闭其它高负载页面后重新连接');
  }
  dispose(){clearInterval(this.timer);this.teardown();this.worker?.terminate();this.worker=null;this.workerReady=false;this.prepareReject?.(new Error('页面已关闭'));this.prepareResolve=this.prepareReject=null;this.preparing=null;}
}
