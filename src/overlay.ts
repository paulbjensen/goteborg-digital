import {groundAt} from './terrain'
import * as T from 'three'
import {project} from './tiles'
import type {Pin} from './feeds'

export type Proposal={x:number,z:number,height:number}
export function overlay(){
  const root=new T.Group()
  const pins=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial({depthTest:false,fog:false,transparent:true}),2048)
  const blocks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial({color:0x18cfbe,transparent:true,opacity:.83}),100)
  root.add(pins,blocks)
  pins.count=blocks.count=0
  pins.frustumCulled=blocks.frustumCulled=false
  pins.renderOrder=10
  const transform=new T.Object3D()
  let points:Pin[]=[]
  let last=0
  function scale(range:number){
    if(last&&Math.abs(range-last)<range*.05)return
    last=range
    const radius=T.MathUtils.clamp(range*.009,2,24)
    pins.count=Math.min(points.length,pins.instanceMatrix.count)
    points.slice(0,pins.count).forEach((p,i)=>{
      const r=p.kind==='transit'?radius*.55:radius
      transform.position.copy(project(p.lat,p.lon))
      transform.position.y=groundAt(transform.position.x,transform.position.z)+r*1.65
      transform.scale.set(r,r*1.65,r)
      transform.updateMatrix()
      pins.setMatrixAt(i,transform.matrix)
      pins.setColorAt(i,new T.Color(p.kind==='closure'?0xff3845:p.kind==='traffic'?0xff9618:0x19baff))
    })
    pins.instanceMatrix.needsUpdate=true
    if(pins.instanceColor)pins.instanceColor.needsUpdate=true
  }
  return {root,scale,
    show(data:Pin[]){points=data;last=0;scale(900)},
    plan(data:Proposal[]){
      blocks.count=Math.min(100,data.length)
      for(let i=0;i<blocks.count;i++){
        const {x,z,height}=data[i]
        transform.position.set(x,height/2+groundAt(x,z),z)
        transform.scale.set(30,height,30)
        transform.updateMatrix()
        blocks.setMatrixAt(i,transform.matrix)
      }
      blocks.instanceMatrix.needsUpdate=true
    },
    dispose(){
      for(const mesh of [pins,blocks]){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose()}
    }}
}
