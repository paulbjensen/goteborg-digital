import {Vector2,ShapeUtils} from 'three'

type Edge={origin:Vector2,along:Vector2,inward:Vector2}
const distance=(p:Vector2,e:Edge)=>(p.x-e.origin.x)*e.inward.x+(p.y-e.origin.y)*e.inward.y

// A hip roof is the lower envelope of one inclined plane per eave.
// Clip each facet to the region where that eave is nearest. Concave
// blocks and courtyards keep their original, hole-aware triangulation.
export function hipRoof(ring:Vector2[],height:number){
  if(ring.length<3||ring.length>12||height<6||height>29)return
  const area=ShapeUtils.area(ring)
  if(area<45||area>1450)return
  const edges:Edge[]=[]
  for(let i=0;i<ring.length;i++){
    const origin=ring[i],along=ring[(i+1)%ring.length].clone().sub(origin)
    if(along.length()<.1)return
    along.normalize()
    const edge={origin,along,inward:new Vector2(-along.y,along.x)}
    if(ring.some(p=>distance(p,edge)<-.001))return
    if(!edges.some(e=>e.along.dot(along)>.9999999&&Math.abs(distance(origin,e))<.001))edges.push(edge)
  }
  let radius=0
  const facets=edges.map(edge=>{
    let polygon=ring
    for(const other of edges){
      if(other===edge||!polygon.length)continue
      const next:Vector2[]=[]
      let a=polygon[polygon.length-1],da=distance(a,other)-distance(a,edge)
      for(const b of polygon){
        const db=distance(b,other)-distance(b,edge)
        if(da*db<0)next.push(a.clone().lerp(b,da/(da-db)))
        if(db>=0)next.push(b)
        a=b;da=db
      }
      polygon=next
    }
    const points=polygon.map(p=>{
      const rise=Math.max(0,distance(p,edge))
      radius=Math.max(radius,rise)
      return {p,rise,u:p.dot(edge.along)}
    })
    return points
  })
  if(radius<2.2)return
  const pitch=Math.min(.58,3.8/radius,height*.28/radius)
  return {facets,pitch,drop:radius*pitch}
}

// The incircle of a roof triangle guarantees clearance from courtyard
// openings, even when the centre of the building is outside its footprint.
export function equipmentSite(points:Vector2[],faces:number[][]){
  let clearance=2.3
  let site
  for(const [i,j,k] of faces){
    const a=points[i],b=points[j],c=points[k]
    const ab=a.distanceTo(b),bc=b.distanceTo(c),ca=c.distanceTo(a)
    const perimeter=ab+bc+ca
    const radius=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))/perimeter
    if(!(radius>clearance))continue
    clearance=radius
    const centre=a.clone().multiplyScalar(bc).addScaledVector(b,ca).addScaledVector(c,ab).divideScalar(perimeter)
    const axis=b.clone().sub(a).normalize()
    site={centre,axis,radius}
  }
  return site
}

// Same-direction edges have the same outward face. A low podium may
// duplicate a tower wall, whereas adjacent houses have opposite edges.
export function frontageOwners(buildings:{kind:string,rings:Vector2[][],height:number,base:number}[]){
  const owners=new Map<string,number>()
  const key=(a:Vector2,b:Vector2)=>[a.x,a.y,b.x,b.y].join(',')
  for(const building of buildings){
    if(building.kind!=='building'||building.base>0)continue
    for(const ring of building.rings){
      let a=ring[ring.length-1]
      for(const b of ring){
        const id=key(a,b)
        owners.set(id,Math.max(owners.get(id)??0,building.height))
        a=b
      }
    }
  }
  return (a:Vector2,b:Vector2,height:number)=>height>=(owners.get(key(a,b))??0)
}
