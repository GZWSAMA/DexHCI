// Browser retargeter: original Sharpa URDF + vector pair configuration,
// new projected damped-least-squares solver. No hardware command interface.
import * as T from './vendor/three/three.module.js';
const V=(a)=>new T.Vector3(...a);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export class Kinematics {
  constructor(data){
    this.data=data; this.root=new T.Group(); this.links={}; this.joints={};
    this.names=data.dofNames; this.q=new Float64Array(this.names.length);
    for(const l of data.links) this.links[l.name]=new T.Group();
    this.root.add(this.links[data.root]);
    for(const j of data.joints){
      const g=new T.Group(); g.position.fromArray(j.xyz); g.quaternion.setFromEuler(new T.Euler(...j.rpy,'ZYX'));
      this.links[j.parent].add(g); g.add(this.links[j.child]);
      this.joints[j.name]={...j,g,zero:g.quaternion.clone(),axisV:V(j.axis||[0,0,1])};
    }
    this.ancestors={};
    for(const l of data.links){let n=l.name,a=[]; while(n!==data.root){const j=data.joints.find(j=>j.child===n);if(!j)break;const i=this.names.indexOf(j.name);if(i>=0)a.push(i);n=j.parent;} this.ancestors[l.name]=a;}
    this.forward(this.q);this.neutral={}; for(const n in this.links)this.neutral[n]=this.pos(n).toArray();
  }
  forward(q){for(let i=0;i<this.names.length;i++){const j=this.joints[this.names[i]]; this.q[i]=clamp(Number.isFinite(q[i])?q[i]:0,j.lower,j.upper);j.g.quaternion.copy(j.zero).multiply(new T.Quaternion().setFromAxisAngle(j.axisV,this.q[i]));}this.root.updateMatrixWorld(true);}
  pos(n){return this.links[n].getWorldPosition(new T.Vector3());}
  vectors(){return this.data.targets.map(t=>this.pos(t.task).sub(this.pos(t.origin)).toArray());}
  solve(targets,previous,iterations=7){
    if(targets.length!==this.data.targets.length||targets.some(v=>v.length!==3||v.some(x=>!Number.isFinite(x))))throw new Error('Invalid target vector');
    const n=this.names.length,q=Float64Array.from(previous), prior=Float64Array.from(previous),scale=10;
    let residual=0;
    for(let iter=0;iter<iterations;iter++){
      this.forward(q);
      const axes=this.names.map(n=>this.joints[n].axisV.clone().applyQuaternion(this.joints[n].g.getWorldQuaternion(new T.Quaternion())));
      const origins=this.names.map(n=>this.joints[n].g.getWorldPosition(new T.Vector3()));
      const H=Array.from({length:n},()=>new Float64Array(n)),b=new Float64Array(n);residual=0;
      for(let t=0;t<this.data.targets.length;t++){
        const pair=this.data.targets[t],p=this.pos(pair.task),o=this.pos(pair.origin),err=p.clone().sub(o).sub(V(targets[t])).multiplyScalar(scale);
        residual+=err.lengthSq();
        const J=this.names.map((_,i)=>{const v=new T.Vector3();if(this.ancestors[pair.task].includes(i))v.add(axes[i].clone().cross(p.clone().sub(origins[i])));if(this.ancestors[pair.origin].includes(i))v.sub(axes[i].clone().cross(o.clone().sub(origins[i])));return v.multiplyScalar(scale);});
        for(let i=0;i<n;i++){b[i]-=J[i].dot(err);for(let k=0;k<=i;k++)H[i][k]+=J[i].dot(J[k]);}
      }
      for(let i=0;i<n;i++){H[i][i]+=.035; b[i]-=.012*(q[i]-prior[i]);for(let k=0;k<i;k++)H[k][i]=H[i][k];}
      const delta=cholesky(H,b);for(let i=0;i<n;i++){const j=this.joints[this.names[i]];q[i]=clamp(q[i]+clamp(delta[i],-.22,.22),j.lower,j.upper);}
    }
    this.forward(q);return {q:Array.from(q),residual:Math.sqrt(residual/this.data.targets.length)/10};
  }
}
function cholesky(A,b){const n=b.length,L=Array.from({length:n},()=>new Float64Array(n));for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let s=A[i][j];for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];L[i][j]=i===j?Math.sqrt(Math.max(s,1e-12)):s/L[j][j];}const y=new Float64Array(n),x=new Float64Array(n);for(let i=0;i<n;i++){let s=b[i];for(let k=0;k<i;k++)s-=L[i][k]*y[k];y[i]=s/L[i][i];}for(let i=n-1;i>=0;i--){let s=y[i];for(let k=i+1;k<n;k++)s-=L[k][i]*x[k];x[i]=s/L[i][i];}return x;}
export class OneEuro {
  constructor(minCutoff=1.5,beta=.12){this.min=minCutoff;this.beta=beta;this.reset();}
  reset(){this.t=null;this.x=null;this.dx=0;this.raw=null;}
  step(v,t){if(this.t===null){this.t=t;this.x=this.raw=v;return v;}const dt=clamp((t-this.t)/1000,1/240,.1),a=f=>1/(1+1/(2*Math.PI*f*dt));this.dx+=a(1)*((v-this.raw)/dt-this.dx);this.x+=a(this.min+this.beta*Math.abs(this.dx))*(v-this.x);this.t=t;this.raw=v;return this.x;}
}
const FINGERS=[['thumb',1,4,'thumb_MC'],['index',5,8,'index_PP'],['middle',9,12,'middle_PP'],['ring',13,16,'ring_PP'],['pinky',17,20,'pinky_PP']];
export class LandmarkMapper {
  constructor(kin){this.kin=kin;this.calibration=null;this.handedness='Right';this.vectorCalibration=null;const p=n=>V(kin.neutral['right_'+n]);this.robotY=p('middle_PP').normalize();this.robotX=p('index_PP').sub(p('pinky_PP'));this.robotX.addScaledVector(this.robotY,-this.robotX.dot(this.robotY)).normalize();this.robotZ=this.robotX.clone().cross(this.robotY).normalize();}
  canonical(points){
    if(!points||points.length!==21||points.some(p=>!(Array.isArray(p)?p:[p.x,p.y,p.z]).every(Number.isFinite)))return null;
    const p=points.map(x=>Array.isArray(x)?V(x):new T.Vector3(x.x,x.y,x.z));
    const y=p[9].clone().sub(p[0]).normalize(),x=p[5].clone().sub(p[17]);x.addScaledVector(y,-x.dot(y)).normalize();const z=x.clone().cross(y).normalize().multiplyScalar(this.handedness==='Left'?-1:1);
    if(x.length()<.9||y.length()<.9)return null;
    return p.map(v=>{const d=v.clone().sub(p[0]);return this.robotX.clone().multiplyScalar(d.dot(x)).addScaledVector(this.robotY,d.dot(y)).addScaledVector(this.robotZ,d.dot(z));});
  }
  calibrate(points){const p=this.canonical(points);if(!p)return false;this.calibration=FINGERS.map(([name,a,b,base])=>{const rb=V(this.kin.neutral['right_'+base]),rt=V(this.kin.neutral['right_'+name+'_fingertip']);let length=0;for(let k=a;k<b;k++)length+=p[k].distanceTo(p[k+1]);const scale=clamp(rb.distanceTo(rt)/Math.max(length,.015),.5,2.5),rot=new T.Quaternion().setFromUnitVectors(p[b].clone().sub(p[a]).normalize(),rt.clone().sub(rb).normalize());return {scale,rot,base:rb};});this.vectorCalibration=null;const raw=this.rawVectors(p);this.vectorCalibration=raw.map((v,i)=>{const pair=this.kin.data.targets[i],robot=V(this.kin.neutral[pair.task]).sub(V(this.kin.neutral[pair.origin])),human=V(v);return {scale:robot.length()/Math.max(human.length(),1e-5),rot:new T.Quaternion().setFromUnitVectors(human.normalize(),robot.normalize())};});return true;}
  targets(points){const p=this.canonical(points);if(!p)return null;if(!this.calibration)this.calibrate(points);return this.rawVectors(p).map((v,i)=>{const c=this.vectorCalibration?.[i];return c?V(v).applyQuaternion(c.rot).multiplyScalar(c.scale).toArray():v;});}
  rawVectors(p){const out=p.map(x=>x.clone());out[0].set(0,0,0);
    FINGERS.forEach(([_,a,b],i)=>{const c=this.calibration[i];for(let k=a;k<=b;k++)out[k]=p[k].clone().sub(p[a]).applyQuaternion(c.rot).multiplyScalar(c.scale).add(c.base);});
    return this.kin.data.targets.map(t=>out[t.humanTask].clone().sub(out[t.humanOrigin]).toArray());
  }
}
export function poseFromCurls(data,curls,spread=0){return data.dofNames.map(name=>{const f=['thumb','index','middle','ring','pinky'].findIndex(f=>name.includes(f)),c=curls[f]||0;let q=0;if(name.includes('CMC_FE'))q=c*.85;else if(name.includes('CMC_AA'))q=c*.48;else if(name.includes('MCP_FE'))q=c*1.05;else if(name.endsWith('PIP'))q=c*1.25;else if(name.endsWith('DIP')||name.endsWith('_IP'))q=c*.8;else if(name.endsWith('pinky_CMC'))q=c*.35;else if(name.includes('MCP_AA'))q=(f-2)*spread*.14;const j=data.joints.find(j=>j.name===name);return clamp(q,j.lower,j.upper);});}
