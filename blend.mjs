/* Real photographs lie on a canvas under the 3D one. The veil makes what has been drawn so far see-through (1 = as it was, 0 = gone), so the 3D land
   gives way to the photographs and comes back, while the vehicle, drawn afterwards, stays solid. */
import {Mesh,PlaneGeometry,ShaderMaterial,Scene,Camera,CustomBlending,AddEquation,ZeroFactor,SrcAlphaFactor,Vector3,Color} from './lib/three.mjs';
export function makeVeil(renderer){
  const mat=new ShaderMaterial({uniforms:{a:{value:1}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform float a;void main(){gl_FragColor=vec4(0.,0.,0.,a);}',transparent:true,depthTest:false,depthWrite:false,toneMapped:false,blending:CustomBlending,blendEquation:AddEquation,blendSrc:ZeroFactor,blendDst:SrcAlphaFactor});
  const geo=new PlaneGeometry(2,2),mesh=new Mesh(geo,mat),scene=new Scene(),cam=new Camera(),was=new Color();mesh.frustumCulled=false;scene.add(mesh);
  return {
    draw(a){mat.uniforms.a.value=a;const k=renderer.autoClear;renderer.autoClear=false;renderer.render(scene,cam);renderer.autoClear=k},
    clear(){renderer.setRenderTarget(null);renderer.getClearColor(was);const a=renderer.getClearAlpha();renderer.setClearColor(0,0);renderer.clear(true,true,true);renderer.setClearColor(was,a)},
    dispose(){geo.dispose();mat.dispose()}
  }
}
/* the light in the vehicle while a photograph taken by day is outside */
export const PHOTO_LIGHT={dir:new Vector3(-.35,.8,-.48).normalize(),color:new Color(1,.95,.86),intensity:2.6,fill:new Color(.62,.72,.86),horizon:new Color(.78,.82,.85)};
/* does the photograph lead at this metre? It needs good cover to begin and lets go only when the cover is really poor, so that it does not flicker */
export function chooser(real){let on=false;return m=>{const q=Number(real?.available?.(m))||0;on=q>(on?.25:.36);return on}}
/* metres to the next stretch with photographs, or null */
export const nextPhotos=(cover,m)=>{const c=(cover||[]).find(c=>c.to>m&&c.quality!==0);return c?Math.max(0,c.from-m):null};
