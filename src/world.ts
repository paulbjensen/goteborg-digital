import {stillCamera,formats,photoFov,encodePhoto} from './photo'
import {cityTour,type TourState} from './tour'
import {photography} from './photography'
import {roadMirror,surfaceState,type Finish} from './weatherSurface'
import {grove,seasons,type Season} from './foliage'
import {harbour} from './river'
import {covered} from './ground'
import {elevation,groundAt} from './terrain'
import {overlay} from './overlay'
import {baseline,type Snapshot} from './feeds'
import {mobility} from './mobility'
import {climate,conditions,type Preset,type Weather} from './climate'
import {landmarks} from './landmarks'
import {road} from './road'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {ox,oy,size,project} from './tiles'
import type {HUD} from './drive'
import {buildTile} from './geometry'

export const places=[
  ['Centralstationen',57.711015,11.971882],
  ['Hisingsbron',57.7154,11.9666],
  ['Backaplan',57.724,11.95],
  ['Lindholmen',57.7068,11.9389],
  ['Eriksberg',57.7021,11.9115],
  ['Lilla Bommen',57.713376,11.967513],
  ['Karlatornet',57.70985,11.9393],
  ['Ramberget',57.714418,11.936474]
] as const
export type Stats={fps:number,active:number,pending:number,failed:number,mb:number,alt:number,ground:number|null}
export function nearby(x:number,z:number,r:number){
  const tx=Math.floor(ox+x/size),ty=Math.floor(oy+z/size)
  const tiles=[]
  for(let i=tx-r;i<=tx+r;i++)for(let j=ty-r;j<=ty+r;j++)
    tiles.push({i,j,key:i+'-'+j,d:Math.hypot((i+.5-ox)*size-x,(j+.5-oy)*size-z)})
  return tiles.sort((a,b)=>a.d-b.d)
}

