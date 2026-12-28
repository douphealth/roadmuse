import test from 'node:test';
import assert from 'node:assert/strict';
import {crop,field,photoMix,photoZoom} from '../public/engine/real/projection.mjs';
import {Frame,makeCurve} from '../public/engine/world/util.mjs';

test('Street photographs keep their proportions on portrait, landscape and ultrawide screens',()=>{
  for(const image of [1.33,1.6,1.78,2])for(const screen of [390/844,844/390,1280/1800,2560/1080]){
    const [x,y]=crop(image,screen);
    assert.ok(x>0&&x<=1&&y>0&&y<=1);
    // Equal distances in the source photograph have equal horizontal and vertical screen scale.
    assert.ok(Math.abs((x/y)*image-screen)<1e-10,`image ${image}, screen ${screen}`);
    assert.ok(x===1||y===1,'only crop; never invent pixels beyond the photo');
  }
});
test('Panoramas use a rectilinear camera with bounded field of view, not a depth mesh',()=>{
  for(const aspect of [.46,.71,1,1.6,2.4]){
    const [x,y]=field(aspect);assert.ok(Math.abs(x/y-aspect)<1e-10);
    assert.ok(2*Math.atan(x)<=100*Math.PI/180+1e-10);
    assert.ok(2*Math.atan(y)<=55*Math.PI/180+1e-10);
  }
});
test('Photo transitions progress continuously, finish at the next capture, and never reverse',()=>{
  for(const speed of [0,4,14,30])for(const gap of [5,10,24,48]){
    assert.equal(photoMix(0,gap,speed),0);assert.equal(photoMix(1,gap,speed),1);
    let last=0;for(let i=0;i<=1000;i++){const value=photoMix(i/1000,gap,speed);assert.ok(value>=last&&value-last<.008);last=value}
  }
});
test('Distinct captures overlap for less than half their interval, avoiding prolonged ghosting',()=>{
  for(const speed of [0,4,14,30])for(const gap of [5,10,24,48]){
    assert.equal(photoMix(.27,gap,speed),0);
    assert.equal(photoMix(.73,gap,speed),1);
  }
});
test('Reduced motion removes synthetic zoom; normal photo motion is bounded to 1.8 percent',()=>{
  for(const t of [-1,0,.5,1,2]){assert.equal(photoZoom(t,true),1);assert.ok(photoZoom(t)>=1&&photoZoom(t)<=1.018)}
});
test('City avenues use their mapped lane count, while paths stay narrow',()=>{
  const coords=[[2.30,48.87],[2.30,48.88]],length=100,ms=[0,length],frame=new Frame(...coords[0]);
  const curve=(lanes,use='road',cls='primary')=>makeCurve(coords,ms,length,frame,{edges:[{from:0,to:length,lanes,use,cls}]},'auto');
  assert.ok(Math.abs(curve(4).width[25]-14)<1e-6,'four lanes are not a two-lane country road');
  assert.ok(Math.abs(curve(1).width[25]-6.9)<1e-6,'no guessed extra lanes');
  assert.ok(Math.abs(curve(4,'cycleway').width[25]-2.6)<1e-6,'lane metadata cannot widen a cycleway');
});

test('Recorded camera tilt is undone as a rigid rotation, including the Paris bicycle panorama',async()=>{
  const {cameraPose}=await import('../public/engine/real/projection.mjs');
  const [pitch,roll]=cameraPose({'pers:pitch':-17,'pers:roll':7.9});
  assert.ok(Math.abs(pitch-17*Math.PI/180)<1e-10);
  assert.ok(Math.abs(roll+7.9*Math.PI/180)<1e-10);
  assert.deepEqual(cameraPose(),[0,0]);
  assert.deepEqual(cameraPose({'pers:pitch':NaN,'pers:roll':Infinity}),[0,0]);
  assert.deepEqual(cameraPose({'pers:pitch':'-17','pers:roll':999}),[0,0]);
});
