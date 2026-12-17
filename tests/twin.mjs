import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const code=await build({stdin:{contents:"export * from './src/feeds';export * from './server/twin'",resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false})
const {notices,vehicles,twin}=await import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].contents).toString('base64'))

test('Reports distinguish scheduled closures, regional roadworks and unrelated notices',()=>{
 const road={category:0,title:'E6',description:'Arbete',latitude:57.71,longitude:11.97}
 assert.deepEqual(notices({messages:[road,{...road,description:'Avstängd nattetid'},{...road,latitude:59},{...road,category:3}]}).map(p=>p.kind),['traffic','closure'])
})
test('GTFS-RT positions require recent timestamps and local coordinates',()=>{
 const field=(n,data)=>[n*8+2,data.length,...data]
 function float(n,value){
   const b=Buffer.alloc(4)
   b.writeFloatLE(value)
   return [n*8+5,...b]
 }
 function sample(lat){
   const position=field(2,[...float(1,lat),...float(2,11.97)])
   return Uint8Array.from([...field(1,[24,100]),...field(2,field(4,position))])
 }
 assert.equal(vehicles(sample(57.71),101000)[0].kind,'transit')
 assert.equal(vehicles(sample(57.71),240000).length,0)
 assert.equal(vehicles(sample(59),101000).length,0)
})
test('Archive publishes nine validated tiles together and rejects incomplete updates',async t=>{
 const cwd=process.cwd(),tmp=mkdtempSync(join(tmpdir(),'gbg-'))
 const bytes=readFileSync('public/tiles/8736-4959.pbf')
 process.chdir(tmp)
 t.after(()=>{process.chdir(cwd);rmSync(tmp,{recursive:true,force:true})})
 let id='20261221_190122_pt',fail=false
 t.mock.method(globalThis,'fetch',async url=>{
   if(url.endsWith('/planet'))return Response.json({tiles:['https://tiles.openfreemap.org/planet/'+id+'/{z}/{x}/{y}.pbf']})
   return new Response(fail&&url.endsWith('8737/4960.pbf')?new Uint8Array():bytes)
 })
 async function call(path){
   let handler,output
   twin('').configurePreviewServer({middlewares:{use(fn){handler=fn}}})
   await handler({url:'/api/twin/'+path},{setHeader(){},end(data){output=data}})
   return output
 }
 const first=JSON.parse(await call('maps'))
 assert.equal(first.versions[0].id,id)
 assert.deepEqual(await call(id+'/8736-4959.pbf'),bytes)
 fail=true
 id='20261228_190122_pt'
 const second=JSON.parse(await call('maps'))
 assert.equal(second.latest,null)
 assert.deepEqual(second.versions,first.versions)
 assert.equal(JSON.parse(await call('transit')).unconfigured,true)
})
