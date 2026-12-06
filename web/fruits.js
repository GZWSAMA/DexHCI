import * as T from 'three';
export function fruitMesh(kind,color){
 const root=new T.Group();const material=new T.MeshStandardMaterial({color,roughness:.43,metalness:.04});
 if(kind==='apple'){
  const geometry=new T.SphereGeometry(.027,32,24);const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),lobe=1+.035*Math.cos(5*a);p.setXYZ(i,x*lobe,y*.94-Math.max(0,y-.017)*.25,z*lobe);}geometry.computeVertexNormals();root.add(new T.Mesh(geometry,material));
  const stem=new T.Mesh(new T.CylinderGeometry(.0015,.002,.013,8),new T.MeshStandardMaterial({color:'#61432a'}));stem.position.y=.029;stem.rotation.z=-.2;root.add(stem);
  const leaf=new T.Mesh(new T.SphereGeometry(.008,12,8),new T.MeshStandardMaterial({color:'#487641',roughness:.8}));leaf.scale.set(1,.1,.5);leaf.position.set(.007,.032,0);leaf.rotation.z=.3;root.add(leaf);
 }else{
  const curve=new T.CatmullRomCurve3([new T.Vector3(-.047,.014,0),new T.Vector3(-.026,-.008,0),new T.Vector3(0,-.014,0),new T.Vector3(.026,-.008,0),new T.Vector3(.047,.014,0)]);
  const geometry=new T.TubeGeometry(curve,24,.011,12,false),p=geometry.attributes.position;
  for(let ring=0;ring<=24;ring++){const u=ring/24,c=curve.getPointAt(u),factor=.52+.48*Math.sin(Math.PI*u);for(let j=0;j<=12;j++){const i=ring*13+j;const v=new T.Vector3().fromBufferAttribute(p,i).sub(c).multiplyScalar(factor).add(c);p.setXYZ(i,v.x,v.y,v.z);}}
  geometry.computeVertexNormals();root.add(new T.Mesh(geometry,material));
  for(const sign of [-1,1]){const tip=new T.Mesh(new T.CylinderGeometry(.003,.004,.009,8),new T.MeshStandardMaterial({color:'#78602c'}));tip.position.set(sign*.048,.017,0);tip.rotation.z=-sign*.6;root.add(tip);}
 }
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});return root;
}
export function makeBasket(){
 const group=new T.Group(),material=new T.MeshStandardMaterial({color:'#b98b56',roughness:.95}),dark=new T.MeshStandardMaterial({color:'#8d653e',roughness:.95});
 const bottom=new T.Mesh(new T.CylinderGeometry(.084,.078,.009,48),material);bottom.position.y=.008;bottom.receiveShadow=true;group.add(bottom);
 for(const y of [.018,.029,.04,.051,.062,.072]){const ring=new T.Mesh(new T.TorusGeometry(.083,.0028,6,64),y===.072?dark:material);ring.rotation.x=Math.PI/2;ring.position.y=y;group.add(ring);}
 for(let i=0;i<32;i++){const a=i*Math.PI/16;const bar=new T.Mesh(new T.BoxGeometry(.0035,.064,.0045),material);bar.position.set(Math.cos(a)*.083,.039,Math.sin(a)*.083);bar.rotation.y=-a;group.add(bar);}
 group.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});return group;
}
