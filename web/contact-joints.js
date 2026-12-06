import * as T from 'three';

// The retargeter owns state.target. Only the executed joint angles are limited
// here: each joint may move until its descendant collision hulls touch a peg.
export function createContactJoints({state,kin,bodies}){
 const tolerance=.00015,indices=new Map(Object.entries(kin.links).map(([name,link])=>[link,kin.ancestors[name]]));
 const descendants=kin.names.map((_,i)=>bodies.filter(b=>indices.get(b.link).includes(i)));
 const point=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3();
 let limited=[];
 function advance(dt,objects,held,wristDelta){
  limited=[];
  const next=state.q.map((q,i)=>q+Math.max(-4*dt,Math.min(4*dt,state.target[i]-q)));
  const moving=next.map((q,i)=>Math.abs(q-state.q[i])>1e-12?i:-1).filter(i=>i>=0);
  if(!moving.length)return;
  kin.forward(state.q);
  const parts=[];
  for(const o of objects){
   if(o.releaseClearance)continue;
   const center=new T.Vector3().copy(o.body.translation());if(o===held)center.add(wristDelta);
   if(center.distanceTo(kin.root.position)>.30)continue;
   for(const c of o.colliders){const position=new T.Vector3().copy(c.translation());if(o===held)position.add(wristDelta);parts.push({shape:c.shape,position,rotation:new T.Quaternion().copy(c.rotation())});}
  }
  if(!parts.length){state.q.splice(0,state.q.length,...next);return;}
  const records=new Map(bodies.map(b=>[b,{nativePosition:new T.Vector3().copy(b.collider.translation()),nativeRotation:new T.Quaternion().copy(b.collider.rotation()),position:new T.Vector3().copy(b.collider.translationWrtParent()),rotation:new T.Quaternion().copy(b.collider.rotationWrtParent()),parts:parts.filter(part=>part.position.distanceTo(new T.Vector3().setFromMatrixPosition(b.link.matrixWorld))<b.contactRadius+.13)}]));
  function depths(links){
   const out=[];
   for(const b of links){
    const local=records.get(b);
    b.link.matrixWorld.decompose(point,rotation,scale);
    point.add(local.position.clone().applyQuaternion(rotation));rotation.multiply(local.rotation);
    // Query the native collider at its existing pose. Transforming the other
    // shape by current * inverse(predicted) is exactly the same relative query,
    // and avoids rebuilding the manufacturer's large convex hull every trial.
    const relative=local.nativeRotation.clone().multiply(rotation.clone().invert());
    for(const part of local.parts){
     const p=part.position.clone().sub(point).applyQuaternion(relative).add(local.nativePosition);
     const r=relative.clone().multiply(part.rotation);
     const hit=b.collider.contactShape(part.shape,p,r,0);
     out.push(hit?Math.max(0,-hit.distance):0);
    }
   }
   return out;
  }
  const safe=(test,base)=>test.every((d,i)=>d<=Math.max(tolerance,base[i])+1e-9);
  const base=depths(bodies);kin.forward(next);
  if(safe(depths(bodies),base)){state.q.splice(0,state.q.length,...next);return;}
  kin.forward(state.q);
  // Coordinate advancement lets a blocked proximal joint stop while the other
  // joints still wrap around the object. Separating motion is always allowed.
  for(const i of moving){
   const links=descendants[i],base=depths(links),start=state.q[i],delta=next[i]-start,j=kin.joints[kin.names[i]];
   const apply=f=>{j.g.quaternion.copy(j.zero).multiply(new T.Quaternion().setFromAxisAngle(j.axisV,start+delta*f));j.g.updateMatrixWorld(true);};
   apply(1);
   if(safe(depths(links),base)){state.q[i]=next[i];continue;}
   // At a settled contact even a tiny inward step is blocked. Avoid nine
   // redundant shape queries per joint on every 120 Hz tick in that case.
   apply(1/512);
   if(!safe(depths(links),base)){apply(0);limited.push(kin.names[i]);continue;}
   let lo=1/512,hi=1;
   for(let k=0;k<9;k++){const mid=(lo+hi)/2;apply(mid);if(safe(depths(links),base))lo=mid;else hi=mid;}
   apply(lo);state.q[i]=start+delta*lo;limited.push(kin.names[i]);
  }
 }
 return {advance,get limited(){return limited;}};
}
