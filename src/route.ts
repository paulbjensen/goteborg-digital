import {groundAt,terrainVersion} from './terrain'
import * as T from 'three'

// Northbound carriageway sampled from the bundled OSM transportation lines.
// Round off junctions for a continuous demonstration route in local metres.
const points=[
  [118,-219],[71,-187],[2,-139],[-12,-133],[-22,-136],[-47,-169],
  [-77,-213],[-118,-273],[-199,-390],[-289,-522],[-365,-634],[-444,-749],
  [-475,-801],[-491,-840],[-509,-900],[-568,-992],[-586,-1008],[-604,-1021],
  [-627,-1034],[-645,-1043],[-686,-1050],[-727,-1055],[-799,-1057],
  [-845,-1059],[-881,-1062],[-953,-1051],[-992,-1043],[-1042,-1037],
  [-1093,-1032],[-1136,-1034],[-1181,-1042],[-1193,-1046],[-1202,-1054],
  [-1232,-1064],[-1245,-1073],[-1257,-1092],[-1285,-1139],[-1294,-1169],
  [-1295,-1191],[-1285,-1237],[-1260,-1309],[-1249,-1363],[-1240,-1386],
  [-1225,-1393],[-1223,-1407],[-1232,-1417],[-1264,-1417],[-1313,-1419],
  [-1380,-1420]
]
const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)))
curve.arcLengthDivisions=5000
export const length=curve.getLength()
const clamp=T.MathUtils.clamp
function nearest(x:number,z:number){
  let best=Infinity,at=0
  for(let d=0;d<length;d++){
    const p=curve.getPointAt(d/length),r=Math.hypot(p.x-x,p.z-z)
    if(r<best){best=r;at=d}
  }
  return at
}
export const span=nearest(-242,-436)
function centre(d:number){
  // Extend the asphalt past both stops so the entire car sits on the road.
  const at=clamp(d,0,length)
  const p=curve.getPointAt(at/length)
  if(d!==at)p.addScaledVector(curve.getTangentAt(at/length),d-at)
  return p
}

// The survey records bare earth, including the river under the lift span.
// Build a continuous road profile once, sharing it with cars and street furniture.
let version=0
let heights:Float64Array
const margin=20
function profile(){
  const raw=new Float64Array(Math.ceil(length)+2*margin+1)
  for(let i=0;i<raw.length;i++){
    const d=i-margin,p=centre(d),dir=centre(d+1).sub(centre(d-1)).normalize()
    let h=groundAt(p.x,p.z)
    for(const x of [-4.65,4.65])h=Math.max(h,groundAt(p.x+x*dir.z,p.z-x*dir.x))
    raw[i]=T.MathUtils.lerp(14,h,T.MathUtils.smoothstep(Math.abs(d-span),24,317))
  }
  // Limit approach grades and smooth the transitions between DEM triangles.
  for(let i=1;i<raw.length;i++)raw[i]=Math.max(raw[i],raw[i-1]-.09)
  for(let i=raw.length-2;i>=0;i--)raw[i]=Math.max(raw[i],raw[i+1]-.09)
  heights=raw.map((_,i)=>{
    let sum=0
    for(let k=-7;k<=7;k++)sum+=raw[clamp(i+k,0,raw.length-1)]*(8-Math.abs(k))
    return sum/64
  })
  version=terrainVersion
}
export function position(d:number){
  const p=centre(d)
  if(version!==terrainVersion)profile()
  if(heights){
    const t=clamp(d+margin,0,heights.length-1)
    p.y=.59+T.MathUtils.lerp(heights[Math.floor(t)],heights[Math.ceil(t)],t%1)
  }else p.y=.59+14*(1-T.MathUtils.smoothstep(Math.abs(d-span),24,317))
  return p
}
export function frame(d:number){
  const forward=position(d+1).sub(position(d-1)).normalize()
  const left=new T.Vector3(forward.z,0,-forward.x).normalize()
  const up=forward.clone().cross(left)
  const point=position(d)
  return {point,forward,left,up,at:(x:number,h=0)=>point.clone().addScaledVector(left,x).addScaledVector(up,h)}
}
export function journey(){
  const rightLane=-2
  let distance=0,speed=0,offset=rightLane,angle=0,steer=0,contact=false
  function reset(){distance=speed=angle=steer=0;offset=rightLane;contact=false}
  function step(dt:number,keys:Set<string>,pace?:(d:number,s:number)=>{target:number,stop:number}){
    const held=(a:string,b:string)=>keys.has(a)||keys.has(b)
    const gas=held('KeyW','ArrowUp'),back=held('KeyS','ArrowDown')
    const turn=Number(held('KeyA','ArrowLeft'))-Number(held('KeyD','ArrowRight'))
    // Route assistance follows road curvature. The driver steers across
    // both lanes, with a damped return to parallel when input is released.
    const ahead=frame(distance+10).forward,here=frame(distance)
    const bend=Math.atan2(ahead.dot(here.left),ahead.dot(here.forward))/10
    const cap=Math.min(60/3.6,Math.sqrt(4/Math.max(.001,Math.abs(bend))))
    for(let t=dt;t>0;t-=1/120){
      const h=Math.min(t,1/120)
      const auto=pace?.(distance,speed)
      const target=auto?auto.target:keys.has('Space')?0:gas?cap:back?-5:0
      const rate=auto?(target<speed?3.6:2.35):keys.has('Space')?12:target*speed<0?8:target===0?2.6:4.6
      speed+=clamp(target-speed,-rate*h,rate*h)
      steer=T.MathUtils.damp(steer,turn*.19,8,h)
      angle=T.MathUtils.damp(angle,steer*1.35,6,h)
      const travel=speed*h
      distance=clamp(distance+Math.cos(angle)*travel,0,length)
      if(auto&&distance>=auto.stop){distance=auto.stop;speed=0}
      if(distance===0||distance===length)speed=0
      const next=offset+Math.sin(angle)*travel
      const edge=3.45-2.31*Math.abs(Math.sin(angle))
      contact=Math.abs(next)>edge
      if(contact){
        speed=T.MathUtils.damp(speed,0,5,h)
        angle=T.MathUtils.damp(angle,0,15,h)
      }
      offset=clamp(next,-edge,edge)
    }
    return {distance,speed,offset,angle,steer:steer+Math.atan(2.735*bend),contact}
  }
  return {step,reset}
}
