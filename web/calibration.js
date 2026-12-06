// Calibration is a user-confirmed, bounded collection of an open, stable hand.
const vec=p=>[p.x,p.y,p.z],sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>Math.sqrt(dot(a,a));
const distance=(a,b)=>norm(sub(a,b));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function assessHand(world,image,handedness){
  const fail=(reason,code)=>({ok:false,reason,code});
  if(!world||world.length!==21||!image||image.length!==21)return fail('未检测到手，请将单手放入画面','no_hand');
  if([...world,...image].some(p=>!['x','y','z'].every(k=>Number.isFinite(p[k]))))return fail('关键点暂不可靠，请调整光线','invalid');
  if((handedness?.score??0)<.6)return fail('左右手判断不稳定，请将掌面转向镜头','uncertain');
  const xs=image.map(p=>p.x),ys=image.map(p=>p.y),box=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  if(box.some((v,i)=>i<2?v<.015:v>.985))return fail('请让整只手进入画面，留出边缘','cropped');
  if(box[2]-box[0]<.14||box[3]-box[1]<.20)return fail('手太远，请稍靠近摄像头','too_small');
  const p=world.map(vec),x=sub(p[5],p[17]),y=sub(p[9],p[0]),n=cross(x,y),size=norm(x);
  if(size<.012||norm(n)<1e-5)return fail('掌面几何不清晰，请重新摆手','degenerate');
  if(Math.abs(n[2])/norm(n)<.30)return fail('请将掌面稍转向镜头，避免侧对','edge_on');
  const chains=[[1,4,.72],[5,8,.86],[9,12,.86],[13,16,.84],[17,20,.80]];
  for(const [a,b,minimum] of chains){let length=0;for(let i=a;i<b;i++)length+=distance(p[i],p[i+1]);if(length<.01||distance(p[a],p[b])/length<minimum)return fail('请伸直四指，拇指自然展开','curled');}
  const center=[(box[0]+box[2])/2,(box[1]+box[3])/2],shape=p.map(v=>sub(v,p[0]).map(c=>c/size));
  return {ok:true,reason:'手型合格，请保持稳定',center,shape,size,hand:handedness.categoryName,normal:n.map(v=>v/norm(n))};
}
export class CalibrationSession{
  constructor({minSamples=6,holdMs=1200,timeoutMs=25000}={}){Object.assign(this,{minSamples,holdMs,timeoutMs});this.active=false;this.samples=[];}
  start(now){this.active=true;this.started=now;this.stableSince=null;this.samples=[];this.previous=null;return this.report('collecting','张开单手，掌面朝向镜头');}
  report(status,reason,progress=0){return {status,reason,progress,samples:this.samples.length,required:this.minSamples,holdMs:this.holdMs};}
  update(world,image,handedness,now){
    if(!this.active)return null;
    if(now-this.started>=this.timeoutMs){this.active=false;this.samples=[];return this.report('timeout','本次标定未完成；调整手型后点击重新标定');}
    const check=assessHand(world,image,handedness);
    if(!check.ok){this.samples=[];this.previous=null;this.stableSince=null;return this.report('collecting',check.reason);}
    let stable=true;
    if(this.previous){const a=this.previous;
      const shapeError=Math.sqrt(check.shape.reduce((s,p,i)=>s+distance(p,a.shape[i])**2,0)/21);
      stable=check.hand===a.hand&&distance(check.center,a.center)<.035&&Math.abs(check.size/a.size-1)<.12&&dot(check.normal,a.normal)>.94&&shapeError<.12;
    }
    if(!stable){this.samples=[];this.stableSince=now;}
    if(this.stableSince===null)this.stableSince=now;
    this.previous=check;this.samples.push(world.map(p=>({...p})));if(this.samples.length>60)this.samples.shift();
    const progress=Math.min(1,this.samples.length/this.minSamples,(now-this.stableSince)/this.holdMs);
    if(progress<1)return this.report('collecting',stable?'保持张开，正在采集稳定关键点':'手部移动较大，请稳住后继续',progress);
    const mean=world.map((_,i)=>Object.fromEntries(['x','y','z'].map(k=>[k,this.samples.reduce((s,frame)=>s+frame[i][k],0)/this.samples.length])));
    this.active=false;return {...this.report('success','标定成功，可以开始弯曲手指',1),points:mean,hand:check.hand};
  }
}
