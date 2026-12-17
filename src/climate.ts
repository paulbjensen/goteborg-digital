import {atmosphere} from './sky'
import * as T from 'three'

export const presets=['Daylight','Golden hour','Dawn','Blue hour','Night','Rain','Night rain','Snow','Live Göteborg'] as const
export type Preset=typeof presets[number]
export type Weather={temperature:number,cloud:number,precipitation:number,code:number}
export function parseWeather(data:any):Weather{
  const c=data?.current
  if(![c?.temperature_2m,c?.cloud_cover,c?.precipitation,c?.weather_code].every(Number.isFinite))throw Error('Missing observation')
  return {temperature:c.temperature_2m,cloud:c.cloud_cover/100,precipitation:c.precipitation,code:c.weather_code}
}
export async function fetchWeather(signal:AbortSignal){
  const res=await fetch('https://api.open-meteo.com/v1/forecast?latitude=57.71&longitude=11.97&current=temperature_2m,weather_code,cloud_cover,precipitation',{signal})
  if(!res.ok)throw Error('Weather unavailable')
  return parseWeather(await res.json())
}

// Approximate apparent solar time from UTC, independent of browser timezone.
export function solar(date:Date){
  const rad=Math.PI/180,lat=57.711*rad
  const days=(+date-Date.UTC(date.getUTCFullYear(),0,1))/86400000
  const b=2*Math.PI*(days-80)/365.25
  const equation=9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b)
  const hour=((days%1-.5)*360+11.972+equation/4)*rad
  const dec=23.44*rad*Math.sin(b)
  const c=Math.cos(dec),s=Math.sin(dec)
  return new T.Vector3(-c*Math.sin(hour),Math.sin(lat)*s+Math.cos(lat)*c*Math.cos(hour),
    Math.sin(lat)*c*Math.cos(hour)-Math.cos(lat)*s)
}
export function conditions(preset:Preset,weather?:Weather,now=new Date()){
  const live=preset==='Live Göteborg',code=live?weather?.code??0:0
  const direction=live?solar(now):preset==='Golden hour'?new T.Vector3(-1,.16,.38).normalize():
    preset==='Dawn'?new T.Vector3(1,.08,.28).normalize():
    preset==='Blue hour'?new T.Vector3(-1,-.078,.25).normalize():
    (preset==='Night'||preset==='Night rain')?new T.Vector3(0,-1,0):new T.Vector3(-1100,1450,520).normalize()
  const snowy=preset==='Snow'||[71,73,75,77,85,86].includes(code)
  const wet=snowy||preset==='Rain'||preset==='Night rain'||code>=51||(live&&(weather?.precipitation??0)>0)
  const cloud=live?weather?.cloud??0:wet?.96:preset==='Night'?.22:.36
  const daylight=T.MathUtils.smoothstep(direction.y,-.115,.12)
  const warm=(1-T.MathUtils.smoothstep(direction.y,.1,.44))*(1-cloud*.65)*T.MathUtils.smoothstep(direction.y,-.16,.025)
  return {direction,snowy,wet,cloud,daylight,warm,mist:code===45||code===48}
}

export function climate(scene:T.Scene,sun:T.DirectionalLight,fill:T.HemisphereLight,renderer:T.WebGLRenderer){
  const sky=atmosphere(scene,renderer),fog=scene.fog as T.Fog
  const positions=new Float32Array(7200*3)
  for(let i=0;i<positions.length;i++)positions[i]=Math.random()
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:{value:0},snow:{value:0},radius:{value:0}},
    vertexShader:`
    uniform float time,snow,radius;
    void main(){
      vec3 p=position;
      p.x+=time*.017+snow*.012*sin(time+position.z*44.);
      p.y-=time*mix(14.,1.7,snow)/radius;
      vec3 v=cameraPosition+(fract(p)-.5)*radius;
      vec4 mv=viewMatrix*vec4(v,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(radius*mix(2.2,.7,snow)/max(1.,-mv.z),3.,15.);
    }`,
    fragmentShader:`
    uniform float snow;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float r=mix(abs(p.x+p.y*.23)*3.1,length(p),snow);
      gl_FragColor=vec4(.85,.92,1.,(1.-smoothstep(.15,.5,r))*mix(.68,.88,snow));
    }`
  })
  const particles=new T.Points(geometry,material)
  particles.frustumCulled=false
  scene.add(particles)
  let state=conditions('Daylight')
  function set(p:Preset,w?:Weather){
    state=conditions(p,w)
    const {daylight,cloud,warm,direction,wet,snowy}=state
    sky.set(state)
    fill.intensity=.49+daylight*(1.02-.21*warm+.35*cloud)
    fill.color.set(0xcde3ff).lerp(new T.Color(0xe4eaf3),cloud).lerp(new T.Color(0x97b5e3),1-daylight)
    fill.groundColor.set(0xc1b6ab).lerp(new T.Color(0xf6b181),warm).lerp(new T.Color(0x69769b),1-daylight)
    sun.color.set(0xfff1d8).lerp(new T.Color(0xff883e),warm)
    sun.intensity=3.45*T.MathUtils.smoothstep(direction.y,-.015,.09)*(1-.96*cloud*cloud)
    sun.position.copy(sun.target.position).addScaledVector(direction.clone().setY(Math.max(.02,direction.y)).normalize(),1850)
    particles.visible=wet
    material.uniforms.snow.value=Number(snowy)
    return 1-daylight
  }
  set('Daylight')
  return {set,update(dt:number,range:number,eye:T.Vector3){
    sky.update(dt,eye)
    material.uniforms.time.value+=dt
    material.uniforms.radius.value=T.MathUtils.clamp(range*2.7,55,6000)
    const visibility=state.mist?.16:state.wet?.48:1
    fog.near=range*.8
    fog.far=range+T.MathUtils.lerp(1470,2580,T.MathUtils.smoothstep(range,750,1350))*visibility
  },dispose(){sky.dispose();scene.remove(particles);material.dispose();geometry.dispose()}}
}
