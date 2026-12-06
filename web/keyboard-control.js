const directions={KeyA:[-1,0,0],ArrowLeft:[-1,0,0],KeyD:[1,0,0],ArrowRight:[1,0,0],KeyW:[0,0,-1],ArrowUp:[0,0,-1],KeyS:[0,0,1],ArrowDown:[0,0,1],KeyQ:[0,-1,0],KeyE:[0,1,0]};
export class WristKeyboard {
 constructor(){this.keys=new Set();}
 accepts(code){return !!directions[code]||code==='ShiftLeft'||code==='ShiftRight';}
 down(code){if(this.accepts(code))this.keys.add(code);}
 up(code){this.keys.delete(code);}
 clear(){this.keys.clear();}
 velocity(speed=.12){
  // Alias keys represent the same direction, never an extra speed boost.
  const active=new Set([...this.keys].map(k=>directions[k]?.join(',')).filter(Boolean)),v=[0,0,0];
  for(const direction of active)direction.split(',').forEach((n,i)=>v[i]+=Number(n));
  const length=Math.hypot(...v),scale=length?speed*((this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')) ? .25 : 1)/length:0;
  return {x:v[0]*scale,y:v[1]*scale,z:v[2]*scale};
 }
}
