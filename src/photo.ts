import {MathUtils,PerspectiveCamera,Vector3} from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'

export const formats=[
  {name:'Landscape',width:1920,height:1080},
  {name:'Portrait',width:1080,height:1920},
  {name:'Square',width:1440,height:1440},
  {name:'Classic',width:1600,height:1200}
]

// Keep the subject at the same scale along the shorter side on rotation.
export function photoFov(vertical:number,aspect:number,zoom:number){
  return MathUtils.radToDeg(2*Math.atan(Math.tan(MathUtils.degToRad(vertical/2))/(zoom*Math.min(1,aspect))))
}

export function stillCamera(original:PerspectiveCamera,focus:Vector3,canvas:HTMLCanvasElement){
  const camera=original.clone()
  const orbit=new OrbitControls(camera,canvas)
  orbit.minDistance=2.8
  orbit.maxDistance=2380
  orbit.maxPolarAngle=Math.PI*.54
  orbit.screenSpacePanning=true
  function reset(){
    // The driving camera can look past the vehicle, especially on the bonnet.
    const distance=Math.max(6,original.position.distanceTo(focus))
    orbit.target.copy(original.position).addScaledVector(original.getWorldDirection(new Vector3()),distance)
    camera.position.copy(original.position)
    orbit.update()
  }
  reset()
  return {camera,orbit,reset}
}

// Read the WebGL canvas in the render callback before the browser discards it.
export function encodePhoto(canvas:HTMLCanvasElement){
  const copy=document.createElement('canvas')
  const {width,height}=canvas
  copy.width=width
  copy.height=height
  const ctx=copy.getContext('2d')
  if(!ctx)throw Error('Canvas unavailable')
  ctx.drawImage(canvas,0,0)
  const credit='Göteborgs Stad · Ortofoto 2021 · OpenFreeMap · OpenMapTiles · © OpenStreetMap contributors · openstreetmap.org/copyright'
  ctx.font='15px Arial, sans-serif'
  const w=Math.min(width-32,Math.ceil(ctx.measureText(credit).width)+24)
  ctx.fillStyle='rgba(8,19,24,.75)'
  ctx.fillRect(width-w-16,height-44,w,30)
  ctx.fillStyle='#fff'
  ctx.fillText(credit,width-w-4,height-24,w-24)
  return new Promise<Blob>((resolve,reject)=>copy.toBlob(blob=>blob?resolve(blob):reject(Error('PNG encoding failed')),'image/png'))
}
