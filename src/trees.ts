import {groundAt} from './terrain'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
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
export function plantings(map:CityMap,west:number,north:number,size:number){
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
  let seed=127
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const sites:T.Vector3[]=[]
  for(let d=5;d<=105;d+=10){
    if(d===45||d===55)continue
    const tree=frame(d).at(-8.25,.23)
    if(tree.x>=west&&tree.x<west+size&&tree.z>=north&&tree.z<north+size)sites.push(tree)
  }
  for(const {kind,rings} of map.buildings){
    if(kind==='building'||kind==='water')continue
    const bounds=new T.Box2().setFromPoints(rings[0])
    const step=kind==='landcover'?13:18
    for(let x=bounds.min.x;x<bounds.max.x&&sites.length<1250;x+=step)
      for(let z=bounds.min.y;z<bounds.max.y&&sites.length<1250;z+=step){
        const X=x+rand()*step,Z=z+rand()*step
        if(X<west||X>=west+size||Z<north||Z>=north+size||blocked.has(key(X,Z)))continue
        if(!inside(X,Z,rings[0])||rings.slice(1).some(r=>inside(X,Z,r)))continue
        sites.push(new T.Vector3(X,groundAt(X,Z)-.12,Z))
        reserve(X,Z)
      }
  }
  function tint(g:T.BufferGeometry,c:number){
    const color=new T.Color(c),a=[]
    for(let i=0;i<g.attributes.position.count;i++)a.push(color.r,color.g,color.b)
    g.setAttribute('color',new T.Float32BufferAttribute(a,3))
    return g
  }
  const geo=mergeGeometries([
    tint(new T.CylinderGeometry(.13,.25,4,5).toNonIndexed().translate(0,2,0),0x6a5845),
    tint(new T.IcosahedronGeometry(2.7).scale(1,1.3,1).translate(0,5.6,0),0x739451),
    tint(new T.IcosahedronGeometry(1.95).translate(1.2,4.6,.6),0x5d8343)
  ])
  const trees=new T.InstancedMesh(geo,new T.MeshLambertMaterial({vertexColors:true}),sites.length)
  trees.name='Gothenburg green spaces'
  const transform=new T.Object3D()
  sites.forEach((v,i)=>{
    transform.position.copy(v)
    transform.rotation.y=rand()*6.28
    transform.scale.setScalar(.68+rand()*.84)
    transform.updateMatrix()
    trees.setMatrixAt(i,transform.matrix)
    trees.setColorAt(i,new T.Color([0xe5f2ce,0xaacaba,0xffe6a3,0xbfdfad][i%4]))
  })
  trees.castShadow=trees.receiveShadow=true
  trees.addEventListener('dispose',()=>{geo.dispose();(trees.material as T.Material).dispose()})
  return trees
}
