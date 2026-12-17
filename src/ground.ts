import {roadWeather,type RoadMirror} from './weatherSurface'
import {waterShader,type RiverUniforms} from './river'
import * as T from 'three'

import {ox,oy,size} from './tiles'

const west=8734,east=8738,north=4958,south=4961
export function covered(i:number,j:number){
  return i>=west&&i<east&&j>=north&&j<south
}

// Keep the vector layer available while a photo loads, or if it fails.
// An evicted tile must never acquire a late response.
export function aerial(i:number,j:number){
  const photo={value:null as T.Texture|null},blend={value:0}
  let requested=0,controller:AbortController|undefined
  function release(){
    photo.value?.dispose()
    photo.value=null
    blend.value=0
  }
  async function select(resolution:number){
    if(resolution===requested||!covered(i,j))return
    requested=resolution
    controller?.abort()
    if(!resolution){release();return}
    const current=controller=new AbortController()
    try{
      const response=await fetch('/aerial/'+i+'-'+j+'-'+resolution+'.webp',{signal:current.signal})
      if(!response.ok)throw Error('Missing orthophoto')
      const url=URL.createObjectURL(await response.blob())
      try{
        const image=await new T.TextureLoader().loadAsync(url)
        if(current.signal.aborted){image.dispose();return}
        image.colorSpace=T.SRGBColorSpace
        image.anisotropy=4
        release()
        photo.value=image
        blend.value=1
      }finally{URL.revokeObjectURL(url)}
    }catch(e){
      if(!current.signal.aborted)console.warn('Using vector ground',i,j,e)
    }
  }
  return {photo,blend,select,get memory(){return (photo.value?.width??0)**2*4*4/3},
    dispose(){controller?.abort();release()}}
}

