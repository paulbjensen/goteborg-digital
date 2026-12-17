import type {Grove} from './foliage'
import type {RiverUniforms} from './river'
import {groundAt,relief} from './terrain'
import {architecture,finish} from './surfaces'
import {plantings} from './trees'
import * as T from 'three'
import {decodeTile,ox,oy,size,type CityMap} from './tiles'

// One batch per tile and detail band. The low band keeps the skyline
// and terrain, with small buildings and trees filled in nearby.
export function buildTile(bytes:Uint8Array,x:number,y:number,night={value:0},river?:RiverUniforms,forest?:Grove){
  const data:CityMap={buildings:[],streets:[]}
  decodeTile(bytes,x,y,data)
  const root=new T.Group()
  const west=(x-ox)*size,north=(y-oy)*size
  const planes=[new T.Plane(new T.Vector3(1,0,0),-west),new T.Plane(new T.Vector3(-1,0,0),west+size),
    new T.Plane(new T.Vector3(0,0,1),-north),new T.Plane(new T.Vector3(0,0,-1),north+size)]
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,clippingPlanes:planes,clipShadows:true})
  finish(material,night)
  const layers=[0,1].map(()=>({p:[] as number[],uv:[] as number[],c:[] as number[]}))
  let batch=layers[0]
  const color=new T.Color()
  function vertex(v:T.Vector2,h:number,style=0,u=v.x/5,t=v.y/5){
    batch.uv.push(u,t,style)
    batch.p.push(v.x,h,v.y)
    batch.c.push(color.r,color.g,color.b)
  }
  for(const {rings,kind,height,base} of data.buildings){
    if(kind!=='building')continue
    const {x,y:z}=rings[0][0]
    // Replace the mapped tower shells with the stepped / twisting models.
    if((height===86&&Math.hypot(x+265,z+250)<45)||
       (height===246&&Math.hypot(x+1938,z-130)<35)||
       (height>=49&&height<=72&&Math.hypot(x+54,z+265)<74))continue
    const {wall,roof,style}=architecture(x,z,height)
    const bounds=new T.Box2().setFromPoints(rings[0])
    const centre=bounds.getCenter(new T.Vector2())
    const level=groundAt(centre.x,centre.y)
    const h=Math.max(base+1,height)+level
    // Keep roofs level and extend foundations into the downhill side.
    let low=level
    for(const v of rings[0])low=Math.min(low,groundAt(v.x,v.y))
    const foot=base>0?level+base:low-.45
    batch=layers[Number(height<16&&Math.abs(T.ShapeUtils.area(rings[0]))<500)]
    const faces=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1))
    const points=rings.flat()
    color.set(roof)
    for(const f of faces)for(const i of f)vertex(points[i],h,5)
    color.set(wall)
    const floors=Math.max(1,Math.round((height-base)/3.45))
    for(const ring of rings){
      let a=ring[ring.length-1]
      for(const b of ring){
        const bays=Math.round(a.distanceTo(b)/(style===2?1.65:3.2))
        const type=bays?style:0
        vertex(a,foot,type,0,0);vertex(b,foot,type,bays,0);vertex(b,h,type,bays,floors)
        vertex(b,h,type,bays,floors);vertex(a,h,type,0,floors);vertex(a,foot,type,0,0)
        a=b
      }
    }
  }
  let memory=0
  for(const {p,c,uv} of layers){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('surface',new T.Float32BufferAttribute(uv,3))
    g.setAttribute('color',new T.Float32BufferAttribute(c,3))
    g.computeVertexNormals()
    memory+=p.length*16
    const mesh=new T.Mesh(g,material)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.layers.enable(1)
    root.add(mesh)
  }
  const land=relief(data,west,north,river)
  const water=new T.Box3()
  for(const area of data.buildings)if(area.kind==='water')
    for(const point of area.rings[0])water.expandByPoint(new T.Vector3(point.x,0,point.y))
  water.intersect(new T.Box3(new T.Vector3(west,-1,north),new T.Vector3(west+size,1,north+size)))
  root.children[0].add(land.mesh)
  memory+=land.memory
  const trees=plantings(data,west,north,size,forest)
  root.children[1].add(trees)
  memory+=trees.instanceMatrix.array.byteLength*2
  return {root,water,get memory(){return memory+land.layer.memory},imagery:land.layer.select,dispose(){
    root.removeFromParent()
    for(const obj of root.children)(obj as T.Mesh).geometry.dispose()
    land.dispose()
    trees.dispose()
    material.dispose()
  }}
}
