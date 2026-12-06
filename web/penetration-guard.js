import * as T from 'three';
// Permit only small corrections around the initial grasp point, which follows
// wrist translation. The fixed reference prevents accumulated outward drift.
export function createPenetrationGuard({world,kin,bodies}){
 const tolerance=.0006,margin=.00025,maxDrift=.003,contactGap=.002;
 return function protect(o,reference=new T.Vector3().copy(o.body.translation())){
  const origin=new T.Vector3().copy(o.body.translation());
  const parts=o.colliders.map(c=>({shape:c.shape,offset:new T.Vector3().copy(c.translation()).sub(origin),rotation:c.rotation()}));
  const nearby=bodies.filter(b=>origin.distanceTo(new T.Vector3().copy(b.body.translation()))<.16+b.contactRadius);
  function evaluate(position){
   let depth=0,cost=0;const hits=[],fingers=new Set();
   for(const b of nearby)for(const part of parts){
    const hit=b.collider.contactShape(part.shape,position.clone().add(part.offset),part.rotation,contactGap);
    if(!hit)continue;
    const finger=b.link.name.match(/^right_(thumb|index|middle|ring|pinky)_/)?.[1];
    if(finger&&hit.distance<=contactGap)fingers.add(finger);
    if(hit.distance<-tolerance){const d=-hit.distance;depth=Math.max(depth,d);cost+=d*d;hits.push({normal:new T.Vector3().copy(hit.normal1),depth:d});}
   }
   return {position,depth,cost,hits,fingers:fingers.size};
  }
  let best=evaluate(origin.clone()),initial=best.depth;
  for(let iter=0;iter<12&&best.depth>tolerance;iter++){
   const deepest=best.hits.reduce((a,b)=>a.depth>b.depth?a:b),mean=new T.Vector3();
   for(const h of best.hits)mean.addScaledVector(h.normal,h.depth);
   mean.multiplyScalar(1/best.hits.length).clampLength(0,.002);
   let next=best;
   for(const delta of [deepest.normal.clone().multiplyScalar(Math.min(deepest.depth+margin,.002)),mean]){
    const position=best.position.clone().add(delta).sub(reference).clampLength(0,maxDrift).add(reference);
    const test=evaluate(position);if(test.cost<next.cost)next=test;
   }
   if(next===best)break;best=next;
  }
  const drift=best.position.distanceTo(reference),palmSide=kin.root.worldToLocal(best.position.clone()).x>=.03;
  const accepted=best.depth<=tolerance&&drift<=maxDrift+1e-7&&palmSide&&best.fingers>=2;
  // Reject before moving anything when the pose cannot contain the object.
  // The caller releases the constraint; gravity and world contacts continue.
  const correction=accepted?best.position.distanceTo(origin):0;
  if(correction>1e-7){
   o.body.setTranslation(best.position,true);
   const velocity=new T.Vector3().copy(o.body.linvel()),direction=best.position.clone().sub(origin).normalize(),inward=velocity.dot(direction);
   if(inward<0)velocity.addScaledVector(direction,-inward);
   o.body.setLinvel(velocity,true);world.propagateModifiedBodyPositionsToColliders();
  }
  return {accepted,reason:accepted?null:best.fingers<2?'no-contact':'no-space',initialDepth:initial,depth:best.depth,correction,drift,fingers:best.fingers};
 };
}
