import {groundAt} from './terrain'
import * as T from 'three'
import {frame,length,span} from './route'

export const crossings=[85,1150,2010]
export const ferries=[[-400,-402,-214],[-1250,407,796]]
export function signal(t:number,index:number){
  const phase=(t+index*11)%34
  return phase<14?'red':phase<31?'green':'amber'
}

// Simulate in route metres, reading the previous headways before moving
// any vehicle so results do not depend on the order of iteration.
export function traffic(){
  const fleet=Array.from({length:34},(_,i)=>({d:(i+.45)*length/34,speed:8,bus:i%8===1}))
  function step(t:number,dt:number){
    const distances=fleet.map(v=>v.d)
    fleet.forEach((v,i)=>{
      const next=(i+1)%fleet.length
      let gap=(distances[next]-v.d+length)%length-(fleet[next].bus?6:2.3)-(v.bus?6:2.3)-2
      crossings.forEach((stop,j)=>{
        const remaining=stop-v.d-(v.bus?6:2.3)-2
        if(remaining>=-1e-6&&signal(t,j)!=='green')gap=Math.min(gap,remaining)
      })
      const target=Math.min(v.bus?10:12,Math.sqrt(Math.max(0,6*gap)))
      v.speed=T.MathUtils.clamp(target,v.speed-5*dt,v.speed+2.6*dt)
      v.d=(v.d+Math.max(0,Math.min(gap,v.speed*dt)))%length
    })
  }
  return {fleet,step}
}

