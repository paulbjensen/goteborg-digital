import {director,film} from './watch'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,journey,length,span} from './route'


export type HUD={watching:boolean,paused:boolean,angle:number,offset:number,speed:number,distance:number,place:string,view:string,contact:boolean}
const views=['Chase','Bonnet','Aerial']
const inputs=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS','KeyA','KeyD','Space','KeyC','KeyR','Escape'])
export async function makeDrive(){
  const {scene:car}=await new GLTFLoader().loadAsync('/Polestar-2.glb')
  const root=new T.Group()
  const tyres:T.Object3D[]=[]
  car.traverse(o=>{
    if(/^PlusWheel_(Front|Rear)(Left|Right)$/.test(o.name))tyres.push(o)
    if(!(o instanceof T.Mesh))return
    const m=o.material
    m.envMapIntensity=1.05
    if(m.name==='P2_Paint')m.color.set(0xc9d2d7)
    if(m.name==='P2_Tail'){m.emissive.set(0xff1710);m.emissiveIntensity=1.5}
  })
  // Feather the footprint without depending on canvas filter support.
  const mask=new Uint8Array(128*256*4)
  for(let y=0;y<256;y++)for(let x=0;x<128;x++){
    const r=Math.hypot(Math.max(0,Math.abs(x-63.5)-27),Math.max(0,Math.abs(y-127.5)-82))
    mask[4*(128*y+x)+3]=Math.round(190*Math.exp(-r*r/350))
  }
  const shade=new T.DataTexture(mask,128,256)
  shade.magFilter=shade.minFilter=T.LinearFilter
  shade.needsUpdate=true
  const contact=new T.Mesh(new T.PlaneGeometry(3.3,6.1),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}))
  contact.rotation.x=-Math.PI/2
  contact.position.y=.035
  car.add(contact)
  root.add(car)
  const physics=journey(),keys=new Set<string>()
  let view=0,watching=false,paused=false
  const auto=director()
  function reset(watch=false){
    keys.clear()
    physics.reset()
    auto.reset()
    watching=watch
    paused=false
    view=0
  }
  function takeover(){watching=paused=false;keys.clear()}
  function key(e:KeyboardEvent){
    if(!inputs.has(e.code)||e.ctrlKey||e.metaKey||e.altKey)return
    if(watching){
      if(e.type==='keydown'&&!e.repeat&&e.code==='KeyR')reset(true)
      return
    }
    e.preventDefault()
    if(e.type==='keyup')keys.delete(e.code)
    else{
      keys.add(e.code)
      if(!e.repeat&&e.code==='KeyC')view=(view+1)%views.length
      if(!e.repeat&&e.code==='KeyR')physics.reset()
    }
  }
  function advance(dt:number,camera:T.PerspectiveCamera,target:T.Vector3,time?:number):HUD{
    const {distance:d,angle,offset,steer,speed,contact}=physics.step(paused?0:dt,keys,watching?(at,v)=>auto.pace(at,v,time):undefined)
    const f=frame(d)
    car.position.copy(f.at(offset,.026))
    car.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(f.left,f.up,f.forward))
    car.rotateY(angle)
    for(const wheel of tyres)wheel.rotation.set(d/.352,wheel.name.includes('Front')?steer:0,0,'YXZ')
    target.copy(car.position)
    let shot=views[view]
    if(!watching&&camera.fov!==59){camera.fov=59;camera.updateProjectionMatrix()}
    if(watching)shot=film(camera,d)
    else if(view===2){
      camera.position.copy(f.at(offset,44)).addScaledVector(f.forward,-21)
      camera.lookAt(frame(d+7).point)
    }else if(view===1){
      camera.position.copy(car.localToWorld(new T.Vector3(0,1.46,1.04)))
      camera.lookAt(car.localToWorld(new T.Vector3(0,.84,15)))
    }else{
      camera.position.copy(f.at(offset,3.2)).addScaledVector(f.forward,-7.3)
      camera.lookAt(f.at(offset,.81).addScaledVector(f.forward,3.3))
    }
    const place=d===length?'Backaplan · Arrived':d<span-290?'Centralstationen':d<span+290?'Hisingsbron':d<length-420?'Hisingen':'Backaplan'
    return {angle,offset,speed:Math.round(speed*3.6),distance:d,place,view:shot,contact,watching,paused}
  }
  return {root,key,advance,clear:()=>keys.clear(),reset,takeover,pause(){if(watching)paused=!paused},
    dispose(){
      root.removeFromParent()
      shade.dispose()
      root.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}})
    }}
}
