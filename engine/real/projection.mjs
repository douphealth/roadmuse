/* Faithful photography: rotate panoramas about their capture point, crop flat photos uniformly.
   Never infer depth or stretch a photographed object to fill a missing viewpoint. */
import {clamp,smooth} from './chain.mjs';
export function crop(photoAspect,screenAspect){
  return [Math.min(1,screenAspect/photoAspect),Math.min(1,photoAspect/screenAspect)];
}
export function photoMix(t,gap,pace){
  // Keep the overlap brief: long dissolves between distinct capture points produce ghost buildings.
  const width=clamp(pace*.22/Math.max(1,gap),.2,.45);
  return smooth(t,.5-width/2,.5+width/2);
}
export const photoZoom=(t,calm=false)=>calm?1:1+.018*clamp(t,0,1);
export function field(aspect){const fy=Math.tan(55*Math.PI/360),fx=Math.min(fy*aspect,Math.tan(50*Math.PI/180));return [fx,fx/aspect]}
/* Panoramax records camera pitch and roll in degrees. Undo that pose in the camera axes,
   after yaw: the operation is a rigid rotation, never a depth-dependent deformation. */
export function cameraPose(properties={}){
  const angle=(key,most)=>{const v=properties[key];return typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=most?-v*Math.PI/180:0};
  return [angle('pers:pitch',90),angle('pers:roll',180)];
}
