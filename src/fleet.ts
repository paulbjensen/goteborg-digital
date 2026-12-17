import * as T from 'three'

export const profiles=['Fastback','Estate','Crossover','City bus'] as const
const glass=0x203541,trim=0x20232a,silver=0xb3b8b9
type Point=[number,number,number]

// Loft transverse sections in vehicle metres. A negative colour marks
// painted panels, so one instanced body can carry many paint finishes.
export function coachwork(model:number){
  const bus=model===3,estate=model===1,suv=model===2
  const p:number[]=[],c:number[]=[],paint:number[]=[]
  const colour=new T.Color()
  function quad(a:Point,b:Point,d:Point,e:Point,tone:number){
    colour.setHex(tone<0?0xffffff:tone)
    for(const v of [a,b,d,a,d,e]){
      p.push(...v)
      c.push(colour.r,colour.g,colour.b)
      paint.push(Number(tone<0))
    }
  }
  function loft(sections:Point[][],tones:number[],cap:number){
    for(let i=1;i<sections.length;i++){
      const a=sections[i-1],b=sections[i]
      for(let j=0;j<a.length;j++){
        const k=(j+1)%a.length
        quad(a[j],a[k],b[k],b[j],tones[j%tones.length])
      }
    }
    for(const end of [0,sections.length-1]){
      const ring=sections[end]
      for(let i=1;i<ring.length-1;i++){
        const a=ring[0],b=ring[i],d=ring[i+1]
        colour.setHex(cap<0?0xffffff:cap)
        for(const v of end?[a,b,d]:[a,d,b]){
          p.push(...v);c.push(colour.r,colour.g,colour.b);paint.push(Number(cap<0))
        }
      }
    }
  }
  function section(z:number,w:number,base:number,h:number,top:number,bevel:number):Point[]{
    return [[-w,base,z],[w,base,z],[top+bevel,h-bevel,z],[top,h,z],[-top,h,z],[-top-bevel,h-bevel,z]]
  }
  function panel(x:number,y:number,z:number,w:number,h:number,l:number,tone:number){
    const ring=(v:number):Point[]=>[[x-w/2,y-h/2,v],[x+w/2,y-h/2,v],[x+w/2,y+h/2,v],[x-w/2,y+h/2,v]]
    loft([ring(z-l/2),ring(z+l/2)],[tone],tone)
  }
  const sill=suv?1.09:.94,roof=suv?1.69:estate?1.51:1.43
  if(bus){
    loft([[-5.9,1.14],[-5.68,1.22],[5.58,1.22],[5.9,1.11]].map(([z,w])=>
      section(z,w,.23,3.06,w-.14,.13)),[trim,-1,0xadc2cb,0xe5e8e9,0xadc2cb,-1],-1)
    panel(0,3.17,-1,1.92,.25,6.6,0xc3cccc)
    panel(0,1.98,5.91,2.1,1.61,.045,glass)
    panel(0,2.65,5.948,1.83,.24,.03,trim)
    panel(0,2.13,-5.91,2,.97,.05,glass)
    for(let j=0;j<7;j++)panel(0,.91+j*.07,-5.914,1.48,.036,.035,trim)
    for(const s of [-1,1]){
      panel(s*1.223,1.18,0,.022,.09,11.3,0xe6e9d8)
      for(let i=0;i<8;i++){
        const door=s<0&&(i===1||i===4||i===7)
        panel(s*1.22,door?1.47:2,i*1.39-4.86,.044,door?2.36:1.26,1.31,glass)
        if(door)panel(s*1.25,1.47,i*1.39-4.86,.035,2.36,.055,trim)
      }
    }
  }else{
    // Rise over each axle, leaving an actual opening for the tyre.
    const stations=[-2.22,-2.08,-1.8,-1.745,-1.64,-1.5,-1.36,-1.22,-1.08,-.975,-.92,
      0,.92,.975,1.08,1.22,1.36,1.5,1.64,1.745,1.8,2.08,2.22]
    loft(stations.map(z=>{
      const r=Math.abs(z),end=Math.max(0,(r-1.8)/.42)
      const w=.936-end*end*.134
      const arch=Math.sqrt(Math.max(0,.406**2-(r-1.36)**2))
      const low=arch?.35+arch:.21+.11*end
      const h=sill-(z>0?.19:.06)*end
      return section(z,w-.035,low,h,w-.102,.101)
    }),[trim,-1,-1,-1,-1,-1],-1)
    const back=estate?-1.98:suv?-1.86:-1.71
    const rearRoof=estate?-1.66:suv?-1.25:-.96
    loft([section(back,.846,sill-.022,sill+.04,.79,.028),
      section(rearRoof,.851,sill-.022,roof-.045,.652,.057),
      section(-.32,.851,sill-.022,roof,.66,.058),
      section(.38,.848,sill-.022,roof-.04,.638,.05),
      section(1.19,.836,sill-.022,sill+.035,.79,.024)],
      [trim,glass,trim,glass,trim,glass],glass)
    loft([section(rearRoof,.704,roof-.06,roof-.014,.666,.032),
      section(-.32,.72,roof-.012,roof+.036,.68,.032),
      section(.38,.687,roof-.058,roof-.009,.65,.028)],[-1],-1)
    for(const s of [-1,1]){
      for(const [z,h,width,tone] of [[-.27,roof,.095,trim],[rearRoof,roof-.05,.14,-1],[.38,roof-.04,.06,trim]]){
        const edge=(v:number):Point[]=>[[s*.863,sill,v],[s*.707,h-.04,v],[s*.66,h-.015,v],[s*.834,sill,v]]
        loft([edge(z-width/2),edge(z+width/2)],[tone],tone)
      }
      panel(s*.935,.22,0,.022,.09,1.85,trim)
      panel(s*.955,sill+.043,.76,.25,.118,.165,trim)
      panel(s*.955,sill+.09,.76,.25,.06,.17,-1)
      for(const z of [-1.04,-.11])panel(s*.93,sill-.14,z,.045,.032,.18,silver)
    }
    panel(0,.46,2.223,1.26,.184,.023,trim)
    panel(0,.318,-2.222,1.42,.105,.032,trim)
    panel(0,.71,-2.225,1.52,.055,.025,trim)
  }
  const end=bus?5.93:2.24
  for(const s of [-1,1])panel(0,.53,s*end,.49,.115,.016,0xe6e4db)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.setAttribute('paint',new T.Float32BufferAttribute(paint,1))
  g.computeVertexNormals()
  return g
}

export function bodyMaterial(){
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.27,side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float paint;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vColor.rgb=mix(color,instanceColor,paint);
    `)
  }
  return mat
}

export function footprint(night:{value:number}){
  // One translucent road decal per vehicle, with a soft occlusion patch
  // under the chassis and two headlamp pools extending ahead at dusk.
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{night},
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float night;
      varying vec2 coord;
      void main(){
        vec2 p=vec2((coord.x-.5)*6.,(1.-coord.y)*4.-.75);
        vec2 delta=max(abs(p)-vec2(.34,.38),vec2(0.));
        float shade=.74*exp(-dot(delta,delta)*54.);
        float d=max(p.y-.45,0.);
        float beam=exp(-pow(abs(abs(p.x)-.32)/(.21+d*.37),2.))*smoothstep(.0,.24,d)*(1.-smoothstep(.18,2.68,d));
        float light=night*beam*.48;
        gl_FragColor=vec4(vec3(.94,.91,.72)*light/max(.001,shade+light),shade+light);
        #include <colorspace_fragment>
      }`
  })
  return new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),material,48)
}
