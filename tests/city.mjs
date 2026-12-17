import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Scene,Vector3,Vector2,ShapeUtils} from 'three'
import {build} from 'esbuild'
const bundle=await build({stdin:{contents:"export * from './src/photo'; export * from './src/watch'; export * from './src/tour'; export * from './src/photography'; export * from './src/weatherSurface'; export * from './src/fleet'; export * from './src/roofs'; export * from './src/trees'; export * from './src/foliage'; export * from './src/river'; export * from './src/ground'; export * from './src/mobility'; export * from './src/climate'; export * from './src/landmarks'; export * from './src/route'; export * from './src/road'; export * from './src/tiles'; export * from './src/world'; export * from './src/geometry'; export * from './src/terrain'",resolveDir:process.cwd()},bundle:true,format:'esm',write:false})
const {formats,photoFov,stillCamera,encodePhoto,director,film,crossings,cityTour,shots,tourPose,photoSize,photography,surfaceState,roadMirror,coachwork,profiles,hipRoof,equipmentSite,frontageOwners,grove,plantings,harbour,mirrorView,covered,installTerrain,elevation,groundAt,divisions,mobility,traffic,signal,conditions,parseWeather,solar,landmarks,journey,length,frame,span,road,nearby,project,buildTile,places,size}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
test('Camera selects a bounded window with nearest tile first',()=>{
 const a=nearby(0,0,1)
 assert.equal(a.length,9)
 assert.equal(a[0].key,'8736-4959')
 assert.equal(nearby(0,0,2).length,25)
 assert.equal(nearby(size,0,1).filter(t=>a.some(u=>u.key===t.key)).length,6)
 assert.equal(project(places[4][1],places[4][2]).x< -3000,true)
})
test('The two aerial resolutions and base vectors cover every destination',()=>{
 for(const [name,lat,lon] of places){
  const {x,z}=project(lat,lon)
  const [{i,j}]=nearby(x,z,0)
  assert.ok(covered(i,j),name)
 }
 for(let i=8734;i<=8737;i++)for(let j=4958;j<=4960;j++){
  const key=i+'-'+j
  for(const pixels of [768,2048]){
   const data=readFileSync('public/aerial/'+key+'-'+pixels+'.webp')
   assert.equal(data.toString('ascii',8,16),'WEBPVP8 ')
   assert.equal(data.readUInt32LE(4)+8,data.length)
   for(const at of [26,28])assert.equal(data.readUInt16LE(at)&16383,pixels)
  }
  if(i===8734)buildTile(readFileSync('public/tiles/'+key+'.pbf'),i,j).dispose()
 }
 assert.equal(covered(8733,4959),false)
})
test('All nine starter tiles build both mesh layers with finite coordinates',()=>{
 for(const t of nearby(0,0,1)){
  const tile=buildTile(readFileSync('public/tiles/'+t.key+'.pbf'),t.i,t.j)
  assert.equal(tile.root.children.length,2)
  for(const mesh of tile.root.children){
   const p=mesh.geometry.attributes.position
   const uv=mesh.geometry.attributes.surface
   assert.equal(uv.count,p.count)
   assert.ok(uv.array.every(Number.isFinite))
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
 assert.equal(mesh.geometry.attributes.lane.count,mesh.geometry.attributes.position.count)
 assert.ok(mesh.geometry.attributes.lane.array.every(Number.isFinite))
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

test('Landmark batches are finite and shortcuts focus the corresponding towers',()=>{
 const sites=landmarks()
 for(const mesh of sites.children){
   assert.ok(mesh.count>0)
   assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
   assert.ok(mesh.instanceColor.array.every(Number.isFinite))
 }
 for(const [name,lat,lon] of places.slice(5,7)){
   const tower=sites.getObjectByName(name)
   assert.ok(tower.position.distanceTo(project(lat,lon))<15)
 }
})
test('Trees use the near band and release their buffers on eviction',()=>{
 const tile=buildTile(readFileSync('public/tiles/8736-4959.pbf'),8736,4959)
 const trees=tile.root.children[1].getObjectByName('Gothenburg green spaces')
 assert.ok(trees.count>=9&&trees.count<=2400)
 let released=false
 trees.geometry.addEventListener('dispose',()=>released=true)
 tile.dispose()
 assert.ok(released)
})

test('Traffic queues at red, restarts at green and keeps gaps for a full circuit',()=>{
 const {fleet,step}=traffic()
 const dt=1/30
 for(let i=0;i<30*340;i++){
   step(i*dt,dt)
   if(i===390){
     assert.equal(signal(i*dt,0),'red')
     assert.ok(Math.abs(fleet[0].d-80.7)<.01)
   }
   if(i===540)assert.ok(fleet[0].d>85)
   fleet.forEach((v,j)=>{
     const next=fleet[(j+1)%fleet.length]
     assert.ok((next.d-v.d+length)%length>=(next.bus?6:2.3)+(v.bus?6:2.3)+1.99)
   })
 }
})
test('Mobile scene fits its allocated instance buffers with and without a driver',()=>{
 const life=mobility()
 for(const driver of [undefined,{distance:80,offset:2}]){
   life.update(.04,driver)
   for(const batch of life.root.children){
     assert.ok(batch.count>0 && batch.count<=batch.instanceMatrix.count)
     assert.ok(batch.instanceMatrix.array.every(Number.isFinite))
   }
 }
 life.dispose()
})
test('Gothenburg solar angle, precipitation and offline weather fallback',()=>{
 const day=new Date('2026-06-21T11:00:00Z'),night=new Date('2026-12-21T23:00:00Z')
 assert.ok(solar(day).y>.8&&solar(night).y<0)
 const w=parseWeather({current:{temperature_2m:-2,precipitation:1,cloud_cover:87,weather_code:73}})
 assert.equal(conditions('Live Göteborg',w,day).snowy,true)
 assert.equal(conditions('Live Göteborg',undefined,night).daylight,0)
 assert.equal(conditions('Live Göteborg',undefined,day).wet,false)
 assert.throws(()=>parseWeather({current:{}}))
 assert.equal(conditions('Rain').wet,true)
 assert.equal(conditions('Daylight',w).wet,false)
})

test('Municipal elevation grid distinguishes the harbour from Ramberget and joins across tiles',()=>{
 const bytes=gunzipSync(readFileSync('public/terrain.bin.gz'))
 installTerrain(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2))
 const hill=project(...places[7].slice(1))
 assert.ok(elevation(hill.x,hill.z)>75)
 assert.ok(elevation(0,0)!==null&&Math.abs(elevation(0,0))<10)
 assert.equal(elevation(30000,0),null)
 const tiles=[8735,8736].map(i=>buildTile(readFileSync('public/tiles/'+i+'-4959.pbf'),i,4959))
 const [a,b]=tiles.map(t=>t.root.getObjectByName('RH 2000 terrain').geometry.attributes)
 for(let row=0;row<=divisions;row++){
   const k=row*(divisions+1)
   for(const key of ['position','normal'])for(const axis of ['getX','getY','getZ'])
     assert.equal(a[key][axis](k+divisions),b[key][axis](k))
 }
 const p=b.position
 for(let k=0;k<p.count;k+=13)
   assert.ok(Math.abs(groundAt(p.getX(k),p.getZ(k))-p.getY(k))<.001)
 for(const tile of tiles)tile.dispose()
})
test('Surveyed drive profile clears both edges of the road and retains the lift span',()=>{
 assert.equal(frame(span).point.y,14.59)
 for(let d=0;d<=length;d++){
   const f=frame(d)
   assert.ok(Math.abs(f.forward.y)<.1)
   for(const x of [-4.65,-2,0,2,4.65]){
     const p=f.at(x)
     assert.ok(p.y>groundAt(p.x,p.z),'Terrain intersects road at '+d+' m')
   }
 }
})

test('Lighting presets distinguish east dawn, west sunset and twilight',()=>{
 const dawn=conditions('Dawn'),gold=conditions('Golden hour'),blue=conditions('Blue hour')
 assert.ok(dawn.direction.x>0&&gold.direction.x<0)
 assert.ok(dawn.direction.y>0&&dawn.direction.y<gold.direction.y)
 assert.ok(blue.direction.y<0&&blue.daylight>0&&blue.daylight<dawn.daylight)
 assert.equal(conditions('Night').warm,0)
 assert.ok(conditions('Rain').cloud>conditions('Daylight').cloud)
 assert.ok(conditions('Snow').snowy)
})

test('Reflected skyline meets its image on the harbour plane',()=>{
 const camera=new PerspectiveCamera(42,1.6,1,4000),mirror=new PerspectiveCamera()
 camera.position.set(213,60,-309)
 camera.lookAt(-242,0,-436)
 mirrorView(camera,mirror)
 for(const y of [0,18,80]){
  const a=new Vector3(-275,y,-410).project(mirror)
  const b=new Vector3(-275,-y,-410).project(camera)
  assert.ok(Math.abs(a.x+b.x)<1e-6&&Math.abs(a.y-b.y)<1e-6)
 }
})

test('Harbour skips hidden, high, disabled and redundant captures',()=>{
 const river=harbour(),camera=new PerspectiveCamera(),scene=new Scene()
 let renders=0,target=null
 const renderer={domElement:{width:1600,height:900},getRenderTarget:()=>target,
  setRenderTarget:t=>target=t,render:()=>{renders++;assert.ok(target.width<=896)}}
 const tick=(visible=true)=>river.update(.01,renderer,scene,camera,visible)
 tick(false)
 camera.position.y=1400
 tick()
 assert.equal(renders,0)
 camera.position.y=45
 tick();tick()
 assert.equal(renders,1)
 assert.equal(target,null)
 river.set('Rain')
 tick()
 assert.equal(river.uniforms.riverLight.value.w,1)
 river.toggle(false)
 tick()
 assert.equal(renders,2)
 assert.equal(river.uniforms.riverStrength.value,0)
 river.dispose()
})

test('Woodland is repeatable and avoids water, buildings, holes and roads',()=>{
 const forest=grove()
 const rect=(x,z,w,h)=>[[x,z],[x+w,z],[x+w,z+h],[x,z+h]].map(([u,v])=>new Vector2(u,v))
 const map={buildings:[
  {kind:'landcover',cover:'wood',rings:[rect(100,100,300,300),rect(100,100,50,300)]},
  {kind:'water',rings:[rect(150,100,50,300)]},
  {kind:'building',rings:[rect(200,100,50,300)]}
 ],streets:[{path:[new Vector2(300,100),new Vector2(300,400)]}]}
 const a=plantings(map,100,100,300,forest),b=plantings(map,100,100,300,forest)
 assert.deepEqual(a.instanceMatrix.array,b.instanceMatrix.array)
 assert.equal(a.geometry.attributes.species.count,a.count)
 assert.ok(a.count>100)
 assert.ok(a.geometry.attributes.species.array.includes(3))
 for(let i=0;i<a.count;i++){
  const x=a.instanceMatrix.array[16*i+12]
  assert.ok(x>=250&&x<400&&Math.abs(x-300)>=5)
 }
 assert.equal(a.material.map,b.customDepthMaterial.map)
 let released=false
 a.material.map.addEventListener('dispose',()=>released=true)
 a.dispose();b.dispose()
 assert.equal(released,false)
 forest.dispose()
 assert.equal(released,true)
})

test('Hip facets cover a rotated footprint and meet at the mapped height',()=>{
 const ring=[[0,0],[12,0],[24,0],[24,10],[0,10]].map(([x,y])=>
  new Vector2(x,y).rotateAround(new Vector2(),.58).addScalar(1700))
 const roof=hipRoof(ring,12)
 const area=roof.facets.reduce((sum,facet)=>sum+ShapeUtils.area(facet.map(f=>f.p)),0)
 assert.ok(Math.abs(area-240)<1e-6)
 const heights=roof.facets.flat().map(f=>12-roof.drop+f.rise*roof.pitch)
 assert.equal(Math.max(...heights),12)
 assert.ok(Math.min(...heights)>8)
 ring[1].y+=3
 assert.equal(hipRoof(ring,12),undefined)
})
test('Equipment fits inside a roof triangle and overlapping sections share one frontage',()=>{
 const points=[[0,0],[30,0],[0,40]].map(([x,y])=>new Vector2(x,y))
 const site=equipmentSite(points,[[0,1,2]])
 assert.equal(site.radius,10)
 assert.deepEqual(site.centre.toArray(),[10,10])
 const owns=frontageOwners([5,22].map(height=>({kind:'building',rings:[points],base:0,height})))
 assert.equal(owns(points[0],points[1],5),false)
 assert.equal(owns(points[0],points[1],22),true)
 assert.equal(owns(points[1],points[0],5),true)
})

test('Traffic shells match the simulated vehicle dimensions and isolate painted panels',()=>{
 for(const [model,name] of profiles.entries()){
  const body=coachwork(model)
  body.computeBoundingBox()
  const size=body.boundingBox.getSize(new Vector3())
  assert.ok(Math.abs(size.z-(model===3?11.8:4.45))<.2,name)
  assert.ok(size.x<2.6&&size.y>1,name)
  const {paint,position,color,normal}=body.attributes
  assert.equal(paint.count,position.count)
  assert.equal(color.count,position.count)
  assert.ok(paint.array.includes(0)&&paint.array.includes(1))
  assert.ok(normal.array.every(Number.isFinite))
  body.dispose()
 }
})
test('Traffic models recycle and share the player clearance rules',()=>{
 const life=mobility()
 const count=()=>profiles.reduce((sum,key)=>sum+life.root.getObjectByName(key).count,0)
 assert.equal(count(),43)
 const d=traffic().fleet[0].d
 life.update(0,{offset:2,distance:d})
 assert.equal(count(),42)
 life.update(0,{offset:-2,distance:d})
 assert.equal(count(),43)
 life.dispose()
})

test('Automatic surfaces follow weather with snow taking precedence over wetness',()=>{
 assert.equal(conditions('Night rain').daylight,0)
 for(const [preset,expected] of [['Night rain','Wet'],['Rain','Wet'],['Snow','Snow'],['Daylight','Dry']]){
   const {wet,snowy}=conditions(preset)
   assert.equal(surfaceState('Automatic',wet,snowy),expected)
   for(const override of ['Dry','Wet','Snow'])assert.equal(surfaceState(override,wet,snowy),override)
 }
})

test('Wet reflections follow the bridge grade and restore the deck and render target',()=>{
 const d=span-120,f=frame(d),camera=new PerspectiveCamera(),scene=new Scene(),deck={visible:true}
 const road=roadMirror(),previous={}
 let target=previous,renders=0
 const renderer={domElement:{width:1600,height:900},getRenderTarget:()=>target,
   setRenderTarget:t=>target=t,render:(_,mirror)=>{
     renders++
     assert.equal(deck.visible,false)
     assert.equal(target.width,768)
     assert.ok(Math.abs(mirror.position.clone().sub(f.point).dot(f.up)+3)<1e-6)
   }}
 const tick=distance=>road.update(.01,renderer,scene,camera,deck,distance)
 camera.position.copy(f.at(2,44))
 tick(d)
 camera.position.copy(f.at(2,3))
 camera.lookAt(frame(d+30).point)
 tick()
 assert.equal(renders,0)
 tick(d);tick(d)
 assert.equal(renders,1)
 assert.equal(road.uniforms.asphaltStrength.value,1)
 tick()
 assert.equal(road.uniforms.asphaltStrength.value,0)
 renderer.render=()=>{throw Error('capture failed')}
 assert.throws(()=>tick(d),/capture failed/)
 assert.equal(target,previous)
 assert.equal(deck.visible,true)
 road.dispose()
})

test('Photographic targets preserve aspect and bound HDR and bloom resolution',()=>{
 assert.deepEqual(photoSize(3840,2160),{w:1920,h:1080,bw:480,bh:270})
 assert.deepEqual(photoSize(417,781),{w:417,h:781,bw:105,bh:196})
 assert.deepEqual(photoSize(0,0),{w:1,h:1,bw:1,bh:1})
})

test('Photographic rendering draws geometry once and tracks the driving camera after resize',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(42,1,2,13000)
 const targets=[],draws=[],domElement={width:900,height:600}
 const lens=photography({domElement,setRenderTarget:t=>targets.push(t),render:obj=>draws.push(obj)},{value:0})
 lens.render(scene,camera)
 assert.equal(draws.filter(d=>d===scene).length,1)
 assert.equal(targets[0].width,900)
 assert.equal(targets[1].width,225)
 assert.notEqual(targets[1],targets[2])
 assert.equal(targets[1],targets[3])
 assert.equal(targets[4],null)
 domElement.width=640
 camera.near=.23
 camera.fov=59
 camera.updateProjectionMatrix()
 lens.render(scene,camera)
 assert.equal(targets[5].width,640)
 const u=draws.at(-1).material.uniforms
 assert.equal(u.clipRange.value.x,camera.near)
 assert.equal(u.focalPixels.value,300*camera.projectionMatrix.elements[5])
 lens.dispose()
})

test('City tour pauses, steps in both directions, loops and restores the map',()=>{
 const camera=new PerspectiveCamera(42,1.6,2,13000),target=new Vector3(3,5,7)
 camera.position.set(44,100,77)
 camera.lookAt(target)
 const start=camera.clone(),centre=target.clone()
 let state
 const tour=cityTour(camera,target,s=>state=s)
 tour.pause()
 const eye=camera.position.clone()
 tour.advance(1)
 assert.ok(eye.equals(camera.position))
 tour.skip(-1)
 assert.equal(state.index,shots.length-1)
 assert.equal(state.paused,true)
 tour.skip(1)
 tour.pause()
 for(const shot of shots)tour.advance(shot.seconds)
 assert.equal(state.index,0)
 tour.stop()
 assert.equal(state,null)
 assert.ok(camera.position.equals(start.position)&&target.equals(centre))
 assert.ok(camera.quaternion.equals(start.quaternion))
 assert.ok(camera.projectionMatrix.equals(start.projectionMatrix))
})

test('Tour arcs stay above terrain and keep the landmark centred',()=>{
 const camera=new PerspectiveCamera(36,1.7,2,13000),target=new Vector3()
 shots.forEach((shot,index)=>{
   for(let i=0;i<=100;i++){
     tourPose(index,i/100,camera,target)
     camera.updateMatrixWorld()
     const p=target.clone().project(camera)
     assert.ok(Math.hypot(p.x,p.y)<1e-6&&p.z<1,shot.name)
     const {x,y,z}=camera.position
     assert.ok(y>groundAt(x,z)+15,shot.name)
   }
 })
})

test('Watch drive follows the right lane, waits for green and brakes to a finish',()=>{
 for(const [fps,start] of [[15,0],[30,12],[60,26],[20,undefined]]){
   const auto=director(),car=journey(),keys=new Set()
   let d=0,stopped=false,speed=0
   for(let i=0;i<fps*320&&d<length;i++){
     const now=start===undefined?undefined:start+i/fps
     const next=car.step(1/fps,keys,(at,v)=>auto.pace(at,v,now))
     assert.ok(next.distance>=d&&next.speed<=50/3.6+.001&&next.offset===-2&&!next.contact)
     if(now!==undefined)crossings.forEach((line,j)=>{
       if(d<=line-4.5&&next.distance>line-4.5)assert.notEqual(signal(now,j),'red')
     })
     if(next.distance===80.5&&next.speed===0)stopped=true
     if(next.distance===length)assert.ok(speed<1)
     d=next.distance
     speed=next.speed
   }
   if(start===0)assert.ok(stopped)
   assert.equal(d,length)
   assert.equal(speed,0)
 }
})

test('Watch cameras frame the Polestar in portrait and landscape',()=>{
 for(const aspect of [.46,1.78]){
   const camera=new PerspectiveCamera(59,aspect,.23,13000)
   const views=new Set()
   for(let d=0;d<length;d+=3){
     views.add(film(camera,d))
     camera.updateMatrixWorld()
     const f=frame(d)
     for(const side of [-1,1])for(const end of [-2.31,2.31])for(const y of [0,1.5]){
       const p=f.at(-2+side,y).addScaledVector(f.forward,end).project(camera)
       assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1&&p.z<1,JSON.stringify({d,aspect,p}))
     }
   }
   assert.ok(views.size>=7)
 }
})

test('Photo framing preserves the source camera and resets after orbiting',()=>{
 const original=new PerspectiveCamera(42,1.7,2,13000),focus=new Vector3(12,5,7)
 original.position.set(44,100,77)
 original.lookAt(focus)
 const start=original.clone()
 const canvas=Object.assign(new EventTarget(),{style:{},ownerDocument:new EventTarget(),getRootNode(){return this.ownerDocument}})
 const {camera,orbit,reset}=stillCamera(original,focus,canvas)
 orbit.target.set(4,3,2)
 camera.position.set(11,7,10)
 orbit.update()
 assert.ok(original.position.equals(start.position)&&original.quaternion.equals(start.quaternion))
 reset()
 assert.ok(camera.position.distanceTo(start.position)<1e-6)
 assert.ok(camera.quaternion.angleTo(start.quaternion)<1e-6)
 orbit.dispose()
})

test('Photo formats fit the HDR budget and preserve short-axis zoom',()=>{
 for(const {width,height} of formats){
   const aspect=width/height
   assert.equal(photoSize(width,height).w,width)
   for(const zoom of [.8,1,3]){
     const fov=photoFov(42,aspect,zoom)
     assert.ok(Math.abs(Math.tan(fov*Math.PI/360)*Math.min(1,aspect)*zoom-Math.tan(42*Math.PI/360))<1e-6)
   }
 }
})

test('Photo export copies only the WebGL frame plus credits and reports encoder failure',async()=>{
 const source={width:1080,height:1920}
 const calls=[]
 const ctx={drawImage:image=>calls.push(image),measureText:()=>({width:840}),fillRect(){},fillText:text=>calls.push(text)}
 const copy={getContext:()=>ctx,toBlob:(callback,type)=>callback(new Blob([],{type}))}
 globalThis.document={createElement:()=>copy}
 try{
   assert.equal((await encodePhoto(source)).type,'image/png')
   assert.equal(copy.width,source.width)
   assert.equal(copy.height,source.height)
   assert.equal(calls[0],source)
   assert.match(calls[1],/OpenStreetMap contributors/)
   copy.toBlob=callback=>callback(null)
   await assert.rejects(encodePhoto(source),/encoding failed/)
 }finally{delete globalThis.document}
})
