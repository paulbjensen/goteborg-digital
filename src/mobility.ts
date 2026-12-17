import {bodyMaterial,coachwork,footprint,profiles} from './fleet'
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

export function mobility(night={value:0}){
  const {fleet,step}=traffic()
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),1800)
  mesh.receiveShadow=true
  const glow=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),240)
  const root=new T.Group()
  const wheels=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,20).rotateZ(Math.PI/2),new T.MeshLambertMaterial(),600)
  const bodies=profiles.map((name,i)=>{
    const batch=new T.InstancedMesh(coachwork(i),bodyMaterial(),48)
    batch.name=name
    batch.receiveShadow=true
    return batch
  })
  const contact=footprint(night)
  const people=new T.InstancedMesh(new T.SphereGeometry(.5,8,6),new T.MeshLambertMaterial(),540)
  const rims=new T.InstancedMesh(new T.TorusGeometry(.326,.023,6,24).rotateY(Math.PI/2),new T.MeshLambertMaterial(),12)
  const batches=[mesh,glow,wheels,...bodies,contact,people,rims]
  for(const batch of batches)batch.frustumCulled=false
  root.add(...batches)
  const pose=new T.Matrix4(),local=new T.Matrix4(),colour=new T.Color()
  const dark=0x20303a,pale=0xe7eeed,blue=0x2386c4
  const paint=[0xc04b34,0x768999,pale,0x233d52,0xc0c0af,0xe6a348,0x454954]
  let t=0
  function place(d:number,x:number,reverse=false,height=0){
    const f=frame(d)
    pose.makeBasis(f.left,f.up,f.forward).setPosition(f.at(x,height))
    if(reverse)pose.multiply(local.makeRotationY(Math.PI))
  }
  function box(x:number,y:number,z:number,w:number,h:number,l:number,c:number,lit=false,tilt=0,round=false){
    const batch=round?wheels:lit?glow:mesh
    local.makeRotationX(tilt).scale(scale.set(w,h,l)).setPosition(x,y,z).premultiply(pose)
    batch.setMatrixAt(batch.count,local)
    batch.setColorAt(batch.count++,colour.set(c))
  }
  const scale=new T.Vector3()
  function vehicle(model:number,c:number,distance:number,braking=false){
    const bus=model===3,w=bus?2.45:1.86,l=bus?11.8:4.45
    const body=bodies[model]
    body.setMatrixAt(body.count,pose)
    body.setColorAt(body.count++,colour.set(c))
    local.makeScale(w*6,1,l*4).setPosition(0,.048,l*1.25).premultiply(pose)
    contact.setMatrixAt(contact.count++,local)
    const radius=bus?.493:.35
    for(const s of [-1,1]){
      for(const end of [-1,1]){
        const x=s*(w/2-.078),z=end*(bus?3.5:1.36)
        box(x,radius,z,.224,radius,radius,0x15181c,false,0,true)
        box(x+s*.116,radius,z,.019,radius*.68,radius*.68,0x889196,false,0,true)
        box(x+s*.128,radius,z,.014,radius*.53,radius*.53,0x30353b,false,0,true)
        for(let i=0;i<3;i++)box(x+s*.14,radius,z,.02,radius*1.26,.051,0xb5babe,false,distance/radius+i*Math.PI/3)
      }
      const lamp=bus?.93:.61
      box(s*lamp,.7,l/2+.011,.35,.088,.05,0xfff6d5,true)
      box(s*lamp,.75,-l/2-.013,.39,.093,.05,braking?0xff3220:0xb02619,true)
    }
  }
  function oval(x:number,y:number,z:number,w:number,h:number,l:number,c:number,angle=0){
    local.makeRotationX(angle).scale(scale.set(w,h,l)).setPosition(x,y,z).premultiply(pose)
    people.setMatrixAt(people.count,local)
    people.setColorAt(people.count++,colour.set(c))
  }
  // Draw a limb or frame tube between two points in the sagittal plane.
  function link(x:number,y:number,z:number,Y:number,Z:number,r:number,c:number,tube=false){
    const h=Math.hypot(Y-y,Z-z),angle=Math.atan2(Z-z,Y-y)
    if(tube)box(x,(y+Y)/2,(z+Z)/2,r,h,r,c,false,angle)
    else oval(x,(y+Y)/2,(z+Z)/2,r,h+.07,r,c,angle)
  }
  function traveller(i:number,bike:boolean){
    const phase=t*(bike?5:6.1)+i*2.7
    const bounce=bike?0:.026*Math.cos(2*phase)
    const hip=bike?.89:.96+bounce
    const coat=[0x9b4435,0x334354,0x24352e,0x594941,0x998678,0xc68a39,0x646976][i%7]
    const skin=[0xb88163,0xe2af8d,0x82533c,0xc89474][i%4]
    const trousers=i%3?0x263344:0x393435
    const lean=bike?.28:.025
    oval(0,hip+.28,lean*.5,.442,.72,.282,coat,bike?.47:.045)
    oval(0,hip+.695,lean,.194,.256,.218,skin)
    oval(0,hip+.765,lean-.026,.214,.16,.238,bike?pale:trousers)
    if(i%3===0)oval(0,hip+.29,lean*.5-.158,.32,.49,.21,dark,bike?.47:.045)
    for(const s of [-1,1]){
      const stride=Math.sin(phase)*s
      const lift=Math.cos(phase)*s
      const footZ=bike?.09+.174*stride:.308*stride
      const footY=bike?.37+.174*lift:.079+.14*Math.max(0,lift)
      const kneeY=(hip+footY)*.5
      const kneeZ=footZ*.5+(bike?.285:.05+.087*Math.max(0,lift))
      link(s*.092,hip,0,kneeY,kneeZ,.17,trousers)
      link(s*.092,kneeY,kneeZ,footY,footZ,.135,trousers)
      oval(s*.092,footY-.012,footZ+.061,.128,.116,.265,i%2?dark:0x9a9893)
      const elbowZ=bike?.36:lean-.137*stride-.05
      const handZ=bike?.51:lean-.243*stride+.08
      const handY=bike?1.07:hip-.087
      link(s*.21,hip+.48,lean,hip+.19,elbowZ,.14,coat)
      link(s*.21,hip+.19,elbowZ,handY,handZ,.118,coat)
      oval(s*.21,handY,handZ,.091,.137,.096,skin)
      if(bike){
        local.makeTranslation(0,.35,s*.55).premultiply(pose)
        rims.setMatrixAt(rims.count,local)
        rims.setColorAt(rims.count++,colour.set(0x191c20))
        for(let k=0;k<4;k++)box(0,.35,s*.55,.009,.65,.009,steel,false,phase+k*Math.PI/4)
      }
    }
    if(bike){
      for(const [a,b,c,d] of [[.35,-.55,.3,.08],[.35,-.55,.8,0],[.8,0,.3,.08],[.8,0,.8,.41],[.3,.08,.8,.41],[.35,.55,1.05,.44]])
        link(0,a,b,c,d,.041,paint[i%7],true)
      box(0,1.048,.48,.48,.035,.064,dark)
      oval(0,.84,0,.19,.09,.28,dark)
    }
  }
  const wakes=ferries.map(()=>new T.Vector3())
  function update(dt:number,driver?:{distance:number,offset:number}){
    t+=dt
    step(t,dt)
    for(const batch of batches)batch.count=0
    fleet.forEach((v,i)=>{
      // Leave space for the independently controlled car and chase camera.
      if(driver&&driver.offset>-.45&&Math.abs(v.d-driver.distance)<(v.bus?10:6))return
      place(v.d,2)
      vehicle(v.bus?3:i%3,v.bus?blue:paint[i%paint.length],v.d,v.speed<3)
    })
    for(let i=0;i<9;i++){
      place(span+252-((i*56+t*11)%504),i%2?17:21,true)
      vehicle(i%3,paint[(i+2)%paint.length],t*11)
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
      place(dir>0?d:108-d,bike?-6.04:-7.04+dir*.25,dir<0,.145)
      traveller(i,bike)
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
      if(batch.instanceColor)batch.instanceColor.needsUpdate=true
    }
  }
  const steel=0x72828c
  update(0)
  return {root,wakes,update,get time(){return t},dispose(){
    for(const batch of batches){batch.geometry.dispose();batch.material.dispose();batch.dispose()}
  }}
}