export function world(canvas:HTMLCanvasElement,report:(s:Stats)=>void,display:(h:HUD|null)=>void,showTour:(s:TourState|null)=>void=()=>{}){
  const gl=new T.WebGLRenderer({canvas,antialias:true})
  const pixelRatio=Math.min(devicePixelRatio,1.6)
  gl.setPixelRatio(pixelRatio)
  gl.toneMapping=T.ACESFilmicToneMapping
  gl.shadowMap.type=T.PCFShadowMap
  gl.localClippingEnabled=true
  gl.shadowMap.enabled=true
  gl.shadowMap.autoUpdate=false
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,2,13000)
  scene.background=new T.Color(0xdce9ee)
  scene.fog=new T.Fog(0xdce9ee,780,2600)
  const ground=new T.Mesh(new T.PlaneGeometry(50000,50000),new T.MeshLambertMaterial({color:0xbfc4bb}))
  ground.position.y=-35
  ground.rotation.x=-Math.PI/2
  ground.receiveShadow=true
  const sun=new T.DirectionalLight(0xffeed7,2.25)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-900,right:900,top:900,bottom:-900,far:5000})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00062
  sun.shadow.normalBias=0
  const fill=new T.HemisphereLight(0xe4f0ff,0xded7cc,1.77)
  const night={value:0}
  const supportsPhoto=gl.extensions.has('EXT_color_buffer_float')
  let lens=supportsPhoto?photography(gl,night):undefined
  const sky=climate(scene,sun,fill,gl),life=mobility(night)
  scene.add(ground,sun,sun.target,fill,life.root)
  const layers=overlay()
  scene.add(layers.root)
  let moving=true,observing=false,photos=true
  let snapshot:Snapshot|undefined
  const beam=new T.Vector3(-100,0,0)
  const forest=grove(),river=harbour(),frustum=new T.Frustum(),vp=new T.Matrix4()
  const mirror=roadMirror()
  const coverage=river.uniforms.citySurface.value
  const citySites=landmarks(coverage),deck=road(night,beam,river.uniforms,mirror.uniforms)
  scene.add(citySites,deck)
  let finish:Finish='Automatic',weatherState=conditions('Daylight')
  function settle(){
    const next=surfaceState(finish,weatherState.wet,weatherState.snowy)
    coverage.set(Number(next==='Wet'),Number(next==='Snow'))
    forest.snow.value=coverage.y
  }
  const idleWakes=river.uniforms.riverWakes.value
  // Only reflect the skyline, bridge, transit, lights and sky. Terrain
  // would obscure the reflected camera and sample its own render target.
  for(const obj of [sun,fill,citySites,deck,life.root])obj.traverse(child=>child.layers.enable(1))
  camera.position.set(425,625,550)
  const controls=new OrbitControls(camera,canvas)
  controls.screenSpacePanning=false
  controls.enableDamping=true
  controls.minDistance=95
  controls.maxDistance=2380
  controls.maxPolarAngle=1.49
  controls.maxTargetRadius=14500
  let still:ReturnType<typeof stillCamera>|undefined
  let capture:{resolve:(blob:Blob|PromiseLike<Blob>)=>void,reject:(reason:unknown)=>void}|undefined
  let photoExposure=0
  const resize=()=>{
    if(!still)gl.setDrawingBufferSize(innerWidth,innerHeight,pixelRatio)
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize',resize)
  const cache=new Map<string,ReturnType<typeof buildTile>>()
  const pending=new Map<string,AbortController>(),errors=new Set<string>()
  let wanted=nearby(0,0,1),alive=true,remote:Promise<string>|undefined
  const shadow=()=>{gl.shadowMap.needsUpdate=true}
  async function load({i,j,key}:typeof wanted[number]){
    const controller=new AbortController()
    pending.set(key,controller)
    try{
      let url=snapshot&&snapshot.id!==baseline?'/api/twin/'+snapshot.id+'/'+key+'.pbf':'/tiles/'+key+'.pbf'
      const bundled=covered(i,j)&&(!snapshot||snapshot.id===baseline)
      if(!bundled&&(Math.abs(i-8736)>1||Math.abs(j-4959)>1)){
        remote??=fetch('https://tiles.openfreemap.org/planet',{signal:AbortSignal.timeout(9000)})
          .then(r=>r.json()).then(data=>data.tiles[0])
        const template=await remote
        if(!template.startsWith('https://tiles.openfreemap.org/'))throw Error('Unexpected host')
        url=template.replace('{z}','14').replace('{x}',String(i)).replace('{y}',String(j))
      }
      const res=await fetch(url,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(14000)])})
      if(!res.ok)throw Error(String(res.status))
      const bytes=new Uint8Array(await res.arrayBuffer())
      if(!alive||controller.signal.aborted)return
      const tile=buildTile(bytes,i,j,night,river.uniforms,forest)
      cache.set(key,tile)
      scene.add(tile.root)
      shadow()
    }catch(e){
      if(!controller.signal.aborted){errors.add(key);console.warn(key,e)}
    }finally{pending.delete(key)}
  }
  const anchor=new T.Vector3(Infinity,0,0)
  function stream(){
    const t=still?.orbit.target??controls.target,range=(still?.camera??camera).position.distanceTo(t)
    for(const site of citySites.children){
      const visible=site.position.distanceTo(t)<(site.userData.near?1750:4500)&&(!site.userData.near||range<1600)
      if(site.visible!==visible)shadow()
      site.visible=visible
    }
    wanted=nearby(t.x,t.z,range>950?2:1)
    const keys=new Set(wanted.map(p=>p.key))
    for(const [key,c] of pending)if(!keys.has(key))c.abort()
    for(const [key,tile] of cache)if(!keys.has(key)&&tile.root.visible){tile.root.visible=false;void tile.imagery(0);shadow()}
    for(const p of wanted){
      const tile=cache.get(p.key)
      if(!tile){
        if(pending.size<3&&!errors.has(p.key)&&!pending.has(p.key))void load(p)
        continue
      }
      cache.delete(p.key)
      cache.set(p.key,tile)
      const detailed=range<1350&&p.d<size&&wanted.indexOf(p)<3
      void tile.imagery(photos?(detailed?2048:768):0)
      const detail=tile.root.children[1]
      const near=range<1550&&p.d<size*1.35
      if(!tile.root.visible||detail.visible!==near)shadow()
      tile.root.visible=true
      detail.visible=near
    }
    while(cache.size>32){
      const [k,v]=cache.entries().next().value!
      v.dispose()
      cache.delete(k)
    }
    if(t.distanceTo(anchor)>80){
      anchor.copy(t)
      sun.position.sub(sun.target.position).add(t)
      sun.target.position.copy(t)
      shadow()
    }


  }
  let driver:Awaited<ReturnType<typeof import('./drive').makeDrive>>|undefined
  let driving=false
  const savedEye=new T.Vector3(),savedTarget=new T.Vector3()
  function end(){
    if(!driving||!driver)return
    driving=false
    driver.clear()
    scene.remove(driver.root)
    camera.position.copy(savedEye)
    controls.target.copy(savedTarget)
    controls.enabled=true
    camera.near=2;camera.fov=42
    camera.updateProjectionMatrix()
    controls.update()
    display(null)
    shadow()
  }
  let tour:ReturnType<typeof cityTour>|undefined
  function stopTour(){
    if(!tour)return
    tour.stop()
    tour=undefined
    controls.enabled=true
    stream()
    shadow()
  }
  function keyboard(e:KeyboardEvent){
    if(still)return
    if(tour){
      if(e.type!=='keydown'||e.repeat)return
      if(e.code==='Escape')stopTour()
      else if(!(e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement)){
        if(e.code==='ArrowRight')tour.skip(1)
        if(e.code==='ArrowLeft')tour.skip(-1)
        if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
          e.preventDefault()
          tour.pause()
        }
      }
      return
    }
    if(!driving)return
    if(e.code==='Escape'&&e.type==='keydown')end()
    else driver?.key(e)
  }
  const clear=()=>driver?.clear()
  window.addEventListener('keydown',keyboard)
  window.addEventListener('keyup',keyboard)
  window.addEventListener('blur',clear)
  let flight:T.Vector3|undefined
  controls.addEventListener('start',()=>flight=undefined)
  function closePhoto(){
    if(!still)return
    still.orbit.dispose()
    canvas.style.touchAction='none'
    still=undefined
    capture?.reject(Error('Photo closed'))
    capture=undefined
    photoExposure=0
    controls.enabled=!tour&&!driving
    resize()
    stream()
  }
  let hud:HUD|undefined
  let last=0,start=0,frames=0,prev=0
  gl.setAnimationLoop(time=>{
    const dt=Math.min(.1,(time-prev)/1000)
    prev=time
    if(!still&&flight){
      flight.y=groundAt(flight.x,flight.z)
      const delta=flight.clone().sub(controls.target).multiplyScalar(1-Math.exp(-dt*5))
      controls.target.add(delta)
      camera.position.add(delta)
      if(controls.target.distanceTo(flight)<.2)flight=undefined
    }
    if(!still)hud=driving&&driver?driver.advance(dt,camera,controls.target,moving&&!observing?life.time:undefined):undefined
    beam.set(hud?.distance??-100,hud?.offset??0,hud?.angle??0)
    if(still)still.orbit.update()
    else if(tour)tour.advance(dt)
    else if(hud)display(hud)
    else{
      controls.update()
      const t=controls.target
      const correction=groundAt(t.x,t.z)-t.y
      t.y+=correction
      camera.position.y+=correction
      camera.position.y=Math.max(camera.position.y,groundAt(camera.position.x,camera.position.z)+6)
    }
    if(!still&&moving&&!observing&&!hud?.paused)life.update(dt,hud)
    const view=still?.camera??camera,focus=still?.orbit.target??controls.target,tick=still?0:dt
    const baseExposure=gl.toneMappingExposure
    gl.toneMappingExposure=baseExposure*2**photoExposure
    if(!driving)layers.scale(view.position.distanceTo(focus))
    forest.wind.value+=tick*(forest.snow.value?1.55:1)
    sky.update(tick,view.position.distanceTo(focus),view.position)
    if(!last||time-last>100||(tour&&focus.distanceTo(anchor)>80)){stream();last=time}
    view.updateMatrixWorld()
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse))
    const waterVisible=wanted.some(p=>{
      const box=cache.get(p.key)?.water
      return box&&!box.isEmpty()&&frustum.intersectsBox(box)
    })
    river.uniforms.riverWakes.value=life.root.visible?life.wakes:idleWakes
    river.update(dt,gl,scene,view,waterVisible,!!still)
    mirror.update(dt,gl,scene,view,deck,coverage.x?hud?.distance:undefined)
    if(lens)lens.render(scene,view)
    else gl.render(scene,view)
    gl.toneMappingExposure=baseExposure
    if(capture){
      try{capture.resolve(encodePhoto(canvas))}catch(error){capture.reject(error)}
      capture=undefined
    }
    frames++
    if(time-start>450){
      report({ground:elevation(controls.target.x,controls.target.z),fps:Math.round(1000*frames/(time-start)),alt:Math.round(camera.position.y),
        active:wanted.filter(p=>cache.has(p.key)).length,pending:pending.size,
        failed:wanted.filter(p=>errors.has(p.key)).length,
        mb:Math.round([...cache.values()].reduce((s,t)=>s+t.memory,0)/1048576)})
      frames=0;start=time
    }
  })
  return {
    openPhoto(){
      if(still)return
      clear()
      controls.enabled=false
      still=stillCamera(camera,controls.target,canvas)
    },
    configurePhoto(index:number,zoom:number,exposure:number){
      if(!still)return
      const {width,height}=formats[index]
      if(canvas.width!==width||canvas.height!==height)gl.setDrawingBufferSize(width,height,1)
      still.camera.aspect=width/height
      still.camera.fov=photoFov(camera.fov,still.camera.aspect,zoom)
      still.camera.updateProjectionMatrix()
      photoExposure=exposure
    },
    resetPhoto(){still?.reset()},
    closePhoto,
    capturePhoto(){
      return new Promise<Blob>((resolve,reject)=>{
        if(!still||capture)return reject(Error('Camera unavailable'))
        capture={resolve,reject}
      })
    },
    conditions(mode:Preset,weather?:Weather){night.value=sky.set(mode,weather);river.set(mode,weather);weatherState=conditions(mode,weather);settle();shadow()},
    supportsPhoto,
    photographic(on:boolean){
      if(on&&supportsPhoto)lens??=photography(gl,night)
      else {lens?.dispose();lens=undefined}
    },
    surface(value:Finish){finish=value;settle()},
    season(value:Season){forest.season.value=seasons.indexOf(value)},
    reflections(on:boolean){river.toggle(on)},
    imagery(on:boolean){photos=on;stream()},
    movement(on:boolean){moving=on;life.root.visible=on&&!observing},
    layers,
    observe(on:boolean){observing=on;life.root.visible=moving&&!on},
    locate(lat:number,lon:number){flight=project(lat,lon)},
    centre(){const {x,z}=controls.target;return {x,z}},
    snapshot(next?:Snapshot){
      if(snapshot?.id===next?.id)return
      snapshot=next
      for(const c of pending.values())c.abort()
      for(const tile of cache.values())tile.dispose()
      cache.clear()
      errors.clear()
      remote=next?.template?Promise.resolve(next.template):undefined
      stream()
      shadow()
    },
    startTour(){
      if(driving||tour)return
      flight=undefined
      controls.enabled=false
      tour=cityTour(camera,controls.target,showTour)
      stream()
    },
    stopTour,
    pauseTour(){tour?.pause()},
    skipShot(step:number){tour?.skip(step);stream()},
    pauseDrive(){driver?.pause()},
    replay(){driver?.reset(true)},
    takeover(){driver?.takeover()},
    async drive(watch=false){
      if(driving||tour)return
      if(!driver){
        driver=await (await import('./drive')).makeDrive()
        if(!alive){driver.dispose();return}
      }
      flight=undefined
      savedEye.copy(camera.position)
      savedTarget.copy(controls.target)
      controls.enabled=false
      camera.near=.23;camera.fov=59
      camera.updateProjectionMatrix()
      scene.add(driver.root)
      driver.reset(watch)
      driving=true
      display(driver.advance(0,camera,controls.target))
      stream()
    },
    end,
    visit(index:number){const [,lat,lon]=places[index];flight=project(lat,lon)},
    zoom(factor:number){
      const diff=camera.position.clone().sub(controls.target).multiplyScalar(factor)
      camera.position.copy(controls.target).add(diff)
    },
    skyline(){
      flight=undefined
      const t=controls.target
      const view=sun.position.clone().sub(sun.target.position).setY(0)
      if(view.lengthSq()<1)view.set(-1,0,.4)
      camera.position.copy(t).addScaledVector(view.normalize(),-440)
      camera.position.y=t.y+60
    },
    north(){camera.position.set(controls.target.x,controls.target.y+controls.getDistance()*.99,controls.target.z+controls.getDistance()*.14)},
    retry(){errors.clear();remote=undefined},
    dispose(){
      still?.orbit.dispose()
      capture?.reject(Error('Disposed'))
      alive=false
      lens?.dispose()
      driver?.dispose()
      layers.dispose();life.dispose();sky.dispose();river.dispose();mirror.dispose()
      for(const obj of [...citySites.children,...deck.children]){
        const mesh=obj as T.Mesh<T.BufferGeometry,T.Material>
        if(mesh instanceof T.InstancedMesh)mesh.dispose()
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      window.removeEventListener('keydown',keyboard)
      window.removeEventListener('keyup',keyboard)
      window.removeEventListener('blur',clear)
      gl.setAnimationLoop(null)
      window.removeEventListener('resize',resize)
      pending.forEach(c=>c.abort())
      cache.forEach(t=>t.dispose())
      forest.dispose()
      ground.geometry.dispose();ground.material.dispose()
      sun.dispose();controls.dispose();gl.dispose()
    }
  }
}
