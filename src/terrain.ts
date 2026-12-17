import * as T from 'three'
import {ox,oy,size,type CityMap} from './tiles'

// z14 tile boundaries share nodes, even when adjacent tiles load separately.
export const divisions=128,step=size/divisions
const width=2049,missing=-32768
const x0=(8729-ox)*size,z0=(4951-oy)*size
let grid:Int16Array|undefined
export let terrainVersion=0
export function installTerrain(data:Int16Array){
  if(data.length!==width*width)throw Error('Invalid terrain grid')
  fringe.clear()
  grid=data
  terrainVersion++
}
export async function loadTerrain(){
  const response=await fetch('/terrain.bin.gz',{signal:AbortSignal.timeout(20000)})
  if(!response.ok)throw Error('Elevation unavailable')
  const bytes=new Uint8Array(await response.arrayBuffer())
  const raw=bytes[0]===31&&bytes[1]===139?
    await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bytes.buffer
  installTerrain(new Int16Array(raw))
}
function node(i:number,j:number){
  if(!grid||i<0||j<0||i>=width||j>=width)return missing
  return grid[j*width+i]
}
// Soften the transition to the flat map beyond the survey. Keep these
// extrapolations separate from the measured heights shown in the UI.
const fringe=new Map<number,number>()
function renderedNode(i:number,j:number){
  const y=node(i,j)
  if(y!==missing)return y
  if(!grid||i< -12||j< -12||i>=width+12||j>=width+12)return 0
  const key=i+j*4096
  const cached=fringe.get(key)
  if(cached!==undefined)return cached
  let value=0
  for(let r=1;r<=12;r++){
    const adjacent=[node(i-r,j),node(i+r,j),node(i,j-r),node(i,j+r)].filter(h=>h!==missing)
    if(!adjacent.length)continue
    value=adjacent.reduce((a,b)=>a+b)/adjacent.length*(1-T.MathUtils.smoothstep(r,0,12))
    break
  }
  fringe.set(key,value)
  return value
}
// Match PlaneGeometry's SW–NE diagonal instead of bilinear interpolation.
export function elevation(x:number,z:number,sample=node){
  const u=(x-x0)/step,v=(z-z0)/step
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
  const nw=sample(i,j),ne=sample(i+1,j),sw=sample(i,j+1),se=sample(i+1,j+1)
  if(Math.min(nw,ne,sw,se)===missing)return null
  return (a+b<=1?nw+(ne-nw)*a+(sw-nw)*b:se+(sw-se)*(1-a)+(ne-se)*(1-b))/10
}
export function groundAt(x:number,z:number){return elevation(x,z,renderedNode)??0}

// Paint vector surfaces onto the actual relief. Long street segments and
// concave parks cannot cut through a hill or float over a valley this way.
function surface(map:CityMap,west:number,north:number){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const ctx=canvas.getContext('2d')!
  ctx.scale(1024/size,1024/size)
  ctx.translate(-west,-north)
  ctx.fillStyle='#bfc4bb'
  ctx.fillRect(west,north,size,size)
  function path(points:T.Vector2[]){
    ctx.moveTo(points[0].x,points[0].y)
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y)
  }
  for(const kind of ['landuse','landcover','park','water']){
    ctx.fillStyle=kind==='water'?'#387789':kind==='park'?'#87a86c':'#779860'
    for(const area of map.buildings)if(area.kind===kind){
      ctx.beginPath()
      for(const ring of area.rings){path(ring);ctx.closePath()}
      ctx.fill('evenodd')
    }
  }
  ctx.lineJoin=ctx.lineCap='round'
  for(const bridges of [false,true])for(const line of map.streets){
    if(line.bridge!==bridges||line.path.length<2)continue
    ctx.strokeStyle=['rail','transit'].includes(line.kind)?'#706963':bridges?'#888d90':'#777d80'
    ctx.lineWidth=line.width*1.1
    ctx.beginPath()
    path(line.path)
    ctx.stroke()
  }
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}

export function relief(map:CityMap,west:number,north:number){
  const geo=new T.PlaneGeometry(size,size,divisions,divisions)
  geo.rotateX(-Math.PI/2)
  const pos=geo.attributes.position
  const i0=Math.round((west-x0)/step),j0=Math.round((north-z0)/step)
  const normal=geo.attributes.normal,n=new T.Vector3()
  for(let j=0;j<=divisions;j++)for(let i=0;i<=divisions;i++){
    const u=i0+i,v=j0+j,index=j*(divisions+1)+i
    pos.setXYZ(index,west+i*step,renderedNode(u,v)/10,north+j*step)
    // Central differences include the neighbouring tile at shared edges.
    n.set(renderedNode(u-1,v)-renderedNode(u+1,v),20*step,
      renderedNode(u,v-1)-renderedNode(u,v+1)).normalize()
    normal.setXYZ(index,n.x,n.y,n.z)
  }

  const texture=typeof document==='undefined'?null:surface(map,west,north)
  const material=new T.MeshLambertMaterial({map:texture})
  if(texture)material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      if(diffuseColor.b>diffuseColor.r*2.5){
        vec2 p=vMapUv*${size.toFixed(5)};
        float waves=sin(p.x*.62-p.y*1.6+sin(p.x*.24)*2.)+sin(p.x*1.3-p.y*3.4);
        diffuseColor.rgb*=1.+.07*waves*(1.-smoothstep(.15,.9,length(fwidth(p))));
      }
    `)
  }
  const mesh=new T.Mesh(geo,material)
  mesh.receiveShadow=mesh.castShadow=true
  mesh.name='RH 2000 terrain'
  const memory=pos.count*32+geo.index!.count*2+(texture?1024*1024*4*4/3:0)
  return {mesh,memory,dispose(){geo.dispose();material.dispose();texture?.dispose()}}
}
