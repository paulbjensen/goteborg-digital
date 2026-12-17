import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
const bundle=await build({stdin:{contents:"export * from './src/route'; export * from './src/road'; export * from './src/tiles'; export * from './src/world'; export * from './src/geometry'",resolveDir:process.cwd()},bundle:true,format:'esm',write:false})
const {journey,length,frame,span,road,nearby,project,buildTile,places,size}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
test('Camera selects a bounded window with nearest tile first',()=>{
 const a=nearby(0,0,1)
 assert.equal(a.length,9)
 assert.equal(a[0].key,'8736-4959')
 assert.equal(nearby(0,0,2).length,25)
 assert.equal(nearby(size,0,1).filter(t=>a.some(u=>u.key===t.key)).length,6)
 assert.equal(project(places[4][1],places[4][2]).x< -3000,true)
})
test('All nine starter tiles build both mesh layers with finite coordinates',()=>{
 for(const t of nearby(0,0,1)){
  const tile=buildTile(readFileSync('public/tiles/'+t.key+'.pbf'),t.i,t.j)
  assert.equal(tile.root.children.length,2)
  for(const mesh of tile.root.children){
   const p=mesh.geometry.attributes.position
   assert.ok(p.count>0)
   assert.ok(p.array.every(Number.isFinite))
  }
  tile.dispose()
 }
})

test('Route deck is continuous across the raised span and meets ground at both ends',()=>{
 assert.ok(length>2400&&length<2450)
 assert.equal(frame(0).point.y, .59)
 assert.equal(frame(length).point.y, .59)
 assert.equal(frame(span).point.y,14.59)
 for(let d=0;d<length;d++){
   const a=frame(d),b=frame(d+1)
   assert.ok(a.point.distanceTo(b.point)<1.1)
   assert.ok(a.up.y>.99)
 }
 const mesh=road().children[0]
 assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
})
test('Assisted drive reaches Backaplan at different frame rates and can reverse and reset',()=>{
 for(const hz of [30,60]){
   const j=journey(),gas=new Set(['KeyW']),dt=1/hz
   let state=j.step(0,gas)
   for(let i=0;i<220*hz&&state.distance<length;i++){
     state=j.step(dt,gas)
     assert.ok(state.speed<=60/3.6 && !state.contact)
   }
   assert.equal(state.distance,length)
   assert.equal(state.speed,0)
   assert.ok(j.step(dt,new Set(['ArrowDown'])).distance<length)
   j.reset()
   assert.equal(j.step(0,gas).distance,0)
 }
})
test('Steering stays within kerbs and braking holds the car',()=>{
 const j=journey(),turn=new Set(['KeyW','KeyA'])
 let state=j.step(0,turn)
 assert.equal(state.offset,-2)
 for(let i=0;i<300;i++)state=j.step(1/60,turn)
 assert.ok(state.offset>3 && state.offset<=3.45)
 for(let i=0;i<120;i++)state=j.step(1/60,new Set(['Space']))
 assert.equal(state.speed,0)
})
