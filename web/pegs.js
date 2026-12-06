import * as T from 'three';
// Metres, Y up. All pieces share a narrow stem and a generous exposed grip.
export const PEG={centerY:.106,stemBottom:-.100,stemTop:-.047,radius:.023,halfHeight:.050,socketTop:.044,clearY:.149};
export const PEG_NAMES={cylinder:'圆柱',capsule:'圆头柱',hex:'六棱柱',bead:'圆珠柱'};
const mesh=(geometry,material,y=0)=>{const m=new T.Mesh(geometry,material);m.position.y=y;m.castShadow=true;m.receiveShadow=true;return m;};
export function pegMesh(kind,color){
 const root=new T.Group(),material=new T.MeshStandardMaterial({color,roughness:.43,metalness:.05}),trim=new T.MeshStandardMaterial({color:'#f5e8c6',roughness:.7});
 root.add(mesh(new T.CylinderGeometry(.011,.011,.053,20),new T.MeshStandardMaterial({color:'#8b7351',roughness:.8}),-.0735));
 if(kind==='capsule')root.add(mesh(new T.CapsuleGeometry(.023,.054,8,24),material));
 else if(kind==='bead'){
  root.add(mesh(new T.CylinderGeometry(.018,.018,.082,24),material));
  for(const y of [-.028,0,.028])root.add(mesh(new T.SphereGeometry(.024,24,16),material,y));
 }else root.add(mesh(new T.CylinderGeometry(.023,.023,.100,kind==='hex'?6:32),material));
 // A contrasting middle band identifies the grasp height, without altering collisions.
 const band=new T.Mesh(new T.TorusGeometry(kind==='bead'?.0245:.0235,.0013,6,40),trim);band.rotation.x=Math.PI/2;root.add(band);
 return root;
}
export function socketMesh(color){
 const root=new T.Group(),dark=new T.MeshStandardMaterial({color:'#53665a',roughness:.85}),accent=new T.MeshStandardMaterial({color,roughness:.7});
 root.add(mesh(new T.CylinderGeometry(.043,.046,.008,40),dark,.004));
 const shape=new T.Shape();shape.absarc(0,0,.026,0,Math.PI*2,false);const hole=new T.Path();hole.absarc(0,0,.014,0,Math.PI*2,true);shape.holes.push(hole);
 const sleeve=mesh(new T.ExtrudeGeometry(shape,{depth:.036,bevelEnabled:false,curveSegments:32}),accent,.044);sleeve.rotation.x=Math.PI/2;root.add(sleeve);
 const rim=mesh(new T.TorusGeometry(.020,.003,8,40),accent,.044);rim.rotation.x=Math.PI/2;root.add(rim);
 return root;
}
