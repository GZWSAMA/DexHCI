import * as T from 'three';
import RAPIER from './vendor/rapier/rapier.mjs';
import {WristKeyboard} from './keyboard-control.js?v=20261204-5';
import {makeBasket} from './fruits.js';
import {createContactJoints} from './contact-joints.js';
import {createPenetrationGuard} from './penetration-guard.js?v=20261204-11';
import {PEG,PEG_NAMES,pegMesh,socketMesh} from './pegs.js?v=20261204-6';
const $=id=>document.getElementById(id),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const FREE=0x00010007,HELD=0x00040005,HAND=0x00020001;
const wristRotation=new T.Euler(0,-Math.PI/2,0),offset=new T.Vector3(.070,0,.100).applyEuler(wristRotation),home=new T.Vector3(0,.32,0);
const stations=[[-.23,.13,'#d59b49'],[.23,.13,'#669c89'],[-.23,-.16,'#c87867'],[.23,-.16,'#8992bf']];
const layouts={mixed:['cylinder','capsule','hex','bead'],round:['cylinder','cylinder','cylinder','cylinder']};
export function createPickPlace({state,world,scene,kin,bodies,objects,removeObjects,legacy,base,camera,controls,toast}){
 const protectObject=createPenetrationGuard({world,kin,bodies});
 const contactJoints=createContactJoints({state,kin,bodies}),wristDelta=new T.Vector3();
 const handNames=new Map(bodies.map(b=>[b.collider.handle,b.link.name]));
 function fingerSpan(){return ['index','middle','ring'].reduce((sum,f)=>sum+kin.pos('right_'+f+'_fingertip').distanceTo(kin.pos('right_'+f+'_PP')),0)/3;}
 function releaseContact(o){o.releaseClearance=true;o.clearTime=0;o.gripSpan=null;o.graspTime=0;o.colliders.forEach(c=>c.setCollisionGroups(HELD));o.body.wakeUp();}
 const previousPhysics={iterations:world.numSolverIterations,frequency:30,pgs:world.integrationParameters.numInternalPgsIterations};
 const keyboard=new WristKeyboard(),position=home.clone(),target=home.clone(),group=new T.Group();group.visible=false;scene.add(group);
 const basket=makeBasket();basket.scale.set(1.55,2.5,1.55);group.add(basket);
 const basketBody=world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 world.createCollider(RAPIER.ColliderDesc.cylinder(.01125,.12865).setTranslation(0,.020,0).setFriction(.9),basketBody);
 for(let i=0;i<24;i++){const a=i*Math.PI/12,q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-a);world.createCollider(RAPIER.ColliderDesc.cuboid(.00465,.080,.01705).setTranslation(Math.cos(a)*.12865,.10,Math.sin(a)*.12865).setRotation(q).setFriction(.75),basketBody);}
 basketBody.setEnabled(false);
 const sockets=stations.map(([x,z,color])=>{
  const mesh=socketMesh(color);mesh.position.set(x,0,z);group.add(mesh);
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,0,z));
  world.createCollider(RAPIER.ColliderDesc.cylinder(.004,.045).setTranslation(0,.004,0).setFriction(.8),body);
  for(let i=0;i<16;i++){const a=i*Math.PI/8,q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-a);world.createCollider(RAPIER.ColliderDesc.cuboid(.006,.018,.004).setTranslation(Math.cos(a)*.020,.026,Math.sin(a)*.020).setRotation(q).setFriction(.5),body);}
  body.setEnabled(false);return {body,mesh};
 });
 const mat=new T.Mesh(new T.CylinderGeometry(.385,.385,.003,96),new T.MeshStandardMaterial({color:'#d7d4b9',roughness:1}));mat.position.y=-.002;mat.receiveShadow=true;group.add(mat);
 const basketHalo=new T.Mesh(new T.RingGeometry(.145,.147,64),new T.MeshBasicMaterial({color:'#b29a6a',side:T.DoubleSide}));basketHalo.rotation.x=-Math.PI/2;basketHalo.position.y=.001;group.add(basketHalo);
 const palmLink=kin.links[kin.data.root],palmBox=kin.data.collisionBoxes.find(b=>b.link===kin.data.root);
 // The marker belongs to the palm surface, not to the finger grasp anchor.
 const palmLocal=new T.Vector3(palmBox.center[0]+palmBox.halfExtents[0]+.001,palmBox.center[1],palmBox.center[2]);
 const palmPoint=new T.Vector3(),palmNormal=new T.Vector3(...kin.data.palmNormal),palmRingRotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),palmNormal);
 const cursor=new T.Mesh(new T.TorusGeometry(.025,.0014,6,40),new T.MeshBasicMaterial({color:'#538c7b',depthTest:false,transparent:true,opacity:.8}));cursor.name='palm-position-marker';cursor.renderOrder=5;group.add(cursor);
 const shadow=new T.Mesh(new T.RingGeometry(.017,.021,40),new T.MeshBasicMaterial({color:'#457565',side:T.DoubleSide,transparent:true,opacity:.65}));shadow.rotation.x=-Math.PI/2;group.add(shadow);
 const guide=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),new T.LineDashedMaterial({color:'#6e9985',dashSize:.007,gapSize:.006,transparent:true,opacity:.6}));group.add(guide);
 const anchor=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...position));
 let active=false,held=null,joint=null,requestedGrip=false,layout='mixed',uiClock=0,completed=false,attempts=0;
 function socketGuide(o){const j=world.createImpulseJoint(RAPIER.JointData.prismatic({x:0,y:PEG.centerY,z:0},{x:0,y:0,z:0},{x:0,y:1,z:0}),sockets[o.station].body,o.body,true);j.setLimits(0,.5);j.setContactsEnabled(false);return j;}
 function blockGrasp(o){o.regripSpan=fingerSpan();o.graspTime=0;}
 function release(){
  if(joint){world.removeImpulseJoint(joint,true);joint=null;}
  if(held){
   // A grasp may be released while fingers still overlap. Preserve
   // gravity and all world contacts; hand contact resumes after separation.
   releaseContact(held);
   if(held.docked&&!held.socketJoint)held.socketJoint=socketGuide(held);
   held.body.wakeUp();held=null;
  }
 }
 function clear(){release();for(const o of objects)if(o.socketJoint)world.removeImpulseJoint(o.socketJoint,true);removeObjects();completed=false;}
 function reset(){
  clear();requestedGrip=false;attempts=0;keyboard.clear();
  for(const [index,kind] of layouts[layout].entries()){
   const [x,z,color]=stations[index];
   const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,PEG.centerY,z).setLinearDamping(.7).setAngularDamping(1).setCcdEnabled(true));
   const colliders=[],add=desc=>colliders.push(world.createCollider(desc.setDensity(420).setFriction(1).setRestitution(0).setCollisionGroups(FREE),body));
   if(kind==='capsule')add(RAPIER.ColliderDesc.capsule(.027,.023));
   else if(kind==='bead'){add(RAPIER.ColliderDesc.cylinder(.041,.018));for(const y of [-.028,0,.028])add(RAPIER.ColliderDesc.ball(.024).setTranslation(0,y,0));}
   else if(kind==='hex'){
    const vertices=[];for(const y of [-.05,.05])for(let j=0;j<6;j++){const a=j*Math.PI/3;vertices.push(.023*Math.sin(a),y,.023*Math.cos(a));}add(RAPIER.ColliderDesc.convexHull(new Float32Array(vertices)));
   }else add(RAPIER.ColliderDesc.cylinder(.050,.023));
   add(RAPIER.ColliderDesc.cylinder(.0265,.011).setTranslation(0,-.0735,0));
   // This sliding socket prevents toppling but permits upward extraction.
   // Once the stem clears the rim the guide is removed, never reattached in flight.
   const socketJoint=world.createImpulseJoint(RAPIER.JointData.prismatic({x:0,y:PEG.centerY,z:0},{x:0,y:0,z:0},{x:0,y:1,z:0}),sockets[index].body,body,true);
   socketJoint.setLimits(0,.5);socketJoint.setContactsEnabled(false);
   const mesh=pegMesh(kind,color);mesh.position.copy(body.translation());scene.add(mesh);objects.push({body,collider:colliders[0],colliders,mesh,type:kind,stable:0,placed:false,socketJoint,docked:true,station:index,releaseClearance:false,clearTime:0});
  }
  target.copy(position);ui();
 }
 function closest(){let best=null,distance=Infinity;for(const o of objects){const d=position.distanceTo(new T.Vector3().copy(o.body.translation()));if(d<distance){distance=d;best=o;}}return distance<.057?best:null;}
 function grab(candidate=null,mode='manual'){const o=candidate||closest();if(!o){toast('绿色圆环表示掌心位置 · 靠近立柱，用手指握住，G 可辅助固定');return false;}
  if(o.regripSpan!=null||o.releaseClearance)return false;
  const reference=new T.Vector3().copy(o.body.translation());o.protection=protectObject(o,reference);
  if(!o.protection.accepted){if(o.protection.reason==='no-space')blockGrasp(o);else o.graspTime=0;if(mode==='manual')toast('请张开手指，再靠近物体试一次');return false;}
  o.gripLocal=reference.sub(position);o.mesh.position.copy(o.body.translation());
  const p=o.body.translation(),q=o.body.rotation(),local={x:p.x-position.x,y:p.y-position.y,z:p.z-position.z};
  // A local fixed joint assists the grasp. The peg remains a dynamic body;
  // Contact-limited joints stop at the peg; small numerical corrections stay bounded.
  if(o.socketJoint){world.removeImpulseJoint(o.socketJoint,true);o.socketJoint=null;}
  o.releaseClearance=false;o.clearTime=0;o.grabCenterY=p.y;
  anchor.setTranslation(position,true);anchor.setNextKinematicTranslation(position);
  joint=world.createImpulseJoint(RAPIER.JointData.fixed(local,q,{x:0,y:0,z:0},{x:0,y:0,z:0,w:1}),anchor,o.body,true);
  o.colliders.forEach(c=>c.setCollisionGroups(HELD));o.placed=false;o.stable=0;held=o;o.grabPosition=position.clone();o.gripMode=mode;o.gripSpan=fingerSpan();requestedGrip=true;if(mode==='manual')attempts++;return true;
 }
 function setGrip(value){if(!active)return;requestedGrip=!!value;}
 function setTarget(p){if(!active)return;target.set(clamp(p.x,-.30,.30),clamp(p.y,.065,.46),clamp(p.z,-.24,.26));if(held?.docked){target.x=held.grabPosition.x;target.z=held.grabPosition.z;target.y=Math.max(target.y,held.grabPosition.y+PEG.centerY-held.grabCenterY);}}
 function stopMotion(){keyboard.clear();target.copy(position);}
 function onMode(){stopMotion();requestedGrip=!!held;if(active){$('modeTag').textContent=state.mode==='camera'?'键盘移动 · 摄像头控制关节':'键盘移动 · 手动关节';if(state.mode==='manual'){$('cameraEmptyTitle').textContent='键盘移动手腕';$('cameraEmptySub').textContent='开启摄像头控制各个关节';}}}
 function setActive(value){if(active===value)return;stopMotion();active=value;document.body.classList.toggle('pick-active',value);group.visible=value;basketBody.setEnabled(value);sockets.forEach(s=>s.body.setEnabled(value));base.setEnabled(!value);legacy.forEach(o=>o.visible=!value);
  world.numSolverIterations=value?24:previousPhysics.iterations;world.integrationParameters.numInternalPgsIterations=value?4:previousPhysics.pgs;world.integrationParameters.contact_natural_frequency=value?15:previousPhysics.frequency;
  clear();bodies.forEach(b=>{b.collider.setShape(value?b.pegShape:b.legacyShape);const p=value?b.pegCenter:b.legacyCenter;b.collider.setTranslationWrtParent({x:p[0],y:p[1],z:p[2]});b.collider.setCollisionGroups(value?HAND:0xffffffff);});
  if(value){onMode();$('cameraEmptyTitle').textContent='键盘移动手腕';$('cameraEmptySub').textContent='开启摄像头控制各个关节';position.copy(home);target.copy(home);kin.root.rotation.copy(wristRotation);kin.root.position.copy(position).sub(offset);anchor.setTranslation(position,true);camera.fov=$('stage').clientWidth<550?54:42;camera.position.set(0,.68,1.02);controls.target.set(0,.12,0);controls.maxDistance=1.8;reset();}
  else{kin.root.position.set(0,.123,-.088);kin.root.rotation.set(0,0,Math.PI/2);camera.fov=34;camera.position.set(.32,.38,.34);controls.target.set(0,.115,.005);controls.maxDistance=1.1;}
  camera.updateProjectionMatrix();controls.update();kin.forward(state.q);
 }
 function beforeStep(dt){if(!active||state.paused)return;
  for(const o of objects)if(o.docked&&o.body.translation().y>=PEG.clearY){if(o.socketJoint)world.removeImpulseJoint(o.socketJoint,true);o.socketJoint=null;o.docked=false;}
  wristDelta.copy(position);
  const v=keyboard.velocity(Number($('moveSpeed').value));
  if(v.x||v.y||v.z){setTarget({x:position.x+v.x*dt,y:position.y+v.y*dt,z:position.z+v.z*dt});position.copy(target);}
  else{const delta=target.clone().sub(position),distance=delta.length();position.addScaledVector(delta,distance?Math.min(1,Math.min(distance*7,.35)*dt/distance):0);}
  if(requestedGrip!==!!held){if(requestedGrip)grab();else release();requestedGrip=!!held;}
  wristDelta.subVectors(position,wristDelta);
  kin.root.position.copy(position).sub(offset);kin.root.rotation.copy(wristRotation);anchor.setNextKinematicTranslation(position);
  // Wrist movement and the optional object constraint never write joint targets.
  // state.target is owned by the original camera retargeter or manual joint controls.
 }
 function advanceJoints(dt){contactJoints.advance(dt,objects,held,wristDelta);}
 function constrainContacts(){if(!active)return;
  if(!held||!joint)return;
  const o=held;o.protection=protectObject(o,position.clone().add(o.gripLocal));
  if(!o.protection.accepted){blockGrasp(o);release();requestedGrip=false;toast(o.protection.reason==='no-space'?'手指过度合拢 · 物体已松开':'手指已离开 · 物体已松开');return;}
  if(o.protection.correction>0){const p=o.body.translation();joint.setAnchor1({x:p.x-position.x,y:p.y-position.y,z:p.z-position.z});}
 }
 function step(dt){if(!active)return;
  const span=fingerSpan();
  if(held?.gripMode==='contact'){
   held.gripSpan=Math.min(held.gripSpan,span);
   if(span-held.gripSpan>.008){release();requestedGrip=false;}
  }
  for(const o of objects)if(o.regripSpan!=null){o.regripSpan=Math.min(o.regripSpan,span);if(span-o.regripSpan>.008)o.regripSpan=null;}
  for(const o of objects)if(o!==held&&!o.releaseClearance&&o.regripSpan==null){
   // Grasp assistance requires real multifinger contact. Retargeting targets
   // remain continuous; actual joints are limited only by object contact.
   const fingers=new Set();
   for(const c of o.colliders)world.contactPairsWith(c,other=>{const name=handNames.get(other.handle),finger=name?.match(/^right_(thumb|index|middle|ring|pinky)_/)?.[1];if(finger)world.contactPair(c,other,m=>{if(m.numSolverContacts()>0)fingers.add(finger);});});
   o.contactGap=fingers.size?0:(o.contactGap??0)+dt;
   if(o.contactGap>.3)o.gripSpan=null;
   if(fingers.size>=2)o.gripSpan=Math.min(o.gripSpan??span,span);
   const inReach=position.distanceTo(new T.Vector3().copy(o.body.translation()))<.06;
   o.graspTime=!held&&inReach&&fingers.size>=2&&span<.095?(o.graspTime??0)+dt:0;
   if(o.graspTime>.06){grab(o,'contact');continue;}
   if(o.gripSpan!=null&&span-o.gripSpan>.008)releaseContact(o);
  }
  for(const o of objects)if(o.releaseClearance){
   const p=o.body.translation();
   const touching=bodies.some(b=>{const h=b.body.translation();if(Math.hypot(p.x-h.x,p.y-h.y,p.z-h.z)>.11+b.contactRadius+.004)return false;return o.colliders.some(c=>{const hit=c.contactCollider(b.collider,.004);return hit&&hit.distance<.004;});});
   o.clearTime=touching?0:o.clearTime+dt;
   if(o.clearTime>=.10){o.releaseClearance=false;o.colliders.forEach(c=>c.setCollisionGroups(FREE));}
  }
  for(const o of objects){const p=o.body.translation(),v=o.body.linvel();const inside=o!==held&&!o.docked&&Math.hypot(p.x,p.z)<.096&&p.y>.045&&p.y<.145&&Math.hypot(v.x,v.y,v.z)<.10;o.stable=inside?o.stable+dt:0;o.placed=o.stable>.8;}
  const count=objects.filter(o=>o.placed).length;if(count===objects.length&&count&&!completed){completed=true;toast('收纳完成！四根立柱都稳稳落进篮子了。');}if(count<objects.length)completed=false;
  palmPoint.copy(palmLocal);palmLink.localToWorld(palmPoint);cursor.position.copy(palmPoint);cursor.quaternion.copy(palmLink.getWorldQuaternion(new T.Quaternion())).multiply(palmRingRotation);cursor.material.color.set(held?'#c5983e':closest()?'#73a346':'#538c7b');shadow.position.set(palmPoint.x,.002,palmPoint.z);
  const p=guide.geometry.attributes.position;p.setXYZ(0,palmPoint.x,.003,palmPoint.z);p.setXYZ(1,palmPoint.x,palmPoint.y,palmPoint.z);p.needsUpdate=true;guide.computeLineDistances();
  uiClock+=dt;if(uiClock>.10){uiClock=0;ui();}
 }
 function ui(){if(!active)return;const count=objects.filter(o=>o.placed).length,near=closest();
  $('fruitCount').textContent=count+' / '+objects.length;$('fruitProgress').value=count;$('fruitProgress').max=objects.length;
  $('fruitHint').textContent=completed?'全部收好啦！可以重摆，再试另一组形状。':held?(held.docked?'先按 E 向上拔出 · 插槽暂时限制左右移动':'已拔出'+PEG_NAMES[held.type]+(held.gripMode==='contact'?' · 移到篮心，张开手放下':' · E 抬过篮沿，移到篮心，G 松开')):near?'对准'+PEG_NAMES[near.type]+' · 弯曲手指握住，G 可辅助固定':'对准柱子中间的浅色线 · WASD 移动，Q / E 调高低';
  $('spatialStatus').textContent='键盘只移动手腕 · 摄像头只控制 22 个关节';
  $('gripBtn').textContent=held?'G · 释放物体':'G · 辅助抓取';$('gripBtn').setAttribute('aria-pressed',String(!!held));
  for(const axis of ['x','y','z']){const input=$('wrist'+axis.toUpperCase());if(document.activeElement!==input)input.value=Math.round(target[axis]*1000);$('wrist'+axis.toUpperCase()+'Out').textContent=Math.round(position[axis]*100)+' cm';input.disabled=state.paused;}
  $('gripBtn').disabled=state.paused;
  $('contactLabel').textContent=held?'握持物体 · 接触关节限位，张手松开':'WASD / 方向键 · Q E 高低 · Shift 慢速';
 }
 $('resetFruitBtn').onclick=()=>{reset();toast('立柱已重新插好');};$('gripBtn').onclick=()=>setGrip(!held);
 $('fruitScene').onchange=e=>{layout=e.target.value;reset();};
 for(const axis of ['x','y','z'])$('wrist'+axis.toUpperCase()).oninput=e=>{if(!state.paused)setTarget({...target,[axis]:Number(e.target.value)/1000});};
 const editing=e=>e.target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName);
 addEventListener('keydown',e=>{if(!active||state.paused||e.altKey||e.ctrlKey||e.metaKey||editing(e))return;
  if(keyboard.accepts(e.code)){e.preventDefault();keyboard.down(e.code);}
  else if(e.code==='KeyG'&&!e.repeat){e.preventDefault();setGrip(!held);}
  else if(e.code==='KeyR'&&!e.repeat){e.preventDefault();reset();}
 });
 addEventListener('keyup',e=>{if(keyboard.accepts(e.code)){keyboard.up(e.code);target.copy(position);}});
 addEventListener('blur',stopMotion);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopMotion();});
 return {get active(){return active;},setActive,reset,onMode,beforeStep,advanceJoints,constrainContacts,step,ui,stopMotion,setTarget,setGrip,snapshot(){return {active,limitedJoints:[...contactJoints.limited],position:{...position},target:{...target},held:held?.type||null,gripMode:held?.gripMode||null,heldIndex:objects.indexOf(held),placed:objects.filter(o=>o.placed).length,completed,attempts,keys:[...keyboard.keys],basket:{...basketBody.translation()},socketPositions:sockets.map(s=>({...s.body.translation()})),pegs:objects.map(o=>({type:o.type,position:{...o.body.translation()},rotation:{...o.body.rotation()},velocity:{...o.body.linvel()},docked:o.docked,releaseClearance:o.releaseClearance,gripSpan:o.gripSpan??null,regripBlocked:o.regripSpan!=null,protection:o.protection??null,placed:o.placed,stable:o.stable}))};}};
}
