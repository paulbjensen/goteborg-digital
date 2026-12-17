import * as T from 'three'
import {decodeTile,ox,oy,size,type CityMap} from './tiles'

// One batch per tile and detail band. The low band keeps the skyline
// and major transport links, with small buildings filled in nearby.
export function buildTile(bytes:Uint8Array,x:number,y:number){
  const data:CityMap={buildings:[],streets:[]}
  decodeTile(bytes,x,y,data)
  const root=new T.Group()
  const west=(x-ox)*size,north=(y-oy)*size
  const planes=[new T.Plane(new T.Vector3(1,0,0),-west),new T.Plane(new T.Vector3(-1,0,0),west+size),
    new T.Plane(new T.Vector3(0,0,1),-north),new T.Plane(new T.Vector3(0,0,-1),north+size)]
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,clippingPlanes:planes,clipShadows:true})
  const layers=[0,1].map(()=>({p:[] as number[],c:[] as number[]}))
  let batch=layers[0]
  const color=new T.Color()
  function vertex(v:T.Vector2,h:number){
    batch.p.push(v.x,h,v.y)
    batch.c.push(color.r,color.g,color.b)
  }
  for(const {rings,kind,height,base} of data.buildings){
    const block=kind==='building',water=kind==='water'
    const h=block?Math.max(base+1,height):water?.32:kind==='park'?.18:kind==='landcover'?.12:.06
    batch=layers[Number(block&&height<16&&Math.abs(T.ShapeUtils.area(rings[0]))<500)]
    const faces=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1))
    const points=rings.flat()
    color.set(block?(height>35?0x9caab2:height>16?0xd4b9a2:0xe2d6c6):water?0x508fa4:0x92b597)
    for(const f of faces)for(const i of f)vertex(points[i],h)
    if(!block)continue
    color.set(height>35?0xafc2c9:0xe8dfce)
    for(const ring of rings){
      let a=ring[ring.length-1]
      for(const b of ring){
        vertex(a,base);vertex(b,base);vertex(b,h)
        vertex(b,h);vertex(a,h);vertex(a,base)
        a=b
      }
    }
  }
  for(const {kind,path,width,bridge} of data.streets){
    const rail=kind==='rail'||kind==='transit'
    batch=layers[Number(!bridge&&width<6)]
    color.set(rail?0x878787:bridge?0xf9f4e7:0xfffdf3)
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
  for(const {p,c} of layers){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(c,3))
    g.computeVertexNormals()
    memory+=p.length*12
    const mesh=new T.Mesh(g,material)
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
  }
  return {root,memory,dispose(){
    root.removeFromParent()
    for(const obj of root.children)(obj as T.Mesh).geometry.dispose()
    material.dispose()
  }}
}
