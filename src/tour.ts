import {MathUtils,PerspectiveCamera,Vector3} from 'three'
import {groundAt} from './terrain'
import {frame,span} from './route'

// Camera keys are [bearing from south, horizontal range, height above target ground].
// Interpolate in polar coordinates to keep a safe radius around each landmark.
type Key=[number,number,number]
type Shot={name:string,x:number,z:number,aim:number,from:Key,to:Key,seconds:number}
const lift=frame(span).point
export const shots:Shot[]=[
  {name:'Centralstationen',x:0,z:0,aim:14,from:[50,585,286],to:[22,405,168],seconds:21},
  {name:'Lilla Bommen',x:-264,z:-252,aim:39,from:[-38,308,105],to:[-74,260,86],seconds:19},
  {name:'Hisingsbron',x:lift.x,z:lift.z,aim:19,from:[-70,292,62],to:[-49,160,40],seconds:22},
  {name:'Göta älv',x:-1390,z:211,aim:68,from:[110,715,154],to:[87,535,115],seconds:23},
  {name:'Karlatornet',x:-1938,z:130,aim:121,from:[68,570,200],to:[121,505,267],seconds:26},
  {name:'Lindholmen',x:-1755,z:406,aim:22,from:[-36,590,318],to:[-75,770,407],seconds:24}
]
export type TourState={index:number,paused:boolean,progress:number}
export function tourPose(index:number,progress:number,camera:PerspectiveCamera,target:Vector3){
  const {x,z,aim,from,to}=shots[index]
  const t=MathUtils.clamp(progress,0,1)
  const mix=(axis:number)=>MathUtils.lerp(from[axis],to[axis],t)
  const bearing=MathUtils.degToRad(mix(0)),radius=mix(1),y=groundAt(x,z)
  target.set(x,y+aim,z)
  camera.position.set(x+Math.sin(bearing)*radius,y+mix(2),z+Math.cos(bearing)*radius)
  camera.lookAt(target)
}

export function cityTour(camera:PerspectiveCamera,target:Vector3,report:(s:TourState|null)=>void){
  const eye=camera.position.clone(),centre=target.clone(),rotation=camera.quaternion.clone(),fov=camera.fov
  let index=0,elapsed=0,paused=false
  function pose(){
    const progress=elapsed/shots[index].seconds
    tourPose(index,progress,camera,target)
    report({index,progress,paused})
  }
  function skip(step:number){
    index=MathUtils.euclideanModulo(index+step,shots.length)
    elapsed=0
    pose()
  }
  camera.fov=36
  camera.updateProjectionMatrix()
  pose()
  return {
    skip,
    pause(){paused=!paused;pose()},
    advance(dt:number){
      if(paused)return
      elapsed+=dt
      if(elapsed>=shots[index].seconds)skip(1)
      else pose()
    },
    stop(){
      camera.position.copy(eye)
      camera.quaternion.copy(rotation)
      target.copy(centre)
      camera.fov=fov
      camera.updateProjectionMatrix()
      report(null)
    }
  }
}
