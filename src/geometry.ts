import {hipRoof,equipmentSite,frontageOwners} from './roofs'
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
  finish(material,night,river)
  const layers=[0,1].map(()=>({p:[] as number[],uv:[] as number[],c:[] as number[]}))
  let batch=layers[0]
  const color=new T.Color()
  function vertex(v:T.Vector2,h:number,style=0,u=v.x/5,t=v.y/5){
    batch.uv.push(u,t,style)
    batch.p.push(v.x,h,v.y)
    batch.c.push(color.r,color.g,color.b)
  }
  const ownsWall=frontageOwners(data.buildings)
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
    const shell=layers[Number(height<16&&Math.abs(T.ShapeUtils.area(rings[0]))<500)]
    batch=shell
    const faces=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1))
    const points=rings.flat()
    const hip=style===1&&rings.length===1&&base===0?hipRoof(rings[0],height):undefined
    const eave=h-(hip?.drop??0)
    color.set(roof)
    if(hip){
      const slope=Math.hypot(1,hip.pitch)
      for(const facet of hip.facets){
        for(let i=2;i<facet.length;i++){
          for(const j of [0,i-1,i]){
            const {p,rise,u}=facet[j]
            vertex(p,eave+rise*hip.pitch,6,u,rise*slope)
          }
        }
      }
    }else{
      for(const f of faces)for(const i of f)vertex(points[i],h,5)
      batch=layers[1]
      const site=height>=7&&base===0&&bounds.getSize(new T.Vector2()).length()>26?
        equipmentSite(points,faces):undefined
      if(site){
        const {centre,axis,radius}=site
        const side=new T.Vector2(-axis.y,axis.x)
        const unit=Math.min(radius*.43,5.4)
        const skylight=style===3||roof===0x75918b||unit>4.5
        const cap=h+(skylight?.42:1.26)
        const corners=[[-1.8,-1],[1.8,-1],[1.8,1],[-1.8,1]].map(([u,v])=>
          centre.clone().addScaledVector(axis,u*unit).addScaledVector(side,v*unit))
        color.set(0x596068)
        for(let i=0;i<4;i++){
          const a=corners[i],b=corners[(i+1)%4]
          vertex(a,h);vertex(b,h);vertex(a,cap)
          vertex(b,h);vertex(b,cap);vertex(a,cap)
        }
        color.set(skylight?0x7696a2:0xb8bab8)
        for(const i of [0,1,2,0,2,3])vertex(corners[i],cap,skylight?7:8,i===1||i===2?1:0,i>=2?1:0)
      }
    }
    const floors=Math.max(1,Math.round((eave-level-base)/3.45))
    for(const ring of rings){
      let a=ring[ring.length-1]
      for(const b of ring){
        if(!base&&!ownsWall(a,b,height)){a=b;continue}
        batch=shell
        const width=a.distanceTo(b)
        const bays=Math.round(width/(style===2?1.65:3.2))
        // The extra style band identifies long street frontages with
        // commercial glazing, keeping upper floors on the same material.
        const shop=ring===rings[0]&&base===0&&floors>=3&&bays>=4&&style!==3
        const type=bays?style+(shop?10:0):0
        color.set(wall)
        vertex(a,foot,type,0,0);vertex(b,foot,type,bays,0);vertex(b,eave,type,bays,floors)
        vertex(b,eave,type,bays,floors);vertex(a,eave,type,0,floors);vertex(a,foot,type,0,0)
        batch=layers[1]
        if(shop){
          const lintel=foot+.87*(eave-foot)/floors
          const out=b.clone().sub(a).normalize()
          out.set(out.y,-out.x).multiplyScalar(.64)
          const u=a.clone().add(out),v=b.clone().add(out)
          color.set(0x474543)
          vertex(a,lintel);vertex(u,lintel);vertex(v,lintel)
          vertex(a,lintel);vertex(v,lintel);vertex(b,lintel)
          vertex(u,lintel);vertex(v,lintel);vertex(v,lintel-.14)
          vertex(u,lintel);vertex(v,lintel-.14);vertex(u,lintel-.14)
        }
        if(width>=6&&height>=7){
          const offset=b.clone().sub(a).normalize()
          offset.set(offset.y,-offset.x).multiplyScalar(hip?.35:.18)
          const outA=a.clone().add(offset),outB=b.clone().add(offset)
          const top=eave+(hip?0:.32)
          color.set(hip?0x524741:0x878b8c)
          vertex(outA,top-.24);vertex(outB,top-.24);vertex(outB,top)
          vertex(outA,top-.24);vertex(outB,top);vertex(outA,top)
          color.set(hip?roof:0xb0afab)
          vertex(a,top);vertex(outA,top);vertex(outB,top)
          vertex(a,top);vertex(outB,top);vertex(b,top)
          if(!hip){
            vertex(a,eave);vertex(b,eave);vertex(b,top)
            vertex(a,eave);vertex(b,top);vertex(a,top)
          }
        }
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
