export const LEVELS = [
  {name:'初次接触',subtitle:'大球 · 高摩擦',radius:.026,friction:1.05,hold:5,offset:0,color:'#d5a34a'},
  {name:'指间平衡',subtitle:'小球 · 标准摩擦',radius:.021,friction:.72,hold:6,offset:.006,color:'#629487'},
  {name:'轻巧守护',subtitle:'小球 · 低摩擦',radius:.018,friction:.38,hold:7,offset:-.008,color:'#a58cb7'}
];
// Time is simulated time. No score is accrued while paused, hidden, in replay,
// or without a fresh calibrated camera observation.
export class HoldChallenge {
  constructor(){this.reset();}
  reset(){this.status='ready';this.elapsed=0;this.stable=0;this.longest=0;this.reason='';this.level=0;this.source='manual';}
  start(level,source){this.reset();this.level=level;this.source=source;this.status='running';}
  cancel(reason='本轮已结束'){if(this.status==='running'){this.status='cancelled';this.reason=reason;}}
  step(dt,{position,velocity,contacts,fingerContacts=0,inputReady=true}){
    if(this.status!=='running')return;
    if(!inputReady){this.stable=0;this.reason='等待手部回到画面';return;}
    this.elapsed+=dt;
    const p=position,v=velocity;
    if(!p||!v||![p.x,p.y,p.z,v.x,v.y,v.z].every(Number.isFinite)){this.cancel('物体状态不可用，请重新开始');return;}
    if(p.y<.065||Math.abs(p.x)>.19||Math.abs(p.z)>.24){this.status='failed';this.reason='小球掉落了，再试一次';this.stable=0;return;}
    const steady=contacts>0&&fingerContacts>0&&p.y>.115&&p.y<.24&&Math.abs(p.x)<.085&&p.z>-.105&&p.z<.095&&Math.hypot(v.x,v.y,v.z)<.10;
    this.stable=steady?this.stable+dt:0;this.longest=Math.max(this.longest,this.stable);
    this.reason=steady?'稳住，继续保持':'轻轻收拢，让小球安定下来';
    if(this.stable+1e-8>=LEVELS[this.level].hold){this.status='won';this.reason='接住了！这一刻很稳。';}
    else if(this.elapsed>=30){this.status='failed';this.reason='时间到了，再调整一下手型';}
  }
}
