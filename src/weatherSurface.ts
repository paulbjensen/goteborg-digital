import * as T from 'three'
import {frame} from './route'
import {mirrorView} from './river'

export const finishes=['Automatic','Dry','Wet','Snow'] as const
export type Finish=typeof finishes[number]

export function surfaceState(mode:Finish,wet:boolean,snowy:boolean){
  if(mode==='Automatic')return snowy?'Snow':wet?'Wet':'Dry'
  return mode
}

// The vehicle is on a raised road, so reflecting at the river datum
// would put the reflected skyline metres below the wheels.
export function roadMirror(){
  const target=new T.WebGLRenderTarget(1,1)
  const camera=new T.PerspectiveCamera()
  camera.layers.set(1)
  const uniforms={
    asphaltImage:{value:target.texture},
    asphaltProject:{value:new T.Matrix4()},
    asphaltStrength:{value:0}
  }
  let elapsed=Infinity
  return {uniforms,dispose(){target.dispose()},
    update(dt:number,renderer:T.WebGLRenderer,scene:T.Scene,eye:T.PerspectiveCamera,deck:T.Group,distance:number|undefined){
      elapsed+=dt
      if(distance===undefined){
        uniforms.asphaltStrength.value=0
        elapsed=Infinity
        return
      }
      const {point,up}=frame(distance)
      const height=eye.position.y-point.y
      if(height>16||height<0){
        uniforms.asphaltStrength.value=0
        elapsed=Infinity
        return
      }
      if(elapsed<1/24)return
      elapsed=0
      const {width,height:h}=renderer.domElement
      const scale=Math.min(1,768/Math.max(width,h))
      target.setSize(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(h*scale)))
      mirrorView(eye,camera,point,up)
      uniforms.asphaltProject.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      const previous=renderer.getRenderTarget(),visible=deck.visible
      try{
        deck.visible=false
        renderer.setRenderTarget(target)
        renderer.render(scene,camera)
        uniforms.asphaltStrength.value=1
      }finally{
        renderer.setRenderTarget(previous)
        deck.visible=visible
      }
    }}
}
export type RoadMirror=ReturnType<typeof roadMirror>['uniforms']

export const roadWeather=`
uniform vec2 citySurface;
uniform float riverTime,asphaltStrength;
uniform vec4 riverLight;
uniform sampler2D asphaltImage;
uniform mat4 asphaltProject;
varying float roadHeight;

// Expanding wavefronts are anchored to pavement metres. Fade the rings
// at distance before they get narrower than a pixel.
vec2 rainRing(vec2 p,float px){
  vec2 cell=floor(p);
  float seed=grainHash(cell);
  vec2 delta=fract(p)-.5+.32*vec2(seed-.5,grainHash(cell+7.)-.5);
  float age=fract(seed*37.+riverTime*1.65);
  float r=length(delta);
  float wave=(r-.32*age)*87.;
  return delta/max(.001,r)*sin(wave)*exp(-wave*wave*.018)*(1.-age)*(1.-smoothstep(.012,.065,px));
}
vec3 wetRoad(vec3 surface,vec2 p,float px,float wear,float grit,float stone,float x){
  vec3 worldPos=vec3(p.x,roadHeight,p.y);
  vec3 eye=normalize(cameraPosition-worldPos);
  float grazing=pow(1.-clamp(abs(eye.y),0.,1.),3.);
  float low=grain(p*.43,px*.43)+.49*grain(p*1.82,px*1.82)+.16*stone;
  float pool=smoothstep(.15,.25,low+.14*smoothstep(3.2,4.4,x)-.09*wear);
  vec2 ripple=vec2(0.);
  if(riverLight.w>.5&&px<.07)ripple=rainRing(p*1.8,px)+rainRing(p*2.7+.3,px)*.6;
  vec2 rough=vec2(stone+grit,grain(p*3.1,px*3.1)+grit);
  vec2 distortion=rough*mix(.042,.006,pool)+ripple*.033;
  vec4 projected=asphaltProject*vec4(worldPos,1.);
  vec2 uv=projected.xy/max(.01,projected.w)*.5+.5+distortion*vec2(.52,1.);
  vec2 edge=min(uv,1.-uv);
  float capture=asphaltStrength*smoothstep(0.,.05,min(edge.x,edge.y))*
    (1.-smoothstep(27.,65.,length(worldPos-cameraPosition)));
  vec3 reflected=mix(vec3(.028,.046,.09),vec3(.39,.5,.61),riverLight.x);
  if(capture>0.){
    vec2 spread=vec2(0.,mix(.009,.001,pool));
    vec3 image=texture2D(asphaltImage,uv).rgb*.5+
      .25*(texture2D(asphaltImage,uv+spread).rgb+texture2D(asphaltImage,uv-spread).rgb);
    reflected=mix(reflected,image,capture);
  }
  float shine=(.065+grazing*.56)*(.65+.85*pool-.18*wear);
  float ring=length(ripple)*pool;
  return mix(surface,reflected,clamp(shine,0.,.87))+ring*.13;
}
`
