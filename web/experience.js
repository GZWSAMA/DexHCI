import * as T from 'three';
import {HoldChallenge,LEVELS} from './challenge.js';
const $=id=>document.getElementById(id);
const fingerFor=name=>['thumb','index','middle','ring','pinky'].find(x=>name.includes(x))||'palm';
export function createExperience(r){
 const {state,world,scene,kin,bodies,objects,spawnObject,setMode,toast}=r;
 const challenge=new HoldChallenge(),contactMap=new Map(bodies.map(b=>[b.collider.handle,b]));
 let tab='pick',level=0,lit=[],points=[],frames=[],recordElapsed=0,recordClock=0,renderClock=0,lastStatus='ready',review=null,muted=true,audioContext,previousContact=false;
 const markers=Array.from({length:32},()=>{const m=new T.Mesh(new T.SphereGeometry(.0018,8,6),new T.MeshBasicMaterial({color:'#dcf893',depthTest:false}));m.renderOrder=20;m.visible=false;scene.add(m);return m;});
 const trail=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:'#b58a3f',transparent:true,opacity:.55}));scene.add(trail);
 const trails=[];const highlightMaterials=[];
 kin.root.traverse(o=>{if(o.isMesh&&o.material?.emissive)highlightMaterials.push({mesh:o,base:o.material.emissive.clone()});});
 function sound(win=false){if(muted)return;try{audioContext??=new (window.AudioContext||window.webkitAudioContext)();audioContext.resume().catch(()=>{});const t=audioContext.currentTime;for(let i=0;i<(win?3:1);i++){const o=audioContext.createOscillator(),g=audioContext.createGain();o.type='sine';o.frequency.value=(win?[523,659,784]:[350])[i];g.gain.setValueAtTime(0,t+i*.11);g.gain.linearRampToValueAtTime(.045,t+i*.11+.01);g.gain.exponentialRampToValueAtTime(.001,t+i*.11+.18);o.connect(g);g.connect(audioContext.destination);o.start(t+i*.11);o.stop(t+i*.11+.2);}}catch{}}
 function gather(){lit=[];points=[];for(const o of objects)world.contactPairsWith(o.collider,c=>{const b=contactMap.get(c.handle);if(!b)return;world.contactPair(o.collider,c,m=>{if(m.numSolverContacts()){if(!lit.includes(b.link.name))lit.push(b.link.name);for(let i=0;i<m.numSolverContacts();i++){const p=m.solverContactPoint(i);if([p.x,p.y,p.z].every(Number.isFinite))points.push({x:p.x,y:p.y,z:p.z});}}});});state.contacts=lit.length;}
 function paintContacts(names,pts){
  const active=new Set(names);for(const {mesh,base} of highlightMaterials){let p=mesh,touched=false;while(p&&p!==kin.root){if(kin.links[p.name]===p){touched=active.has(p.name);break;}p=p.parent;}mesh.material.emissive.copy(touched?new T.Color('#7d9d31'):base);mesh.material.emissiveIntensity=touched?.5:1;}
  markers.forEach((m,i)=>{m.visible=$('contactToggle').checked&&i<pts.length;if(m.visible)m.position.copy(pts[i]);});
  const fingers=new Set(names.map(fingerFor));document.querySelectorAll('[data-finger]').forEach(e=>e.classList.toggle('active',fingers.has(e.dataset.finger)));
  $('contactCount').textContent=names.length+' 个指节';
 }
 function bestKey(){return 'palm-playground-v1-'+state.mode+'-'+level;}
 function updateBest(){let best;try{best=Number(localStorage.getItem(bestKey()));}catch{}$('scoreSource').textContent=(state.mode==='camera'?'摄像头':state.mode==='manual'?'手动体验':'演示不计分')+'纪录 · 仅存本机';$('bestScore').textContent=best>0?best.toFixed(1)+' s 完成':'—';}
 function ui(){
  const l=LEVELS[level];$('holdTime').innerHTML=challenge.stable.toFixed(1)+'<small> / '+l.hold.toFixed(1)+' s</small>';$('holdProgress').max=l.hold;$('holdProgress').value=challenge.stable;$('scoreFlower').classList.toggle('active',challenge.stable>.1);
  $('challengeHint').textContent=challenge.status==='ready'?'收拢手指，再点击下方按钮投球':challenge.reason;
  $('startBtn').innerHTML=(challenge.status==='running'?'重新投球':challenge.status==='won'?'再挑战一次':'投球，开始挑战')+' <span>↗</span>';
  $('reviewBtn').disabled=frames.length<3||!!review;$('exportBtn').disabled=frames.length<3;
 }
 function finish(){
  if(challenge.status===lastStatus)return;lastStatus=challenge.status;
  if(!['won','failed'].includes(challenge.status))return;
  $('resultCard').hidden=false;const won=challenge.status==='won';$('resultIcon').textContent=won?'✳':'↺';$('resultTitle').textContent=won?'稳稳地，接住了。':'差一点，再试一次。';
  $('resultText').textContent=won?'连续稳定 '+LEVELS[level].hold+' 秒 · 本轮用时 '+challenge.elapsed.toFixed(1)+' 秒':challenge.reason+'。最长稳定 '+challenge.longest.toFixed(1)+' 秒。';
  if(won){try{const old=Number(localStorage.getItem(bestKey()));if(!old||challenge.elapsed<old)localStorage.setItem(bestKey(),String(challenge.elapsed));}catch{}updateBest();sound(true);}else sound();
 }
 function clearTrail(){trails.length=0;trail.geometry.dispose();trail.geometry=new T.BufferGeometry();}
 function onSpawn(){if(review)exitReview();challenge.cancel('物体已重新投放');frames=[];recordElapsed=recordClock=0;clearTrail();$('resultCard').hidden=true;ui();}
 function start(){
  if(!state.ready)return;
  if(state.mode==='camera'&&(!state.camera?.calibrated||performance.now()-state.lastDetected>900)){toast('请先完成标定，并让手保持在画面里');return;}
  if(state.mode==='replay'){setMode('manual');toast('已进入手动挑战，拖动五指滑杆控制手型');}
  if(review)exitReview();state.paused=false;$('pauseBtn').textContent='Ⅱ 暂停';
  const l=LEVELS[level];spawnObject('ball',{radius:l.radius,friction:l.friction,x:l.offset,color:l.color});challenge.start(level,state.mode);lastStatus='running';$('resultCard').hidden=true;ui();
 }
 function chooseLevel(n){if(review)exitReview();frames=[];recordElapsed=recordClock=0;clearTrail();challenge.reset();level=n;$('levelBadge').textContent='0'+(n+1)+' / 03';$('panelDescription').textContent='让手指参与接触，把小球稳定护在掌中 '+LEVELS[n].hold+' 秒。';document.querySelectorAll('[data-level]').forEach(b=>{const selected=Number(b.dataset.level)===n;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});$('resultCard').hidden=true;updateBest();ui();}
 function chooseTab(next){if(review)exitReview();challenge.cancel('已切换体验');tab=next;const observe=tab==='observe',pick=tab==='pick';
  $('challengeControls').hidden=observe||pick;$('observeControls').hidden=!observe;$('pickControls').hidden=!pick;$('levelBadge').hidden=observe||pick;
  r.pickPlace.setActive(pick);paintContacts([],[]);clearTrail();trail.visible=false;
  for(const [name,id] of [['pick','pickTab'],['challenge','challengeTab'],['observe','observeTab']]){const active=next===name;$(id).classList.toggle('active',active);$(id).setAttribute('aria-selected',String(active));$(id).tabIndex=active?0:-1;}
  $('taskPanel').setAttribute('aria-labelledby',pick?'pickTab':observe?'observeTab':'challengeTab');
  $('panelTitle').textContent=pick?'立柱收纳':observe?'接触观察台':'掌心护球';$('panelEyebrow').textContent=pick?'THE PEG GARDEN':observe?'THE CONTACT STUDIO':'THE PALM CHALLENGE';
  $('panelDescription').textContent=pick?'侧向握住直立的柱子，向上拔出插槽，再放进中央篮子。':observe?'没有倒计时。自由探索手指、物体与接触的关系。':'让手指参与接触，把小球稳定护在掌中 '+LEVELS[level].hold+' 秒。';
  $('sceneTitle').textContent=pick?'握住，拔起，收好。':observe?'每一次触碰，都看得见。':'接住，然后稳住。';$('sceneHint').textContent=pick?'键盘移动 · 对准握持线 · E 向上拔出':observe?'投放物体，慢慢探索手指的力量。':'收拢成托碗状，准备迎接一颗小球。';$('sceneEyebrow').textContent=pick?'PICK / CARRY / PLACE':observe?'CONTACT / EXPLORE / UNDERSTAND':'SMALL CHALLENGE / BIG FEELING';$('resultCard').hidden=true;ui();
  if(pick&&state.mode==='replay')setMode('manual');
 }
 function onMode(){if(review)exitReview();frames=[];recordElapsed=recordClock=0;clearTrail();challenge.cancel('输入已切换，请重新投球');$('manualDetails').open=state.mode==='manual';$('resultCard').hidden=true;updateBest();ui();}
 function record(dt){if(!objects.length||['won','failed'].includes(challenge.status))return;recordElapsed+=dt;recordClock+=dt;if(recordClock<.05)return;recordClock%=.05;const o=objects[0];frames.push({t:recordElapsed,q:state.q.slice(),position:{...o.body.translation()},rotation:{...o.body.rotation()},contacts:lit.slice(),points:points.map(p=>({...p}))});if(frames.length>900)frames.shift();}
 function applyFrame(i){const f=frames[i];if(!f)return;kin.forward(f.q);const mesh=objects[0]?.mesh;if(mesh){mesh.position.copy(f.position);mesh.quaternion.copy(f.rotation);}paintContacts(f.contacts,f.points);$('reviewSeek').value=i;$('contactLabel').textContent='轨迹回看 · '+(f.t-frames[0].t).toFixed(1)+' s';}
 function enterReview(){if(frames.length<3)return;challenge.cancel('正在回看，本轮计分结束');review={time:frames[0].t,playing:true,wasPaused:state.paused};state.paused=true;$('resultCard').hidden=true;$('reviewControls').hidden=false;$('reviewSeek').max=frames.length-1;$('reviewPlayBtn').textContent='Ⅱ';$('modeTag').textContent='已记录轨迹 · 慢动作回看';applyFrame(0);ui();}
 function exitReview(){if(!review)return;state.paused=review.wasPaused;review=null;$('reviewControls').hidden=true;kin.forward(state.q);for(const o of objects){o.mesh.position.copy(o.body.translation());o.mesh.quaternion.copy(o.body.rotation());}paintContacts(lit,points);$('modeTag').textContent={manual:'手动关节控制',camera:'摄像头实时输入',replay:'程序动作回放'}[state.mode];$('pauseBtn').textContent=state.paused?'▶ 继续':'Ⅱ 暂停';ui();}
 $('pickTab').onclick=()=>chooseTab('pick');$('startBtn').onclick=start;$('againBtn').onclick=start;$('challengeTab').onclick=()=>chooseTab('challenge');$('observeTab').onclick=()=>chooseTab('observe');
 document.querySelectorAll('[role="tab"]').forEach(b=>b.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const tabs=['pickTab','challengeTab','observeTab'],i=tabs.indexOf(b.id),target=$(tabs[(i+(e.key==='ArrowRight'?1:2))%3]);target.click();target.focus();}}));
 document.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>chooseLevel(Number(b.dataset.level)));
 $('openHandBtn').onclick=()=>{setMode('manual');state.curls=[0,0,0,0,0];for(let i=0;i<5;i++){$('finger'+i).value=0;$('fout'+i).textContent='0%';}};
 $('soundBtn').onclick=()=>{muted=!muted;$('soundBtn').textContent='声音 '+(muted?'关':'开');$('soundBtn').setAttribute('aria-pressed',String(!muted));if(!muted)sound();};
 $('reviewBtn').onclick=enterReview;$('exitReviewBtn').onclick=exitReview;$('reviewPlayBtn').onclick=()=>{if(!review)return;review.playing=!review.playing;if(review.playing&&review.time>=frames.at(-1).t)review.time=frames[0].t;$('reviewPlayBtn').textContent=review.playing?'Ⅱ':'▶';};
 $('reviewSeek').oninput=()=>{if(!review)return;review.playing=false;$('reviewPlayBtn').textContent='▶';review.time=frames[Number($('reviewSeek').value)].t;applyFrame(Number($('reviewSeek').value));};
 $('exportBtn').onclick=()=>{const payload={schema:'palm-playground-trajectory-v1',createdAt:new Date().toISOString(),source:state.mode,level:LEVELS[level],challenge:{...challenge},object:objects[0]?.spec,notes:'Browser simulation with simplified collision boxes. Recorded visual replay, not a physics rerun or real tactile measurement.',frames};const blob=new Blob([JSON.stringify(payload)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='palm-trajectory-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 document.querySelectorAll('.theme-picker button').forEach(b=>b.onclick=()=>{document.body.dataset.theme=b.dataset.theme;document.querySelectorAll('.theme-picker button').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));});const color={warm:'#e8eee4',lab:'#243b36',gallery:'#eeede7'}[b.dataset.theme];scene.background.set(color);scene.fog.color.set(color);r.ground.material.color.set(color);});
 const oldPause=$('pauseBtn').onclick;$('pauseBtn').onclick=()=>{if(review){$('reviewPlayBtn').click();return;}oldPause();};
 $('clearBtn').onclick=()=>{if(review)exitReview();r.removeObjects();challenge.reset();frames=[];clearTrail();paintContacts([],[]);$('resultCard').hidden=true;ui();};
 addEventListener('keydown',e=>{if(e.code==='KeyR'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();if(tab==='challenge')start();else if(tab==='observe')$('clearBtn').click();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)challenge.stable=0;});
 chooseLevel(0);setMode('manual');onMode();chooseTab('pick');$('manualDetails').open=false;
 return {challenge,chooseTab,chooseLevel,start,onSpawn,onMode,exitReview,
  step(dt){gather();const o=objects[0];if(tab==='challenge'&&challenge.status==='running')challenge.step(dt,{position:o?.body.translation(),velocity:o?.body.linvel(),contacts:lit.length,fingerContacts:lit.filter(n=>fingerFor(n)!=='palm').length,inputReady:state.mode!=='camera'||(state.camera?.calibrated&&performance.now()-state.lastDetected<900)});record(dt);finish();
   renderClock+=dt;if(renderClock>.05){renderClock=0;paintContacts(lit,points);ui();if(o){trails.push(new T.Vector3().copy(o.body.translation()));if(trails.length>200)trails.shift();trail.geometry.setFromPoints(trails);}trail.visible=tab==='observe'&&$('trailToggle').checked;if(lit.length&&!previousContact)sound();previousContact=lit.length>0;}
  },
  beforeFrame(dt){if(document.hidden)return true;if(!review)return false;if(review.playing){review.time=Math.min(review.time+dt*Number($('reviewSpeed').value),frames.at(-1).t);if(review.time>=frames.at(-1).t){review.playing=false;$('reviewPlayBtn').textContent='▶';}}let i=frames.findIndex(f=>f.t>=review.time);applyFrame(i<0?frames.length-1:i);return true;},
  snapshot(){return {tab,level,challenge:{...challenge},contacts:lit.slice(),points:points.slice(),frames:frames.length,review:!!review};}
 };
}