// World metres keep the grain fixed as the camera moves. Filter each
// frequency independently so distant surfaces don't shimmer.
const noise=`
  varying vec2 groundXZ;
  float grainHash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float grain(vec2 p,float pixel){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    float v=mix(mix(grainHash(i),grainHash(i+vec2(1,0)),f.x),
                mix(grainHash(i+vec2(0,1)),grainHash(i+1.),f.x),f.y);
    return (v-.5)*(1.-smoothstep(.35,1.3,pixel));
  }
  float slabs(vec2 p,float px){
    vec2 edge=abs(fract(p+.5)-.5);
    return (1.-smoothstep(.006,.01+px,min(edge.x,edge.y)))*(1.-smoothstep(.03,.25,px));
  }
`
export function terrainFinish(mat:T.MeshLambertMaterial,layer:ReturnType<typeof aerial>,river:RiverUniforms){
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,river)
    shader.uniforms.bounds={value:new T.Vector4((west-ox)*size,(north-oy)*size,(east-ox)*size,(south-oy)*size)}
    shader.uniforms.ortho=layer.photo
    shader.uniforms.hasPhoto=layer.blend
    shader.vertexShader='varying vec2 groundXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n groundXZ=position.xz;')
    shader.fragmentShader=noise+waterShader+'uniform vec2 citySurface; uniform vec4 bounds; uniform sampler2D ortho; uniform float hasPhoto;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 base=diffuseColor.rgb;
      vec2 p=groundXZ;
      float px=length(fwidth(p));
      float fine=grain(p*24.,px*24.),medium=grain(p*1.8,px*1.8);
      float patches=grain(p*.083,px*.083);
      float joints=slabs(p,px);
      vec3 aerialRGB=texture2D(ortho,vMapUv).rgb;
      float distanceToEye=length(cameraPosition.xz-p)+abs(cameraPosition.y);
      // Suppress baked vehicles and old construction detail at street level.
      vec2 edge=min(p-bounds.xy,bounds.zw-p);
      float amount=hasPhoto*smoothstep(0.,75.,min(edge.x,edge.y))*smoothstep(20.,155.,distanceToEye);
      bool paved=base.r<.32&&base.g<base.r*1.25;
      bool onWater=base.b>base.r*2.5;
      if(onWater){
        amount=0.;
      }else if(base.g>base.r*1.25){
        base*=1.+.34*patches+.31*medium+.51*fine;
        amount*=.72;
      }else if(base.r<.32){
        base*=1.+.14*patches+.14*medium+.48*fine;
        amount*=.48;
      }else{
        base*=1.+.17*patches+.085*medium+.31*fine-.32*joints;
        amount*=.91;
      }
      // Lift photographic shadows slightly before applying dynamic light.
      diffuseColor.rgb=mix(base,aerialRGB*1.12+.024,amount);
      if(!onWater){
        float cover=paved?.31:.86;
        vec3 frost=vec3(.76,.83,.9)*(1.+.14*patches+.09*medium+.06*fine);
        diffuseColor.rgb*=1.-citySurface.x*(paved?.46:.24);
        diffuseColor.rgb=mix(diffuseColor.rgb,frost,citySurface.y*clamp(cover+.21*patches+.08*medium,0.,.98));
      }
    `).replace('#include <opaque_fragment>',`
      if(onWater)outgoingLight=waterLight(p,px,outgoingLight);
      #include <opaque_fragment>
    `)
  }
}

export function roadFinish(mat:T.MeshLambertMaterial,night:{value:number},beam:T.Vector3,weather?:RiverUniforms,mirror?:RoadMirror){
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,mirror,{
      citySurface:weather?.citySurface??{value:new T.Vector2()},
      riverTime:weather?.riverTime??{value:0},riverLight:weather?.riverLight??{value:new T.Vector4()}
    })
    shader.vertexShader='varying float roadHeight; attribute vec2 lane; varying vec2 roadUV; varying vec2 groundXZ;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n groundXZ=position.xz; roadHeight=position.y; roadUV=lane;')
    shader.uniforms.deckNight=night
    shader.uniforms.driverBeam={value:beam}
    shader.fragmentShader=noise+roadWeather+'uniform vec3 driverBeam; uniform float deckNight; varying vec2 roadUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=groundXZ;
      float px=length(fwidth(p));
      float fine=grain(p*37.,px*37.),stone=grain(p*10.,px*10.);
      float weather=grain(p*.58,px*.58);
      float x=abs(roadUV.x);
      float wear=abs(abs(x-2.)-.79+.09*sin(roadUV.y*.17));
      float tracks=1.-smoothstep(.09,.4,wear);
      float joint=slabs(vec2(roadUV.y*.8,roadUV.x*1.8),px);
      if(x<4.55){
        if(diffuseColor.r<.3){
          diffuseColor.rgb*=1.28+.68*fine+.31*stone+.16*weather-.19*tracks+.14*smoothstep(3.9,4.55,x);
        }else diffuseColor.rgb*=.89+.4*fine+.19*stone;
      }else if(x<5.)diffuseColor.rgb*=1.-joint*.46+.23*stone+.1*weather;
      if(x<5.){
        float verge=smoothstep(3.55,4.62,x);
        float slush=clamp(.37+.57*verge+.28*weather+.09*stone+.1*fine,0.,.97);
        slush*=1.-.91*tracks;
        diffuseColor.rgb*=1.-citySurface.x*(.47+.09*weather);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.83,.92)*(1.+stone*.12),citySurface.y*slush);
      }
    `).replace('#include <opaque_fragment>',`
      if(x<4.55&&citySurface.x>.0){
        outgoingLight=wetRoad(outgoingLight,p,px,tracks,fine,stone,x);
      }
      #include <opaque_fragment>
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(x>99.5){
        vec3 lamp=x>101.5?vec3(4.,3.45,2.54):x>100.5?vec3(6.,.04,.01):vec3(2.6,1.67,.79);
        totalEmissiveRadiance+=deckNight*lamp;
      }else if(x<5. && deckNight>0.){
        // Road coordinates follow the grade and keep the light pools on
        // the raised deck without adding a light per lamp to the scene.
        float along=mod(roadUV.y+18.,36.)-18.;
        vec2 pole=vec2((roadUV.x+3.1)/5.8,along/9.3);
        float pool=exp(-dot(pole,pole));
        float d=roadUV.y-driverBeam.x;
        float side=abs(roadUV.x-driverBeam.y-clamp(d,0.,20.)*driverBeam.z);
        float spread=.49+max(0.,d)*.19;
        float cone=1.-smoothstep(spread*.41,spread,abs(side-.72));
        cone*=smoothstep(1.7,4.2,d)*(1.-smoothstep(9.,30.,d));
        totalEmissiveRadiance+=deckNight*diffuseColor.rgb*(vec3(.95,.74,.48)*pool+vec3(1.46,1.54,1.65)*cone);
      }
    `)
  }
}
