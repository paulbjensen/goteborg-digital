import {Reader} from './tiles'
export type Pin={lat:number,lon:number,title:string,detail:string,kind:'closure'|'traffic'|'transit'}
export type Snapshot={id:string,template:string}
export const baseline='20261214_190122_pt'
export function inCity(lat:number,lon:number){
  return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.hypot((lat-57.711)*111.32,(lon-11.972)*59.45)<12
}

type Notice={category:number,latitude:number,longitude:number,title:string,description:string,exactlocation:string,subcategory:string}
export function notices(data:{messages:Notice[]}):Pin[]{
  return data.messages.filter(m=>(m.category===0||m.category===2)&&inCity(m.latitude,m.longitude)).map(m=>({
    lat:m.latitude,lon:m.longitude,title:m.title,
    detail:[m.subcategory,m.exactlocation,m.description].filter(Boolean).join(' · '),
    kind:/avstäng|stängs|stängd|helt stopp/i.test(m.description+' '+m.subcategory)?'closure':'traffic'
  }))
}

// GTFS-Realtime FeedMessage → FeedEntity → VehiclePosition → Position.
// Accept fresh locations only. A trip ID is not a public line number.
export function vehicles(bytes:Uint8Array,now=Date.now()):Pin[]{
  const result:Pin[]=[]
  let feedTime=0
  for(const [id,part] of new Reader(bytes).fields()){
    if(typeof part==='number')continue
    if(id===1){
      for(const [key,v] of new Reader(part).fields())if(key===3)feedTime=Number(v)
    }
    if(id!==2)continue
    for(const [tag,entity] of new Reader(part).fields()){
      if(tag!==4||typeof entity==='number')continue
      let lat=NaN,lon=NaN,time=feedTime,label=''
      for(const [field,value] of new Reader(entity).fields()){
        if(field===5)time=Number(value)
        if(typeof value==='number')continue
        if(field===2)for(const [k,v] of new Reader(value).fields()){
          if(k===1)lat=Number(v)
          if(k===2)lon=Number(v)
        }
        if(field===8)for(const [k,v] of new Reader(value).fields())
          if(k===2&&typeof v!=='number')label=new TextDecoder().decode(v)
      }
      if(inCity(lat,lon)&&Math.abs(now-time*1000)<120000)
        result.push({lat,lon,title:'Västtrafik '+label,kind:'transit',detail:new Date(time*1000).toISOString()})
    }
  }
  return result
}
