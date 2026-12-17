import {MathUtils,PerspectiveCamera} from 'three'
import {frame,length,span} from './route'
import {crossings,signal} from './mobility'

// Sample curvature in advance, then propagate braking limits back along
// the route so the car reaches each bend at its cornering speed.
const braking=2.7
function limits(){
  const speeds=new Float32Array(Math.ceil(length)+1)
  for(let i=speeds.length-2;i>=0;i--){
    const bend=frame(i-4).forward.angleTo(frame(i+4).forward)/8
    speeds[i]=Math.min(50/3.6,Math.sqrt(2.4/Math.max(.001,bend)),Math.sqrt(speeds[i+1]**2+2*braking))
  }
  return speeds
}
let speeds:Float32Array|undefined
export function director(){
  const profile=speeds??=limits()
  let committed=-1
  function pace(distance:number,speed:number,time:number|undefined){
    const i=Math.floor(distance)
    let target=MathUtils.lerp(profile[i],profile[i+1]??0,distance-i)
    let stop=length
    if(time!==undefined){
      for(const [j,crossing] of crossings.entries()){
        const gap=crossing-4.5-distance
        if(gap<0||j===committed)continue
        const phase=signal(time,j)
        if(phase==='amber'&&speed>0&&gap<speed*speed/7){
          committed=j
          continue
        }
        if(phase!=='green'){stop=crossing-4.5;break}
      }
    }
    target=Math.min(target,Math.sqrt(2*braking*Math.max(0,stop-distance)))
    return {target,stop}
  }
  return {pace,reset(){committed=-1}}
}

// Cut on route position, keeping the bridge pass aligned to the lift
// towers even when a red light changes the duration of a sequence.
export function film(camera:PerspectiveCamera,d:number){
  const f=frame(d)
  const aim=f.at(-2,.83)
  const drift=.5+.5*Math.cos(d*.018)
  let name='Tracking',fov=40
  if(d<112||d>=length-98){
    name='Front tracking'
    camera.position.copy(f.at(-3.85+1.15*drift,1.25+.5*drift)).addScaledVector(f.forward,8+drift)
    fov=32
  }else if(d<202||d>=length-290){
    name='Overhead'
    camera.position.copy(frame(d-12).at(-2,31))
    fov=46
  }else if(d<span-100){
    name='Bridge approach'
    camera.position.copy(f.at(-3.9,2.1)).addScaledVector(f.forward,-9)
    aim.addScaledVector(f.forward,1.6)
    fov=34
  }else if(d<span+90){
    name='Lift span'
    camera.position.copy(frame(span).at(-48,24))
    fov=22
  }else if(d<span+300){
    name='River crossing'
    camera.position.copy(f.at(-3.6,1.35)).addScaledVector(f.forward,8.5)
    fov=31
  }else if(d<1000||d>=1510&&d<1760){
    name='Aerial'
    camera.position.copy(frame(d-26).at(-14,57))
    fov=42
  }else if(d<1220||d>=1760&&d<1960){
    camera.position.copy(f.at(-2,3.2)).addScaledVector(f.forward,-8)
    aim.addScaledVector(f.forward,2)
  }else if(d<1510){
    name='Low tracking'
    camera.position.copy(f.at(-3.75+drift,1.05+.6*drift)).addScaledVector(f.forward,-7.8-drift)
    fov=35
  }else{
    name='Front tracking'
    camera.position.copy(f.at(-3.4,1.6)).addScaledVector(f.forward,8.5)
    fov=32
  }
  camera.lookAt(aim)
  // Preserve the horizontal composition on narrow phone screens.
  if(camera.aspect<1.16)fov=MathUtils.radToDeg(2*Math.atan(Math.tan(MathUtils.degToRad(fov/2))*1.16/camera.aspect))
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
  return name
}
