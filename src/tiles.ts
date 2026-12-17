import * as T from 'three'
export const size=40075016.686*Math.cos(57.711015*Math.PI/180)/16384
function tile(lat:number,lon:number){
  return [(lon+180)/360*16384,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*8192]
}
export const [ox,oy]=tile(57.711015,11.971882)
export function project(lat:number,lon:number){
  const [x,y]=tile(lat,lon)
  return new T.Vector3((x-ox)*size,0,(y-oy)*size)
}

// Minimal read-only protobuf reader for OpenMapTiles building and
// transportation features plus water and green spaces.
export class Reader {
  offset=0
  constructor(readonly bytes:Uint8Array){}
  get more(){return this.offset<this.bytes.length}
  uint(){
    let n=0
    for(let i=0;i<10&&this.more;i++){
      const b=this.bytes[this.offset++]
      n+=(b&127)*2**(7*i)
      if(b<128)return n
    }
    throw Error('Invalid vector tile integer')
  }
  take(size:number){
    const start=this.offset
    this.offset+=size
    if(this.offset>this.bytes.length)throw Error('Incomplete tile')
    return this.bytes.subarray(start,this.offset)
  }
  *fields():Generator<[number,number|Uint8Array]>{
    while(this.more){
      const tag=this.uint(),type=tag&7
      if(type===0)yield [tag>>3,this.uint()]
      else if(type===2)yield [tag>>3,this.take(this.uint())]
      else if(type===1||type===5){
        const b=this.take(type===1?8:4),v=new DataView(b.buffer,b.byteOffset)
        yield [tag>>3,type===1?v.getFloat64(0,true):v.getFloat32(0,true)]
      }else throw Error('Unsupported tile encoding')
    }
  }
}
const decoder=new TextDecoder()

type Path=T.Vector2[]
type Building={kind:string,cover?:string,rings:Path[],height:number,base:number}
type Street={kind:string,path:Path,width:number,bridge:boolean}
export type CityMap={buildings:Building[],streets:Street[]}
const widths=new Map(Object.entries({motorway:10,trunk:10,primary:9,secondary:8,tertiary:7,
  minor:6,service:4,track:3,busway:6,rail:2.4,transit:2.4}))

export function decodeTile(bytes:Uint8Array,tx:number,ty:number,map:CityMap){
  for(const [field,layer] of new Reader(bytes).fields()){
    if(field!==3||typeof layer==='number')continue
    const entries=[...new Reader(layer).fields()]
    const name=decoder.decode(entries.find(([id])=>id===1)?.[1] as Uint8Array)
    if(!['water','park','landcover','landuse','building','transportation'].includes(name))continue
    const extent=Number(entries.find(([id])=>id===5)?.[1]??4096)
    const keys:string[]=[],values:(string|number)[]=[]
    for(const [id,b] of entries){
      if(typeof b==='number')continue
      if(id===3)keys.push(decoder.decode(b))
      if(id===4)for(const [kind,v] of new Reader(b).fields())
        values.push(typeof v==='number'?(kind===6?zigzag(v):v):decoder.decode(v))
    }
    for(const [id,b] of entries){
      if(id!==2||typeof b==='number')continue
      const tags=new Map<string,string|number>()
      let geom:Uint8Array|undefined,type=0
      for(const [key,v] of new Reader(b).fields()){
        if(key===3)type=Number(v)
        if(typeof v==='number')continue
        if(key===2){
          const t=new Reader(v)
          while(t.more)tags.set(keys[t.uint()],values[t.uint()])
        }
        if(key===4)geom=v
      }
      const building=name!=='transportation',kind=String(tags.get('class')),width=widths.get(String(tags.get('class')))
      if(!geom||tags.get('brunnel')==='tunnel'||(building?type!==3:type!==2||!width))continue
      const commands=new Reader(geom)
      let x=0,y=0,path:Path=[],polygon:Building|undefined
      const paths:Path[]=[]
      while(commands.more){
        const cmd=commands.uint(),op=cmd&7
        if(op===7)continue
        if(op!==1&&op!==2)throw Error('Invalid geometry command')
        for(let i=0;i<(cmd>>>3);i++){
          if(op===1){path=[];paths.push(path)}
          x+=zigzag(commands.uint());y+=zigzag(commands.uint())
          path.push(new T.Vector2((tx-ox+x/extent)*size,(ty-oy+y/extent)*size))
        }
      }
      for(const ring of paths){
        if(!building){
          map.streets.push({kind,path:ring,width:width!,bridge:tags.get('brunnel')==='bridge'})
          continue
        }
        if(ring.length<3)continue
        // Clockwise screen-space exteriors retain positive signed area
        // under the local coordinate rotation.
        if(T.ShapeUtils.area(ring)<0){polygon?.rings.push(ring);continue}
        const base=Math.max(0,Number(tags.get('render_min_height'))||0)
        if(name==='landuse'&&!['grass','cemetery','recreation_ground','village_green','forest'].includes(kind))continue
        polygon={kind:name,cover:kind,rings:[ring],base,height:Math.min(260,Number(tags.get('render_height'))||12)}
        map.buildings.push(polygon)
      }
    }
  }
}
function zigzag(v:number){return (v>>>1)^-(v&1)}
