import type {Plugin,Connect} from 'vite'
import {mkdir,readFile,readdir,rename,writeFile,rm} from 'node:fs/promises'
import {notices,vehicles,baseline,type Snapshot} from '../src/feeds'
import {decodeTile} from '../src/tiles'

const directory='.city-data'
const version=/^\d{8}_\d{6}_pt$/
async function get(url:string){
  const res=await fetch(url,{signal:AbortSignal.timeout(18000),redirect:'error'})
  if(!res.ok)throw Error('Feed unavailable')
  return res
}
async function archive(){
  await mkdir(directory,{recursive:true})
  const list:Snapshot[]=[]
  for(const id of (await readdir(directory)).filter(id=>version.test(id)).sort().reverse()){
    const template=await readFile(directory+'/'+id+'/template','utf8')
    list.push({id,template})
  }
  return list
}
// Publish only after all nine central tiles decode. Never overwrite the
// packaged baseline. The temporary directory is excluded from discovery.
async function update(){
  const {tiles}=await (await get('https://tiles.openfreemap.org/planet')).json()
  const template=String(tiles[0])
  const id=template.split('/')[4]
  if(!version.test(id)||template!=='https://tiles.openfreemap.org/planet/'+id+'/{z}/{x}/{y}.pbf')throw Error('Unexpected map source')
  if(id<=baseline||(await archive()).some(s=>s.id===id))return id
  const tmp=directory+'/.incoming-'+process.pid
  await mkdir(tmp,{recursive:true})
  try{
    for(let i=8735;i<=8737;i++){
      await Promise.all([4958,4959,4960].map(async j=>{
        const url=template.replace('{z}','14').replace('{x}',String(i)).replace('{y}',String(j))
        const data=new Uint8Array(await (await get(url)).arrayBuffer())
        const map={buildings:[],streets:[]}
        decodeTile(data,i,j,map)
        if(!map.buildings.length||!map.streets.length)throw Error('Incomplete map')
        await writeFile(tmp+'/'+i+'-'+j+'.pbf',data)
      }))
    }
    await writeFile(tmp+'/template',template)
    await rename(tmp,directory+'/'+id)
    const snapshots=await archive()
    for(const old of snapshots.slice(12))await rm(directory+'/'+old.id,{recursive:true})
    return id
  }finally{await rm(tmp,{recursive:true,force:true})}
}
function cached<T>(ms:number,load:()=>Promise<T>){
  let pending:Promise<T>|undefined,until=0
  return ()=>{
    if(!pending||Date.now()>until){
      until=Infinity
      pending=load().then(value=>{until=Date.now()+ms;return value},e=>{until=Date.now()+30000;throw e})
    }
    return pending
  }
}
export function twin(key:string):Plugin{
  const traffic=cached(120000,async()=>({
    items:notices(await (await get('https://api.sr.se/api/v2/traffic/messages?format=json&pagination=false')).json()),at:Date.now()
  }))
  const transit=cached(30000,async()=>({
    items:vehicles(new Uint8Array(await (await get('https://opendata.samtrafiken.se/gtfs-rt/vt/VehiclePositions.pb?key='+encodeURIComponent(key))).arrayBuffer())),at:Date.now()
  }))
  const refresh=cached(6*3600000,update)
  const handle:Connect.NextHandleFunction=async(req,res,next)=>{
    const path=req.url?.split('?')[0]??''
    if(!path.startsWith('/api/twin/'))return next()
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Type','application/json')
    try{
      const tile=path.match(/^\/api\/twin\/(\d{8}_\d{6}_pt)\/(873[567]-(?:495[89]|4960)\.pbf)$/)
      if(tile){
        const body=await readFile(directory+'/'+tile[1]+'/'+tile[2])
        res.setHeader('Content-Type','application/octet-stream')
        res.end(body)
        return
      }
      if(path==='/api/twin/maps'){
        const latest=await refresh().catch(()=>null)
        res.end(JSON.stringify({latest,versions:await archive()}))
      }else if(path==='/api/twin/traffic')res.end(JSON.stringify(await traffic()))
      else if(path==='/api/twin/transit')res.end(JSON.stringify(key?await transit():{unconfigured:true}))
      else{res.statusCode=404;res.end('{}')}
    }catch{res.statusCode=503;res.end('{"error":"Source unavailable"}')}
  }
  return {name:'city-twin',configureServer(server){server.middlewares.use(handle)},
    configurePreviewServer(server){server.middlewares.use(handle)}}
}
