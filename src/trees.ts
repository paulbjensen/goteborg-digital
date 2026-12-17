import {groundAt} from './terrain'
import * as T from 'three'
import {grove,crownGeometry,type Grove} from './foliage'
import {position,length,frame} from './route'
import type {CityMap} from './tiles'

function inside(x:number,z:number,ring:T.Vector2[]){
  let hit=false,a=ring[ring.length-1]
  for(const b of ring){
    if((a.y>z)!==(b.y>z)&&x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x)hit=!hit
    a=b
  }
  return hit
}
const route=Array.from({length:Math.ceil(length/6)},(_,i)=>position(i*6))
export function plantings(map:CityMap,west:number,north:number,size:number,shared?:Grove){
  // Sparse occupancy grid keeps trunks away from the mapped roads.
  const blocked=new Set<number>()
  const key=(x:number,z:number)=>Math.floor(x/5)*100000+Math.floor(z/5)
  function reserve(x:number,z:number){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)blocked.add(key(x+i*5,z+j*5))
  }
  for(const p of route)reserve(p.x,p.z)
  for(const {path} of map.streets)for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],n=Math.ceil(a.distanceTo(b)/4)
    for(let j=0;j<n;j++)reserve(a.x+(b.x-a.x)*j/n,a.y+(b.y-a.y)*j/n)
  }
  // Bucket excluded polygons so testing each trunk stays local.
  const exclusions=new Map<number,typeof map.buildings>()
  const cell=(x:number,z:number)=>Math.floor(x/40)*100000+Math.floor(z/40)
  for(const area of map.buildings){
    if(area.kind!=='water'&&area.kind!=='building')continue
    const box=new T.Box2().setFromPoints(area.rings[0])
    for(let i=Math.floor(box.min.x/40);i<=Math.floor(box.max.x/40);i++)
      for(let j=Math.floor(box.min.y/40);j<=Math.floor(box.max.y/40);j++){
        const id=i*100000+j
        if(!exclusions.has(id))exclusions.set(id,[])
        exclusions.get(id)!.push(area)
      }
  }
  function occupied(x:number,z:number){
    return exclusions.get(cell(x,z))?.some(a=>inside(x,z,a.rings[0])&&!a.rings.slice(1).some(r=>inside(x,z,r)))
  }
  let seed=Math.imul(Math.floor(west),73)^Math.floor(north)
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const sites:T.Vector3[]=[],kinds:number[]=[]
  for(let d=5;d<=105;d+=10){
    if(d===45||d===55)continue
    const tree=frame(d).at(-8.25,.23)
    if(tree.x>=west&&tree.x<west+size&&tree.z>=north&&tree.z<north+size){
      sites.push(tree)
      kinds.push(1)
    }
  }
  const candidates=[]
  for(const {kind,rings,cover} of map.buildings){
    if(kind==='building'||kind==='water'||['rock','sand','ice','farmland'].includes(cover??''))continue
    const bounds=new T.Box2().setFromPoints(rings[0])
    const wood=cover==='wood'||cover==='forest'
    const step=wood?7:kind==='park'?15:cover==='grass'?26:19
    for(let x=Math.max(west,bounds.min.x);x<Math.min(west+size,bounds.max.x);x+=step)
      for(let z=Math.max(north,bounds.min.y);z<Math.min(north+size,bounds.max.y);z+=step){
        const X=x+rand()*step,Z=z+rand()*step
        if(X>=west+size||Z>=north+size||blocked.has(key(X,Z)))continue
        if(!inside(X,Z,rings[0])||rings.slice(1).some(r=>inside(X,Z,r))||occupied(X,Z))continue
        candidates.push({X,Z,wood})
      }
  }
  // Randomise before capping so large forests don't exhaust the budget
  // on one side of the tile. Woodland has tighter spacing than parkland.
  for(let i=candidates.length;i>0&&sites.length<2400;i--){
    const j=Math.floor(rand()*i),{X,Z,wood}=candidates[j]
    candidates[j]=candidates[i-1]
    if(blocked.has(key(X,Z)))continue
    sites.push(new T.Vector3(X,groundAt(X,Z)-.12,Z))
    kinds.push(wood&&rand()<.42?3:Math.floor(rand()*3))
    if(wood)blocked.add(key(X,Z))
    else reserve(X,Z)
  }
  const canopy=shared??grove()
  const geo=crownGeometry(kinds)
  const trees=new T.InstancedMesh(geo,canopy.material,sites.length)
  trees.customDepthMaterial=canopy.depth
  trees.layers.enable(1)
  trees.name='Gothenburg green spaces'
  const transform=new T.Object3D()
  sites.forEach((v,i)=>{
    transform.position.copy(v)
    transform.rotation.y=rand()*6.28
    const h=.74+rand()*.72,w=h*(.8+rand()*.42)
    transform.scale.set(w,kinds[i]===3?h*1.35:h,w)
    transform.updateMatrix()
    trees.setMatrixAt(i,transform.matrix)
    trees.setColorAt(i,new T.Color([0xfffecf,0xbddfc6,0xffe6a3,0xe3ffdd][i%4]))
  })
  trees.castShadow=trees.receiveShadow=true
  trees.addEventListener('dispose',()=>{geo.dispose();if(!shared)canopy.dispose()})
  return trees
}
