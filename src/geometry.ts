import {architecture,finish} from './surfaces'
import {plantings} from './trees'
import * as T from 'three'
import {decodeTile,ox,oy,size,type CityMap} from './tiles'

// One batch per tile and detail band. The low band keeps the skyline
// and major transport links, with small buildings filled in nearby.
export function buildTile(bytes:Uint8Array,x:number,y:number,night={value:0}){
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
    const block=kind==='building',water=kind==='water'
    const {x,y:z}=rings[0][0]
    // Replace the mapped tower shells with the stepped / twisting models.
    if(block&&((height===86&&Math.hypot(x+265,z+250)<45)||
       (height===246&&Math.hypot(x+1938,z-130)<35)||
       (height>=49&&height<=72&&Math.hypot(x+54,z+265)<74)))continue
    const {wall,roof,style}=architecture(x,z,height)
    const h=block?Math.max(base+1,height):water?.32:kind==='park'?.18:kind==='landcover'?.12:.06
    batch=layers[Number(block&&height<16&&Math.abs(T.ShapeUtils.area(rings[0]))<500)]
    const faces=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1))
    const points=rings.flat()
    color.set(block?roof:water?0x387789:kind==='park'?0x87a86c:0x779860)
    for(const f of faces)for(const i of f)vertex(points[i],h,water?4:block?5:0)
    if(!block)continue
    color.set(wall)
    const floors=Math.max(1,Math.round((h-base)/3.45))
    for(const ring of rings){
      let a=ring[ring.length-1]
      for(const b of ring){
        const bays=Math.round(a.distanceTo(b)/(style===2?1.65:3.2))
        const type=bays?style:0
        vertex(a,base,type,0,0);vertex(b,base,type,bays,0);vertex(b,h,type,bays,floors)
        vertex(b,h,type,bays,floors);vertex(a,h,type,0,floors);vertex(a,base,type,0,0)
        a=b
      }
    }
  }
  for(const {kind,path,width,bridge} of data.streets){
    const rail=kind==='rail'||kind==='transit'
    batch=layers[Number(!bridge&&width<6)]
    color.set(rail?0x706963:bridge?0x888d90:0x777d80)
    // Schematic lines stay below the continuous drivable deck.
    const h=bridge?(rail?.55:.52):rail?.49:.4
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],n=b.clone().sub(a).normalize()
      n.set(-n.y,n.x).multiplyScalar(width*.55)
      const l=a.clone().add(n),r=b.clone().sub(n)
      vertex(l,h);vertex(a.clone().sub(n),h);vertex(r,h)
      vertex(l,h);vertex(r,h);vertex(b.clone().add(n),h)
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
    root.add(mesh)
  }
  const trees=plantings(data,west,north,size)
  root.children[1].add(trees)
  memory+=trees.instanceMatrix.array.byteLength*2
  return {root,memory,dispose(){
    root.removeFromParent()
    for(const obj of root.children)(obj as T.Mesh).geometry.dispose()
    trees.dispose()
    material.dispose()
  }}
}
