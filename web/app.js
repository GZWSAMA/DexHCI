import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import RAPIER from './vendor/rapier/rapier.mjs';
import {Kinematics,OneEuro,poseFromCurls} from './kinematics.js';
import {createExperience} from './experience.js?v=20261204-6';
import {createPickPlace} from './pick-place.js?v=20261205-14';
import {CameraController} from './camera-controller.js?v=20261204-10';
import {loadSceneAssets} from './scene-assets.js';
import {phase,bounded} from './startup-assets.js';
const asset=p=>new URL(p.replace(/^\//,''),import.meta.url).href;
const $=id=>document.getElementById(id), clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
if(new URLSearchParams(location.search).has('capture'))document.body.classList.add('capture');
const state={mode:'replay',paused:false,curls:[0,0,0,0,0],q:Array(22).fill(0),target:Array(22).fill(0),fps:0,detectMs:0,residual:0,lastDetected:0,contacts:0,ready:false};
let collisionData,data,kin,renderer,camera,scene,controls,world,cameraController,experience,pickPlace;
const legacy=[];
const bodies=[],objects=[],filters=Array.from({length:22},()=>new OneEuro()),handColliders=new Set();
let clockTime=0,previousFrame=0,accumulator=0,fpsT=0,fpsCount=0,lastUI=0,mirror=true;
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('show'),4500);}
function status(text,warn=false){$('statusText').textContent=text;$('statusDot').classList.toggle('warn',warn);}
async function initialize(){
  const assets=await loadSceneAssets();data=assets.json('assets/robot.json');collisionData=assets.json('assets/hand-colliders-v8.json');
  phase('正在启动物理引擎','资源已就绪');await bounded(RAPIER.init(),30000,'物理引擎启动');
  kin=new Kinematics(data);for(const [name,link] of Object.entries(kin.links))link.name=name; scene=new T.Scene();scene.background=new T.Color('#e8eee4');scene.fog=new T.Fog('#e8eee4',1.0,2.5);
  renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  camera=new T.PerspectiveCamera(34,1,.005,10);camera.position.set(.32,.38,.34);
  controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,.115,.005);controls.enableDamping=true;controls.dampingFactor=.08;controls.minDistance=.22;controls.maxDistance=1.1;controls.maxPolarAngle=Math.PI*.49;
  scene.add(new T.HemisphereLight('#ffffff','#87977a',2.2));
  const key=new T.DirectionalLight('#fff6e4',3.1);key.position.set(.3,.65,.15);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=key.shadow.camera.bottom=-.4;key.shadow.camera.right=key.shadow.camera.top=.4;key.shadow.camera.near=.01;key.shadow.camera.far=1.5;key.shadow.bias=-.0003;key.shadow.normalBias=.001;scene.add(key);
  const fill=new T.DirectionalLight('#d4e9f0',2);fill.position.set(-.5,.3,-.4);scene.add(fill);
  const ground=new T.Mesh(new T.PlaneGeometry(10,10),new T.MeshStandardMaterial({color:'#e8eee2',roughness:1}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;ground.position.y=-.003;scene.add(ground);
  const platform=new T.Mesh(new T.CylinderGeometry(.20,.208,.014,96),new T.MeshStandardMaterial({color:'#d8e0d0',roughness:.85}));platform.position.set(0,.004,.012);platform.receiveShadow=true;platform.castShadow=true;scene.add(platform);legacy.push(platform);
  for(const r of [.208,.245,.285]){const curve=new T.EllipseCurve(0,0,r,r,0,2*Math.PI);const pts=curve.getPoints(160).map(p=>new T.Vector3(p.x,.0004,p.y+.012));const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:'#c7d3bf',transparent:true,opacity:.55}));scene.add(line);legacy.push(line);}
  const stand=new T.Mesh(new T.CylinderGeometry(.045,.058,.083,64),new T.MeshStandardMaterial({color:'#365a4d',metalness:.35,roughness:.5}));stand.position.set(0,.053,-.087);stand.castShadow=true;stand.receiveShadow=true;scene.add(stand);legacy.push(stand);
  const rim=new T.Mesh(new T.CylinderGeometry(.046,.046,.004,64),new T.MeshStandardMaterial({color:'#d0df90',metalness:.3,roughness:.55}));rim.position.set(0,.096,-.087);rim.castShadow=true;scene.add(rim);legacy.push(rim);
  kin.root.position.set(0,.123,-.088);kin.root.rotation.z=Math.PI/2;scene.add(kin.root);
  buildControls();$('cameraBtn').disabled=true;phase('正在组装手部模型','资源已就绪');
  const loader=new GLTFLoader(),cache={};
  for(const l of data.links)for(const v of l.visuals||[]){
    const path=asset(v.mesh.startsWith('/')?v.mesh:'assets/'+v.mesh);
    if(!cache[path])cache[path]=loader.parseAsync(assets.buffer(v.mesh.startsWith('/')?v.mesh.slice(1):'assets/'+v.mesh),asset('assets/meshes/'));
  }
  await bounded(Promise.all(Object.values(cache)),30000,'手部模型组装');
  for(const l of data.links)for(const v of l.visuals||[]){const path=asset(v.mesh.startsWith('/')?v.mesh:'assets/'+v.mesh),g=(await cache[path]).scene.clone(true);g.position.fromArray(v.xyz);g.rotation.set(...v.rpy,'ZYX');
    const tactile=/elastomer|tip/i.test(v.mesh),dark=/MCP_VL|CMC_VL/i.test(v.mesh);
    g.traverse(o=>{if(o.isMesh){o.geometry.computeVertexNormals();o.material=new T.MeshStandardMaterial({color:tactile?'#344e4b':dark?'#2e3d3e':'#dbe0d9',roughness:tactile?.86:.37,metalness:tactile?.1:.42});o.castShadow=true;o.receiveShadow=true;}});kin.links[l.name].add(g);}
  kin.forward(state.q);
  world=new RAPIER.World({x:0,y:-9.81,z:0});world.timestep=1/120;world.numSolverIterations=8;
  const floor=world.createRigidBody(RAPIER.RigidBodyDesc.fixed());world.createCollider(RAPIER.ColliderDesc.cuboid(2,.01,2).setTranslation(0,-.01,0).setFriction(.8),floor);
  const base=world.createRigidBody(RAPIER.RigidBodyDesc.fixed());world.createCollider(RAPIER.ColliderDesc.cylinder(.007,.20).setTranslation(0,.004,.012).setFriction(.75),base);
  for(const box of data.collisionBoxes||[]){
    const link=kin.links[box.link];if(!link)continue;
    const p=link.getWorldPosition(new T.Vector3()),q=link.getWorldQuaternion(new T.Quaternion());
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x,p.y,p.z).setRotation(q));
    const half=box.halfExtents,center=box.center;
    const desc=RAPIER.ColliderDesc.cuboid(...half).setTranslation(...center).setFriction(.9).setRestitution(.05);
    if(box.rpy)desc.setRotation(new T.Quaternion().setFromEuler(new T.Euler(...box.rpy,'ZYX')));
    const collider=world.createCollider(desc,body);handColliders.add(collider.handle);const exact=collisionData.colliders.find(c=>c.link===box.link),exactDesc=RAPIER.ColliderDesc.convexHull(new Float32Array(exact.vertices));if(!exactDesc)throw new Error('Invalid collision hull: '+box.link);bodies.push({link,body,collider,legacyShape:collider.shape,legacyCenter:center,pegShape:exactDesc.shape,pegCenter:exact.xyz,contactRadius:Math.max(...Array.from({length:exact.vertices.length/3},(_,i)=>Math.hypot(...exact.vertices.slice(i*3,i*3+3))))});
  }
  // Geometry-only skeleton for explanatory view; never used as collision proxy.
  const boneMaterial=new T.LineBasicMaterial({color:'#95c544',depthTest:false,transparent:true,opacity:.9});
  const bone=new T.LineSegments(new T.BufferGeometry(),boneMaterial);bone.renderOrder=10;bone.visible=false;scene.add(bone);state.bone=bone;
  window.addEventListener('resize',resize);new ResizeObserver(resize).observe($('stage'));resize();
  pickPlace=createPickPlace({state,world,scene,kin,bodies,objects,removeObjects,legacy,base,camera,controls,toast});experience=createExperience({state,world,scene,kin,bodies,objects,spawnObject,setMode,toast,removeObjects,ground,pickPlace});state.ready=true;$('cameraBtn').disabled=false;$('loading').style.display='none';cameraController.warmup().catch(()=>{});status('立柱已插好 · 键盘移动手腕，摄像头控制手指关节');
  fpsT=performance.now();requestAnimationFrame(frame);
}
function resize(){if(!renderer)return;const {width,height}=$('stage').getBoundingClientRect();renderer.setSize(width,height,false);camera.aspect=width/height;if(pickPlace?.active)camera.fov=width<550?54:42;camera.updateProjectionMatrix();}
function removeObjects(){for(const o of objects){world.removeRigidBody(o.body);scene.remove(o.mesh);o.mesh.traverse(m=>{if(m.isMesh){m.geometry.dispose();for(const material of (Array.isArray(m.material)?m.material:[m.material]))material.dispose();}});}objects.length=0;state.contacts=0;}
function spawnObject(type='ball',options={}){
  if(!state.ready)return;experience?.onSpawn();removeObjects();
  const radius=options.radius||.024,desc=RAPIER.RigidBodyDesc.dynamic().setTranslation(options.x||0,.245,-.008).setLinearDamping(.32).setAngularDamping(.35).setCcdEnabled(true);
  const body=world.createRigidBody(desc),cd=type==='ball'?RAPIER.ColliderDesc.ball(radius):RAPIER.ColliderDesc.roundCuboid(.018,.018,.018,.002);
  const collider=world.createCollider(cd.setDensity(380).setFriction(options.friction??.8).setRestitution(.12),body);
  const mesh=new T.Mesh(type==='ball'?new T.SphereGeometry(radius,48,32):new T.BoxGeometry(.04,.04,.04,2,2,2),new T.MeshStandardMaterial({color:options.color||(type==='ball'?'#dba553':'#4c9d8b'),metalness:.22,roughness:.35}));mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);objects.push({body,collider,mesh,type,spec:{type,radius,friction:options.friction??.8}});
  if(type==='ball'){const stripe=new T.Mesh(new T.TorusGeometry(radius*.999,.00065,6,96),new T.MeshStandardMaterial({color:'#eed4a4',roughness:.7}));mesh.add(stripe);stripe.rotation.x=Math.PI/2;}
  toast(type==='ball'?'小球已投放 · 缓慢弯曲手指观察接触':'方块已投放 · 张开手指后可再次复位');
}
function physicsStep(dt){
  pickPlace?.beforeStep(dt);
  if(pickPlace?.active)pickPlace.advanceJoints(dt);
  else for(let i=0;i<22;i++){const max=4*dt;state.q[i]+=clamp(state.target[i]-state.q[i],-max,max);}
  kin.forward(state.q);
  for(const b of bodies){const p=b.link.getWorldPosition(new T.Vector3()),q=b.link.getWorldQuaternion(new T.Quaternion());b.body.setNextKinematicTranslation(p);b.body.setNextKinematicRotation(q);}
  world.step();
  pickPlace?.constrainContacts();
  for(const o of objects){o.mesh.position.copy(o.body.translation());o.mesh.quaternion.copy(o.body.rotation());}
  if(pickPlace?.active)pickPlace.step(dt);else experience?.step(dt);
}
function frame(t){
  if(state.capture){previousFrame=t;requestAnimationFrame(frame);return;}
  const dt=Math.min((t-(previousFrame||t))/1000,.07);previousFrame=t;
  const reviewing=experience?.beforeFrame(dt);
  if(!state.paused&&!reviewing){
    clockTime+=dt;
    if(state.mode==='replay'){const cycle=clockTime%14,c=cycle<3?0:cycle<6?(cycle-3)/3*.72:cycle<8?.72:cycle<11?(11-cycle)/3*.72:0;state.curls=[c*.8,c,c*.95,c*.9,c*.85];state.target=poseFromCurls(data,state.curls,.18*Math.sin(clockTime*.7));}
    else if(state.mode==='manual')state.target=poseFromCurls(data,state.curls);
    // Tracking loss holds the last commanded pose: no unobserved release.
    accumulator=Math.min(accumulator+dt,.07);while(accumulator>=1/120){physicsStep(1/120);accumulator-=1/120;}
  }
  if(state.bone.visible){const vertices=[];for(const j of data.joints){const a=kin.pos(j.parent),b=kin.pos(j.child);vertices.push(...a.toArray(),...b.toArray());}state.bone.geometry.dispose();state.bone.geometry=new T.BufferGeometry();state.bone.geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));}
  controls.update();renderer.render(scene,camera);fpsCount++;if(t-fpsT>1000){state.fps=fpsCount*1000/(t-fpsT);fpsT=t;fpsCount=0;}
  if(t-lastUI>150&&!reviewing){updateUI(t);lastUI=t;}
  if(state.mode==='camera'&&!state.paused&&!reviewing)cameraController?.sendFrame(t);
  requestAnimationFrame(frame);
}
function updateUI(t){
  $('fps').textContent=Math.round(state.fps)||'—';$('latency').textContent=state.mode==='camera'&&state.detectMs?Math.round(state.detectMs):'—';$('residual').textContent=state.mode==='camera'&&state.detectMs?(state.residual*1000).toFixed(1):'—';
  if(state.mode!=='manual')for(let f=0;f<5;f++){let value=state.curls[f];if(state.mode==='camera'){const ids=data.dofNames.map((n,i)=>n.includes(['thumb','index','middle','ring','pinky'][f])&&n.includes('MCP_FE')?i:-1).filter(i=>i>=0);value=ids.length?state.q[ids[0]]/1.05:0;}$('finger'+f).value=clamp(value,0,1)*100;$('fout'+f).textContent=Math.round(clamp(value,0,1)*100)+'%';}
  state.contacts=0;for(const o of objects)world.contactPairsWith(o.collider,c=>{if(handColliders.has(c.handle))world.contactPair(o.collider,c,m=>{if(m.numSolverContacts()>0)state.contacts++;});});
  if(pickPlace?.active){pickPlace.ui();return;}
  $('contactLabel').textContent=objects.length?(state.contacts?'掌上接触 · '+state.contacts+' 组碰撞':'物体自由运动 · 重力开启'):'物体尚未投放';
}
function buildControls(){
  cameraController=new CameraController({robot:data,onCameraMode:()=>{setMode('camera');state.lastDetected=0;state.detectMs=0;filters.forEach(f=>f.reset());},onHold:()=>{state.target=state.q.slice();},onLandmarks:drawLandmarks,onStatus:status,onPose:r=>{state.lastDetected=performance.now();state.detectMs=r.ms;state.residual=r.residual;state.target=r.q.map((v,i)=>filters[i].step(v,state.lastDetected));}});
  state.camera=cameraController.state;
  $('fingerControls').innerHTML=['拇指','食指','中指','无名指','小指'].map((n,i)=>`<div class="finger-control"><label for="finger${i}">${n}</label><input id="finger${i}" type="range" min="0" max="100" step="1" value="0" disabled aria-label="${n}屈曲"><output id="fout${i}">0%</output></div>`).join('');
  for(let i=0;i<5;i++)$('finger'+i).oninput=e=>{state.curls[i]=Number(e.target.value)/100;$('fout'+i).textContent=e.target.value+'%';};
  $('replayBtn').onclick=()=>setMode('replay');$('manualBtn').onclick=()=>setMode('manual');$('cameraBtn').onclick=startCamera;
  $('ballBtn').onclick=()=>spawnObject('ball');$('cubeBtn').onclick=()=>spawnObject('cube');$('clearBtn').onclick=()=>{removeObjects();toast('已清空物体');};
  $('pauseBtn').onclick=()=>{pickPlace?.stopMotion();state.paused=!state.paused;$('pauseBtn').textContent=state.paused?'▶ 继续':'Ⅱ 暂停';status(state.paused?'交互已暂停':state.mode==='camera'?'等待手部输入':'程序 / 手动输入');};
  $('mirrorBtn').onclick=()=>{mirror=!mirror;$('cameraVideo').style.transform=$('landmarks').style.transform=mirror?'scaleX(-1)':'none';$('mirrorBtn').classList.toggle('active',mirror);};
  $('wireBtn').onclick=()=>{state.bone.visible=!state.bone.visible;$('wireBtn').classList.toggle('selected',state.bone.visible);};
  $('screenBtn').onclick=()=>{renderer.render(scene,camera);const a=document.createElement('a');a.download='palm-lab-sharpa.png';a.href=renderer.domElement.toDataURL('image/png');a.click();toast('当前三维画面已下载');};
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  addEventListener('keydown',e=>{if(e.code==='Space'&&!['INPUT','BUTTON'].includes(document.activeElement.tagName)){e.preventDefault();$('pauseBtn').click();}});
}
function setView(view){if(pickPlace?.active){const pos={iso:[0,.68,1.02],top:[.001,1.10,.006],side:[.9,.40,.6]};camera.position.fromArray(pos[view]||pos.iso);controls.target.set(0,.12,0);controls.update();document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view===view));return;}const positions={iso:[.32,.38,.34],top:[.001,.63,.006],side:[.49,.18,.14]};camera.position.fromArray(positions[view]||positions.iso);controls.target.set(0,.115,.005);controls.update();document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view===view));}
function stopCamera(){cameraController?.stop();}
function setMode(mode){if(mode!=='camera')stopCamera();state.mode=mode;state.paused=false;$('pauseBtn').textContent='Ⅱ 暂停';['replay','manual','camera'].forEach(n=>$(n+'Btn').classList.toggle('active',n===mode));for(let i=0;i<5;i++)$('finger'+i).disabled=mode!=='manual';$('inputBadge').textContent={replay:'回放',manual:'手动',camera:'实时'}[mode];$('inputText').textContent=mode.toUpperCase();$('modeTag').textContent={replay:'程序动作回放',manual:'手动关节控制',camera:'摄像头实时输入'}[mode];$('cameraEmptyTitle').textContent=mode==='manual'?'滑动五指参数，探索运动':'先体验，再连接你的手';$('cameraEmptySub').textContent=mode==='manual'?'右侧滑杆驱动关节 · 无摄像头输入':'当前为程序动作回放 · 无摄像头输入';status(mode==='camera'?'等待手部进入画面':mode==='manual'?'手动控制 · 可投放物体':'程序动作回放 · 可切换摄像头');experience?.onMode();pickPlace?.onMode();}
async function startCamera(){await cameraController.start();}
function drawLandmarks(points){const cv=$('landmarks'),v=$('cameraVideo');cv.width=v.videoWidth||640;cv.height=v.videoHeight||480;const ctx=cv.getContext('2d');ctx.clearRect(0,0,cv.width,cv.height);if(!points)return;const paths=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[0,17,18,19,20],[13,17]],colors=['#f0c36c','#b6e1ad','#9edbd1','#c1cef2','#e7b6c2'];ctx.lineWidth=3;paths.forEach((path,i)=>{ctx.strokeStyle=colors[i%5];ctx.beginPath();path.forEach((n,k)=>{const p=points[n];if(k===0)ctx.moveTo(p.x*cv.width,p.y*cv.height);else ctx.lineTo(p.x*cv.width,p.y*cv.height);});ctx.stroke();});points.forEach((p,i)=>{ctx.beginPath();ctx.fillStyle=i%4===0?'#f9e6a2':'#fff';ctx.arc(p.x*cv.width,p.y*cv.height,4,0,Math.PI*2);ctx.fill();});}
addEventListener('beforeunload',()=>cameraController?.dispose());
window.demo={state,get pickPlace(){return pickPlace;},get experience(){return experience;},setMode,spawnObject,clear:removeObjects,setView,setCurls(c){setMode('manual');state.curls=c;state.target=poseFromCurls(data,c);for(let i=0;i<5;i++){$('finger'+i).value=c[i]*100;$('fout'+i).textContent=Math.round(c[i]*100)+'%';}},snapshot(){return {mode:state.mode,q:state.q,target:state.target,contacts:state.contacts,objects:objects.map(o=>({type:o.type,position:o.body.translation(),velocity:o.body.linvel()})),fps:state.fps,bodies:bodies.length};},setTime(t){clockTime=t;},get renderer(){return renderer;},get camera(){return camera;},get controls(){return controls;},captureStep(dt){state.capture=true;for(let i=0;i<Math.round(dt*120);i++)physicsStep(1/120);controls.update();renderer.render(scene,camera);updateUI(performance.now());},get kin(){return kin;},get data(){return data;},async testImage(url){const {FilesetResolver,HandLandmarker}=await import('./vendor/mediapipe/vision_bundle.mjs');const d=await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(asset('vendor/mediapipe/wasm')),{baseOptions:{modelAssetPath:asset('assets/hand_landmarker.task'),delegate:'CPU'},runningMode:'IMAGE',numHands:1});const img=new Image();img.src=url;await img.decode();const r=d.detect(img);d.close();return r;}};
export const ready=initialize();
ready.catch(e=>{globalThis.__startup?.fail(e);status('装载失败：'+e.message,true);});
