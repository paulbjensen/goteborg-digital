import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
const bundle=await build({stdin:{contents:"export * from './src/tiles'; export * from './src/world'; export * from './src/geometry'",resolveDir:process.cwd()},bundle:true,format:'esm',write:false})
const {nearby,project,buildTile,places,size}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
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
