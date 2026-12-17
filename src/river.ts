import * as T from 'three'
import {conditions,type Preset,type Weather} from './climate'

// Reflect the eye and its basis across the harbour datum. Reproject with
// this exact matrix between captures so camera motion doesn't drag the image.
export function mirrorView(camera:T.PerspectiveCamera,mirror:T.PerspectiveCamera,point=new T.Vector3(),up=new T.Vector3(0,1,0)){
  const forward=camera.getWorldDirection(new T.Vector3())
  forward.reflect(up)
  mirror.position.copy(camera.position).sub(point).reflect(up).add(point)
  mirror.up.set(0,1,0).applyQuaternion(camera.quaternion)
  mirror.up.reflect(up)
  mirror.lookAt(forward.add(mirror.position))
  mirror.projectionMatrix.copy(camera.projectionMatrix)
  mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
  mirror.updateMatrixWorld()
}

export function harbour(){
  const mirror=new T.PerspectiveCamera()
  mirror.layers.set(1)
  const target=new T.WebGLRenderTarget(1,1)
  const uniforms={
    citySurface:{value:new T.Vector2()},riverTime:{value:0},riverSun:{value:new T.Vector3()},
    riverLight:{value:new T.Vector4()},riverImage:{value:target.texture},
    riverMatrix:{value:new T.Matrix4()},riverStrength:{value:0},
    riverWakes:{value:[new T.Vector3(),new T.Vector3()]}
  }
  let elapsed=Infinity,enabled=true
  function set(mode:Preset,weather?:Weather){
    const c=conditions(mode,weather)
    uniforms.riverSun.value.copy(c.direction)
    uniforms.riverLight.value.set(c.daylight,c.warm,c.cloud,Number(c.wet&&!c.snowy))
    elapsed=Infinity
  }
  set('Daylight')
  return {uniforms,set,toggle(on:boolean){enabled=on;elapsed=Infinity},
    update(dt:number,renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,visible:boolean,frozen=false){
      if(!frozen)uniforms.riverTime.value+=dt
      elapsed+=dt
      const strength=enabled&&visible?1-T.MathUtils.smoothstep(camera.position.y,680,1250):0
      uniforms.riverStrength.value=strength
      if(!strength){elapsed=Infinity;return}
      if(elapsed<1/15)return
      elapsed=0
      const scale=Math.min(1,896/Math.max(renderer.domElement.width,renderer.domElement.height))
      target.setSize(Math.max(1,Math.round(renderer.domElement.width*scale)),Math.max(1,Math.round(renderer.domElement.height*scale)))
      mirrorView(camera,mirror)
      uniforms.riverMatrix.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
      const previous=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(target)
        renderer.render(scene,mirror)
      }finally{renderer.setRenderTarget(previous)}
    },
    dispose(){target.dispose()}
  }
}

export type RiverUniforms=ReturnType<typeof harbour>['uniforms']

// Slopes rather than displaced vertices keep the surveyed shoreline intact.
// Each octave fades independently as its wavelength approaches a pixel.
export const waterShader=`
uniform float riverTime,riverStrength;
uniform vec3 riverSun,riverWakes[2];
uniform vec4 riverLight;
uniform mat4 riverMatrix;
uniform sampler2D riverImage;
vec3 waterLight(vec2 p,float px,vec3 body){
  float day=riverLight.x,warm=riverLight.y,cloud=riverLight.z,rain=riverLight.w;
  float t=riverTime*(.58+.35*rain);
  vec2 drift=p+vec2(.34,-.16)*t;
  float chop=grain(drift*.17,px*.17);
  float a=sin(dot(p,vec2(.52,1.1))+t*1.35+chop*3.);
  float b=sin(dot(p,vec2(-1.7,.54))-t*1.83+a*1.2);
  vec2 slope=vec2(a,b)*.038*(1.-smoothstep(.3,2.,px));
  slope+=vec2(chop,grain(drift*.093+8.,px*.093))*.11;
  slope+=vec2(grain(drift*.94,px),grain(drift*1.64,px*1.64))*(.15+.23*rain);
  vec3 eye=normalize(cameraPosition-vec3(p.x,0.,p.y));
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  float grazing=pow(1.-clamp(dot(eye,n),0.,1.),3.);
  vec3 ray=reflect(-eye,n);
  float sun=max(dot(ray,riverSun),0.);
  vec3 tint=mix(vec3(1.,.91,.73),vec3(1.,.44,.14),warm);
  vec3 sky=mix(vec3(.32,.54,.79),vec3(.55,.61,.66),cloud);
  sky=mix(vec3(.023,.042,.083),sky,day)+tint*warm*pow(sun,6.);
  vec4 projected=riverMatrix*vec4(p.x,0.,p.y,1.);
  vec2 uv=projected.xy/max(.01,projected.w)*.5+.5+slope*vec2(.045,.15);
  vec2 border=min(uv,1.-uv);
  float weight=riverStrength*smoothstep(0.,.04,min(border.x,border.y));
  vec3 reflected=mix(sky,texture2D(riverImage,uv).rgb,weight);
  vec3 water=mix(body*vec3(.28,.48,.54),reflected,.19+.62*grazing);
  water+=tint*(pow(sun,390.)*5.+.32*pow(sun,41.))*day*(1.-cloud*cloud)*smoothstep(0.,.08,riverSun.y);
  for(int i=0;i<2;i++){
    vec3 ferry=riverWakes[i];
    vec2 d=p-ferry.xy;
    float trail=-d.y*sign(ferry.z);
    float spread=abs(d.x)-3.5-trail*.19;
    float foam=1.-smoothstep(.3,1.6+px+max(trail,0.)*.025,abs(spread));
    foam*=smoothstep(0.,11.,trail)*(1.-smoothstep(14.,86.,trail));
    water+=vec3(.54,.72,.74)*foam*abs(ferry.z)*(.1+day)*(.54+chop);
  }
  return water;
}
`
