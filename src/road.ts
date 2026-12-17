import type {RoadMirror} from './weatherSurface'
import type {RiverUniforms} from './river'
import {roadFinish} from './ground'
import * as T from 'three'
import {frame,length,span} from './route'

export function road(night={value:0},beam=new T.Vector3(-100,0,0),weather?:RiverUniforms,mirror?:RoadMirror){
  const group=new T.Group()
  const lanes:number[]=[],vertices:number[]=[],colors:number[]=[]
  const color=new T.Color()
  function quad(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,tone:number,lateral=99,right=99,at=0){
    if(tone===0xf44028)lateral=right=101
    if(tone===0xfff2d8)lateral=right=102
    color.set(tone)
    for(const v of [a,b,c,a,c,d]){
      lanes.push(v===a||v===b?lateral:right,v===a||v===d?at:at+1)
      vertices.push(v.x,v.y,v.z)
      colors.push(color.r,color.g,color.b)
    }
  }
  function box(d:number,x:number,h:number,w:number,y:number,l:number,tone:number,topWidth=w){
    const a=frame(d-l/2),b=frame(d+l/2)
    const ring=(r:number,v:number)=>[a.at(x-r/2,v),a.at(x+r/2,v),b.at(x+r/2,v),b.at(x-r/2,v)]
    const low=ring(w,h),high=ring(topWidth,h+y)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(low[i],low[j],high[j],high[i],tone)
    }
    quad(high[0],high[1],high[2],high[3],tone)
  }
  for(let d=-12;d<length+12;d++){
    const a=frame(d),b=frame(d+1)
    function strip(x:number,r:number,h:number,tone:number){
      quad(a.at(x,h),b.at(x,h),b.at(r,h),a.at(r,h),tone,x,r,d)
    }
    const bridge=Math.abs(d-span)<300
    strip(-4.65,4.65,0,0x535960)
    if((d+18)%9<3)strip(-.075,.075,.016,0xf5f3df)
    for(const s of [-1,1]){
      strip(s*4.05,s*4.18,.015,0xe8eced)
      strip(s*4.55,s*4.95,.15,0xc0c3bf)
      quad(a.at(s*4.55,.15),b.at(s*4.55,.15),b.at(s*4.55,-.58),a.at(s*4.55,-.58),0x959b9e)
      if(bridge){
        for(const h of [.48,1.05])quad(a.at(s*4.7,h),b.at(s*4.7,h),b.at(s*4.7,h+.09),a.at(s*4.7,h+.09),0xaeb9bb)
        if(d%3===0)box(d,s*4.7,.1,.09,1,.09,0x64737e)
      }
    }
    if(d%36===0){
      box(d,-4.75,.12,.15,7,.15,0x47535b)
      box(d,-3.9,7,1.9,.12,.25,0x3e4549)
      box(d,-3.28,6.91,.56,.09,.22,0xfff2d8)
    }
    if(bridge&&d%44===0&&Math.abs(d-span)>42)box(d,0,-a.point.y,2.4,a.point.y,1.6,0xb7bdbe,6)
  }
  // The mapped route follows the east carriageway. The tram reservation
  // and southbound deck extend towards the west of it.
  for(let d=span-275;d<span+275;d++){
    const a=frame(d),b=frame(d+1)
    for(const x of [-4.84,26]){
      quad(a.at(x,-.75),b.at(x,-.75),b.at(x,.08),a.at(x,.08),0x97a4ad)
      quad(a.at(x,.08),b.at(x,.08),b.at(x,.32),a.at(x,.32),0xf4ead5,100,100)
    }
    quad(a.at(4.9),b.at(4.9),b.at(26),a.at(26),0x72787b)
    for(const x of [7,8.45,11,12.45,24])quad(a.at(x,.04),b.at(x,.04),b.at(x+.11,.04),a.at(x+.11,.04),0xc7caca)
  }
  for(const d of [span-23,span+23]){
    for(const x of [-7,28]){
      box(d,x,-14,4.3,40,5,0xe1e6e9,2.3)
      box(d,x,26,.42,.45,.45,0xf44028)
    }
    box(d,10,-3,36,2,4,0xbfc4c8)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('lane',new T.Float32BufferAttribute(lanes,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  roadFinish(mesh.material,night,beam,weather,mirror)
  mesh.receiveShadow=true
  group.add(mesh)
  return group
}
