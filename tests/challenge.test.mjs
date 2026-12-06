import assert from 'node:assert/strict';
import {HoldChallenge,LEVELS} from '../web/challenge.js';
const cases=[];function test(name,f){f();cases.push({name,passed:true});}
const held={position:{x:0,y:.16,z:0},velocity:{x:0,y:0,z:0},contacts:1,fingerContacts:1};
function tick(c,secs,s=held){for(let i=0;i<Math.round(secs*120);i++)c.step(1/120,s);}
test('all levels require their continuous hold duration',()=>{for(let l=0;l<3;l++){const c=new HoldChallenge();c.start(l,'manual');tick(c,LEVELS[l].hold-.1);assert.equal(c.status,'running');tick(c,.11);assert.equal(c.status,'won');}});
test('resting on the open palm alone cannot complete the challenge',()=>{const c=new HoldChallenge();c.start(0,'manual');tick(c,6,{...held,fingerContacts:0});assert.equal(c.status,'running');assert.equal(c.stable,0);});
test('contact interruption resets progress rather than accumulating separate holds',()=>{const c=new HoldChallenge();c.start(0,'manual');tick(c,3);tick(c,.1,{...held,contacts:0});tick(c,3);assert.equal(c.status,'running');assert(c.stable<3.01);});
test('fast or out-of-palm contact never counts as stable',()=>{for(const s of [{...held,velocity:{x:.3,y:0,z:0}},{...held,position:{x:.12,y:.16,z:0}},{...held,position:{x:0,y:.05,z:0}}]){const c=new HoldChallenge();c.start(0,'manual');tick(c,6,s);assert.notEqual(c.status,'won');assert.equal(c.stable,0);}});
test('tracking loss resets hold and accrues neither success nor timeout',()=>{const c=new HoldChallenge();c.start(0,'camera');tick(c,3);const elapsed=c.elapsed;tick(c,10,{...held,inputReady:false});assert.equal(c.stable,0);assert.equal(c.elapsed,elapsed);tick(c,2);assert.equal(c.status,'running');});
test('drop and timeout have distinct failure states; terminal score stays fixed',()=>{const c=new HoldChallenge();c.start(0,'manual');tick(c,.1,{...held,position:{x:0,y:.01,z:0}});assert.equal(c.status,'failed');const t=c.elapsed;tick(c,10);assert.equal(c.elapsed,t);c.start(0,'manual');tick(c,31,{...held,contacts:0});assert.equal(c.status,'failed');assert.match(c.reason,/时间/);});
test('cancelled runs and invalid state cannot produce a success',()=>{const c=new HoldChallenge();c.start(0,'manual');c.cancel();tick(c,10);assert.equal(c.status,'cancelled');c.start(0,'manual');tick(c,.1,{...held,position:{x:NaN,y:.2,z:0}});assert.equal(c.status,'cancelled');});
console.log(JSON.stringify(cases,null,2));
