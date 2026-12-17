import {groundAt} from './terrain'
import * as T from 'three'
import {frame,span} from './route'

// Dimensions are visual estimates fitted to the local OSM footprints.
// Batch repeated panels, floor slabs and street fittings by site.
export function landmarks(coverage=new T.Vector2()){
  const root=new T.Group()
  const red=0xc33428,cream=0xeee9da,steel=0x40525e,glass=0x497184
  function site(name:string,x:number,z:number,yaw:number,near:boolean,level=groundAt(x,z)){
    const matrices:T.Matrix4[]=[],colors:T.Color[]=[]
    function box(u:number,y:number,v:number,w:number,h:number,d:number,c:number,angle=0){
      const m=new T.Matrix4().makeRotationY(angle)
      m.scale(new T.Vector3(w,h,d)).setPosition(u,y,v)
      matrices.push(m);colors.push(new T.Color(c))
    }
    function finish(){
      const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),matrices.length)
      mesh.material.onBeforeCompile=shader=>{
        shader.uniforms.citySurface={value:coverage}
        shader.fragmentShader='uniform vec2 citySurface;\n'+shader.fragmentShader.replace('#include <normal_fragment_begin>',`
          #include <normal_fragment_begin>
          float top=smoothstep(.62,.95,inverseTransformDirection(normal,viewMatrix).y);
          diffuseColor.rgb*=1.-.36*top*citySurface.x;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.83,.91),.81*top*citySurface.y);
        `)
      }
      mesh.name=name
      mesh.position.set(x,level,z)
      mesh.rotation.y=yaw
      mesh.userData.near=near
      matrices.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,colors[i])})
      mesh.castShadow=mesh.receiveShadow=true
      root.add(mesh)
    }
    return {box,finish}
  }
  {
    const {box,finish}=site('Lilla Bommen',-264,-252,.42,false)
    for(const [x,z,w,d,n] of [[0,0,24,24,20],[-14,-3,6,18,17],[2,14,18,4,15],[2,-14,18,4,15]]){
      box(x,n*1.9,z,w,n*3.8,d,steel)
      for(let i=0;i<n;i++)box(x,i*3.8+1,z,w+.45,2.1,d+.45,i<2||i>=n-5?red:cream)
      for(const s of [-1,1])for(let u=-w/2;u<w/2;u+=2.5)box(x+u,n*1.9,z+s*d/2,.095,n*3.8,.14,0x89979b)
    }
    for(const s of [-1,1])box(-9,40,s*13,4,80,2.4,red)
    box(0,77,0,24,2.6,22,red)
    box(3,80,0,20,4,18,glass)
    box(3,82.4,0,21,.85,19,red)
    box(-8,81,0,5,8,19,red)
    box(-8,85.5,0,.7,1,.7,0xff603d)
    finish()
  }
  {
    const {box,finish}=site('Platinan · Scandic Göteborg Central',-54,-265,.596,false)
    // Set back alternating groups of floors at the street corner.
    for(let i=0;i<18;i++){
      const y=2+i*4
      for(let j=0;j<3;j++){
        const end= i<2?39:i===2||i===7||i===12?30+j*3:46-j*4
        const x=(j-1)*17
        box(x,y,(end-44)/2,17,4,end+44,[0x456473,0x7294a5,0x597f94,0x66869a][(j+i)%4])
        box(x,y+1.91,(end-44)/2,17.22,.19,end+44.25,0xa0b1b8)
        for(let k=-8;k<8;k+=1.6)box(x+k,y,end,.09,4,.18,steel)
      }
    }
    for(const s of [-1,1])for(let v=-43;v<37;v+=1.7)
      box(s*25.55,36,v,.14,72,.09,steel)
    box(0,73,-5,36,2,47,steel)
    for(let x=-22;x<23;x+=5)box(x,5,42,.48,10,.48,cream)
    finish()
  }
  {
    const {box,finish}=site('Karlatornet',-1938,130,.34,false)
    for(let i=0;i<74;i++){
      const h=246/74,y=(i+.5)*h
      const angle=Math.PI/2*T.MathUtils.smoothstep(i,29,53)
      const w=30+3*Math.sin(i/74*Math.PI)
      box(0,y,0,w,h,w,glass,angle)
      box(0,y+h*.42,0,w+.55,.52,w+.55,0xb7c4c6,angle)
      for(const s of [-1,1])for(let u=-4;u<=4;u++){
        const a=u*w/8,b=s*w/2,c=Math.cos(angle),r=Math.sin(angle)
        box(a*c+b*r,y,b*c-a*r,.32,h,.45,0xa1b1b9,angle)
        box(b*c+a*r,y,a*c-b*r,.45,h,.32,0xa1b1b9,angle)
      }
    }
    finish()
  }
  // Mooring rings, pontoons and yachts inside the sheltered harbour.
  {
    const {box,finish}=site('Lilla Bommen marina',-372,-162,.31,true,0)
    box(0,.63,80,2,.75,160,0x918773)
    for(let v=5;v<160;v+=10)box(0,1.3,v,.47,.77,.47,steel)
    for(const v of [32,73,114]){
      box(-30,.66,v,60,.55,2.1,0x997d60)
      for(let i=0;i<7;i++){
        const x=-9-7*i,z=v+8+i%3
        box(x,1,z,3.8,1.35,11+i%3,i%3?cream:steel)
        box(x,1.86,z,2.9,.7,5,0xd3dcdf)
        box(x,2.25,z,2.6,.25,3,steel)
        box(x,8+i%4,z-1,.12,14+i%4,.12,0xbec5c8)
        box(x,4,z+1,.12,.17,4.2,cream)
      }
    }
    finish()
  }
  {
    const {box,finish}=site('Hisingsbron · tramway',-242,-436,0,true,0)
    function add(d:number,x:number,h:number,w:number,y:number,l:number,c:number){
      const f=frame(d),p=f.at(x,h)
      box(p.x+242,p.y,p.z+436,w,y,l,c,Math.atan2(f.forward.x,f.forward.z))
    }
    for(let d=span-252;d<=span+252;d+=28){
      for(const x of [5.45,14]){
        add(d,x,3.8,.17,7.6,.17,steel)
        add(d,x,6.6,1.1,.12,.18,steel)
      }
      add(d,9.7,6.7,8.7,.095,.1,steel)
    }
    for(let d=span-252;d<span+252;d+=2)
      for(const x of [7.75,11.75])add(d+1,x,6.58,.054,.054,2.05,steel)
    for(const d of [span-23,span+23]){
      for(const x of [-4.78,25.9])add(d,x,12,.21,24,3.5,steel)
      for(const s of [-1,1])for(let i=-5;i<=5;i++)
        add(d+i*6,s<0?-5.25:26.3,.52,.16,.25,5.9,cream)
    }
    finish()
  }
  {
    const {box,finish}=site('Centralstationen · streetscape',0,0,0,true,0)
    function add(d:number,x:number,h:number,w:number,y:number,l:number,c:number){
      const f=frame(d),p=f.at(x,h)
      box(p.x,p.y,p.z,w,y,l,c,Math.atan2(f.forward.x,f.forward.z))
    }
    for(let d=-10;d<113;d++){
      add(d+.5,-7.46,-.19,5.1,.66,1.04,d%3?0xb7b5ad:0xbab9b1)
      add(d+.5,-5.27,.15,.36,.025,1.04,0xe3ddc6)
    }
    for(let d=5;d<=105;d+=10){
      if(d===45||d===55)continue
      add(d,-8.25,.17,2.4,.08,2.4,steel)
      add(d,-8.25,.22,2.1,.04,2.1,0x625746)
      for(const s of [-1,1])add(d+s*2,-5.56,.62,.14,.95,.14,steel)
      for(const s of [-1,1])add(d+4+s*.8,-8,.36,.6,.44,.12,steel)
      for(let i=0;i<4;i++)add(d+4,-7.76-.16*i,.63,.13,.09,2.3,0xa0653d)
      add(d+4,-8.3,.92,.11,.44,2.3,0x98603c)
    }
    for(const d of [44,47,50,53,56]){
      add(d,-8.4,1.64,.12,3,.12,steel)
      add(d,-6.37,1.64,.12,3,.12,steel)
    }
    add(50,-7.44,3.18,2.65,.18,12.6,steel)
    add(50,-6.12,3.18,.08,.2,12.6,0x2a9fc3)
    add(50,-8.45,1.55,.09,1.05,12,0x6d9199)
    add(43,-5.7,1.92,.1,3.58,.1,steel)
    add(43,-5.7,3.42,.84,.83,.14,0x1870a3)
    add(43,-5.7,3.42,.55,.42,.16,cream)
    finish()
  }
  return root
}
