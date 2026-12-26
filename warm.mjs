/* Everything the graphics card needs for a scene is made ready beside the page, and each material is then tried out on a single point, one for each frame.
   Without this the first look from inside the vehicle, or the first picture in a mirror, would hold up the ride for a second or two. */
const LAYER=30,breath=()=>new Promise(ok=>{let done=false;const go=()=>{if(!done){done=true;ok()}};requestAnimationFrame(go);setTimeout(go,120)});
/* list: [{scene,camera,target?}] ; stop() -> true ends it early ; draw:false = programs only */
export async function warm(renderer,list,{stop=()=>false,draw=true}={}){
  const under=(target,fn)=>{const old=renderer.getRenderTarget();renderer.setRenderTarget(target||null);try{return fn()}finally{renderer.setRenderTarget(old)}};
  await Promise.all(list.map(q=>under(q.target,()=>renderer.compileAsync(q.scene,q.camera))));
  for(const p of [...renderer.info.programs]){if(stop())return;const t=performance.now();p.getUniforms();if(performance.now()-t>3)await breath()}
  if(draw)for(const {scene,camera,target} of list){
    const seen=new Set(),each=[],lamps=[];scene.traverseVisible(o=>{if(o.isLight)lamps.push(o);if(!(o.isMesh||o.isPoints||o.isLine)||!o.material)return;const k=[].concat(o.material).map(m=>m.uuid).join()+(o.isInstancedMesh?'i':'');if(!seen.has(k)){seen.add(k);each.push(o)}});
    for(const o of each){await breath();if(stop())return;
      const mask=camera.layers.mask,sh=renderer.shadowMap,auto=sh.autoUpdate,need=sh.needsUpdate,clear=renderer.autoClear,cull=o.frustumCulled,cut=renderer.getScissorTest();
      sh.autoUpdate=sh.needsUpdate=false;renderer.autoClear=false;o.frustumCulled=false;o.layers.enable(LAYER);for(const l of lamps)l.layers.enable(LAYER);camera.layers.set(LAYER);
      try{under(target,()=>{if(!target){renderer.setScissorTest(true);renderer.setScissor(0,0,1,1)}renderer.render(scene,camera)})}
      finally{if(!target)renderer.setScissorTest(cut);camera.layers.mask=mask;o.layers.disable(LAYER);for(const l of lamps)l.layers.disable(LAYER);o.frustumCulled=cull;renderer.autoClear=clear;sh.autoUpdate=auto;sh.needsUpdate=need}}}
}