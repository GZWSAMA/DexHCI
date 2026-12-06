// Real model inference on public image fixtures, then actual Rapier execution.
// Scripted inputs test integration; this is not a human webcam usability study.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'test-results');
fs.mkdirSync(out,{recursive:true});
let server,browser;
async function main(){
  const port=process.env.TEST_PORT||'29451',base=process.env.TEST_URL||`http://127.0.0.1:${port}/`;
  assert(base.endsWith('/'),'TEST_URL must end with a slash');
  if(!process.env.TEST_URL){
    server=spawn(process.execPath,['scripts/serve.mjs'],{cwd:root,env:{...process.env,PORT:port,HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Test server timed out')),15000);server.stdout.once('data',()=>{clearTimeout(timer);resolve();});server.once('exit',c=>reject(Error('Test server exited '+c)));server.stderr.on('data',b=>process.stderr.write(b));});
  }
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.addInitScript(()=>{
    window.__poseImage='open';window.__cameraCalls=0;
    navigator.mediaDevices.getUserMedia=async()=>{
      __cameraCalls++;const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
      const ctx=canvas.getContext('2d'),images={};
      for(const [name,file] of [['open','right_hands.jpg'],['thumb','thumb_up.jpg']]){const img=new Image();img.src=new URL('assets/fixtures/'+file,location.href);await img.decode();images[name]=img;}
      const paint=()=>{ctx.fillStyle='white';ctx.fillRect(0,0,640,480);if(__poseImage==='blank')return;const img=images[__poseImage],scale=Math.min(640/img.width,480/img.height);ctx.drawImage(img,(640-img.width*scale)/2,(480-img.height*scale)/2,img.width*scale,img.height*scale);};
      paint();const stream=canvas.captureStream(15),timer=setInterval(()=>{if(stream.getTracks()[0].readyState==='ended')clearInterval(timer);else paint();},70);return stream;
    };
  });
  const page=await context.newPage(),errors=[],external=[],missing=[],requests=[];
  page.on('pageerror',e=>errors.push(String(e)));
  context.on('request',r=>{requests.push(r.url());if(/^https?:/.test(r.url())&&!r.url().startsWith(base))external.push(r.url());});
  page.on('response',r=>{if(r.status()>=400)missing.push({url:r.url(),status:r.status()});});
  page.setDefaultTimeout(30000);
  await page.goto(base,{waitUntil:'domcontentloaded'});
  const ready=()=>page.waitForFunction(()=>window.demo?.state.ready&&demo.state.camera?.preparation==='ready',null,{timeout:180000});
  await ready();assert.equal(await page.evaluate(()=>__cameraCalls),0);
  await page.screenshot({path:path.join(out,'desktop.png'),fullPage:true});
  await page.locator('#stage').screenshot({path:path.join(out,'scene.png')});
  console.log('PASS fresh build, same-origin assets, background preparation without camera permission');
  await page.evaluate(()=>{window.__jointTrace=[];let current=demo.state.target,lastTime=0;Object.defineProperty(demo.state,'target',{configurable:true,enumerable:true,get:()=>current,set(value){current=value;const time=demo.state.lastDetected;if(demo.state.mode==='camera'&&time>0&&time!==lastTime&&__lastTracking?.q){lastTime=time;__jointTrace.push({time,raw:__lastTracking.q.slice(),target:value.slice()});}}});});
  await page.click('#cameraBtn');await page.waitForFunction(()=>demo.state.camera.phase==='ready');
  await page.click('#calibrateBtn');await page.waitForFunction(()=>demo.state.camera.phase==='calibrated');
  const get=()=>page.evaluate(()=>({target:demo.state.target.slice(),q:demo.state.q.slice(),mode:demo.state.mode,wrist:demo.pickPlace.snapshot(),rotation:demo.kin.root.quaternion.toArray()}));
  const open=await get();await page.evaluate(()=>__poseImage='thumb');
  await page.waitForFunction(()=>{const i=demo.data.dofNames.indexOf('right_index_PIP');return __lastTracking?.q?.[i]>.8&&demo.state.target[i]>.6;});
  const thumb=await get();assert(Math.max(...thumb.target.map((v,i)=>Math.abs(v-open.target[i])))>.4);
  assert.equal(thumb.target.length,22);assert.deepEqual(thumb.wrist.position,open.wrist.position);assert.deepEqual(thumb.rotation,open.rotation);
  await page.waitForFunction(()=>__jointTrace.length>=12);
  const filter=await page.evaluate(async()=>{const {OneEuro}=await import('./kinematics.js');const filters=Array.from({length:22},()=>new OneEuro());let maxError=0;for(const row of __jointTrace)for(let i=0;i<22;i++)maxError=Math.max(maxError,Math.abs(filters[i].step(row.raw[i],row.time)-row.target[i]));return {frames:__jointTrace.length,maxError};});
  assert(filter.maxError<1e-12);console.log('PASS real MediaPipe worker, calibration and exact 22-joint filter fidelity',filter);
  await page.evaluate(()=>demo.state.capture=true);await page.waitForTimeout(1000);
  await page.locator('#calibrateBtn').focus();const start=await get();await page.keyboard.down('d');await page.evaluate(()=>demo.captureStep(.5));await page.keyboard.up('d');const moved=await get();
  assert(Math.abs(moved.wrist.position.x-start.wrist.position.x-.06)<1e-8);assert.deepEqual(moved.target,start.target);assert.equal(moved.mode,'camera');
  await page.evaluate(()=>demo.captureStep(.5));assert.deepEqual((await get()).wrist.position,moved.wrist.position);
  await page.keyboard.down('Shift');await page.keyboard.down('d');await page.evaluate(()=>demo.captureStep(.5));await page.keyboard.up('d');await page.keyboard.up('Shift');const fine=await get();assert(Math.abs(fine.wrist.position.x-moved.wrist.position.x-.015)<1e-8);
  console.log('PASS keyboard translation, keyup and precision mode preserve camera targets');
  await page.click('#manualBtn');
  const grasps=await page.evaluate(()=>{
    const results=[],step=t=>demo.captureStep(t),move=p=>{demo.pickPlace.setTarget(p);step(3);};
    for(let i=0;i<4;i++){
      demo.setCurls([0,0,0,0,0]);step(.5);move({x:0,y:.45,z:.24});demo.pickPlace.reset();step(.1);
      const p=demo.pickPlace.snapshot().pegs[i].position,dy=[0,-.015,0,-.015][i];
      move({...p,y:.33,z:p.z+.09});move({...p,y:p.y+dy,z:p.z+.09});move({...p,y:p.y+dy});
      demo.setCurls([.8,.8,.8,.8,.8]);step(1);const grasp=demo.pickPlace.snapshot();
      move({...p,y:.30});demo.setCurls([1,1,1,1,1]);const desired=demo.state.target.slice();step(2);const tight=demo.pickPlace.snapshot(),target=demo.state.target.slice(),executionGap=Math.max(...demo.state.q.map((v,j)=>Math.abs(v-target[j])));
      move({x:0,y:.32,z:0});demo.setCurls([0,0,0,0,0]);step(3);const placed=demo.pickPlace.snapshot();
      results.push({index:i,type:grasp.pegs[i].type,grasp:grasp.heldIndex,tight:tight.heldIndex,limited:tight.limitedJoints,desired,target,executionGap,placed:placed.placed,heldAfterOpening:placed.held});
    }return results;
  });
  for(const r of grasps){assert.equal(r.grasp,r.index,JSON.stringify(r));assert.equal(r.tight,r.index);assert.deepEqual(r.target,r.desired);assert(r.executionGap>.05);assert(r.limited.length>0);assert.equal(r.placed,1);assert.equal(r.heldAfterOpening,null);}
  console.log('PASS four shapes: lift, contact-limited overclosure, preserved targets and basket release');
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);await page.screenshot({path:path.join(out,'mobile.png'),fullPage:true});
  await page.setViewportSize({width:1440,height:900});requests.length=0;await page.reload({waitUntil:'domcontentloaded'});await ready();
  const modelTransfers=requests.filter(u=>/assets\/(vision-ready|vision-v2|hand_landmarker\.task)/.test(u));assert.deepEqual(modelTransfers,[]);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);
  const result={passed:true,url:base,scope:'Real MediaPipe on two public fixture images, scripted keyboard and four actual Rapier grasp/place cases. Not a human-camera study.',filter,grasps,warmModelTransfers:modelTransfers.length,externalRequests:external,missing,pageErrors:errors};
  fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(result,null,2));console.log('PASS responsive layout and warm reload without model transfer');
}
main().catch(e=>{console.error(e);if(process.env.GITHUB_ACTIONS)console.error('::error::'+e.message.replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A'));process.exitCode=1;}).finally(async()=>{await browser?.close();server?.kill('SIGTERM');});
