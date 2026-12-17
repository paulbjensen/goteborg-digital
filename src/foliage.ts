import * as T from 'three'

export const seasons=['Summer','Autumn','Winter','Spring'] as const
export type Season=typeof seasons[number]

// Bake four branching silhouettes and their overhead crowns once. Keep
// the colour of empty texels green to avoid black rims in small mip levels.
export function canopyAtlas(){
  const n=384,width=n*4,height=n*3,data=new Uint8Array(width*height*4)
  const image=new Uint32Array(data.buffer)
  image.fill(0x00395738)
  let seed=812
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let species=0;species<4;species++)for(let top=0;top<2;top++){
    const pine=species===3
    const base=species*n+top*n*width
    function dot(x:number,y:number,r:number,c:number){
      const X=Math.round(x),Y=Math.round(y)
      for(let j=-Math.floor(r);j<=r;j++){
        const w=Math.floor(Math.sqrt(r*r-j*j))
        if(Y+j<3||Y+j>=n-3)continue
        const start=base+(Y+j)*width
        for(let i=Math.max(3,X-w);i<=Math.min(n-4,X+w);i++)image[start+i]=c
      }
    }
    function limb(x:number,y:number,u:number,v:number,r:number){
      const count=Math.ceil(Math.hypot(u-x,v-y))
      for(let j=0;j<count;j++){
        const f=j/count
        dot(x+(u-x)*f,y+(v-y)*f,r*(1-f*.78),0xff354252)
      }
    }
    if(!top)limb(192,381,192,42,6)
    const clusters=[]
    for(let i=0;i<94;i++){
      const angle=i*2.4,reach=Math.sqrt(rand())
      const s=i/94
      const x=192+(top?Math.cos(angle)*reach*137:pine?(i%2?1:-1)*s*145*(.34+.66*rand()):
        Math.cos(angle)*Math.sqrt(1-(2*s-1)**2)*(species===1?98:138)*reach)
      const y=top?192+Math.sin(angle)*reach*137:40+s*(pine?272:species===2?216:238)
      const radius=pine&&!top?10+s*23:24+rand()*18
      if(!top)limb(192,Math.min(306,y+(pine?-29:58)),x,y,1.9)
      clusters.push({x,y,radius,depth:rand()})
    }
    clusters.sort((a,b)=>a.depth-b.depth)
    if(!top&&!pine){
      for(const {x,y,radius} of clusters){
        for(let i=0;i<6;i++){
          const dx=rand()*radius*(x<192?-1:1),dy=-rand()*radius
          limb(x,y,x+dx,y+dy,.8)
          limb(x+dx*.5,y+dy*.5,x+dx*.5+14*(rand()-.5),y+dy*.5-13,.6)
        }
      }
      for(let y=0;y<n;y++){
        const start=base+y*width
        image.copyWithin(start+2*n*width,start,start+n)
      }
    }
    for(const {x,y,radius,depth} of clusters){
      for(let i=0;i<27;i++){
        const angle=rand()*6.283,r=radius*Math.sqrt(rand())
        const u=x+Math.cos(angle)*r,v=y+Math.sin(angle)*r
        const light=.37+.27*depth+.28*(1-y/n)+.21*rand()-.21*(v-y)/radius
        for(let k=0;k<36;k++){
          const a=rand()*6.283,d=rand()*11,l=light*(.67+rand()*.47)
          const red=Math.round(l*(pine?60:111)),green=Math.round(l*(pine?109:146)),blue=Math.round(l*(pine?80:60))
          dot(u+d*Math.cos(a),v+d*Math.sin(a),1+rand()*1.65,0xff000000|(blue<<16)|(green<<8)|red)
        }
      }
    }
  }
  const texture=new T.DataTexture(data,width,height)
  texture.colorSpace=T.SRGBColorSpace
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return texture
}

export function grove(){
  const atlas=canopyAtlas()
  const wind={value:0},season={value:0},snow={value:0}
  const material=new T.MeshLambertMaterial({map:atlas,alphaTest:.39,side:T.DoubleSide})
  const depth=new T.MeshDepthMaterial({map:atlas,alphaTest:.39,depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  for(const mat of [material,depth])mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{wind,season,snow})
    shader.vertexShader='attribute float species; varying float treeKind; uniform float wind,season;\n'+shader.vertexShader
      .replace('#include <uv_vertex>',`
        #include <uv_vertex>
        treeKind=species;
        vMapUv.x+=species*.25;
        if(season==2. && species<2.5)vMapUv.y=uv.y<.33334?(2./3.+uv.y):.99;
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 site=instanceMatrix[3].xz;
        if(uv.y>.33334){
          if(season==2. && species<2.5)transformed=vec3(0.);
          else if(species>2.5)transformed.xz*=clamp((10.-position.y)*.14,.2,.7);
          else if(species==1.)transformed.xz*=.70;
        }
        float phase=wind+dot(site,vec2(.17,.11));
        transformed.xz+=position.y*position.y*.0014*vec2(sin(phase)+.35*sin(phase*2.3),cos(phase*.83));
      `)
    if(mat===material)shader.fragmentShader='varying float treeKind; uniform float season,snow;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 leaf=diffuseColor.rgb;
        if(leaf.g>leaf.r*1.04){
          float l=leaf.g;
          if(treeKind<2.5){
            if(season==1.)leaf=l*mix(vec3(1.48,.29,.05),vec3(1.52,1.03,.12),treeKind*.5);
            if(season==3.)leaf*=vec3(1.25,1.34,1.12);
          }
          diffuseColor.rgb=mix(leaf,vec3(.79,.87,.94),snow*smoothstep(.03,.24,l));
        }
      `).replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal=normalize(vNormal);
      `)
  }
  return {material,depth,wind,season,snow,dispose(){material.dispose();depth.dispose();atlas.dispose()}}
}
export type Grove=ReturnType<typeof grove>

// Three intersecting profiles and two shallow, domed overhead layers
// keep the silhouette full from both the driver's seat and the map.
export function crownGeometry(kinds:number[]){
  const p:number[]=[],uv:number[]=[],normal:number[]=[],indices:number[]=[]
  for(let layer=0;layer<5;layer++){
    const top=layer>=3,angle=layer*Math.PI/3
    const start=p.length/3
    const steps=top?4:2
    for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
      const u=i/steps,v=j/steps,a=(u-.5)*8.5,b=(v-.5)*8.5
      const x=top?a:Math.cos(angle)*a,z=top?b:Math.sin(angle)*a
      const y=top?(layer===3?6.1:8.2)-.105*(a*a+b*b):(1-v)*10
      const scale=layer===4?.64:top?.88:1
      p.push(x*scale,y,z*scale)
      normal.push(x*.19,.68+(y-5)*.09,z*.19)
      uv.push((.005+.99*u)*.25,(.005+.99*v+Number(top))/3)
      const w=steps+1,k=start+j*w+i
      if(i<steps&&j<steps)indices.push(k,k+1,k+w,k+1,k+w+1,k+w)
    }
  }
  const g=new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('species',new T.InstancedBufferAttribute(new Float32Array(kinds),1))
  return g
}