export function mobility(){
  const {fleet,step}=traffic()
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),1800)
  mesh.frustumCulled=false
  mesh.receiveShadow=true
  const glow=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),240)
  glow.frustumCulled=false
  const root=new T.Group()
  const wheels=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,14).rotateZ(Math.PI/2),new T.MeshLambertMaterial(),210)
  wheels.frustumCulled=false
  const batches=[mesh,glow,wheels]
  root.add(...batches)
  const pose=new T.Matrix4(),local=new T.Matrix4(),colour=new T.Color()
  const dark=0x20303a,pale=0xe7eeed,blue=0x2386c4
  const paint=[0xc04b34,0x768999,pale,0x233d52,0xc0c0af,0xe6a348,0x454954]
  let t=0
  function place(d:number,x:number,reverse=false){
    const f=frame(d)
    pose.makeBasis(f.left,f.up,f.forward).setPosition(f.at(x))
    if(reverse)pose.multiply(local.makeRotationY(Math.PI))
  }
  function box(x:number,y:number,z:number,w:number,h:number,l:number,c:number,lit=false,tilt=0,round=false){
    const batch=round?wheels:lit?glow:mesh
    local.makeRotationX(tilt).scale(scale.set(w,h,l)).setPosition(x,y,z).premultiply(pose)
    batch.setMatrixAt(batch.count,local)
    batch.setColorAt(batch.count++,colour.set(c))
  }
  const scale=new T.Vector3()
  function vehicle(bus:boolean,c:number,braking=false){
    const w=bus?2.45:1.86,l=bus?11.8:4.45
    box(0,.72,0,w,.91,l,c)
    box(0,bus?1.9:1.26,-.12,w-.14,bus?1.65:.58,bus?11.5:2.83,dark)
    box(0,bus?2.85:1.56,-.15,w-.19,bus?.29:.1,bus?11.45:2.46,bus?pale:c)
    if(bus)for(let k=-5;k<=5;k+=2)box(0,1.9,k,w-.09,1.65,.12,c)
    for(const s of [-1,1]){
      for(const end of [-1,1])box(s*w*.47,.35,end*l*.31,.22,.35,.35,0x1b2025,false,0,true)
      box(s*w*.34,.77,l/2,.36,.15,.035,0xfff6d5,true)
      box(s*w*.34,.77,-l/2,.36,.18,.035,braking?0xff3220:0xb02619,true)
    }
  }
  const wakes=ferries.map(()=>new T.Vector3())
  function update(dt:number,driver?:{distance:number,offset:number}){
    t+=dt
    step(t,dt)
    mesh.count=glow.count=wheels.count=0
    fleet.forEach((v,i)=>{
      // Leave space for the independently controlled car and chase camera.
      if(driver&&driver.offset>-.45&&Math.abs(v.d-driver.distance)<(v.bus?10:6))return
      place(v.d,2)
      vehicle(v.bus,v.bus?blue:paint[i%paint.length],v.speed<3)
    })
    for(let i=0;i<9;i++){
      place(span+252-((i*56+t*11)%504),i%2?17:21,true)
      vehicle(false,paint[(i+2)%paint.length])
    }
    crossings.forEach((d,i)=>{
      place(d,0)
      const phase=signal(t,i)
      for(const s of [-1,1]){
        box(s*4.38,1.73,0,.12,3.46,.12,dark)
        box(s*4.38,3.45,0,.45,1.22,.33,dark)
        for(const [j,key] of ['red','amber','green'].entries())
          box(s*4.38,3.84-.39*j,-.18,.255,.255,.06,key===phase?[0xff3320,0xffb52a,0x18ff86][j]:0x394244,true)
      }
      box(0,.029,-1,8,.018,.32,pale)
      for(let x=-3.75;x<4;x+=.75)box(x,.031,2,.39,.02,3,pale)
    })
    for(const s of [-1,1]){
      const mid=span+s*((t*9+(s>0?60:300))%464-232)
      for(const k of [-10,0,10]){
        place(mid+k,s>0?7.75:11.75,s<0)
        box(0,.9,0,2.52,1.27,9.97,blue)
        box(0,2.2,0,2.55,1.4,9.93,dark)
        box(0,3.1,0,2.6,.48,10,pale)
        box(0,3.52,0,2,.38,5,0x80939d)
        for(let j=-4;j<=4;j+=2)box(0,2.2,j,2.59,1.4,.13,blue)
        if(k===s*10)box(0,1,5,1.7,.12,.05,0xffefb5,true)
      }
    }
    for(let i=0;i<22;i++){
      const bike=i%5===0,dir=i%2?1:-1
      const d=(i*17+t*(bike?4.7:1.38))%108
      place(dir>0?d:108-d,bike?-5.95:-7.05+(i%3)*.18,dir<0)
      box(0,1.72,0,.28,.31,.29,0xbc8666)
      box(0,1.23,0,.45,.69,.32,paint[i%7])
      for(const s of [-1,1]){
        box(.27*s,1.22,bike?.17:0,.11,.58,.13,paint[i%7],false,bike?-.69:-s*Math.sin(t*7+i)*.45)
        box(.105*s,.56,0,.15,.82,.16,dark,false,s*Math.sin(t*7+i)*.44)
        if(bike)box(0,.46,.54*s,.085,.31,.31,0x34434a,false,0,true)
      }
      if(bike)box(0,.74,0,.15,.11,1.14,0xda5320)
    }
    ferries.forEach(([x,a,b],i)=>{
      const u=(t/(i?160:94)+i*.35)%1
      const z=a+(b-a)*(.5-.5*Math.cos(u*2*Math.PI))
      wakes[i].set(x,z,Math.sin(u*2*Math.PI)*Math.sign(b-a))
      pose.makeTranslation(x,groundAt(x,z)-.15,z)
      box(0,.78,0,8.5,1.6,25,0x224e69)
      box(0,1.8,0,8.7,.56,25.2,0xf5c556)
      box(0,3.1,0,7.7,2.3,18,pale)
      box(0,3.42,0,7.8,1.18,18.1,dark)
      box(0,5,0,5.6,1.6,6,pale)
      box(0,5.19,0,5.7,.72,6.1,blue)
      box(0,7,0,.2,3,.2,steel)
      for(let j=-8;j<=8;j+=2)box(0,3.42,j,7.9,1.2,.11,pale)
    })
    for(const batch of batches){
      batch.instanceMatrix.needsUpdate=true
      batch.instanceColor!.needsUpdate=true
    }
  }
  const steel=0x72828c
  update(0)
  return {root,wakes,update,dispose(){
    for(const batch of batches){batch.geometry.dispose();batch.material.dispose();batch.dispose()}
  }}
}
