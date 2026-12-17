import * as T from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

// Bound the HDR colour and depth buffers on high-density displays.
export function photoSize(width:number,height:number){
  const scale=Math.min(1,Math.sqrt(2073600/Math.max(1,width*height)))
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale))
  return {w,h,bw:Math.ceil(w/4),bh:Math.ceil(h/4)}
}

const vertexShader=`
varying vec2 uv0;
void main(){
  uv0=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`

// Average four bilinear samples before blurring. Limit the solar disc's
// contribution so it cannot wash out the whole skyline.
const highlights=`
uniform sampler2D image;
uniform vec2 pixel;
varying vec2 uv0;
vec3 bright(vec2 offset){
  vec3 c=texture2D(image,uv0+offset*pixel).rgb;
  float peak=max(max(c.r,c.g),c.b);
  return min(c,vec3(6.))*smoothstep(.42,1.65,peak);
}
void main(){
  gl_FragColor=vec4(.25*(bright(vec2(-1,-1))+bright(vec2(1,-1))+
    bright(vec2(1,1))+bright(vec2(-1,1))),1.);
}`

const blur=`
uniform sampler2D source;
uniform vec2 axis;
varying vec2 uv0;
void main(){
  vec3 c=.227027*texture2D(source,uv0).rgb;
  for(int i=-1;i<=1;i+=2){
    vec2 d=float(i)*axis;
    c+=.316216*texture2D(source,uv0+d*1.384615).rgb;
    c+=.070270*texture2D(source,uv0+d*3.230769).rgb;
  }
  gl_FragColor=vec4(c,1.);
}`

const composite=`
varying vec2 uv0;
uniform sampler2D image,depthMap,glow;
uniform vec2 pixel,clipRange;
uniform float focalPixels,night;
float distanceAt(vec2 uv){
  float n=clipRange.x,f=clipRange.y;
  return n*f/(f-texture2D(depthMap,uv).r*(f-n));
}
float horizon(vec2 offset,float z,float radius){
  vec2 p=uv0+offset*pixel;
  float dz=z-distanceAt(p);
  // Fade unrelated foreground objects out of the neighbourhood.
  return dz*inversesqrt(radius*radius+dz*dz)*(1.-smoothstep(2.,6.,abs(dz)/radius));
}
float contact(float z){
  if(z>3500.)return 0.;
  float metre=z/focalPixels;
  float radius=clamp(.65/metre+7.,4.,22.);
  vec2 dir=vec2(.966,.259);
  float sum=0.;
  for(int i=0;i<6;i++){
    float r=1.5+radius*(float(i)+.5)/6.;
    vec2 d=dir*r;
    // Opposing samples cancel on a sloping street or a flat facade.
    float valley=horizon(d,z,r*metre)+horizon(-d,z,r*metre);
    sum+=max(0.,valley-.065);
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  return min(.38,sum*.127)*(1.-smoothstep(1300.,3500.,z));
}
void main(){
  vec3 c=texture2D(image,uv0).rgb;
  c*=1.-contact(distanceAt(uv0));
  c+=texture2D(glow,uv0).rgb*mix(.065,.24,night);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  c=gl_FragColor.rgb;
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,.96);
  c*=mix(vec3(.965,.995,1.035),vec3(1.025,1.005,.974),smoothstep(.03,.78,l));
  vec2 edge=uv0-.5;
  gl_FragColor.rgb=c*(1.-.26*dot(edge,edge));
  #include <colorspace_fragment>
}`

export function photography(gl:T.WebGLRenderer,night:{value:number}){
  const buffer=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  const sceneImage=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),samples:2
  })
  const a=buffer(),b=buffer()
  const pixel=new T.Vector2(),axis=new T.Vector2(),clipRange=new T.Vector2()
  const uniforms={
    image:{value:sceneImage.texture},depthMap:{value:sceneImage.depthTexture},
    glow:{value:a.texture},source:{value:a.texture},pixel:{value:pixel},axis:{value:axis},
    clipRange:{value:clipRange},focalPixels:{value:1},night
  }
  const pass=(fragmentShader:string)=>new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false
  })
  const bright=pass(highlights),soften=pass(blur),finish=pass(composite)
  const quad=new FullScreenQuad(bright)
  function draw(material:T.ShaderMaterial,target:T.WebGLRenderTarget|null){
    gl.setRenderTarget(target)
    quad.material=material
    quad.render(gl)
  }
  return {
    render(scene:T.Scene,camera:T.PerspectiveCamera){
      const {w,h,bw,bh}=photoSize(gl.domElement.width,gl.domElement.height)
      sceneImage.setSize(w,h)
      a.setSize(bw,bh)
      b.setSize(bw,bh)
      pixel.set(1/w,1/h)
      clipRange.set(camera.near,camera.far)
      uniforms.focalPixels.value=h*camera.projectionMatrix.elements[5]/2
      gl.setRenderTarget(sceneImage)
      gl.render(scene,camera)
      draw(bright,a)
      uniforms.source.value=a.texture
      axis.set(1/bw,0)
      draw(soften,b)
      uniforms.source.value=b.texture
      axis.set(0,1/bh)
      draw(soften,a)
      draw(finish,null)
    },
    dispose(){
      quad.dispose()
      for(const resource of [bright,soften,finish,sceneImage,a,b])resource.dispose()
    }
  }
}
